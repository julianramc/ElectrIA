// Las cantidades son las de la vivienda de ejemplo; los precios, inventados para la prueba.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildBom } from '../calc/bom';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { newPriceList, priceBom, type PriceList } from '../model/priceList';
import type { Project } from '../types';
import { leerPesos, pesos, pesosEnLetras } from './presupuesto';
import { presupuestoExcel } from './presupuestoExcel';
import { presupuestoHtml } from './presupuestoHtml';

let p: Project, lista: PriceList;
const aiu = { administracion_pct: 10, imprevistos_pct: 5, utilidad_pct: 8, iva: 'utilidad' as const };
beforeAll(() => { p = viviendaEjemplo(); lista = { ...newPriceList('Prueba'), rates: Object.fromEntries(buildBom(p).map((x) => [x.key, { rate: 1000, labour: 500 }])) }; });
afterAll(() => setPerfil(undefined));

describe('presupuesto', () => {
  it('lee los precios como se escriben en Colombia', () => {
    expect([leerPesos('12500'), leerPesos('12.500'), leerPesos('$ 1.250.000'), leerPesos('12.500,50'), leerPesos('850,5')]).toEqual([12500, 12500, 1250000, 12500.5, 850.5]);
    expect(leerPesos('1,250,000')).toBeNaN();
    expect(leerPesos('doce')).toBeNaN();
    expect(pesos(1234567.4)).toBe('$ 1.234.567');
    expect([pesosEnLetras(2_000_000), pesosEnLetras(1500)]).toEqual(['dos millones de pesos', 'mil quinientos pesos']);
  });
  it('el total del proyecto lleva AIU e IVA', () => {
    const cantidades = buildBom(p).reduce((s, x) => s + x.qty, 0), directo = cantidades * 1500, b = priceBom(buildBom(p), lista, { aiu });
    expect(b.subtotal).toBeCloseTo(directo, 6);
    expect(b.total).toBeCloseTo(directo * 1.23, 4);
    expect(b.grandTotal).toBeCloseTo(directo * 1.23 + directo * 0.08 * 0.19, 4);
  });
  it('conserva el margen y el IVA de un presupuesto de antes del AIU', () => {
    const b = priceBom(buildBom(p), { ...lista, markupPct: 20 }, { vatPct: 19 });
    expect(b.grandTotal).toBeCloseTo(b.subtotal * 1.2 * 1.19, 4);
  });
  it('el Excel lleva fórmulas de principio a fin, y su total es el de la app', () => {
    const b = priceBom(buildBom(p), lista, { aiu }), ws = presupuestoExcel(p, b, aiu, lista).getWorksheet('Presupuesto')!;
    // Calcula las fórmulas sin mirar el resultado guardado.
    const valor = (ref: string): number => {
      const v = ws.getCell(ref).value;
      if (v === null || typeof v === 'string') return 0;
      if (typeof v === 'number') return v;
      const f = (v as { formula: string }).formula, suma = /^SUM\(H(\d+):H(\d+)\)(.*)$/.exec(f);
      const js = suma ? `${Array.from({ length: Number(suma[2]) - Number(suma[1]) + 1 }, (_, i) => `H${Number(suma[1]) + i}`).join('+')}` : f;
      const partes = suma ? `(${js})${suma[3]}` : js;
      return Function(`return ${partes.replace(/[A-H]\d+/g, (c) => `(${valor(c)})`)}`)() as number;
    };
    const filas = Array.from({ length: ws.rowCount }, (_, i) => i + 1), total = filas.find((i) => ws.getCell(i, 2).value === 'Total')!;
    expect(valor(`H${total}`)).toBeCloseTo(b.grandTotal, 3);
    expect((ws.getCell(total, 8).value as { result: number }).result).toBeCloseTo(b.grandTotal, 6);
    expect(filas.some((i) => ws.getCell(i, 2).value === 'IVA, 19 % de la utilidad')).toBe(true);
  });
  it('lo que pone otro no se cobra, y lo que no tiene precio se dice', () => {
    const items = buildBom(p), caja = items.find((x) => x.key.startsWith('co-caja'))!, b = priceBom(items, undefined, { overrides: { [caja.key]: { supplyBy: 'others', installBy: 'others' } } });
    const html = presupuestoHtml(p, b, {});
    expect(html).toContain('Lo pone otro');
    expect(html).toContain(`Faltan los precios de ${items.length - 1} ítems. El total está incompleto.`);
    expect(html).not.toMatch(/Subtotal|Supply|BILL|undefined|NaN/);
  });
});
