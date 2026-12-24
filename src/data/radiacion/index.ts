import type { DatosSolares } from '../../calc/fv/datosSolares';
import lista from './ciudades.json';

/** El año típico de la NSRDB para las 32 capitales. Los archivos los escribe `tools/solar/ciudades.py` y cada uno se carga solo
 * cuando se elige su ciudad; todos van en la app, así que elegir una ciudad funciona sin internet. */

export const CIUDADES: readonly { id: string; sitio: string }[] = lista;

/** En el archivo las series van comprimidas (gzip en base64), para que las 32 ciudades sumen 1,4 MB y no 3,4. */
type Archivo = Omit<DatosSolares, 'series'> & { series: string };
const ARCHIVOS = import.meta.glob<Archivo>(['./*.json', '!./ciudades.json'], { import: 'default' });

export async function cargarCiudad(id: string): Promise<DatosSolares> {
  const cargar = ARCHIVOS[`./${id}.json`];
  if (!cargar) throw new Error(`No hay datos de radiación para ${id}`);
  const archivo = await cargar();
  const bytes = Uint8Array.from(atob(archivo.series), (c) => c.charCodeAt(0));
  const gzip = new DecompressionStream('gzip'), entrada = gzip.writable.getWriter();
  const [series] = await Promise.all([new Response(gzip.readable).json() as Promise<DatosSolares['series']>, entrada.write(bytes), entrada.close()]);
  return { ...archivo, series };
}
