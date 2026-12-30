package co.electria.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class CarpetaModelosTest {

    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    private static byte[] modelo(String resto) { return ("GGUF" + resto).getBytes(StandardCharsets.UTF_8); }

    private File con(String carpeta, String nombre, byte[] datos) throws IOException {
        File d = new File(tmp.getRoot(), carpeta);
        d.mkdirs();
        return Files.write(new File(d, nombre).toPath(), datos).toFile();
    }

    @Test public void unNombreNuncaEsUnaRutaNiAlgoAMedias() {
        assertTrue(CarpetaModelos.esNombre("gemma-4-E4B-it-Q4_0.gguf"));
        for (String n : new String[] { "../x.gguf", ".x.gguf.co.electria.app.parte", ".x.gguf", "x.gguf.part", "a/b.gguf", "x.task", "" }) assertFalse(n, CarpetaModelos.esNombre(n));
        assertEquals("Mi-modelo--1-.gguf", CarpetaModelos.nombreLimpio("Mi modelo (1).GGUF"));
    }

    @Test public void encuentraElArchivoDesdeDondeLoVeaCadaProceso() {
        assertEquals("Download/a b.gguf", CarpetaModelos.enAlmacenamiento("/storage/emulated/0/Download/a b.gguf"));
        assertEquals("Download/a.gguf", CarpetaModelos.enAlmacenamiento("/mnt/user/0/emulated/0/Download/a.gguf"));
        assertNull(CarpetaModelos.enAlmacenamiento("/storage/1A2B-3C4D/a.gguf"));
        assertNull(CarpetaModelos.enAlmacenamiento("/storage/emulated/0/Android/data/otra.app/files/a.gguf"));
    }

    @Test public void guardaSoloLoQueLlegaCompleto() throws Exception {
        File destino = new File(con("c", "nada.txt", new byte[0]).getParentFile(), "m.gguf");
        assertThrows(CarpetaModelos.Danado.class, () -> CarpetaModelos.guardar(new ByteArrayInputStream(modelo("x")), destino, "app", "00", null));
        assertThrows(IOException.class, () -> CarpetaModelos.guardar(new ByteArrayInputStream("<html>".getBytes(StandardCharsets.UTF_8)), destino, "app", null, null));
        assertArrayEquals(new String[] { "nada.txt" }, destino.getParentFile().list());
        String sha = CarpetaModelos.guardar(new ByteArrayInputStream(modelo("x")), destino, "app", null, null);
        assertEquals(sha, CarpetaModelos.huella(new ByteArrayInputStream(modelo("x")), null, null));
        // Otra app lo puede estar usando: no se reemplaza.
        assertThrows(IOException.class, () -> CarpetaModelos.guardar(new ByteArrayInputStream(modelo("y")), destino, "app", null, null));
        assertArrayEquals(modelo("x"), Files.readAllBytes(destino.toPath()));
    }

    @Test public void pasarDejaUnaSolaCopia() throws Exception {
        File propio = con("propia", "m.gguf", modelo("abc")), destino = new File(con("c", "nada.txt", new byte[0]).getParentFile(), "m.gguf");
        CarpetaModelos.pasar(propio, destino, "app", null);
        assertFalse(propio.exists());
        assertArrayEquals(modelo("abc"), Files.readAllBytes(destino.toPath()));
        // Ya había uno igual: solo se quita el propio.
        File otraVez = con("propia", "m.gguf", modelo("abc"));
        CarpetaModelos.pasar(otraVez, destino, "app", null);
        assertFalse(otraVez.exists());
        assertTrue(destino.exists());
    }

    @Test public void siAllaHayOtroDistintoNoBorraNada() throws Exception {
        File propio = con("propia", "m.gguf", modelo("abc")), destino = con("c", "m.gguf", modelo("xyz"));
        assertThrows(IOException.class, () -> CarpetaModelos.pasar(propio, destino, "app", null));
        assertArrayEquals(modelo("abc"), Files.readAllBytes(propio.toPath()));
        assertArrayEquals(modelo("xyz"), Files.readAllBytes(destino.toPath()));
    }
}
