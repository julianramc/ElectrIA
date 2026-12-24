package co.electria.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.LocalSocket;
import android.net.LocalSocketAddress;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** La IA dentro del celular (src/ia/telefono.ts). El motor es llama-server, de llama.cpp, y corre como un programa aparte: si se cae, o si Android le quita
 * la memoria, la app y el proyecto siguen abiertos. Escucha en un archivo de la app, no en un puerto. El modelo se baja una vez, con el gestor de descargas
 * de Android, que sigue aunque la app se cierre, y se revisa con su huella SHA-256. */
@CapacitorPlugin(name = "ElectriaIA")
public class ElectriaIAPlugin extends Plugin {

    private static final String PROGRAMA = "libllama-server.so";
    private static final String CARPETA = "modelos";
    private static final String A_MEDIAS = ".parte";
    /** Lo que tarda en cargar un modelo grande, con holgura. */
    private static final long ESPERA_ENCENDER_MS = 180_000;

    private final ExecutorService aparte = Executors.newCachedThreadPool();
    private Process motor;
    private String encendido;
    private volatile LocalSocket pidiendo;

    private File carpeta() {
        File base = getContext().getExternalFilesDir(null);
        File c = new File(base == null ? getContext().getFilesDir() : base, CARPETA);
        c.mkdirs();
        return c;
    }
    private File programa() { return new File(getContext().getApplicationInfo().nativeLibraryDir, PROGRAMA); }
    private File canal() { return new File(getContext().getCacheDir(), "ia.sock"); }
    private File registro() { return new File(getContext().getCacheDir(), "ia.log"); }
    private SharedPreferences descargas() { return getContext().getSharedPreferences("ia-descargas", Context.MODE_PRIVATE); }
    private DownloadManager gestor() { return (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE); }
    private boolean vivo() { return motor != null && motor.isAlive(); }

    /** El nombre de un modelo: solo letras, números, punto, guion, y termina en .gguf. Nunca una ruta. */
    private File modelo(PluginCall call) {
        String archivo = call.getString("archivo", "");
        if (!archivo.matches("[A-Za-z0-9][A-Za-z0-9._-]{0,120}\\.gguf")) {
            call.reject("Ese nombre de modelo no sirve");
            return null;
        }
        return new File(carpeta(), archivo);
    }

