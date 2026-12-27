import { lumenMethod, type LuxResult } from '../lighting';
import { numeroEs } from '../numeroEs';
import type { Resultado } from '../resultado';
import { alumbrado, lugar, planoTrabajo_m, type Alumbrado } from './iluminacion';

/** Un recinto rectangular de afán: cuántas luminarias pide el RETILAP por el método de los lúmenes, o qué dan las que ya hay. */

export interface PedidoRecinto {
  lugar: string;
  uso?: string;
  largo_m: number;
  ancho_m: number;
  /** De la luminaria al piso. */
  altura_m: number;
  flujo_lm: number;
  /** De una luminaria con sus equipos auxiliares. */
  potencia_W: number;
  mantenimiento: number;
  /** Clave de REFLECTANCES, techo, pared y piso. */
  reflectancias: string;
  /** El de la hoja del fabricante; sin él se estima. */
  utilizacion?: number;
  /** Las que hay o las que se quieren revisar; sin ellas, las que hacen falta. */
  luminarias?: number;
  propia_lux?: number;
}

export interface Recinto extends Alumbrado { luminarias: number; filas: number; columnas: number; separacionLargo_m: number; separacionAncho_m: number; utilizacion: number; utilizacionEstimada: boolean; plano_m: number }

/** La separación máxima frente a la altura sobre el plano de trabajo, cuando no se conoce la de la luminaria. */
const SEPARACION_MAXIMA = 1.5;

export function recinto(p: PedidoRecinto): Resultado<Recinto | null> {
  const x = lugar(p.lugar), no = (aviso: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [aviso], referencias: [] });
  if (!x) return no('Escoge el lugar.');
  const datos: [number, string][] = [[p.largo_m, 'el largo'], [p.ancho_m, 'el ancho'], [p.altura_m, 'la altura de la luminaria'], [p.flujo_lm, 'los lúmenes de una luminaria'], [p.potencia_W, 'los vatios de una luminaria'], [p.mantenimiento, 'el factor de mantenimiento']];
  const falta = datos.find(([v]) => !Number.isFinite(v) || v <= 0);
  if (falta) return no(`Escribe ${falta[1]}, mayor que cero.`);
  const plano_m = planoTrabajo_m(x), pedida_lux = x.minima_lux ?? p.propia_lux;
  if (p.altura_m <= plano_m) return no(`La luminaria debe quedar por encima del plano de trabajo, que está a ${numeroEs(plano_m, 2)} m.`);
  const puestas = p.luminarias !== undefined && Number.isFinite(p.luminarias) ? Math.floor(p.luminarias) : undefined;
  if (puestas !== undefined && puestas < 1) return no('Escribe cuántas luminarias hay, o deja el campo vacío para calcularlas.');
  if (puestas === undefined && !(pedida_lux && pedida_lux > 0)) return no('El RETILAP no fija los lux de este lugar. Escribe los de tu diseño para calcular las luminarias.');

  const m: LuxResult = lumenMethod({ lengthM: p.largo_m, widthM: p.ancho_m, ceilingM: p.altura_m, workPlaneM: plano_m, suspensionM: 0, targetLux: pedida_lux && pedida_lux > 0 ? pedida_lux : 1, lumens: p.flujo_lm, watts: p.potencia_W, mf: p.mantenimiento, reflectance: p.reflectancias, uf: p.utilizacion });
  const n = puestas ?? m.count, r = alumbrado({ lugar: p.lugar, uso: p.uso, area_m2: m.areaM2, flujo_lm: n * p.flujo_lm, potencia_W: n * p.potencia_W, utilizacion: m.uf, mantenimiento: p.mantenimiento, propia_lux: p.propia_lux });
  if (!r.valor) return { ...r, valor: null };
  const advertencias = [...r.advertencias];
  if (puestas === undefined && m.shr > SEPARACION_MAXIMA) advertencias.push(`Quedan a ${numeroEs(m.shr, 2)} veces la altura sobre el plano de trabajo. Por encima de ${numeroEs(SEPARACION_MAXIMA, 1)} la luz puede quedar dispareja: usa más luminarias de menos lúmenes o mira la hoja del fabricante.`);
  if (m.ufEstimated) advertencias.push('El factor de utilización es un estimado para una luminaria LED directa. Escribe el del fabricante para el diseño.');
  return {
    valor: { ...r.valor, luminarias: n, filas: m.rows, columnas: m.cols, separacionLargo_m: m.spacingLM, separacionAncho_m: m.spacingWM, utilizacion: m.uf, utilizacionEstimada: m.ufEstimated, plano_m },
    pasos: [
      { nombre: 'Índice del local', formula: 'K = L × A ÷ (h × (L + A))', sustitucion: `${numeroEs(p.largo_m, 2)} × ${numeroEs(p.ancho_m, 2)} ÷ (${numeroEs(m.hmM, 2)} × ${numeroEs(p.largo_m + p.ancho_m, 2)})`, valor: m.k, unidad: '' },
      ...(puestas === undefined ? [{ nombre: 'Luminarias, antes de cuadrar las filas', formula: 'N = E × S ÷ (Φ × FU × FM)', sustitucion: `${numeroEs(pedida_lux!, 0)} × ${numeroEs(m.areaM2, 2)} ÷ (${numeroEs(p.flujo_lm, 0)} × ${numeroEs(m.uf, 2)} × ${numeroEs(p.mantenimiento, 2)})`, valor: m.required, unidad: '' }] : []),
      ...r.pasos
    ],
    advertencias, referencias: [...r.referencias, ...(x.ref === 'vivienda' ? [] : [{ ...r.referencias[0], numeral: '3.2.3' }])]
  };
}
