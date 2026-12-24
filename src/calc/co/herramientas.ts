import tabla from '../../norms/tables/ntc-2050-conductores.json';
import type { Paso, Ref, Resultado } from '../resultado';
import { CONDUCTORES } from './conductores';
import { numeroEs } from '../numeroEs';

/** Herramientas de bolsillo: ley de Ohm, potencia, factor de potencia y AWG a mm². Son relaciones de circuitos, no
 * verificaciones de norma: por eso no llevan veredicto. Un dato que falta o no sirve da valor null y dice por qué. */

const n = (x: number) => numeroEs(Number(x.toPrecision(6)), 6);
const positivo = (x: number | undefined): x is number => x !== undefined && Number.isFinite(x) && x > 0;
const falta = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias: [] });

export type Magnitud = 'tension_V' | 'corriente_A' | 'resistencia_ohm' | 'potencia_W';
export type Ohm = Record<Magnitud, number>;

/** Dos magnitudes cualesquiera dan las otras dos: V = I × R y P = V × I. */
export function leyOhm(datos: Partial<Ohm>): Resultado<Ohm | null> {
  const dadas = (Object.keys(datos) as Magnitud[]).filter((k) => datos[k] !== undefined);
  if (dadas.length !== 2 || !dadas.every((k) => positivo(datos[k]))) return falta('Escribe dos datos mayores que cero.');
  const { tension_V: V, corriente_A: I, resistencia_ohm: R, potencia_W: P } = datos;
  const pasos: Paso[] = [];
  const paso = (nombre: string, formula: string, sustitucion: string, valor: number, unidad: string) => { pasos.push({ nombre, formula, sustitucion, valor, unidad }); return valor; };
  const tension = (f: string, s: string, v: number) => paso('Tensión', f, s, v, 'V');
  const corriente = (f: string, s: string, v: number) => paso('Corriente', f, s, v, 'A');
  const resistencia = (f: string, s: string, v: number) => paso('Resistencia', f, s, v, 'Ω');
  const potencia = (v: number, i: number) => paso('Potencia', 'P = V × I', `${n(v)} × ${n(i)}`, v * i, 'W');
  let v: number, i: number, r: number, p: number;
  if (V !== undefined && I !== undefined) { v = V; i = I; r = resistencia('R = V ÷ I', `${n(V)} ÷ ${n(I)}`, V / I); p = potencia(v, i); }
  else if (V !== undefined && R !== undefined) { v = V; r = R; i = corriente('I = V ÷ R', `${n(V)} ÷ ${n(R)}`, V / R); p = potencia(v, i); }
  else if (I !== undefined && R !== undefined) { i = I; r = R; v = tension('V = I × R', `${n(I)} × ${n(R)}`, I * R); p = potencia(v, i); }
  else if (V !== undefined && P !== undefined) { v = V; p = P; i = corriente('I = P ÷ V', `${n(P)} ÷ ${n(V)}`, P / V); r = resistencia('R = V ÷ I', `${n(V)} ÷ ${n(i)}`, V / i); }
  else if (I !== undefined && P !== undefined) { i = I; p = P; v = tension('V = P ÷ I', `${n(P)} ÷ ${n(I)}`, P / I); r = resistencia('R = V ÷ I', `${n(v)} ÷ ${n(I)}`, v / I); }
  else { r = R!; p = P!; i = corriente('I = √(P ÷ R)', `√(${n(p)} ÷ ${n(r)})`, Math.sqrt(p / r)); v = tension('V = I × R', `${n(i)} × ${n(r)}`, i * r); }
  return { valor: { tension_V: v, corriente_A: i, resistencia_ohm: r, potencia_W: p }, pasos, advertencias: [], referencias: [] };
}

/** 1: monofásica, con la tensión de la carga (120 V a neutro o 240 V entre fases). 3: trifásica, con la tensión entre fases. */
export type Fases = 1 | 3;
export interface Potencias { aparente_kVA: number; activa_kW: number; reactiva_kvar: number }

