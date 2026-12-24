import type { Resultado } from '../resultado';

/** Liquidación de los excedentes de un autogenerador a pequeña escala (AGPE) con fuente renovable: Resolución CREG 174 de 2021, artículos 3,
 * 25 y 26, con los cambios de las Resoluciones CREG 101 072 y 101 087 de 2025. Un solo mes de facturación por llamada.
 *
 * Los precios los escribe el usuario, de la tarifa que publica su comercializador: cambian cada mes. */

export interface TarifaCreg {
  /** Componente variable del costo unitario, CUv. */
  cuv_COPkWh: number;
  /** Comercialización, Cv. */
  cv_COPkWh: number;
  /** Transmisión, distribución, pérdidas y restricciones. Solo se necesitan con más de 100 kW. */
  t_COPkWh?: number;
  d_COPkWh?: number;
  pr_COPkWh?: number;
  r_COPkWh?: number;
  /** Lo que pagan por cada kWh que pasa del crédito: precio de bolsa, uno para todo el mes o uno por hora. */
  bolsa_COPkWh: number | ArrayLike<number>;
}

export interface LiquidacionMes {
  importa_kWh: number;
  exporta_kWh: number;
  /** Exc1: lo que se cambia por energía importada. */
  credito_kWh: number;
  /** Exc2: lo que pasa de la importación del mes. */
  venta_kWh: number;
  /** Lo que se cobra por usar el crédito. */
  costoCredito_COP: number;
  venta_COP: number;
  /** VE del artículo 26: positivo es ingreso del usuario y negativo es lo que paga. */
  ve_COP: number;
}

/** Límites del artículo 25, en potencia nominal de los inversores en corriente alterna (artículo 3). */
export const LIMITE_CV_kW = 100;
export const LIMITE_CREDITO_kW = 1000;

export const REFERENCIAS_CREG = [
  { norma: 'CREG 174', numeral: 'Artículos 25 y 26, crédito de energía y valoración', edicion: '2021' },
  { norma: 'CREG 101 072', numeral: 'Artículo 28, cambia el artículo 25', edicion: '2025' },
  { norma: 'CREG 101 087', numeral: 'Artículos 1 y 4, sigue el precio de bolsa', edicion: '2025' }
];

const num = (x: number, d = 0) => x.toLocaleString('es-CO', { maximumFractionDigits: d });
const falta = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias: [] });
const precio = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;

/** Qué le falta a la tarifa para liquidar un sistema de esta potencia; ausente si está completa. */
export function tarifaIncompleta(t: Partial<TarifaCreg>, capacidadAC_kW: number): string | undefined {
  if (!precio(t.cuv_COPkWh) || !(t.cuv_COPkWh > 0)) return 'Falta el costo del kWh (CUv) de la tarifa de tu comercializador.';
  if (!precio(t.cv_COPkWh)) return 'Falta el costo de comercialización (Cv), que está en la misma tarifa.';
  if (t.cv_COPkWh > t.cuv_COPkWh) return 'La comercialización (Cv) es una parte del costo del kWh (CUv): no puede ser mayor.';
  if (capacidadAC_kW > LIMITE_CV_kW && !(precio(t.t_COPkWh) && precio(t.d_COPkWh) && precio(t.pr_COPkWh) && precio(t.r_COPkWh))) return 'Con más de 100 kW hacen falta también T, D, PR y R de la tarifa.';
  if (typeof t.bolsa_COPkWh === 'number' ? !precio(t.bolsa_COPkWh) : !t.bolsa_COPkWh || !Array.from(t.bolsa_COPkWh).every(precio)) return 'Falta el precio de bolsa.';
  return undefined;
}

/** `importa_kWh` y `exporta_kWh`: la energía de cada hora del mes, en orden, medida en la frontera con la red. */
export function liquidarMes(importa_kWh: ArrayLike<number>, exporta_kWh: ArrayLike<number>, capacidadAC_kW: number, t: TarifaCreg): Resultado<LiquidacionMes | null> {
  if (!(capacidadAC_kW > 0)) return falta('Falta la potencia de los inversores.');
  if (capacidadAC_kW > LIMITE_CREDITO_kW) return falta('Con más de 1.000 kW no aplica el crédito de energía del artículo 25: es autogeneración a gran escala.');
  const malo = tarifaIncompleta(t, capacidadAC_kW);
  if (malo) return falta(malo);
  if (importa_kWh.length !== exporta_kWh.length) return falta('Las horas de importación y de exportación no coinciden.');
  const bolsa = t.bolsa_COPkWh, bolsaEn = typeof bolsa === 'number' ? () => bolsa : (h: number) => bolsa[h];
  if (typeof bolsa !== 'number' && bolsa.length !== importa_kWh.length) return falta('Hace falta un precio de bolsa por cada hora del mes.');

  let importa = 0, exporta = 0;
  for (let h = 0; h < importa_kWh.length; h++) importa += importa_kWh[h];
  // Artículo 26: lo entregado se acumula hora por hora desde el comienzo del mes. Hasta igualar la importación es crédito (Exc1);
  // de ahí en adelante, y la parte que sobra en esa misma hora, se vende al precio de cada hora (Exc2).
  let venta_COP = 0;
  for (let h = 0; h < exporta_kWh.length; h++) {
    const antes = exporta;
    exporta += exporta_kWh[h];
    venta_COP += (Math.max(0, exporta - importa) - Math.max(0, antes - importa)) * bolsaEn(h);
  }
  const credito = Math.min(exporta, importa), venta = exporta - credito, grande = capacidadAC_kW > LIMITE_CV_kW;
  const porCredito_COPkWh = t.cv_COPkWh + (grande ? t.t_COPkWh! + t.d_COPkWh! + t.pr_COPkWh! + t.r_COPkWh! : 0);
  const costoCredito_COP = credito * porCredito_COPkWh, ve_COP = (credito - importa) * t.cuv_COPkWh - costoCredito_COP + venta_COP;
  return {
    valor: { importa_kWh: importa, exporta_kWh: exporta, credito_kWh: credito, venta_kWh: venta, costoCredito_COP, venta_COP, ve_COP },
    pasos: [
      { nombre: 'Crédito de energía, Exc1', formula: 'mínimo(entregado, importado)', sustitucion: `mínimo(${num(exporta, 1)}, ${num(importa, 1)})`, valor: credito, unidad: 'kWh' },
      { nombre: 'Lo que pasa del crédito, Exc2', formula: 'entregado − Exc1', sustitucion: `${num(exporta, 1)} − ${num(credito, 1)}`, valor: venta, unidad: 'kWh' },
      { nombre: 'Costo por usar el crédito', formula: grande ? 'Exc1 · (Cv + T + D + PR + R)' : 'Exc1 · Cv', sustitucion: `${num(credito, 1)} · ${num(porCredito_COPkWh, 2)}`, valor: costoCredito_COP, unidad: 'COP' },
      { nombre: 'Venta de lo que pasa del crédito', formula: 'Σ Exc2 · precio de bolsa de la hora', valor: venta_COP, unidad: 'COP' },
      { nombre: 'Valoración, VE', formula: '(Exc1 − importado) · CUv − costo del crédito + venta', sustitucion: `(${num(credito, 1)} − ${num(importa, 1)}) · ${num(t.cuv_COPkWh, 2)} − ${num(costoCredito_COP)} + ${num(venta_COP)}`, valor: ve_COP, unidad: 'COP' }
    ],
    advertencias: [],
    referencias: REFERENCIAS_CREG
  };
}

