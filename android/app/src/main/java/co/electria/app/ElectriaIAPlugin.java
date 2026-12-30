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
import android.os.Environment;
import android.provider.DocumentsContract;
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
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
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
 * de Android, que sigue aunque la app se cierre, y se revisa con su huella SHA-256. Con el permiso de la persona queda en «ModelosIA», una carpeta a la
 * vista que comparten todas las apps de IA (CarpetaModelos); sin él, en la carpeta propia de ElectrIA. */
@CapacitorPlugin(name = "ElectriaIA")
public class ElectriaIAPlugin extends Plugin {

    private static final String PROGRAMA = "libllama-server.so";
    private static final String CARPETA = "modelos";
    private static final String A_MEDIAS = ".parte";
    /** Lo que tarda en cargar un modelo grande, con holgura. */
    private static final long ESPERA_ENCENDER_MS = 180_000;

    private static final long ESPERA_OTRA_MS = 60_000;
    /** Sin uso, el motor suelta el modelo a los 300 s y lo vuelve a cargar solo: antes de eso hay que preguntarles a las otras apps. */
    private static final long QUIETO_MS = 240_000;

    private final ExecutorService aparte = Executors.newCachedThreadPool();
    private Process motor;
    private String encendido;
    private volatile LocalSocket pidiendo;
    private long ultimoUso;
    private static volatile ElectriaIAPlugin actual;

    @Override
    public void load() { actual = this; }

