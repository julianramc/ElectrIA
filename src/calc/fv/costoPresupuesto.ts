import { aiuDe, priceBom } from '../../model/priceList';
import type { Project } from '../../types';
import { buildBom } from '../bom';
import { totalPresupuesto } from '../co/presupuesto';

/** Lo que cuesta el sistema solar en el presupuesto del proyecto, con su AIU. `iva_COP` solo si el presupuesto le cobra IVA a todo:
 * de otra forma sus precios pueden traerlo adentro. null si ninguna línea solar tiene precio. */
export function costoSolarDelPresupuesto(p: Project): { inversion_COP: number; iva_COP?: number; faltan: number } | null {
  const lineas = priceBom(buildBom(p), p.priceList, p.boq).items.filter((x) => x.key.startsWith('pv-') && x.source !== 'excluded'), directo = lineas.reduce((s, x) => s + x.amount, 0);
  if (!(directo > 0)) return null;
  const aiu = aiuDe(p.boq, p.priceList), t = totalPresupuesto(directo, aiu).valor;
  return { inversion_COP: Math.round(t.antesDeIva), ...(aiu.iva === 'total' ? { iva_COP: Math.round(t.iva) } : {}), faltan: lineas.filter((x) => x.missingRate).length };
}
