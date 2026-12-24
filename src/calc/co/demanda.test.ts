import { describe, expect, it } from 'vitest';
import tabla from '../../norms/tables/ntc-2050-220.json';
import { demandaEstufas, demandaGeneral, demandaOpcional, porTramos, type CargaDemanda } from './demanda';

const VIVIENDA = tabla.factoresAlumbrado.tramos.vivienda;

// Casos resueltos en la NTC 2050, segunda actualización, anexo D. Todos a 120/240 V trifilar: I = S ÷ 240.
describe('demanda general, ejemplos del anexo D', () => {
  // D1(a), página 1073: 140 m², estufa de 12 kW y secadora de 5,5 kW. 4.620 + 3.000 + 1.500 = 9.120; con factores 5.142; + 8.000 + 5.500 = 18.642 VA, 78 A.
  it('D1(a): vivienda con estufa y secadora, 18.642 VA', () => {
    const r = demandaGeneral({ uso: 'vivienda', area_m2: 140, cargas: [{ clase: 'estufa', carga_VA: 12000 }, { clase: 'secadora', carga_VA: 5500 }] });
    expect(r.valor!.grupos.map((g) => Math.round(g.demanda_VA))).toEqual([5142, 8000, 5500]);
    expect(r.valor!.demanda_VA).toBeCloseTo(18642, 6);
    expect(r.valor!.demanda_VA / 240).toBeCloseTo(77.7, 1);
  });

  // D3, página 1076: almacén de 279 m², alumbrado conectado 8.500 VA (menos que 279 × 33 = 9.207), 80 tomas dobles, vitrina 6.136 y aviso 1.200 = 28.743 VA.
  it('D3: almacén, 28.743 VA; el alumbrado va por área porque lo conectado es menos', () => {
    const r = demandaGeneral({ uso: 'comercio', area_m2: 279, cargas: [{ clase: 'alumbrado', carga_VA: 8500 }, { clase: 'tomas', carga_VA: 80 * 180, cantidad: 80 }, { clase: 'otro', carga_VA: 6136 }, { clase: 'otro', carga_VA: 1200 }] });
    expect(r.valor!.demanda_VA).toBeCloseTo(9207 + 12200 + 7336, 6);
    expect(r.valor!.grupos.find((g) => g.nombre === 'Tomas')!.demanda_VA).toBe(12200);
  });

  // D4(a), páginas 1080 y 1081: 20 unidades de 5.640 VA dan 41.430 y 40 unidades, 70.350.
  it('D4(a): los tramos de la Tabla 220.42', () => {
    expect(porTramos(20 * 5640, VIVIENDA).demanda_VA).toBeCloseTo(41430, 6);
    expect(porTramos(40 * 5640, VIVIENDA).demanda_VA).toBeCloseTo(70350, 6);
  });
});

describe('demanda opcional de una vivienda, 220.82', () => {
  // D2(b), página 1075: 140 m², dos hornos de 4 kW, estufa de 5,1, calentador 4,5, lavaplatos 1,2, lavadora y secadora 5 y seis aires de 7 A a 240 V.
  // General 32.920 → 10.000 + 0,4 × 22.920 = 19.168; aire 10.080. Total 29.248 (el libro lo redondea a 29.200), 122 A.
  it('D2(b): 29.248 VA, 122 A', () => {
    const r = demandaOpcional({ area_m2: 140, cargas: [{ clase: 'estufa', carga_VA: 8000, cantidad: 2 }, { clase: 'estufa', carga_VA: 5100 }, { clase: 'fijo', carga_VA: 4500 }, { clase: 'fijo', carga_VA: 1200 }, { clase: 'secadora', carga_VA: 5000 }, { clase: 'aire', carga_VA: 6 * 7 * 240, cantidad: 6 }] });
    expect(r.valor!.grupos.map((g) => g.demanda_VA)).toEqual([19168, 10080]);
    expect(Math.round(r.valor!.demanda_VA / 240)).toBe(122);
  });
});

describe('estufas, Tabla 220.55', () => {
  it('una de 12 kW: 8 kW (D1(a)); diez: 25 kW (D4(a))', () => {
    expect(demandaEstufas([12]).demanda_kW).toBe(8);
    expect(demandaEstufas(Array(10).fill(12)).demanda_kW).toBe(25);
  });
  it('D2(b): dos hornos de 4 y una estufa de 5,1 kW, 13,1 × 0,55 = 7,2 kW', () => expect(demandaEstufas([4, 4, 5.1]).demanda_kW).toBeCloseTo(7.205, 6));
  // Nota 1: 16 kW son 4 más que 12; 4 × 5 % = 20 %; 8 × 1,2 = 9,6.
  it('nota 1: una de 16 kW, 9,6 kW', () => expect(demandaEstufas([16]).demanda_kW).toBeCloseTo(9.6, 6));
  it('una de 1,5 kW no usa la tabla', () => expect(demandaEstufas([1.5]).demanda_kW).toBe(1.5));
  it('lo que la tabla no cubre va al 100 % y lo dice', () => {
    expect(demandaEstufas(Array(13).fill(5))).toMatchObject({ demanda_kW: 65, aviso: expect.stringContaining('100 %') });
    expect(demandaEstufas([30]).demanda_kW).toBe(30);
  });
});

