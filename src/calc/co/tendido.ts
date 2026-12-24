import T from '../../norms/tables/epm-retenidas.json';
import type { Ref } from '../resultado';
import type { Desnudo } from './conductoresDesnudos';

/** Con qué fuerza queda templado un cable entre dos postes, y cuánto cuelga, cuando cambian la temperatura y el viento
 * (EPM GM-12, 8.1 a 8.3). */

export interface Cable { nombre: string; seccion_mm2: number; diametro_mm: number; peso_kgm: number; rotura_kgf: number; modulo_kgfmm2: number; dilatacion_porC: number }
export interface EstadoCable { temperatura_C: number; /** Peso por metro, con la fuerza del viento si la hay. */ carga_kgm: number }
export const GM_12 = (numeral: string): Ref => ({ norma: 'EPM GM-12', numeral, edicion: T.tensado.edicion });
export const VIENTO_kmh = T.viento.velocidad_kmh, MAXIMO_VIENTO_PCT = T.tensado.viento_pct;

export const cableDesnudo = (c: Desnudo): Cable => ({ nombre: c.codigo, seccion_mm2: c.total_mm2, diametro_mm: c.diametro_mm, peso_kgm: c.peso_kgkm / 1000, rotura_kgf: c.rotura_kgf, modulo_kgfmm2: (T.conductores.modulo_kgfmm2 as Record<string, number>)[c.hilos], dilatacion_porC: (T.conductores.dilatacion_porC as Record<string, number>)[c.hilos] });
export const CABLE_GUARDA: Cable = { nombre: T.guarda.nombre, seccion_mm2: T.guarda.seccion_mm2, diametro_mm: T.guarda.diametro_mm, peso_kgm: T.guarda.peso_kgkm / 1000, rotura_kgf: T.guarda.rotura_kgf, modulo_kgfmm2: T.guarda.modulo_kgfmm2, dilatacion_porC: T.guarda.dilatacion_porC };
/** Con lo que EPM manda templarlo a la temperatura de todos los días. undefined si la guía no trae ese calibre. */
export function tensionDiaria_kgf(c: Desnudo): number | undefined {
  const pct = (T.tensado.eds_pct as Record<string, number>)[c.codigo];
  return pct === undefined ? undefined : (pct / 100) * c.rotura_kgf;
}

/** Fuerza del viento por metro de cable. A más altura sobre el nivel del mar el aire empuja menos. */
export const vientoCable_kgm = (diametro_mm: number, viento_kmh: number, altitud_km: number): number => ((T.viento.Q0 - T.viento.Q_porKm * altitud_km) * (viento_kmh / 3.6) ** 2 * (diametro_mm / 1000)) / 9.80665;
export const cargaConViento_kgm = (c: Cable, viento_kmh: number, altitud_km: number): number => Math.hypot(c.peso_kgm, vientoCable_kgm(c.diametro_mm, viento_kmh, altitud_km));

/** Largo del cable por cada metro de vano: la catenaria, menos uno. */
const sobrante = (tension_kgf: number, carga_kgm: number, vano_m: number) => { const x = (carga_kgm * vano_m) / (2 * tension_kgf); return Math.sinh(x) / x - 1; };
/** Lo que cuelga en la mitad del vano. */
export const flecha_m = (tension_kgf: number, carga_kgm: number, vano_m: number): number => { const C = tension_kgf / carga_kgm; return C * (Math.cosh(vano_m / (2 * C)) - 1); };

/** Tensión horizontal en otro estado: la ecuación de cambio de estado de la GM-12 (ecuación 14), resuelta por mitades. */
export function tensionEnEstado_kgf(c: Cable, vano_m: number, tension_kgf: number, de: EstadoCable, a: EstadoCable): number {
  const antes = 1 + sobrante(tension_kgf, de.carga_kgm, vano_m), sobra = (x: number) => (1 + sobrante(x, a.carga_kgm, vano_m)) / antes - 1 - (x - tension_kgf) / (c.modulo_kgfmm2 * c.seccion_mm2) - c.dilatacion_porC * (a.temperatura_C - de.temperatura_C);
  // Con menos de w·a/40 la catenaria ya cuelga más que el vano: no es una red.
  let bajo = (a.carga_kgm * vano_m) / 40, alto = 4 * c.rotura_kgf;
  for (let i = 0; i < 80; i++) { const medio = (bajo + alto) / 2; if (sobra(medio) > 0) bajo = medio; else alto = medio; }
  return (bajo + alto) / 2;
}
/** La tensión del cable de guarda para que cuelgue el 85 % de lo que cuelgan las fases, en medio de lo que pide EPM. */
export const tensionGuarda_kgf = (fase_kgf: number, fase: Cable, guarda: Cable = CABLE_GUARDA): number => ((fase_kgf / fase.peso_kgm) * guarda.peso_kgm) / T.guarda.flechaDeFase;

export interface RenglonTendido { temperatura_C: number; tension_kgf: number; flecha_m: number }
/** Con cuánta fuerza se templa y cuánto cuelga según la temperatura del día en que se instala, sin viento. */
export const tablaTendido = (c: Cable, vano_m: number, diaria_kgf: number, diaria_C: number, temperaturas_C: readonly number[] = [10, 15, 20, 25, 30, 35, 40]): RenglonTendido[] => temperaturas_C.map((temperatura_C) => { const tension_kgf = tensionEnEstado_kgf(c, vano_m, diaria_kgf, { temperatura_C: diaria_C, carga_kgm: c.peso_kgm }, { temperatura_C, carga_kgm: c.peso_kgm }); return { temperatura_C, tension_kgf, flecha_m: flecha_m(tension_kgf, c.peso_kgm, vano_m) }; });
