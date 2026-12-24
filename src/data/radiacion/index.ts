import type { DatosSolares } from '../../calc/fv/datosSolares';
import lista from './ciudades.json';

/** El año típico de la NSRDB para las 32 capitales. Los archivos los escribe `tools/solar/ciudades.py` y cada uno se carga solo
 * cuando se elige su ciudad; todos van en la app, así que elegir una ciudad funciona sin internet. */

export const CIUDADES: readonly { id: string; sitio: string }[] = lista;

const ARCHIVOS = import.meta.glob<DatosSolares>(['./*.json', '!./ciudades.json'], { import: 'default' });

export async function cargarCiudad(id: string): Promise<DatosSolares> {
  const cargar = ARCHIVOS[`./${id}.json`];
  if (!cargar) throw new Error(`No hay datos de radiación para ${id}`);
  return cargar();
}