    @PluginMethod
    public void estado(PluginCall call) {
        ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
        ((ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(m);
        JSObject r = new JSObject();
        r.put("motor", programa().exists() && Build.VERSION.SDK_INT >= 28);
        r.put("ram", m.totalMem);
        r.put("ramLibre", m.availMem);
        r.put("espacio", carpeta().getUsableSpace());
        r.put("celular", Build.MANUFACTURER + " " + Build.MODEL);
        r.put("procesador", Build.VERSION.SDK_INT >= 31 ? Build.SOC_MANUFACTURER + " " + Build.SOC_MODEL : Build.HARDWARE);
        r.put("encendido", vivo() ? encendido : null);
        JSArray modelos = new JSArray();
        File[] hay = carpeta().listFiles((d, n) -> n.endsWith(".gguf"));
        if (hay != null) for (File f : hay) {
            JSObject o = new JSObject();
            o.put("archivo", f.getName());
            o.put("bytes", f.length());
            modelos.put(o);
        }
        r.put("modelos", modelos);
        r.put("descargas", enCurso());
        call.resolve(r);
    }

    private JSArray enCurso() {
        JSArray lista = new JSArray();
        for (Map.Entry<String, ?> e : descargas().getAll().entrySet()) {
            JSObject o = new JSObject();
            o.put("archivo", e.getKey());
            try (Cursor c = gestor().query(new DownloadManager.Query().setFilterById((Long) e.getValue()))) {
                if (c == null || !c.moveToFirst()) {
                    o.put("estado", "falló");
                    o.put("motivo", "Android canceló la descarga");
                } else {
                    int estado = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)), motivo = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                    o.put("bajados", c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)));
                    switch (estado) {
                        case DownloadManager.STATUS_SUCCESSFUL: o.put("estado", "bajado"); break;
                        case DownloadManager.STATUS_FAILED:
                            o.put("estado", "falló");
                            o.put("motivo", motivo == DownloadManager.ERROR_INSUFFICIENT_SPACE ? "No hay espacio" : "Error " + motivo + " de la descarga");
                            break;
                        case DownloadManager.STATUS_PAUSED:
                            o.put("estado", "en espera");
                            o.put("motivo", motivo == DownloadManager.PAUSED_QUEUED_FOR_WIFI ? "Esperando una red Wi-Fi" : motivo == DownloadManager.PAUSED_WAITING_FOR_NETWORK ? "Esperando internet" : "Android la va a reintentar");
                            break;
                        default: o.put("estado", "bajando");
                    }
                }
            }
            lista.put(o);
        }
        return lista;
    }

    @PluginMethod
    public void descargar(PluginCall call) {
        File destino = modelo(call);
        if (destino == null) return;
        String url = call.getString("url", "");
        if (!url.startsWith("https://huggingface.co/")) {
            call.reject("Los modelos solo se bajan de Hugging Face");
            return;
        }
        quitarDescarga(destino.getName());
        File base = getContext().getExternalFilesDir(null);
        if (base == null) {
            call.reject("El almacenamiento del celular no está disponible");
            return;
        }
        DownloadManager.Request pedido = new DownloadManager.Request(Uri.parse(url))
            .setTitle("ElectrIA: " + call.getString("nombre", "modelo de IA"))
            .setDestinationInExternalFilesDir(getContext(), null, CARPETA + "/" + destino.getName() + A_MEDIAS)
            .setAllowedOverMetered(Boolean.TRUE.equals(call.getBoolean("conDatos", false)))
            .setAllowedOverRoaming(false);
        descargas().edit().putLong(destino.getName(), gestor().enqueue(pedido)).apply();
        call.resolve();
    }

    private void quitarDescarga(String archivo) {
        long id = descargas().getLong(archivo, -1);
        if (id >= 0) gestor().remove(id); // también borra lo que alcanzó a bajar
        descargas().edit().remove(archivo).apply();
        new File(carpeta(), archivo + A_MEDIAS).delete();
    }

    @PluginMethod
    public void cancelarDescarga(PluginCall call) {
        File f = modelo(call);
        if (f == null) return;
        quitarDescarga(f.getName());
        call.resolve();
    }

    /** Revisa la huella de lo que se bajó. Si no es la esperada, se borra: un modelo a medias o cambiado no se usa. */
    @PluginMethod
    public void terminarDescarga(PluginCall call) {
        File f = modelo(call);
        if (f == null) return;
        String sha256 = call.getString("sha256", "");
        aparte.execute(() -> {
            File parte = new File(carpeta(), f.getName() + A_MEDIAS);
            try {
                if (!parte.exists()) throw new IOException("no está el archivo que se bajó");
                boolean igual = huella(new FileInputStream(parte), null, parte.length()).equals(sha256.toLowerCase(Locale.ROOT));
                if (igual && !parte.renameTo(f)) throw new IOException("no se pudo guardar");
                quitarDescarga(f.getName());
                if (igual) call.resolve();
                else call.reject("El modelo llegó dañado. Bájalo otra vez.");
            } catch (Exception e) {
                call.reject("No se pudo revisar el modelo: " + e.getMessage(), e);
            }
        });
    }

    /** Lee todo, lo copia si hay dónde y devuelve su SHA-256. Avisa cómo va. */
    private String huella(InputStream de, OutputStream a, long total) throws Exception {
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        long van = 0, dicho = 0;
        try (InputStream in = de) {
            byte[] b = new byte[1 << 20];
            for (int n = in.read(b); n >= 0; n = in.read(b)) {
                sha.update(b, 0, n);
                if (a != null) a.write(b, 0, n);
                van += n;
                if (van - dicho > (64L << 20)) {
                    dicho = van;
                    JSObject o = new JSObject();
                    o.put("leidos", van);
                    o.put("total", total);
                    notifyListeners("revisando", o);
                }
            }
        }
        StringBuilder s = new StringBuilder();
        for (byte x : sha.digest()) s.append(String.format(Locale.ROOT, "%02x", x));
        return s.toString();
    }

    /** Un modelo que la persona ya tiene en el celular o en una memoria. */
    @PluginMethod
    public void importar(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try {
            startActivityForResult(call, i, "modeloEscogido");
        } catch (ActivityNotFoundException e) {
            call.reject("Este celular no tiene con qué escoger un archivo");
        }
    }

    @ActivityCallback
    private void modeloEscogido(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }
        aparte.execute(() -> {
            File parte = new File(carpeta(), "importado" + A_MEDIAS);
            try {
                String nombre = "modelo.gguf";
                long total = 0;
                try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }, null, null, null)) {
                    if (c != null && c.moveToFirst()) {
                        nombre = c.getString(0);
                        total = c.getLong(1);
                    }
                }
                nombre = nombre.replaceAll("[^A-Za-z0-9._-]", "-").replaceAll("^[^A-Za-z0-9]+", "");
                if (!nombre.endsWith(".gguf")) throw new IOException("el archivo tiene que terminar en .gguf");
                if (total > carpeta().getUsableSpace()) throw new IOException("no hay espacio");
                InputStream in = getContext().getContentResolver().openInputStream(uri);
                if (in == null) throw new IOException("no se pudo abrir");
                String sha;
                try (OutputStream out = new FileOutputStream(parte)) {
                    sha = huella(in, out, total);
                }
                byte[] marca = new byte[4];
                try (InputStream p = new FileInputStream(parte)) {
                    if (p.read(marca) != 4 || !"GGUF".equals(new String(marca, StandardCharsets.US_ASCII))) throw new IOException("no es un modelo GGUF");
                }
                if (!parte.renameTo(new File(carpeta(), nombre))) throw new IOException("no se pudo guardar");
                JSObject r = new JSObject();
                r.put("archivo", nombre);
                r.put("sha256", sha);
                call.resolve(r);
            } catch (Exception e) {
                parte.delete();
                call.reject("No se pudo traer el modelo: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void borrar(PluginCall call) {
        File f = modelo(call);
        if (f == null) return;
        if (f.getName().equals(encendido)) apagarMotor();
        quitarDescarga(f.getName());
        if (f.exists() && !f.delete()) call.reject("No se pudo borrar");
        else call.resolve();
    }

    /** Arranca el motor con un modelo. Con `gpu` prueba el chip gráfico; sin ella usa solo el procesador. */
    @PluginMethod
    public void encender(PluginCall call) {
        File f = modelo(call);
        if (f == null) return;
        boolean gpu = Boolean.TRUE.equals(call.getBoolean("gpu", true));
        int contexto = Math.max(2048, Math.min(32768, call.getInt("contexto", 8192)));
        aparte.execute(() -> {
            synchronized (ElectriaIAPlugin.this) {
                try {
                    apagarMotor();
                    if (!f.exists()) throw new IOException("el modelo no está en el celular");
                    long t0 = System.currentTimeMillis();
                    arrancar(f, gpu, contexto);
                    while (!sano()) {
                        if (!vivo()) throw new IOException("se cerró al cargar el modelo");
                        if (System.currentTimeMillis() - t0 > ESPERA_ENCENDER_MS) throw new IOException("tardó demasiado en cargar el modelo");
                        Thread.sleep(200);
                    }
                    encendido = f.getName();
                    JSObject r = new JSObject();
                    String chip = gpu ? chipGrafico() : null;
                    r.put("gpu", chip);
                    r.put("segundos", (System.currentTimeMillis() - t0) / 1000.0);
                    call.resolve(r);
                } catch (Exception e) {
                    boolean memoria = cerradoPorAndroid();
                    apagarMotor();
                    call.reject("El motor no arrancó: " + e.getMessage(), memoria ? "SIN_MEMORIA" : "NO_ARRANCA", e);
                }
            }
        });
    }

    private void arrancar(File modelo, boolean gpu, int contexto) throws IOException {
        matarViejos();
        canal().delete();
        File leido = new File(getContext().getCacheDir(), "ia-leido");
        leido.mkdirs();
        int nucleos = Runtime.getRuntime().availableProcessors();
        List<String> orden = new ArrayList<>(List.of(
            programa().getPath(), "-m", modelo.getPath(), "--host", canal().getPath(), "-c", String.valueOf(contexto), "-np", "1", "-t", String.valueOf(Math.max(2, Math.min(6, nucleos - 2))),
            "--jinja", "--sleep-idle-seconds", "300",
            // Las instrucciones y las herramientas de cada agente son siempre las mismas: se leen una vez y quedan guardadas, también al cerrar la app.
            "--cache-ram", "768", "--cache-disk", leido.getPath(), "--cache-disk-max-size", "1024", "--cache-disk-min-tokens", "400", "--offline", "--no-ui", "-lv", "4"));
        orden.addAll(gpu ? List.of("-ngl", "99") : List.of("-ngl", "0", "--device", "none"));
        ProcessBuilder p = new ProcessBuilder(orden).redirectErrorStream(true).redirectOutput(registro());
        String libs = programa().getParent();
        p.directory(getContext().getCacheDir());
        // La biblioteca de la GPU (OpenCL) es del fabricante y vive aquí.
        p.environment().put("LD_LIBRARY_PATH", libs + ":/vendor/lib64:/system/vendor/lib64");
        p.environment().put("HOME", getContext().getCacheDir().getPath());
        p.environment().put("TMPDIR", getContext().getCacheDir().getPath());
        motor = p.start();
    }

    /** 137 es la señal con que Android cierra un programa cuando falta memoria; un error del motor sale con otra. */
    private boolean cerradoPorAndroid() {
        try { return motor != null && motor.exitValue() == 137; } catch (IllegalThreadStateException e) { return false; }
    }

    private boolean sano() {
        try {
            return hablar("GET", "/health", null, 2000).estado == 200;
        } catch (IOException e) {
            return false;
        }
    }

    private HttpLocal.Respuesta hablar(String metodo, String ruta, String cuerpo, int espera_ms) throws IOException {
        try (LocalSocket s = new LocalSocket()) {
            s.connect(new LocalSocketAddress(canal().getPath(), LocalSocketAddress.Namespace.FILESYSTEM));
            s.setSoTimeout(espera_ms);
            if (cuerpo != null) pidiendo = s;
            return HttpLocal.pedir(new BufferedInputStream(s.getInputStream()), s.getOutputStream(), metodo, ruta, cuerpo);
        } finally {
            if (cuerpo != null) pidiendo = null;
        }
    }

    private static final Pattern CHIP = Pattern.compile("using device \\S+ \\((?:QUALCOMM )?(\\S+(?: [A-Za-z0-9]+)*)");

    /** Qué chip gráfico tomó el motor, según su registro. null si terminó en el procesador. */
    private String chipGrafico() {
        Matcher m = CHIP.matcher(colaDelRegistro(400_000));
        return m.find() ? m.group(1).replace("(TM)", "") : null;
    }

    private String colaDelRegistro(int maximo) {
        try (RandomAccessFile f = new RandomAccessFile(registro(), "r")) {
            long desde = Math.max(0, f.length() - maximo);
            f.seek(desde);
            byte[] b = new byte[(int) (f.length() - desde)];
            f.readFully(b);
            return new String(b, StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    /** Lo último que dijo el motor, para el informe de la prueba. */
    @PluginMethod
    public void registro(PluginCall call) {
        JSObject r = new JSObject();
        r.put("texto", colaDelRegistro(12_000));
        call.resolve(r);
    }

    @PluginMethod
    public void pedir(PluginCall call) {
        String cuerpo = call.getString("cuerpo");
        if (cuerpo == null) {
            call.reject("Falta la pregunta");
            return;
        }
        aparte.execute(() -> {
            try {
                if (!vivo()) throw new IOException("apagado");
                HttpLocal.Respuesta r = hablar("POST", "/v1/chat/completions", cuerpo, 600_000);
                JSObject o = new JSObject();
                o.put("estado", r.estado);
                o.put("cuerpo", r.cuerpo);
                call.resolve(o);
            } catch (IOException e) {
                // Android avisa que cierra un programa cortando el canal un instante antes de que se note en el proceso.
                try { if (motor != null) motor.waitFor(500, TimeUnit.MILLISECONDS); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
                if (vivo()) call.reject("El motor no respondió: " + e.getMessage(), "SIN_RESPUESTA", e);
                else call.reject("El motor se cerró", cerradoPorAndroid() ? "SIN_MEMORIA" : "APAGADO", e);
            }
        });
    }

    /** Al cerrar el canal, el motor deja de escribir. */
    @PluginMethod
    public void cancelar(PluginCall call) {
        LocalSocket s = pidiendo;
        if (s != null) {
            try {
                s.shutdownInput();
                s.close();
            } catch (IOException ignored) { /* ya había terminado */ }
        }
        call.resolve();
    }

    @PluginMethod
    public void apagar(PluginCall call) {
        apagarMotor();
        call.resolve();
    }

    /** Con destroy() el motor alcanza a guardar lo que ya leyó; si se demora, matarViejos() lo cierra la próxima vez. */
    private void apagarMotor() {
        if (motor != null) motor.destroy();
        motor = null;
        encendido = null;
    }

    /** Si Android cerró la app sin avisar, el motor de antes pudo quedar andando y ocupando memoria. */
    private void matarViejos() {
        File[] procesos = new File("/proc").listFiles((d, n) -> n.matches("\\d+"));
        if (procesos == null) return;
        for (File p : procesos) {
            try (InputStream in = new FileInputStream(new File(p, "cmdline"))) {
                byte[] b = new byte[512];
                int n = in.read(b);
                if (n > 0 && new String(b, 0, n, StandardCharsets.UTF_8).contains(PROGRAMA)) {
                    android.os.Process.killProcess(Integer.parseInt(p.getName()));
                    Thread.sleep(150); // que suelte la memoria antes de cargar otro
                }
            } catch (IOException | NumberFormatException ignored) { /* no es nuestro */ } catch (InterruptedException e) { Thread.currentThread().interrupt(); return; }
        }
    }

    @Override
    protected void handleOnDestroy() {
        apagarMotor();
        aparte.shutdownNow();
        super.handleOnDestroy();
    }

    @Override
    protected Bundle saveInstanceState() {
        return null;
    }
}