    /** La carpeta propia, que ninguna otra app ve. */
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
        if (!CarpetaModelos.esNombre(archivo)) {
            call.reject("Ese nombre de modelo no sirve");
            return null;
        }
        return new File(carpeta(), archivo);
    }

    /** Dónde está ese modelo: en la carpeta compartida, si ya está ahí, o en la propia. */
    private File donde(File propio) {
        File c = CarpetaModelos.carpeta(), f = c == null ? null : new File(c, propio.getName());
        return f != null && f.isFile() && (CarpetaModelos.esModelo(f) || !propio.isFile()) ? f : propio;
    }

    private void anotar(JSArray lista, File carpeta, boolean compartido, File otra) {
        File[] hay = carpeta == null ? null : carpeta.listFiles((d, n) -> CarpetaModelos.esNombre(n));
        if (hay != null) for (File f : hay) {
            // Uno propio que también está en la compartida: se usa el compartido y sobra este.
            File igual = otra == null ? null : new File(otra, f.getName());
            boolean repetido = igual != null && CarpetaModelos.esModelo(igual) && igual.length() == f.length();
            if (compartido && !CarpetaModelos.esModelo(f)) continue;
            JSObject o = new JSObject();
            o.put("archivo", f.getName());
            o.put("bytes", f.length());
            o.put("compartido", compartido);
            if (repetido) o.put("repetido", true);
            lista.put(o);
        }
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
        File compartida = CarpetaModelos.carpeta();
        anotar(modelos, compartida, true, null);
        anotar(modelos, carpeta(), false, compartida);
        r.put("modelos", modelos);
        JSObject c = new JSObject();
        c.put("existe", CarpetaModelos.existe());
        c.put("permiso", CarpetaModelos.permitida());
        c.put("carpeta", CarpetaModelos.NOMBRE);
        r.put("compartida", c);
        r.put("descargas", enCurso());
        call.resolve(r);
    }

    /** Abre la pantalla de Android donde se da el acceso a todos los archivos, y dice si quedó dado. */
    @PluginMethod
    public void pedirPermiso(PluginCall call) {
        if (!CarpetaModelos.existe()) {
            call.reject("La carpeta compartida necesita Android 11 o más nuevo");
            return;
        }
        try {
            startActivityForResult(call, CarpetaModelos.pedirPermiso(getContext()), "permisoVisto");
        } catch (ActivityNotFoundException e) {
            startActivityForResult(call, CarpetaModelos.pedirPermisoEnLista(), "permisoVisto");
        }
    }

    @ActivityCallback
    private void permisoVisto(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        r.put("permiso", CarpetaModelos.permitida());
        call.resolve(r);
    }

    /** Pasa a la carpeta compartida un modelo que ElectrIA tenía aparte, o borra el propio si allá ya hay uno igual. */
    @PluginMethod
    public void compartir(PluginCall call) {
        File f = modelo(call);
        if (f == null) return;
        aparte.execute(() -> {
            try {
                File c = CarpetaModelos.carpeta();
                if (c == null) throw new IOException("falta el permiso para usar la carpeta " + CarpetaModelos.NOMBRE);
                if (!f.isFile()) throw new IOException("ese modelo ya no está en ElectrIA");
                synchronized (ElectriaIAPlugin.this) { if (f.getName().equals(encendido)) apagarMotor(); }
                CarpetaModelos.pasar(f, new File(c, f.getName()), getContext().getPackageName(), avance(f.length()));
                call.resolve();
            } catch (Exception e) {
                call.reject("No se pudo pasar el modelo: " + e.getMessage(), e);
            }
        });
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
                File c = CarpetaModelos.carpeta(), compartido = c == null ? null : new File(c, f.getName());
                // Otra app pudo dejarlo ahí mientras tanto: con uno basta.
                if (compartido == null || !compartido.isFile()) {
                    if (compartido != null && CarpetaModelos.cabe(c, parte.length())) {
                        CarpetaModelos.guardar(new FileInputStream(parte), compartido, getContext().getPackageName(), sha256, avance(parte.length()));
                    } else {
                        if (!CarpetaModelos.huella(new FileInputStream(parte), null, avance(parte.length())).equalsIgnoreCase(sha256)) throw new CarpetaModelos.Danado();
                        if (!parte.renameTo(f)) throw new IOException("no se pudo guardar");
                    }
                }
                quitarDescarga(f.getName());
                call.resolve();
            } catch (CarpetaModelos.Danado e) {
                quitarDescarga(f.getName());
                call.reject("El modelo llegó dañado. Bájalo otra vez.");
            } catch (Exception e) {
                call.reject("No se pudo revisar el modelo: " + e.getMessage(), e);
            }
        });
    }

    /** Avisa a la pantalla cómo va una copia o una revisión. */
    private CarpetaModelos.Avance avance(long total) {
        long[] dicho = { 0 };
        return (van) -> {
            if (van - dicho[0] <= (64L << 20)) return;
            dicho[0] = van;
            JSObject o = new JSObject();
            o.put("leidos", van);
            o.put("total", total);
            notifyListeners("revisando", o);
        };
    }

    /** El archivo de verdad detrás de lo que se escogió, si está en el almacenamiento del celular. */
    private static File ruta(Uri uri) {
        if (!"com.android.externalstorage.documents".equals(uri.getAuthority())) return null;
        String id = DocumentsContract.getDocumentId(uri);
        if (!id.startsWith("primary:")) return null;
        File f = new File(Environment.getExternalStorageDirectory(), id.substring(8));
        return f.isFile() ? f : null;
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
            try {
                String nombre = "modelo.gguf";
                long total = 0;
                try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }, null, null, null)) {
                    if (c != null && c.moveToFirst()) {
                        nombre = c.getString(0);
                        total = c.getLong(1);
                    }
                }
                nombre = CarpetaModelos.nombreLimpio(nombre);
                if (!CarpetaModelos.esNombre(nombre)) throw new IOException("el archivo tiene que terminar en .gguf");
                File compartida = CarpetaModelos.carpeta(), casa = compartida == null ? carpeta() : compartida, destino = new File(casa, nombre), de = compartida == null ? null : ruta(uri);
                JSObject r = new JSObject();
                r.put("archivo", nombre);
                if (de != null && de.equals(destino)) {
                    call.resolve(r); // ya estaba en la carpeta
                    return;
                }
                if (destino.isFile() && destino.length() != total) throw new IOException("ya hay otro modelo con ese nombre");
                if (!destino.isFile()) {
                    // Del mismo almacenamiento se cambia de carpeta en un instante, sin ocupar más espacio.
                    boolean movido = de != null && CarpetaModelos.esModelo(de) && de.renameTo(destino);
                    if (!movido) {
                        if (!CarpetaModelos.cabe(casa, total)) throw new IOException("no hay espacio");
                        InputStream in = getContext().getContentResolver().openInputStream(uri);
                        if (in == null) throw new IOException("no se pudo abrir");
                        CarpetaModelos.guardar(in, destino, getContext().getPackageName(), null, avance(total));
                    }
                }
                call.resolve(r);
            } catch (Exception e) {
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
        boolean quedo = f.exists() && !f.delete();
        // El propio y el compartido son el mismo modelo para la persona; con `soloPropio` se quita la copia que sobra.
        if (!Boolean.TRUE.equals(call.getBoolean("soloPropio", false))) {
            File c = donde(f);
            quedo |= c.exists() && !c.delete();
        }
        if (quedo) call.reject("No se pudo borrar");
        else call.resolve();
    }

    /** Arranca el motor con un modelo. Con `gpu` prueba el chip gráfico; sin ella usa solo el procesador. */
    @PluginMethod
    public void encender(PluginCall call) {
        File propio = modelo(call);
        if (propio == null) return;
        boolean gpu = Boolean.TRUE.equals(call.getBoolean("gpu", true));
        int contexto = Math.max(2048, Math.min(32768, call.getInt("contexto", 8192)));
        aparte.execute(() -> {
            synchronized (ElectriaIAPlugin.this) {
                try {
                    apagarMotor();
                    File f = donde(propio);
                    if (!f.exists()) throw new IOException("el modelo ya no está en el celular");
                    if (!CarpetaModelos.esModelo(f)) throw new IOException("el archivo del modelo está incompleto o dañado");
                    if (!otrasSoltaron()) {
                        call.reject("Otra app está usando la IA en este momento. Espera a que termine y vuelve a preguntar.", "OCUPADA");
                        return;
                    }
                    long t0 = System.currentTimeMillis();
                    arrancar(f, gpu, contexto);
                    while (!sano()) {
                        if (!vivo()) throw new IOException("se cerró al cargar el modelo");
                        if (System.currentTimeMillis() - t0 > ESPERA_ENCENDER_MS) throw new IOException("tardó demasiado en cargar el modelo");
                        Thread.sleep(200);
                    }
                    encendido = f.getName();
                    ultimoUso = System.currentTimeMillis();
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

    /** Espera un rato a la app que esté respondiendo. false si no soltó la memoria. */
    private boolean otrasSoltaron() throws InterruptedException {
        for (long t0 = System.currentTimeMillis(); ; Thread.sleep(2000)) {
            if (CarpetaModelos.liberarOtras(getContext()) != CarpetaModelos.OCUPADO) return true;
            if (System.currentTimeMillis() - t0 > ESPERA_OTRA_MS) return false;
        }
    }

    /** Otra app pide la memoria. Mientras el motor responde o arranca, no se suelta. */
    static int soltar() {
        ElectriaIAPlugin p = actual;
        if (p == null || !p.vivo()) return CarpetaModelos.NADIE;
        if (p.pidiendo != null || p.encendido == null) return CarpetaModelos.OCUPADO;
        p.apagarMotor();
        return CarpetaModelos.SOLTADO;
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
                if (System.currentTimeMillis() - ultimoUso > QUIETO_MS) otrasSoltaron();
                HttpLocal.Respuesta r = hablar("POST", "/v1/chat/completions", cuerpo, 600_000);
                ultimoUso = System.currentTimeMillis();
                JSObject o = new JSObject();
                o.put("estado", r.estado);
                o.put("cuerpo", r.cuerpo);
                call.resolve(o);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                call.reject("Se canceló");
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
        if (actual == this) actual = null;
        apagarMotor();
        aparte.shutdownNow();
        super.handleOnDestroy();
    }

    @Override
    protected Bundle saveInstanceState() {
        return null;
    }
}
