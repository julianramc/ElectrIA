package co.electria.app;

import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.ParcelFileDescriptor;
import android.provider.Settings;
import android.system.ErrnoException;
import android.system.Os;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** La carpeta «ModelosIA» del almacenamiento del celular: un modelo guardado una sola vez, que leen todas las apps de IA. Las reglas que cumple cada app están en
 * docs/modelo-compartido.md. No depende de nada más de ElectrIA, para poder copiarla a otra app cambiándole el paquete. */
public final class CarpetaModelos {

    public static final String NOMBRE = "ModelosIA";
    /** El aviso con que una app pide a las demás que suelten la memoria de su motor. */
    public static final String LIBERAR = "modelosia.accion.LIBERAR_MOTOR";
    /** Respuestas al aviso. Android empieza en NADIE. */
    public static final int NADIE = 0, SOLTADO = 1, OCUPADO = 2;

    private static final long HOLGURA = 200_000_000L;

    /** Cómo va una copia. */
    public interface Avance { void van(long bytes); }

    private CarpetaModelos() {}

    /** Desde Android 11 una app puede leer lo que guardó otra, si la persona le da el acceso a todos los archivos. */
    public static boolean existe() { return Build.VERSION.SDK_INT >= 30; }

    public static boolean permitida() { return existe() && Environment.isExternalStorageManager(); }

    /** null si no se puede usar. La crea si falta. */
    @SuppressLint("NewApi")
    public static File carpeta() {
        if (!permitida()) return null;
        File c = new File(Environment.getExternalStorageDirectory(), NOMBRE);
        return c.isDirectory() || c.mkdirs() ? c : null;
    }

    /** La pantalla de Android donde se da el permiso a esta app. */
    public static Intent pedirPermiso(Context c) {
        return new Intent("android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION", Uri.parse("package:" + c.getPackageName()));
    }

