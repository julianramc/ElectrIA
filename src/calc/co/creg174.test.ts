import { describe, expect, it } from 'vitest';
import { liquidarAnio, liquidarMes, tarifaIncompleta, type TarifaCreg } from './creg174';

// Casos resueltos a mano con las fórmulas de los artículos 25 y 26 de la Resolución CREG 174 de 2021. Los precios son inventados, para que la cuenta sea fácil.
const TARIFA: TarifaCreg = { cuv_COPkWh: 900, cv_COPkWh: 100, bolsa_COPkWh: 300 };
const GRANDE: TarifaCreg = { ...TARIFA, t_COPkWh: 50, d_COPkWh: 200, pr_COPkWh: 70, r_COPkWh: 30 };

describe('un mes', () => {
  it('entrega menos de lo que importa: todo es crédito', () => {
    // Importa 200 y entrega 120. VE = (120 − 200) · 900 − 120 · 100 = −72.000 − 12.000 = −84.000
    expect(liquidarMes([100, 100, 0], [0, 50, 70], 5, TARIFA).valor).toEqual({ importa_kWh: 200, exporta_kWh: 120, credito_kWh: 120, venta_kWh: 0, costoCredito_COP: 12000, venta_COP: 0, ve_COP: -84000 });
  });
  it('entrega más: desde la hora hx se vende a la bolsa de cada hora', () => {
    // Importa 100 y entrega 60 cada hora. En la segunda hora acumula 120: sobran 20, a 300. La tercera va completa, 60 a 400.
    // Venta = 20 · 300 + 60 · 400 = 30.000. VE = 0 − 100 · 100 + 30.000 = 20.000, a favor del usuario.
    const v = liquidarMes([100, 0, 0], [60, 60, 60], 5, { ...TARIFA, bolsa_COPkWh: [200, 300, 400] }).valor!;
    expect([v.credito_kWh, v.venta_kWh, v.venta_COP, v.ve_COP]).toEqual([100, 80, 30000, 20000]);
  });
  it('con más de 100 kW el crédito paga también T, D, PR y R', () => {
    // Importa 1000 y entrega 600. Costo = 600 · (100 + 50 + 200 + 70 + 30) = 270.000. VE = −400 · 900 − 270.000 = −630.000
    const v = liquidarMes([1000], [600], 100.1, GRANDE).valor!;
    expect([v.costoCredito_COP, v.ve_COP]).toEqual([270000, -630000]);
    // Con 100 kW justos sigue en el primer grupo: "menor o igual a 100 kW". 600 · 100 = 60.000
    expect(liquidarMes([1000], [600], 100, GRANDE).valor!.costoCredito_COP).toBe(60000);
  });
  it('el que no entrega nada paga su consumo a CUv', () => {
    expect(liquidarMes([10, 20], [0, 0], 5, TARIFA).valor!.ve_COP).toBe(-27000);
  });
  it('lo entregado antes o después de importar cuenta igual: se compara al cierre del mes', () => {
    const a = liquidarMes([0, 0, 100], [40, 40, 0], 5, TARIFA).valor!, b = liquidarMes([100, 0, 0], [0, 40, 40], 5, TARIFA).valor!;
    expect(a).toEqual(b);
  });
});

describe('lo que no se puede liquidar', () => {
  it('más de 1.000 kW no tiene crédito de energía', () => {
    expect(liquidarMes([1], [1], 1000, GRANDE).valor).not.toBeNull();
    expect(liquidarMes([1], [1], 1000.1, GRANDE).advertencias[0]).toContain('gran escala');
  });
  it('dice qué precio falta', () => {
    expect(tarifaIncompleta({}, 5)).toContain('CUv');
    expect(tarifaIncompleta({ cuv_COPkWh: 900 }, 5)).toContain('Cv');
    expect(tarifaIncompleta({ cuv_COPkWh: 900, cv_COPkWh: 1000 }, 5)).toContain('no puede ser mayor');
    expect(tarifaIncompleta({ cuv_COPkWh: 900, cv_COPkWh: 100 }, 5)).toContain('bolsa');
    expect(tarifaIncompleta(TARIFA, 5)).toBeUndefined();
    expect(tarifaIncompleta(TARIFA, 150)).toContain('T, D, PR y R');
    expect(tarifaIncompleta(GRANDE, 150)).toBeUndefined();
    expect(liquidarMes([1, 2], [1], 5, TARIFA).valor).toBeNull();
    expect(liquidarMes([1, 2], [1, 2], 5, { ...TARIFA, bolsa_COPkWh: [1] }).valor).toBeNull();
  });
});

describe('un año', () => {
  /** Cada hora importa 1 kWh de noche y entrega `w` de día. Hora legal de Colombia; el primer dato es 1 de enero, 00:30. */
  const flujo = (w: number) => {
    const n = 8760, importa_W = new Float64Array(n), exporta_W = new Float64Array(n);
    for (let i = 0; i < n; i++) { if (i % 24 < 12) importa_W[i] = 1000; else exporta_W[i] = w; }
    return { importa_W, exporta_W, inicio_ms: Date.UTC(2025, 0, 1, 5, 30), paso_ms: 3600000, zona_h: -5, consumo_kWh: 6000 };
  };
  it('reparte las horas por mes y suma los doce', () => {
    // 365 · 12 = 4.380 kWh importados y otros tantos entregados: todo es crédito. Con solar paga 4.380 · 100 = 438.000.
    const v = liquidarAnio(flujo(1000), 5, { ...TARIFA, bolsa_COPkWh: 300 }).valor!;
    expect(v.meses.map((m) => m.importa_kWh)).toEqual([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map((d) => d * 12));
    expect([v.credito_kWh, v.venta_kWh]).toEqual([4380, 0]);
    expect(v.conSolar_COP).toBeCloseTo(438000, 6);
    expect(v.sinSolar_COP).toBe(5400000); // 6.000 · 900
    expect(v.ahorro_COP).toBeCloseTo(4962000, 6);
  });
  it('el doble de entrega vende la mitad a la bolsa', () => {
    // Entrega 8.760: 4.380 de crédito y 4.380 a 300 = 1.314.000. Con solar: 438.000 − 1.314.000 = −876.000, a favor.
    const v = liquidarAnio(flujo(2000), 5, { ...TARIFA, bolsa_COPkWh: 300 }).valor!;
    expect(v.venta_kWh).toBeCloseTo(4380, 6);
    expect(v.conSolar_COP).toBeCloseTo(-876000, 4);
  });
});
