package co.electria.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.junit.Test;

public class HttpLocalTest {

    private static HttpLocal.Respuesta leer(String t) throws IOException {
        return HttpLocal.leer(new ByteArrayInputStream(t.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    public void mandaElPedidoConSuLargoEnBytes() throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        HttpLocal.Respuesta r = HttpLocal.pedir(new ByteArrayInputStream("HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\n{}".getBytes(StandardCharsets.UTF_8)), out, "POST", "/v1", "{\"a\":\"ñ\"}");
        String mandado = out.toString("UTF-8");
        assertEquals("POST /v1 HTTP/1.1", mandado.split("\r\n")[0]);
        assertEquals(true, mandado.contains("Content-Length: 10\r\n") && mandado.endsWith("\r\n\r\n{\"a\":\"ñ\"}"));
        assertEquals(200, r.estado);
        assertEquals("{}", r.cuerpo);
    }

    @Test
    public void leeConLargoPorTrozosYHastaElFinal() throws IOException {
        assertEquals("caída", leer("HTTP/1.1 200 OK\r\nContent-Length: 6\r\n\r\ncaída y algo más").cuerpo);
        assertEquals("hola mundo", leer("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhola \r\n5;x=1\r\nmundo\r\n0\r\n\r\n").cuerpo);
        assertEquals("todo", leer("HTTP/1.1 503 No\r\n\r\ntodo").cuerpo);
        assertEquals(503, leer("HTTP/1.1 503 No\r\n\r\n").estado);
    }

    @Test
    public void unaRespuestaCortadaEsUnError() {
        assertThrows(EOFException.class, () -> leer("HTTP/1.1 200 OK\r\nContent-Length: 50\r\n\r\ncorto"));
        assertThrows(EOFException.class, () -> leer("HTTP/1.1 200"));
        assertThrows(IOException.class, () -> leer("cualquier cosa\r\n\r\n"));
    }
}