    /** Por si el fabricante no trae la de una sola app. */
    public static Intent pedirPermisoEnLista() { return new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION); }

    /** Lo que está a medias lleva punto delante y otro final: ninguna app lo toma por un modelo. */
    public static boolean esNombre(String n) { return n.matches("[A-Za-z0-9][A-Za-z0-9._-]{0,120}\\.gguf"); }

    /** Un nombre que sirve en todas las apps, a partir del que traía el archivo. */
    public static String nombreLimpio(String n) {
        return n.replaceAll("[^A-Za-z0-9._-]", "-").replaceAll("^[^A-Za-z0-9]+", "").replaceAll("(?i)\\.gguf$", ".gguf");
    }

    /** Los primeros cuatro bytes de todo modelo GGUF. */
    public static boolean esModelo(File f) {
        byte[] marca = new byte[4];
        try (InputStream in = new FileInputStream(f)) {
            return in.read(marca) == 4 && "GGUF".equals(new String(marca, StandardCharsets.US_ASCII));
        } catch (IOException e) {
            return false;
        }
    }

    /** El archivo de verdad detrás de lo que la persona escogió, si está en el almacenamiento del celular. Lo muestre la app que lo muestre, abierto dice dónde está. */
    public static File archivoDe(Context c, Uri uri) {
        if (!permitida()) return null;
        try (ParcelFileDescriptor abierto = c.getContentResolver().openFileDescriptor(uri, "r")) {
            String sitio = abierto == null ? null : enAlmacenamiento(Os.readlink("/proc/self/fd/" + abierto.getFd()));
            File f = sitio == null ? null : new File(Environment.getExternalStorageDirectory(), sitio);
            return f != null && f.isFile() && f.length() == abierto.getStatSize() ? f : null;
        } catch (IOException | ErrnoException | SecurityException e) {
            return null;
        }
    }

    private static final Pattern EN_ALMACENAMIENTO = Pattern.compile("^/(?:storage/emulated|data/media|mnt/[a-z_]+/\\d+/emulated)/\\d+/(.+)$");

    /** Android le muestra el mismo archivo a cada proceso en un sitio distinto. null si no está en el almacenamiento. */
    static String enAlmacenamiento(String ruta) {
        Matcher m = EN_ALMACENAMIENTO.matcher(ruta);
        return m.find() && !m.group(1).startsWith("Android/data/") ? m.group(1) : null;
    }

    public static boolean cabe(File carpeta, long bytes) { return carpeta.getUsableSpace() > bytes + HOLGURA; }

    /** Lee todo y devuelve su SHA-256; si se da `a`, además lo copia ahí y espera a que quede escrito. */
    public static String huella(InputStream de, File a, Avance avance) throws IOException {
        MessageDigest sha;
        try { sha = MessageDigest.getInstance("SHA-256"); } catch (NoSuchAlgorithmException e) { throw new IOException(e); }
        long van = 0;
        try (InputStream in = de; FileOutputStream out = a == null ? null : new FileOutputStream(a)) {
            byte[] b = new byte[1 << 20];
            for (int n = in.read(b); n >= 0; n = in.read(b)) {
                sha.update(b, 0, n);
                if (out != null) out.write(b, 0, n);
                van += n;
                if (avance != null) avance.van(van);
            }
            if (out != null) out.getFD().sync();
        }
        StringBuilder s = new StringBuilder();
        for (byte x : sha.digest()) s.append(String.format(Locale.ROOT, "%02x", x));
        return s.toString();
    }

    /** Guarda en `destino` lo que trae `de`, sin que nadie vea un archivo a medias, y devuelve su SHA-256. Con `esperada` rechaza otro contenido.
     * Nunca reemplaza un modelo: si ya hay uno con ese nombre, otra app lo puede estar usando. */
    public static String guardar(InputStream de, File destino, String app, String esperada, Avance avance) throws IOException {
        File parte = new File(destino.getParentFile(), "." + destino.getName() + "." + app + ".parte");
        try {
            String sha = huella(de, parte, avance);
            if (esperada != null && !esperada.equalsIgnoreCase(sha)) throw new Danado();
            if (!esModelo(parte)) throw new IOException("no es un modelo GGUF");
            if (destino.exists()) throw new IOException("ya hay un modelo con ese nombre");
            if (!parte.renameTo(destino)) throw new IOException("no se pudo guardar");
            return sha;
        } finally {
            parte.delete();
        }
    }

    public static final class Danado extends IOException {
        Danado() { super("el modelo llegó dañado"); }
    }

    /** Pasa a `destino` un modelo que esta app tenía aparte. Solo borra el de antes cuando ya leyó el nuevo completo y es igual. */
    public static void pasar(File propio, File destino, String app, Avance avance) throws IOException {
        if (!destino.exists()) {
            if (!cabe(destino.getParentFile(), propio.length())) throw new SinEspacio(propio.length());
            String sha = guardar(new FileInputStream(propio), destino, app, null, avance);
            if (!sha.equals(huella(new FileInputStream(destino), null, null))) {
                destino.delete();
                throw new IOException("la copia no quedó igual; el modelo sigue donde estaba");
            }
        } else if (destino.length() != propio.length() || !huella(new FileInputStream(propio), null, avance).equals(huella(new FileInputStream(destino), null, null))) {
            throw new IOException("en " + NOMBRE + " hay otro modelo con ese nombre");
        }
        if (!propio.delete()) throw new IOException("ya está en " + NOMBRE + ", pero no se pudo borrar la copia de esta app");
    }

    public static final class SinEspacio extends IOException {
        SinEspacio(long bytes) { super(String.format(Locale.ROOT, "para pasarlo hacen falta %.1f GB libres un momento", (bytes + HOLGURA) / 1e9).replace('.', ',')); }
    }

    /** Pide a las demás apps de IA que apaguen su motor: dos modelos cargados a la vez no caben en la memoria. Se llama fuera del hilo de la pantalla.
     * Devuelve OCUPADO si alguna está respondiendo y no lo soltó. */
    public static int liberarOtras(Context c) {
        List<ResolveInfo> otras = c.getPackageManager().queryBroadcastReceivers(new Intent(LIBERAR), 0);
        AtomicInteger peor = new AtomicInteger(NADIE);
        HandlerThread hilo = new HandlerThread("liberar-motor");
        hilo.start();
        try {
            for (ResolveInfo r : otras) {
                if (r.activityInfo == null || r.activityInfo.packageName.equals(c.getPackageName())) continue;
                CountDownLatch listo = new CountDownLatch(1);
                Intent aviso = new Intent(LIBERAR).setComponent(new ComponentName(r.activityInfo.packageName, r.activityInfo.name)).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
                c.sendOrderedBroadcast(aviso, null, new BroadcastReceiver() {
                    @Override
                    public void onReceive(Context x, Intent i) {
                        peor.accumulateAndGet(getResultCode(), Math::max);
                        listo.countDown();
                    }
                }, new Handler(hilo.getLooper()), NADIE, null, null);
                // Una app que no contesta no detiene a esta.
                listo.await(8, TimeUnit.SECONDS);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            hilo.quitSafely();
        }
        return peor.get();
    }
}
