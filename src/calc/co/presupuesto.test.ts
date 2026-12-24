import { describe, expect, it } from 'vitest';
import { IVA_PCT, totalPresupuesto } from './presupuesto';

describe('total de un presupuesto', () => {
  it('sin porcentajes, el total es el costo directo', () => {
    expect(totalPresupuesto(5_000_000).valor).toMatchObject({ directo: 5_000_000, antesDeIva: 5_000_000, iva: 0, total: 5_000_000 });
    expect(totalPresupuesto(5_000_000).referencias).toEqual([]);
  });
  // Ejemplo de gerencie.com, "IVA en contratos de construcción de bienes inmuebles": costo de $100 millones, AIU del 25 % con utilidad de $12 millones, IVA de $2.280.000.
  it('en construcción el IVA va solo sobre la utilidad', () => {
    const r = totalPresupuesto(100_000_000, { administracion_pct: 10, imprevistos_pct: 3, utilidad_pct: 12, iva: 'utilidad' });
    expect(r.valor.antesDeIva).toBe(125_000_000);
    expect(r.valor.iva).toBe(2_280_000);
    expect(r.valor.total).toBe(127_280_000);
    expect(r.referencias.map((x) => x.numeral)).toEqual(['Artículo 468', 'Artículo 1.3.1.7.9']);
    expect(r.pasos.map((x) => x.nombre)).toEqual(['Costo directo', 'Administración', 'Imprevistos', 'Utilidad', 'IVA', 'Total']);
  });
  // A mano: 2.000.000 + 10 % + 5 % = 2.300.000; el 19 % de eso es 437.000.
  it('en un mantenimiento el IVA va sobre todo', () => {
    const r = totalPresupuesto(2_000_000, { administracion_pct: 10, utilidad_pct: 5, iva: 'total' });
    expect(r.valor.iva).toBeCloseTo(437_000, 6);
    expect(r.valor.total).toBeCloseTo(2_737_000, 6);
    expect(IVA_PCT).toBe(19);
  });
  it('avisa si el porcentaje no sirve o si el IVA queda sin base', () => {
    const r = totalPresupuesto(1_000_000, { administracion_pct: -4, imprevistos_pct: 120, iva: 'utilidad' });
    expect(r.valor.total).toBe(1_000_000);
    expect(r.advertencias).toHaveLength(3);
  });
});
