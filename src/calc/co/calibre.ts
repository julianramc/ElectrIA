import type { Paso, Ref, Resultado } from '../resultado';
import { ampacidadTabla_A, columnaTerminal, factorAgrupamiento, factorAmbiente, INTERRUPTORES_A, type ColumnaTemp } from './ampacidad';
import { CONDUCTORES, conductor, type Conductor, type Material } from './conductores';

/** Calibre de un circuito desde su carga, como lo hacen los ejemplos del Anexo D de la NTC 2050: por separado, lo que piden
 * los terminales y lo que piden el ambiente y el agrupamiento, y manda el mayor. */

const ref = (numeral: string): Ref => ({ norma: 'NTC 2050', numeral, edicion: 'Segunda actualización, 2020' });
const REFERENCIAS = [ref('210.19(A) y 215.2(A)'), ref('110.14(C)(1)'), ref('Tabla 310.15(B)(16)'), ref('240.4(B) y (D)'), ref('240.6(A)')];

/** 240.4(D): protección máxima de los conductores pequeños, aunque su ampacidad sea mayor. */
const PEQUENOS: Record<Material, Record<string, number>> = { cobre: { 14: 15, 12: 20, 10: 30 }, aluminio: { 12: 15, 10: 25 } };
/** 310.10(H)(1): el menor conductor que se puede poner en paralelo. */
export const MINIMO_PARALELO = '1/0';

const siguiente_A = (corriente_A: number) => INTERRUPTORES_A.find((x) => x >= corriente_A - 1e-9);

/** Si una protección normalizada cuida un conductor de esa ampacidad: hasta 800 A sirve el valor siguiente, 240.4(B) y (C). */
export const protegido = (proteccion_A: number, ampacidad_A: number): boolean =>
  proteccion_A <= ampacidad_A + 1e-9 || (proteccion_A <= 800 && proteccion_A === siguiente_A(ampacidad_A));

export interface PedidoCalibre {
  /** Carga que dura tres horas o más. */
  continua_A: number;
  noContinua_A: number;
  material: Material;
  aislamiento_C: 75 | 90;
  /** Temperatura marcada en los terminales. Sin ella: 60 °C hasta 1 AWG y 75 °C desde 1/0. */
  terminales_C?: 60 | 75;
  ambiente_C: number;
  /** Conductores portadores de corriente en la misma tubería. */
  portadores: number;
}

export interface Calibre {
  calibre: string;
  seccion_mm2: number;
  proteccion_A: number;
  /** Corregida por ambiente y agrupamiento. */
  ampacidad_A: number;
  manda: 'terminales' | 'condiciones' | 'proteccion';
}

export function calibreCircuito(p: PedidoCalibre): Resultado<Calibre | null> {
  const sin = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias: REFERENCIAS });
  if (![p.continua_A, p.noContinua_A].every((x) => Number.isFinite(x) && x >= 0) || p.continua_A + p.noContinua_A <= 0) return sin('Escribe una corriente mayor que cero.');
  const fa = factorAmbiente(p.ambiente_C, p.aislamiento_C), fg = factorAgrupamiento(p.portadores);
  if (!Number.isFinite(fa)) return sin(`La norma no da factor para ${p.ambiente_C} °C con aislamiento de ${p.aislamiento_C} °C.`);
  if (!Number.isFinite(fg)) return sin('El número de conductores debe ser mayor que 0.');
  const real_A = p.continua_A + p.noContinua_A, diseno_A = 1.25 * p.continua_A + p.noContinua_A, proteccion_A = siguiente_A(diseno_A);
  if (!proteccion_A) return sin('La corriente pasa de la mayor protección normalizada, 6.000 A.');

  const terminal = (c: Conductor): ColumnaTemp => p.terminales_C ?? columnaTerminal(c);
  const corregida = (c: Conductor) => (ampacidadTabla_A(c.calibre, p.material, p.aislamiento_C) ?? 0) * fa * fg;
  // Cada requisito da su propio calibre; así se sabe cuál manda.
  const requisitos: [Calibre['manda'], (c: Conductor) => boolean][] = [
    ['terminales', (c) => (ampacidadTabla_A(c.calibre, p.material, terminal(c)) ?? 0) >= diseno_A - 1e-9],
    ['condiciones', (c) => corregida(c) >= real_A - 1e-9],
    ['proteccion', (c) => corregida(c) > 0 && protegido(proteccion_A, corregida(c)) && proteccion_A <= (PEQUENOS[p.material][c.calibre] ?? Infinity)]
  ];
  const utiles = CONDUCTORES.filter((c) => ampacidadTabla_A(c.calibre, p.material, 60) !== undefined); // desde 14 AWG
  const minimos = requisitos.map(([manda, cumple]) => ({ manda, i: utiles.findIndex((c, k) => cumple(c) && utiles.slice(k).every(cumple)) }));
  if (minimos.some((m) => m.i < 0)) return sin('Ningún conductor de la tabla alcanza. Reparte la carga en conductores en paralelo.');
  const mayor = minimos.reduce((a, b) => (b.i > a.i ? b : a)), c = utiles[mayor.i], es = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 });
  const base_A = ampacidadTabla_A(c.calibre, p.material, p.aislamiento_C)!, ampacidad_A = corregida(c), columna = terminal(c);
  const pasos: Paso[] = [
    { nombre: 'Corriente de diseño', formula: '1,25 × continua + no continua', sustitucion: `1,25 × ${es(p.continua_A)} + ${es(p.noContinua_A)}`, valor: diseno_A, unidad: 'A' },
    { nombre: 'Protección normalizada', formula: '240.6(A)', valor: proteccion_A, unidad: 'A' },
    { nombre: `Ampacidad de los terminales a ${columna} °C`, formula: 'debe ser mayor que la de diseño', valor: ampacidadTabla_A(c.calibre, p.material, columna)!, unidad: 'A' },
    { nombre: 'Ampacidad en la tubería', formula: `I a ${p.aislamiento_C} °C × Fa × Fg`, sustitucion: `${es(base_A)} × ${es(fa)} × ${es(fg)}`, valor: ampacidad_A, unidad: 'A' }
  ];
  return {
    valor: { calibre: c.calibre, seccion_mm2: c.seccion_mm2, proteccion_A, ampacidad_A, manda: mayor.manda },
    pasos,
    advertencias: ampacidad_A < proteccion_A ? [`La protección de ${proteccion_A} A es el valor siguiente a la ampacidad (${es(ampacidad_A)} A). No se permite en un ramal con varios tomacorrientes, 240.4(B)(1).`] : [],
    referencias: REFERENCIAS
  };
}

/** El menor calibre que un circuito necesita por ampacidad con la regla del motor: que cubra la protección. Con conductores
 * en paralelo, el de cada corrida, desde 1/0. undefined si ninguno alcanza. */
export function calibreMinimo(cubre: (c: Conductor) => boolean, corridas = 1): Conductor | undefined {
  const c = CONDUCTORES.find(cubre), minimo = conductor(MINIMO_PARALELO)!;
  return c && corridas > 1 && c.seccion_mm2 < minimo.seccion_mm2 ? minimo : c;
}
