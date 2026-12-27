import { describe, expect, it } from 'vitest';
import tabla from '../../norms/tables/epm-ra8-009.json';
import { demandaDiversificada, demandaViviendas_kVA } from './demandaDiversificada';
import { EPM } from '../../norms/operadores';

// Ejemplos resueltos de RA8-009, edición de 2017, páginas 12 a 14. El texto multiplica el kVA por usuario redondeado a dos
// decimales; aquí se usa el total de la tabla, y por eso la diferencia llega a 0,05 kVA por torre.
describe('EPM RA8-009', () => {
  // Ejemplo 3: 56 apartamentos de estrato 4 (0,73 cada uno), 6 locales de 8 kVA con 0,68 y 30 kVA comunes = 103,52 kVA.
  it('ejemplo 3: torre con locales, 103,5 kVA', () => {
    const r = demandaDiversificada({ curva: 'e234', viviendas: 56, locales: 6, locales_kVA: 48, comunes_kVA: 30 }, EPM);
    expect(r.valor!.demanda_VA / 1000).toBeCloseTo(40.91 + 32.64 + 30, 6);
    expect(Math.abs(r.valor!.demanda_VA / 1000 - 103.52)).toBeLessThan(0.05);
    expect(r.valor!.grupos.map((g) => g.factor)).toEqual([expect.closeTo(40.91 / (56 * 6.8), 9), 0.68, 1]);
  });

  // Ejemplo 1: locales 100 + 2 × 45 + 6 × 12 = 262 y zona común 21, todo por 0,68 = 192,44 kVA; oficinas 5 × 7 + 4 × 6 + 6 × 9 = 113 y zona común 28 = 95,88 kVA.
  it('ejemplo 1: solo comercio, la zona común entra con los locales', () => {
    expect(demandaDiversificada({ curva: 'e12', viviendas: 0, locales: 9, locales_kVA: 262, comunes_kVA: 21 }, EPM).valor!.demanda_VA / 1000).toBeCloseTo(192.44, 6);
    expect(demandaDiversificada({ curva: 'e12', viviendas: 0, locales: 15, locales_kVA: 113, comunes_kVA: 28 }, EPM).valor!.demanda_VA / 1000).toBeCloseTo(95.88, 6);
  });

  // Ejemplo 2: 100 apartamentos de estrato 4, 0,69 kVA por usuario.
  it('ejemplo 2: 100 apartamentos de estrato 4, 0,69 kVA cada uno', () => expect(demandaViviendas_kVA('e234', 100, EPM)! / 100).toBeCloseTo(0.69, 2));

  it('con viviendas y menos de cinco locales, el factor comercial es 1', () => {
    expect(demandaDiversificada({ curva: 'e56', viviendas: 10, locales: 4, locales_kVA: 20 }, EPM).valor!.demanda_VA).toBeCloseTo(34500, 6);
    expect(demandaDiversificada({ curva: 'e56', viviendas: 10, locales: 5, locales_kVA: 20 }, EPM).valor!.demanda_VA).toBeCloseTo(14500 + 13600, 6);
  });

  // Nota de la Tabla 3 (2017): con más usuarios se usa el último kVA por usuario.
  it('más de 100 viviendas: sigue con el kVA por usuario de la última fila', () => {
    expect(demandaViviendas_kVA('e234', 200, EPM)).toBeCloseTo(2 * 68.76, 6);
    expect(demandaViviendas_kVA('e234', 101, EPM)!).toBeGreaterThan(demandaViviendas_kVA('e234', 100, EPM)!);
  });

  it('una sola vivienda: avisa que va con la NTC 2050', () => {
    const r = demandaDiversificada({ curva: 'e12', viviendas: 1 }, EPM);
    expect(r.valor!.demanda_VA).toBe(3198);
    expect(r.advertencias[0]).toContain('NTC 2050');
  });

  it('sin viviendas ni locales, o con datos malos, no da resultado', () => {
    for (const p of [{ curva: 'e12', viviendas: 0 }, { curva: 'x', viviendas: 5 }, { curva: 'e12', viviendas: 2.5 }, { curva: 'e12', viviendas: 5, comunes_kVA: NaN }]) expect(demandaDiversificada(p, EPM).valor).toBeNull();
  });

  // Las curvas salen de Y = B0 + B1/X: el total sube y el kVA por usuario baja en cada fila. Una cifra mal copiada lo rompe.
  // La tolerancia es por las filas 98 a 100 de los estratos 3 y 4, que en la norma suben 0,69 en vez de 0,63.
  it('cada curva tiene 100 filas que suben en total y bajan por usuario', () => {
    for (const c of tabla.curvas) {
      expect(c.total_kVA).toHaveLength(100);
      c.total_kVA.slice(1).forEach((x, i) => {
        expect(x).toBeGreaterThan(c.total_kVA[i]);
        expect(x / (i + 2)).toBeLessThan(c.total_kVA[i] / (i + 1) + 0.0001);
        expect(x - c.total_kVA[i]).toBeLessThan(0.95);
      });
    }
  });
});
