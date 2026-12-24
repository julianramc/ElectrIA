import C from '../../norms/tables/conductores-desnudos.json';
import type { Ref } from '../resultado';

/** Conductores desnudos de aluminio para redes aéreas, y la corriente que aguantan según el clima. */

export type TipoDesnudo = 'acsr' | 'aaac';
export interface Desnudo {
  codigo: string;
  tipo: TipoDesnudo;
  calibre: string;
  /** Cableado: «6/1» son 6 hilos de aluminio y 1 de acero. */
  hilos: string;
  /** Con el acero. */
  total_mm2: number;
  /** Solo el aluminio, que es lo que lleva la corriente. */
  aluminio_mm2: number;
  diametro_mm: number;
  peso_kgkm: number;
  rotura_kgf: number;
  r20_ohmkm: number;
  r75_ohmkm: number;
  /** Radio medio geométrico. */
  rmg_mm: number;
  corrienteCatalogo_A: number;
}

type FilaAcsr = [string, string, string, number, number, number, number, number, number, number, number, number];
type FilaAaac = [string, string, number, number, number, number, number, number, number, number, number, string];
export const DESNUDOS: readonly Desnudo[] = [
  ...(C.acsr.filas as FilaAcsr[]).map(([calibre, codigo, hilos, aluminio_mm2, total_mm2, diametro_mm, peso_kgkm, r20_ohmkm, r75_ohmkm, rotura_kgf, rmg_mm, corrienteCatalogo_A]): Desnudo => ({ codigo, tipo: 'acsr', calibre, hilos, total_mm2, aluminio_mm2, diametro_mm, peso_kgkm, rotura_kgf, r20_ohmkm, r75_ohmkm, rmg_mm, corrienteCatalogo_A })),
  ...(C.aaac.filas as FilaAaac[]).map(([calibre, codigo, hilos, aluminio_mm2, diametro_mm, peso_kgkm, r20_ohmkm, r75_ohmkm, rotura_kgf, rmg_mm, corrienteCatalogo_A]): Desnudo => ({ codigo, tipo: 'aaac', calibre, hilos: String(hilos), total_mm2: aluminio_mm2, aluminio_mm2, diametro_mm, peso_kgkm, rotura_kgf, r20_ohmkm, r75_ohmkm, rmg_mm, corrienteCatalogo_A }))
];
export const desnudo = (codigo: string): Desnudo | undefined => DESNUDOS.find((x) => x.codigo === codigo);
export const NOMBRE_TIPO: Record<TipoDesnudo, string> = { acsr: 'ACSR', aaac: 'AAAC' };
/** «ACSR 1/0 AWG (Raven)». */
export const nombreDesnudo = (d: Desnudo): string => `${NOMBRE_TIPO[d.tipo]} ${d.calibre} (${d.codigo})`;
export const refDesnudo = (tipo: TipoDesnudo): Ref => ({ norma: C[tipo].norma, numeral: C[tipo].tabla, edicion: C[tipo].edicion });
export const IEEE_738: Ref = { norma: 'IEEE 738', numeral: 'Balance térmico', edicion: '2012' };

/** Resistencia a otra temperatura: recta entre los dos valores de la tabla. */
export const resistenciaDesnudo_ohmkm = (d: Desnudo, temperatura_C: number): number => d.r20_ohmkm + ((d.r75_ohmkm - d.r20_ohmkm) * (temperatura_C - 20)) / 55;
/** Reactancia inductiva por fase a 60 Hz, con la distancia media geométrica entre conductores. */
export const reactanciaDesnudo_ohmkm = (d: Desnudo, dmg_m: number, frecuencia_Hz = 60): number => 2 * Math.PI * frecuencia_Hz * 2e-4 * Math.log((dmg_m * 1000) / d.rmg_mm);

export interface CondicionTermica { ambiente_C: number; altitud_m: number; conductor_C?: number; viento_ms?: number; sol_Wm2?: number }
/** Corriente permanente en un conductor desnudo: lo que pierde por el viento y por radiación menos lo que recibe del sol. Con
 * viento de 0,61 m/s, sol de 1.033 W/m² y emisividad de 0,5, como los catálogos. */
export function corrienteDesnudo_A(d: Desnudo, { ambiente_C, altitud_m, conductor_C = 75, viento_ms = 0.61, sol_Wm2 = 1033 }: CondicionTermica): number {
  const D_m = d.diametro_mm / 1000, media_C = (conductor_C + ambiente_C) / 2, dT = conductor_C - ambiente_C;
  if (!(dT > 0)) return 0;
  const viscosidad = (1.458e-6 * (media_C + 273) ** 1.5) / (media_C + 383.4), densidad = (1.293 - 1.525e-4 * altitud_m + 6.379e-9 * altitud_m ** 2) / (1 + 0.00367 * media_C), conductividad = 2.424e-2 + 7.477e-5 * media_C - 4.407e-9 * media_C ** 2;
  const reynolds = (D_m * densidad * viento_ms) / viscosidad;
  const conveccion = Math.max((1.01 + 1.35 * reynolds ** 0.52) * conductividad * dT, 0.754 * reynolds ** 0.6 * conductividad * dT, 3.645 * densidad ** 0.5 * D_m ** 0.75 * dT ** 1.25);
  const radiacion = 17.8 * D_m * 0.5 * (((conductor_C + 273) / 100) ** 4 - ((ambiente_C + 273) / 100) ** 4), sol = 0.5 * sol_Wm2 * D_m;
  return Math.sqrt(Math.max(0, conveccion + radiacion - sol) / (resistenciaDesnudo_ohmkm(d, conductor_C) / 1000));
}