/** Potencias de una carga a partir de su corriente. */
export function potencia({ fases, tension_V, corriente_A, factorPotencia }: { fases: Fases; tension_V: number; corriente_A: number; factorPotencia: number }): Resultado<Potencias | null> {
  if (!positivo(tension_V) || !positivo(corriente_A)) return falta('Escribe una tensión y una corriente mayores que cero.');
  if (!positivo(factorPotencia) || factorPotencia > 1) return falta('El factor de potencia va de 0 a 1.');
  const S = ((fases === 3 ? Math.sqrt(3) : 1) * tension_V * corriente_A) / 1000, P = S * factorPotencia, Q = Math.sqrt(Math.max(0, S * S - P * P));
  return {
    valor: { aparente_kVA: S, activa_kW: P, reactiva_kvar: Q },
    pasos: [
      { nombre: 'Potencia aparente', formula: `S = ${fases === 3 ? '√3 × ' : ''}V × I ÷ 1000`, sustitucion: `${fases === 3 ? '√3 × ' : ''}${n(tension_V)} × ${n(corriente_A)} ÷ 1000`, valor: S, unidad: 'kVA' },
      { nombre: 'Potencia activa', formula: 'P = S × FP', sustitucion: `${n(S)} × ${n(factorPotencia)}`, valor: P, unidad: 'kW' },
      { nombre: 'Potencia reactiva', formula: 'Q = √(S² − P²)', sustitucion: `√(${n(S)}² − ${n(P)}²)`, valor: Q, unidad: 'kvar' }
    ],
    advertencias: [], referencias: []
  };
}

/** Corriente de una carga a partir de su potencia activa. */
export function corrienteDeCarga({ fases, tension_V, activa_kW, factorPotencia }: { fases: Fases; tension_V: number; activa_kW: number; factorPotencia: number }): Resultado<{ corriente_A: number; aparente_kVA: number } | null> {
  if (!positivo(tension_V) || !positivo(activa_kW)) return falta('Escribe una tensión y una potencia mayores que cero.');
  if (!positivo(factorPotencia) || factorPotencia > 1) return falta('El factor de potencia va de 0 a 1.');
  const S = activa_kW / factorPotencia, k = fases === 3 ? '√3 × ' : '', I = (1000 * S) / ((fases === 3 ? Math.sqrt(3) : 1) * tension_V);
  return {
    valor: { corriente_A: I, aparente_kVA: S },
    pasos: [
      { nombre: 'Potencia aparente', formula: 'S = P ÷ FP', sustitucion: `${n(activa_kW)} ÷ ${n(factorPotencia)}`, valor: S, unidad: 'kVA' },
      { nombre: 'Corriente', formula: `I = 1000 × S ÷ ${k ? `(${k}V)` : 'V'}`, sustitucion: `1000 × ${n(S)} ÷ ${k ? `(${k}${n(tension_V)})` : n(tension_V)}`, valor: I, unidad: 'A' }
    ],
    advertencias: [], referencias: []
  };
}

