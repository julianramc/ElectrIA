import type { MainView } from '../views';
import { pasoDe, type PasoId } from './mapa';
import type { EstadoPaso } from './pendientes';

/** Por dónde iba cada proyecto en este equipo: la última pantalla y cómo estaba cada paso. Es para volver ahí y para mostrarlo en el inicio sin abrir el
 * archivo; el proyecto no lo guarda, y si se pierde no pasa nada. */

export interface Recuerdo { vista: MainView; pasos: Record<PasoId, { estado: EstadoPaso; texto: string }>; en: number }
const LLAVE = 'electria.orden', MAXIMO = 60;

function todos(): Record<string, Recuerdo> {
  try {
    const v = JSON.parse(localStorage.getItem(LLAVE) ?? 'null') as Record<string, Recuerdo> | null;
    return v && typeof v === 'object' ? v : {};
  } catch { return {}; }
}
/** Lo guardado de un proyecto, si su pantalla todavía existe. */
export function leerRecuerdo(id: string | undefined): Recuerdo | undefined {
  const r = id ? todos()[id] : undefined;
  return r && pasoDe(r.vista) && r.pasos?.datos ? r : undefined;
}
export function guardarRecuerdo(id: string, r: Omit<Recuerdo, 'en'>, ahora = Date.now()): void {
  const x = { ...todos(), [id]: { ...r, en: ahora } }, ids = Object.keys(x).sort((a, b) => x[b].en - x[a].en).slice(0, MAXIMO);
  try { localStorage.setItem(LLAVE, JSON.stringify(Object.fromEntries(ids.map((k) => [k, x[k]])))); } catch { /* sin espacio: no se guarda */ }
}