describe('reglas de la sección 220', () => {
  const casa = (cargas: CargaDemanda[]) => demandaGeneral({ uso: 'vivienda', area_m2: 100, cargas });
  const de = (r: ReturnType<typeof casa>, nombre: string) => r.valor!.grupos.find((g) => g.nombre === nombre);
  it('220.53: 75 % desde cuatro artefactos fijos', () => {
    expect(de(casa([{ clase: 'fijo', carga_VA: 3000, cantidad: 3 }]), 'Artefactos fijos')!.demanda_VA).toBe(3000);
    expect(de(casa([{ clase: 'fijo', carga_VA: 3000, cantidad: 3 }, { clase: 'fijo', carga_VA: 1000 }]), 'Artefactos fijos')!.demanda_VA).toBe(3000);
  });
  it('430.24: 25 % más del motor mayor, y solo de ese', () => expect(de(casa([{ clase: 'aire', carga_VA: 3000, cantidad: 2 }, { clase: 'motor', carga_VA: 1000 }]), 'Motor mayor, 25 % más')!.demanda_VA).toBe(375));
  it('220.54: una secadora cuenta al menos 5.000 VA', () => expect(de(casa([{ clase: 'secadora', carga_VA: 3000 }]), 'Secadoras')!.demanda_VA).toBe(5000));
  it('si lo conectado pasa del área × 33, cuenta lo conectado', () => {
    // 5.000 + 3.000 + 1.500 = 9.500; 3.000 + 0,35 × 6.500 = 5.275.
    expect(casa([{ clase: 'alumbrado', carga_VA: 2000 }, { clase: 'tomas', carga_VA: 3000 }]).valor!.demanda_VA).toBeCloseTo(5275, 6);
  });
  it('avisa cuando faltan los circuitos de cocina y lavandería, y no cuando están', () => {
    expect(casa([]).advertencias.join(' ')).toMatch(/cocina.*lavandería/s);
    expect(casa([{ clase: 'cocina', carga_VA: 1500 }, { clase: 'cocina', carga_VA: 1500 }, { clase: 'lavanderia', carga_VA: 1500 }]).advertencias).toEqual([]);
  });
  it('220.56: los equipos de cocina de un local nunca bajan de los dos mayores', () => {
    const local = (cargas: CargaDemanda[]) => demandaGeneral({ uso: 'comercio', area_m2: 50, cargas }).valor!.grupos.find((g) => g.nombre === 'Equipos de cocina')!.demanda_VA;
    expect(local([{ clase: 'estufa', carga_VA: 6000 }, { clase: 'estufa', carga_VA: 6000 }, { clase: 'estufa', carga_VA: 300 }])).toBe(12000);
    expect(local([{ clase: 'estufa', carga_VA: 9000, cantidad: 3 }])).toBeCloseTo(8100, 6);
  });
  it('220.14(K): una oficina cuenta al menos 11 VA/m² de tomas', () => {
    const r = demandaGeneral({ uso: 'oficina', area_m2: 200, cargas: [{ clase: 'tomas', carga_VA: 900 }] });
    expect(r.valor!.grupos.map((g) => g.demanda_VA)).toEqual([7800, 2200]);
    expect(r.advertencias.join(' ')).toContain('pendientes de comparar');
  });
  it('sin área o con una carga mala no da resultado y dice por qué', () => {
    expect(demandaGeneral({ uso: 'vivienda', cargas: [] })).toMatchObject({ valor: null, advertencias: [expect.stringContaining('área')] });
    expect(demandaOpcional({ area_m2: NaN, cargas: [] }).valor).toBeNull();
    expect(casa([{ clase: 'otro', carga_VA: NaN }]).valor).toBeNull();
    expect(demandaGeneral({ uso: 'nave', area_m2: 10, cargas: [] }).valor).toBeNull();
  });
  it('la suma de los grupos es la demanda y cada factor explica su fila', () => {
    const v = casa([{ clase: 'estufa', carga_VA: 7000 }, { clase: 'aire', carga_VA: 1500 }, { clase: 'otro', carga_VA: 500 }]).valor!;
    expect(v.grupos.reduce((a, g) => a + g.demanda_VA, 0)).toBeCloseTo(v.demanda_VA, 9);
    for (const g of v.grupos) expect(g.contada_VA * g.factor).toBeCloseTo(g.demanda_VA, 9);
  });
});