/** Condensadores para subir el factor de potencia de una carga en atraso. */
export function corregirFactorPotencia({ activa_kW, actual, deseado }: { activa_kW: number; actual: number; deseado: number }): Resultado<{ condensador_kvar: number; antes_kVA: number; despues_kVA: number } | null> {
  if (!positivo(activa_kW)) return falta('Escribe una potencia activa mayor que cero.');
  if (![actual, deseado].every((x) => positivo(x) && x <= 1)) return falta('El factor de potencia va de 0 a 1.');
  const antes = activa_kW / actual;
  if (deseado <= actual) {
    return { valor: { condensador_kvar: 0, antes_kVA: antes, despues_kVA: antes }, pasos: [], advertencias: ['La carga ya tiene ese factor de potencia o uno mejor: no necesita condensadores.'], referencias: [] };
  }
  const tan = (fp: number) => Math.sqrt(1 - fp * fp) / fp;
  const q1 = activa_kW * tan(actual), q2 = activa_kW * tan(deseado);
  return {
    valor: { condensador_kvar: q1 - q2, antes_kVA: antes, despues_kVA: activa_kW / deseado },
    pasos: [
      { nombre: 'Reactiva actual', formula: 'Q₁ = P × tan(acos FP₁)', sustitucion: `${n(activa_kW)} × tan(acos ${n(actual)})`, valor: q1, unidad: 'kvar' },
      { nombre: 'Reactiva deseada', formula: 'Q₂ = P × tan(acos FP₂)', sustitucion: `${n(activa_kW)} × tan(acos ${n(deseado)})`, valor: q2, unidad: 'kvar' },
      { nombre: 'Condensadores', formula: 'Qc = Q₁ − Q₂', sustitucion: `${n(q1)} − ${n(q2)}`, valor: q1 - q2, unidad: 'kvar' }
    ],
    advertencias: [], referencias: []
  };
}

const TABLA_8: Ref = { norma: tabla.norma, numeral: 'Capítulo 9, Tabla 8', edicion: tabla.edicion };
export const CALIBRES = CONDUCTORES.map((c) => ({ calibre: c.calibre, texto: `${c.calibre} ${c.unidad}` }));

/** Sección en mm² de un calibre AWG o kcmil: la que da la norma, no la fórmula geométrica. */
export function seccionDeCalibre(calibre: string): Resultado<{ seccion_mm2: number; area_kcmil: number } | null> {
  const c = CONDUCTORES.find((x) => x.calibre === calibre);
  if (!c) return falta(`El calibre ${calibre} no está en la tabla de conductores.`);
  return {
    valor: { seccion_mm2: c.seccion_mm2, area_kcmil: c.area_kcmil },
    pasos: [{ nombre: 'Sección del conductor', formula: 'Capítulo 9, Tabla 8', valor: c.seccion_mm2, unidad: 'mm²' }],
    advertencias: [], referencias: [TABLA_8]
  };
}

/** Energía que gasta un equipo en un mes y, si se escribe la tarifa, lo que cuesta. */
export function energiaDelMes({ potencia_W, horasDia, diasMes, tarifa_COPkWh }: { potencia_W: number; horasDia: number; diasMes: number; tarifa_COPkWh?: number }): Resultado<{ energia_kWh: number; costo_COP?: number } | null> {
  if (!positivo(potencia_W) || !positivo(horasDia)) return falta('Escribe una potencia y unas horas al día mayores que cero.');
  if (horasDia > 24 || !positivo(diasMes) || diasMes > 31) return falta('El día tiene 24 horas y el mes, 31 días como mucho.');
  const energia_kWh = (potencia_W * horasDia * diasMes) / 1000, conTarifa = positivo(tarifa_COPkWh ?? 0), costo_COP = conTarifa ? energia_kWh * tarifa_COPkWh! : undefined;
  return {
    valor: { energia_kWh, ...(costo_COP === undefined ? {} : { costo_COP }) },
    pasos: [
      { nombre: 'Energía del mes', formula: 'E = P × horas × días ÷ 1000', sustitucion: `${n(potencia_W)} × ${n(horasDia)} × ${n(diasMes)} ÷ 1000`, valor: energia_kWh, unidad: 'kWh' },
      ...(costo_COP === undefined ? [] : [{ nombre: 'Costo', formula: 'E × tarifa', sustitucion: `${n(energia_kWh)} × ${n(tarifa_COPkWh!)}`, valor: costo_COP, unidad: '$' }])
    ],
    advertencias: ['Supone que el equipo trabaja todo ese tiempo a su potencia de placa. Una nevera o un aire prenden y apagan: gastan menos.'], referencias: []
  };
}
