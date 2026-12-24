import type { Aiu, TotalPresupuesto } from '../calc/co/presupuesto';
import { IVA_PCT } from '../calc/co/presupuesto';
import { enLetras } from '../idioma/enLetras';
import { avisoVigencia } from '../calc/co/preciosReferencia';
import { textoReferencia, type PricedBom, type PricedItem, type PriceList } from '../model/priceList';
import type { Project } from '../types';
import { fmtDate } from '../util/format';

/** Lo que comparten la página del presupuesto, el Excel y el PDF. */

/** Las unidades guardadas ('no', 'set') como se leen en español. */
export const unidadTexto = (u: string): string => ({ no: 'un.', set: 'juego', lot: 'lote', LS: 'gl', PS: 'gl' })[u] ?? u;
export const pesos = (n: number): string => `$ ${Math.round(n).toLocaleString('es-CO')}`;

export const NOMBRE_IVA = { no: 'Sin IVA', utilidad: `${IVA_PCT} % de la utilidad`, total: `${IVA_PCT} % de todo` } as const;

/** 'IVA, 19 % de la utilidad', o solo 'IVA' si no se cobra. */
export const nombreIva = (a: Aiu): string => (a.iva && a.iva !== 'no' ? `IVA, ${NOMBRE_IVA[a.iva]}` : 'IVA');

/** Del costo directo al total, con el porcentaje de cada renglón. */
export const filasTotal = (t: TotalPresupuesto, a: Aiu): { nombre: string; pct?: number; valor: number; fuerte?: boolean }[] => [
  { nombre: 'Costo directo', valor: t.directo, fuerte: true },
  { nombre: 'Administración', pct: a.administracion_pct ?? 0, valor: t.administracion },
  { nombre: 'Imprevistos', pct: a.imprevistos_pct ?? 0, valor: t.imprevistos },
  { nombre: 'Utilidad', pct: a.utilidad_pct ?? 0, valor: t.utilidad },
  { nombre: nombreIva(a), valor: t.iva },
  { nombre: 'Total', valor: t.total, fuerte: true }
];

/** Por qué un ítem no suma, o null si suma. */
export const sinCobro = (it: PricedItem): string | null => (it.source !== 'excluded' ? null : it.includedIn ? 'Va en otro ítem' : it.action === 'retain' ? 'Ya existe' : 'Lo pone otro');

export const NO_INCLUYE = 'No incluye suiches, cajas de paso, curvas ni uniones, regatas y resanes, el diseño firmado, el dictamen de inspección ni los trámites con el operador de red. Agrégalos como ítems si van en la oferta.';

export function notasPresupuesto(p: Project, bom: PricedBom, list?: PriceList): string[] {
  const deReferencia = textoReferencia(bom), vencidos = deReferencia ? avisoVigencia(new Date()) : undefined;
  return [
    ...(bom.missing ? [`${bom.missing === 1 ? 'Falta el precio de 1 ítem' : `Faltan los precios de ${bom.missing} ítems`}. El total está incompleto.`] : []),
    ...(deReferencia ? [deReferencia] : []), ...(vencidos ? [vencidos] : []),
    'Las cantidades salen del diseño: metros de cada conductor, tubería por el largo de cada circuito y salidas del cuadro de cargas. Se miden otra vez en la obra.',
    NO_INCLUYE,
    ...(list?.name ? [`Lista de precios: ${list.name}${list.date ? `, con fecha ${fmtDate(list.date)}` : ''}.`] : []),
    ...(p.boq?.scopeNotes ? [p.boq.scopeNotes] : [])
  ];
}

/** El total en letras, para la oferta: 'doce millones de pesos'. */
export const pesosEnLetras = (n: number): string => { const x = Math.round(n); return `${enLetras(x)} ${x >= 1e6 && x % 1e6 === 0 ? 'de pesos' : x === 1 ? 'peso' : 'pesos'}`; };

/** Lee un precio en pesos: 12500, 12.500, 1.250.000 o 12.500,50. En pesos, un punto seguido de tres cifras separa miles. */
export function leerPesos(texto: string): number {
  const t = texto.replace(/[$\s]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return /^\d+([.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : NaN;
}
