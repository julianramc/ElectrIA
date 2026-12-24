import type { Paso, Ref, Resultado } from '../resultado';
import T from '../../norms/tables/iva-co.json';

/** Del costo directo al total: administración, imprevistos, utilidad (AIU) e IVA. */

/** Sobre qué va el IVA. En la construcción de un inmueble, sobre la utilidad; en un mantenimiento o un suministro, sobre todo. */
export type BaseIva = 'no' | 'utilidad' | 'total';
export interface Aiu { administracion_pct?: number; imprevistos_pct?: number; utilidad_pct?: number; iva?: BaseIva }

export interface TotalPresupuesto { directo: number; administracion: number; imprevistos: number; utilidad: number; antesDeIva: number; iva: number; total: number }

export const IVA_PCT = T.tarifaGeneral_pct;
const ref = (x: { norma: string; numeral: string; edicion: string }): Ref => ({ norma: x.norma, numeral: x.numeral, edicion: x.edicion });
const valido = (n: number | undefined) => (n !== undefined && Number.isFinite(n) && n >= 0 && n <= 100 ? n : 0);
const pct = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 }), pesos = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 0 });

export function totalPresupuesto(directo: number, a: Aiu = {}): Resultado<TotalPresupuesto> {
  const advertencias: string[] = [], pasos: Paso[] = [{ nombre: 'Costo directo', formula: 'suma de cantidad × (suministro + instalación)', valor: directo, unidad: '$' }];
  const parte = (nombre: string, p: number | undefined) => {
    if (p !== undefined && valido(p) !== p) advertencias.push(`${nombre}: el porcentaje va de 0 a 100. No se tuvo en cuenta.`);
    const valor = (directo * valido(p)) / 100;
    if (valor > 0) pasos.push({ nombre, formula: `${pct(valido(p))} % del costo directo`, sustitucion: `${pesos(directo)} · ${pct(valido(p))} / 100`, valor, unidad: '$' });
    return valor;
  };
  const administracion = parte('Administración', a.administracion_pct), imprevistos = parte('Imprevistos', a.imprevistos_pct), utilidad = parte('Utilidad', a.utilidad_pct);
  const antesDeIva = directo + administracion + imprevistos + utilidad, base = a.iva === 'total' ? antesDeIva : a.iva === 'utilidad' ? utilidad : 0, iva = (base * IVA_PCT) / 100, total = antesDeIva + iva;
  if (a.iva === 'utilidad' && !(utilidad > 0)) advertencias.push('El IVA va sobre la utilidad, y la utilidad está en cero.');
  if (iva > 0) pasos.push({ nombre: 'IVA', formula: `${pct(IVA_PCT)} % ${a.iva === 'total' ? 'de todo' : 'de la utilidad'}`, sustitucion: `${pesos(base)} · ${pct(IVA_PCT)} / 100`, valor: iva, unidad: '$' });
  if (total !== directo) pasos.push({ nombre: 'Total', formula: 'costo directo + AIU + IVA', valor: total, unidad: '$' });
  return {
    valor: { directo, administracion, imprevistos, utilidad, antesDeIva, iva, total }, pasos, advertencias,
    referencias: a.iva === 'utilidad' || a.iva === 'total' ? [ref(T.tarifa), ...(a.iva === 'utilidad' ? [ref(T.construccion)] : [])] : []
  };
}
