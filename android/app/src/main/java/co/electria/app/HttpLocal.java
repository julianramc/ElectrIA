package co.electria.app;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Un pedido HTTP por un canal ya abierto. El motor de la IA escucha en un archivo de la app (un socket), no en un puerto: ninguna otra aplicación
 * del celular lo alcanza. HttpURLConnection no sabe usar ese canal, y para un pedido corto esto basta. */
final class HttpLocal {

    static final class Respuesta {
        final int estado;
        final String cuerpo;

        Respuesta(int estado, String cuerpo) {
            this.estado = estado;
            this.cuerpo = cuerpo;
        }
    }

    private HttpLocal() {}

    static Respuesta pedir(InputStream in, OutputStream out, String metodo, String ruta, String cuerpo) throws IOException {
        byte[] datos = cuerpo == null ? new byte[0] : cuerpo.getBytes(StandardCharsets.UTF_8);
        String cabeza = metodo + " " + ruta + " HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: " + datos.length + "\r\n\r\n";
        out.write(cabeza.getBytes(StandardCharsets.US_ASCII));
        out.write(datos);
        out.flush();
        return leer(in);
    }

    static Respuesta leer(InputStream in) throws IOException {
        String primera = linea(in);
        String[] partes = primera.split(" ", 3);
        if (partes.length < 2 || !partes[0].startsWith("HTTP/")) throw new IOException("Respuesta sin sentido del motor: " + primera);
        int largo = -1;
        boolean porTrozos = false;
        for (String l = linea(in); !l.isEmpty(); l = linea(in)) {
            String baja = l.toLowerCase(Locale.ROOT);
            if (baja.startsWith("content-length:")) largo = Integer.parseInt(baja.substring(15).trim());
            if (baja.startsWith("transfer-encoding:") && baja.contains("chunked")) porTrozos = true;
        }
        ByteArrayOutputStream todo = new ByteArrayOutputStream();
        if (porTrozos) {
            for (int n = trozo(in); n > 0; n = trozo(in)) {
                copiar(in, todo, n);
                linea(in);
            }
        } else if (largo >= 0) {
            copiar(in, todo, largo);
        } else {
            byte[] b = new byte[8192];
            for (int n = in.read(b); n >= 0; n = in.read(b)) todo.write(b, 0, n);
        }
        return new Respuesta(Integer.parseInt(partes[1]), new String(todo.toByteArray(), StandardCharsets.UTF_8));
    }

    private static int trozo(InputStream in) throws IOException {
        return Integer.parseInt(linea(in).split(";")[0].trim(), 16);
    }

    private static void copiar(InputStream in, ByteArrayOutputStream out, int cuantos) throws IOException {
        byte[] b = new byte[8192];
        for (int faltan = cuantos; faltan > 0; ) {
            int n = in.read(b, 0, Math.min(b.length, faltan));
            if (n < 0) throw new EOFException("El motor cortó la respuesta");
            out.write(b, 0, n);
            faltan -= n;
        }
    }

    private static String linea(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        for (int c = in.read(); c != '\n'; c = in.read()) {
            if (c < 0) throw new EOFException("El motor cortó la respuesta");
            if (c != '\r') b.write(c);
        }
        return new String(b.toByteArray(), StandardCharsets.US_ASCII);
    }
}