export interface LiquidacionAnio {
  meses: LiquidacionMes[];
  /** Lo que costaría la energía sin paneles, y lo que cuesta con ellos (negativo: el comercializador paga). */
  sinSolar_COP: number;
  conSolar_COP: number;
  ahorro_COP: number;
  credito_kWh: number;
  venta_kWh: number;
}

export interface FlujoRed {
  importa_W: Float64Array;
  exporta_W: Float64Array;
  /** Primer dato, en UTC, y separación entre datos. */
  inicio_ms: number;
  paso_ms: number;
  zona_h: number;
  consumo_kWh: number;
}

/** Los doce meses de un año típico con la misma tarifa. */
export function liquidarAnio(f: FlujoRed, capacidadAC_kW: number, t: TarifaCreg & { bolsa_COPkWh: number }): Resultado<LiquidacionAnio | null> {
  const entra: number[][] = Array.from({ length: 12 }, () => []), sale: number[][] = Array.from({ length: 12 }, () => []), kWh = f.paso_ms / 3600000 / 1000;
  for (let i = 0; i < f.importa_W.length; i++) {
    const mes = new Date(f.inicio_ms + i * f.paso_ms + f.zona_h * 3600000).getUTCMonth();
    entra[mes].push(f.importa_W[i] * kWh);
    sale[mes].push(f.exporta_W[i] * kWh);
  }
  const meses: LiquidacionMes[] = [];
  for (let m = 0; m < 12; m++) {
    const r = liquidarMes(entra[m], sale[m], capacidadAC_kW, t);
    if (!r.valor) return falta(r.advertencias[0]);
    meses.push(r.valor);
  }
  const suma = (k: keyof LiquidacionMes) => meses.reduce((a, m) => a + m[k], 0);
  const sinSolar_COP = f.consumo_kWh * t.cuv_COPkWh, conSolar_COP = -suma('ve_COP'), ahorro_COP = sinSolar_COP - conSolar_COP, importa = suma('importa_kWh'), credito_kWh = suma('credito_kWh');
  return {
    valor: { meses, sinSolar_COP, conSolar_COP, ahorro_COP, credito_kWh, venta_kWh: suma('venta_kWh') },
    pasos: [
      { nombre: 'Energía sin paneles', formula: 'Consumo · CUv', sustitucion: `${num(f.consumo_kWh)} · ${num(t.cuv_COPkWh, 2)}`, valor: sinSolar_COP, unidad: 'COP' },
      { nombre: 'Crédito de energía, Exc1', formula: 'Σ de los 12 meses: mínimo(entregado, importado)', valor: credito_kWh, unidad: 'kWh' },
      { nombre: 'Lo que pasa del crédito, Exc2', formula: 'Σ de los 12 meses: entregado − Exc1', valor: suma('venta_kWh'), unidad: 'kWh' },
      { nombre: 'Energía que se paga', formula: '(importado − Exc1) · CUv', sustitucion: `(${num(importa)} − ${num(credito_kWh)}) · ${num(t.cuv_COPkWh, 2)}`, valor: (importa - credito_kWh) * t.cuv_COPkWh, unidad: 'COP' },
      { nombre: 'Costo por usar el crédito', formula: capacidadAC_kW > LIMITE_CV_kW ? 'Exc1 · (Cv + T + D + PR + R)' : 'Exc1 · Cv', valor: suma('costoCredito_COP'), unidad: 'COP' },
      { nombre: 'Venta de lo que pasa del crédito', formula: 'Exc2 · precio de bolsa', valor: suma('venta_COP'), unidad: 'COP' },
      { nombre: 'Energía con paneles', formula: 'Se paga + costo del crédito − venta', valor: conSolar_COP, unidad: 'COP' }
    ],
    advertencias: [],
    referencias: REFERENCIAS_CREG
  };
}
