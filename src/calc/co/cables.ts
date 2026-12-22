import { resistanceFactor } from '../electrical';
import { ALUMINIUM_ALPHA, COPPER_ALPHA } from '../cableFamily';
import type { CableSpec } from '../cableTable';
import { ampacidadTabla_A, columnaTerminal } from './ampacidad';
import { CONDUCTORES, type Material } from './conductores';

/** Los calibres AWG y kcmil con la forma de la tabla de cables del motor. Solo los que tienen resistencia en corriente
 * alterna (Tabla 9) y ampacidad.
 *
 * - R y X: las mayores entre los tres tipos de tubería, y R nunca menor que la de corriente continua (Tabla 8), porque la
 *   Tabla 9 redondea por debajo 10 y 1 AWG. Así la caída de tensión queda del lado seguro sin preguntar la tubería.
 * - R se lleva a 20 °C con el coeficiente del motor, que a 75 °C devuelve exactamente la de la norma.
 * - Ampacidad: la de los terminales; la corregida sale de ampacidadConductor. */
function tablaDe(material: Material): CableSpec[] {
  const factor75 = resistanceFactor(75, material === 'cobre' ? COPPER_ALPHA : ALUMINIUM_ALPHA);
  return CONDUCTORES.flatMap((c) => {
    const r = material === 'cobre' ? c.ca?.rCobre : c.ca?.rAluminio;
    const ampacidad_A = ampacidadTabla_A(c.calibre, material, columnaTerminal(c));
    if (!c.ca || !r || ampacidad_A === undefined) return [];
    const r75 = Math.max(...Object.values(r), c.cc[c.cc.length - 1][material]);
    return [{ csaMm2: c.seccion_mm2, rOhmPerKm20C: r75 / factor75, xOhmPerKm: Math.max(...Object.values(c.ca.x)), ampacityA: ampacidad_A }];
  });
}

let tablas: Record<Material, CableSpec[]> | undefined;
/** Se arma al primer uso. */
export const cablesCo = (material: Material): CableSpec[] => (tablas ??= { cobre: tablaDe('cobre'), aluminio: tablaDe('aluminio') })[material];

export const calibreDe = (seccion_mm2: number) => CONDUCTORES.find((c) => c.seccion_mm2 === seccion_mm2);
