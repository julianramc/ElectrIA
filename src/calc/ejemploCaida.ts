import { tr } from '../idioma';
import type { Estado, Resultado } from './resultado';
import { voltageDrop } from './quick';

/** Ejemplo para la página /estilo: el motor real, con un límite inventado para ver los tres sellos.
 * No es un cálculo de diseño: el límite no sale de ninguna norma. */
export const EJEMPLO = { seccion_mm2: 4, tension_V: 120, limite_pct: 3, revisarDesde_pct: 2.7 } as const;

export function ejemploCaida(corriente_A: number, longitud_m: number): Resultado<{ caida_V: number; caida_pct: number }> & { estado: Estado } {
  const { seccion_mm2, tension_V, limite_pct, revisarDesde_pct } = EJEMPLO;
  const r = voltageDrop(corriente_A, longitud_m, seccion_mm2, 1, tension_V, 1);
  const valor = { caida_V: r.volts, caida_pct: r.pct };
  if (r.invalid) return { valor, estado: 'revisar', pasos: [], advertencias: [], referencias: [] };
  const estado: Estado = r.pct > limite_pct ? 'no-cumple' : r.pct >= revisarDesde_pct ? 'revisar' : 'cumple';
  return {
    valor,
    estado,
    pasos: [
      { nombre: tr('Caída por amperio y metro'), formula: 'z = 2 · (R · cos φ + X · sen φ)', valor: r.mvPerAm, unidad: 'mV/(A·m)' },
      { nombre: tr('Caída en voltios'), formula: 'ΔV = z · I · L / 1000', valor: r.volts, unidad: 'V' },
      { nombre: tr('Caída porcentual'), formula: 'ΔV% = ΔV / V · 100', valor: r.pct, unidad: '%' }
    ],
    advertencias: estado === 'no-cumple' ? [tr('La caída supera el límite. Sube el calibre o acorta el tramo.')] : [],
    referencias: []
  };
}
