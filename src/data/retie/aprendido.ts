import type { Aprendido } from '../../consulta/buscador';
import { crearVectores, type DatosVectores } from '../../consulta/vectores';

/** Lo que el buscador aprendió del RETIE con tools/ia: las preguntas que contesta cada párrafo y la red que se entrenó con ellas. Va comprimido, como el texto. Depende de cómo
 * se parte el texto en pasajes: si la norma o la partición cambian, `huella` no cuadra, el buscador sigue solo con palabras y una prueba lo dice. */
interface Archivo { huella: string; datos: string }

export async function cargarAprendido(): Promise<Aprendido> {
  const { huella, datos } = (await import('./aprendido.json')).default as Archivo;
  const gzip = new DecompressionStream('gzip'), entrada = gzip.writable.getWriter(), bytes = Uint8Array.from(atob(datos), (c) => c.charCodeAt(0));
  const [x] = await Promise.all([new Response(gzip.readable).json() as Promise<{ preguntas: string[][]; vectores: DatosVectores }>, entrada.write(bytes), entrada.close()]);
  return { huella, preguntas: x.preguntas, vectores: crearVectores(x.vectores) };
}
