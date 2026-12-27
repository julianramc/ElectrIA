import tabla from '../../norms/tables/ntc-2050-aislamientos.json';
import type { AislamientoC } from './ampacidad';
import { AISLAMIENTOS, type Aislamiento } from './tuberia';

/** Aislamiento de los conductores sueltos: cuál lleva un circuito y desde qué columna de la Tabla 310.15(B)(16) se corrige. */

/** THHN/THWN-2, lo corriente en Colombia. */
export const AISLAMIENTO_BASE: Aislamiento = 'THHN';

const fila = (id: Aislamiento) => tabla.aislamientos.find((x) => x.id === id);

/** El escogido para el circuito, o el corriente si no se ha escogido. */
export const aislamientoDe = (f: { tuberia?: { aislamiento?: string } }): Aislamiento =>
  AISLAMIENTOS.find((a) => a.id === f.tuberia?.aislamiento)?.id ?? AISLAMIENTO_BASE;

/** La menor entre lugar seco y mojado. Un tubo enterrado o a la intemperie es lugar mojado por dentro, y la app no sabe por
 * dónde pasa cada tramo: la temperatura debe servir en los dos. */
export const temperaturaAislamiento = (id: Aislamiento): AislamientoC => {
  const a = fila(id);
  return a && Math.min(a.seco_C, a.mojado_C) >= 90 ? 90 : 75;
};

/** Lo que debe decir el cable para que valga esa temperatura también en lugar mojado: 'THWN-2'. */
export const marcaAislamiento = (id: Aislamiento): string => fila(id)?.marca ?? id;

/** 'THHN/THWN-2', para una lista de materiales. */
export const nombreAislamiento = (id: Aislamiento): string => (AISLAMIENTOS.find((a) => a.id === id)?.nombre ?? id).replace(' / ', '/');
