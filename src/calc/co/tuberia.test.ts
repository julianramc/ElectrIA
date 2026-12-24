import { describe, expect, it } from 'vitest';
import tabla from '../../norms/tables/ntc-2050-cap9.json';
import { areaTuberia_mm2, llenadoTuberia, ocupacionMaxima_pct, tuberiaMinima, TUBERIAS, type Aislamiento, type GrupoConductores, type TipoTuberia } from './tuberia';

// NTC 2050 segunda actualización, Anexo C: cantidad máxima de conductores THHN iguales en cada tamaño, de 16 a 155 mm.
// Tablas C.11, C.10, C.12, C.1, C.4 y C.9. Son cuentas de la norma, no de la app: comprueban a la vez las áreas y la regla.
const ANEXO_C: [TipoTuberia, string, number[]][] = [
  ['pvc40', '12', [8, 15, 25, 43, 59, 99, 141, 218, 293, 377, 594, 859]], ['pvc40', '8', [3, 5, 9, 16, 21, 36, 51, 79, 106, 137, 216, 312]],
  ['pvc40', '2', [1, 1, 3, 5, 7, 11, 16, 25, 33, 43, 68, 98]], ['pvc40', '4/0', [0, 1, 1, 1, 2, 4, 6, 9, 12, 15, 24, 35]],
  ['pvc80', '12', [6, 12, 20, 37, 51, 86, 124, 193, 261, 338, 537, 770]], ['pvc80', '8', [2, 4, 7, 13, 18, 31, 45, 70, 95, 123, 195, 279]],
  ['pvc80', '2', [1, 1, 2, 4, 6, 10, 14, 22, 30, 39, 61, 88]], ['pvc80', '4/0', [0, 0, 1, 1, 1, 3, 5, 8, 10, 14, 22, 31]],
  ['pvcA', '12', [11, 19, 32, 53, 70, 109, 164, 246, 321, 412]], ['pvcA', '8', [4, 7, 12, 19, 25, 40, 59, 89, 117, 150]],
  ['pvcA', '2', [1, 1, 3, 6, 8, 12, 19, 28, 37, 47]], ['pvcA', '4/0', [0, 1, 1, 1, 3, 4, 6, 10, 13, 17]],
  ['emt', '12', [9, 16, 26, 45, 61, 101, 176, 266, 347, 443]], ['emt', '8', [3, 6, 9, 16, 22, 36, 64, 96, 126, 161]], ['emt', '4/0', [0, 1, 1, 1, 2, 4, 7, 11, 14, 18]],
  ['imc', '12', [10, 17, 29, 49, 67, 109, 154, 238, 318, 410]], ['imc', '8', [3, 6, 10, 18, 24, 39, 56, 86, 115, 149]],
  ['imc', '2', [1, 1, 3, 5, 7, 12, 17, 27, 36, 47]], ['imc', '4/0', [0, 1, 1, 1, 2, 4, 6, 9, 13, 17]],
  ['rmc', '12', [9, 16, 26, 46, 62, 102, 146, 225, 301, 387, 608, 877]], ['rmc', '8', [3, 6, 9, 16, 22, 37, 53, 82, 109, 140, 221, 318]],
  ['rmc', '2', [1, 1, 3, 5, 7, 11, 17, 26, 34, 44, 70, 100]], ['rmc', '4/0', [0, 1, 1, 1, 2, 4, 6, 9, 12, 16, 25, 36]]
];

describe('tablas del capítulo 9', () => {
  it('dan las cantidades del Anexo C', () => {
    let distintas = 0, total = 0;
    for (const [tipo, calibre, cantidades] of ANEXO_C) cantidades.forEach((esperada, i) => {
      const tamano = TUBERIAS.find((t) => t.id === tipo)!.tamanos[i], cumple = (n: number) => n === 0 || llenadoTuberia({ tipo, designacion_mm: tamano.designacion_mm, aislamiento: 'THHN', conductores: [{ calibre, cantidad: n }] }).valor!.cumple;
      let n = esperada + 2;
      while (!cumple(n)) n--;
      const d = Math.abs(n - esperada);
      expect(d, `${tipo} ${tamano.designacion_mm} mm, ${calibre} AWG`).toBeLessThanOrEqual(1); // la norma redondea los milímetros
      if (d) distintas++;
      total++;
    });
    expect(total).toBeGreaterThan(200);
    expect(distintas / total).toBeLessThan(0.05);
  });
  it('los tamaños y los calibres crecen', () => {
    for (const t of TUBERIAS) t.tamanos.forEach((x, i) => { if (i) expect(x.diametro_mm, `${t.nombre} ${x.designacion_mm}`).toBeGreaterThan(t.tamanos[i - 1].diametro_mm); });
    for (const a of ['THHN', 'THW', 'XHHW'] as const) tabla.conductores_mm2.forEach((c, i) => { const v = c[a], antes = i ? tabla.conductores_mm2[i - 1][a] : 0; if (v !== null) expect(v, `${c.calibre} ${a}`).toBeGreaterThan(antes!); });
  });
  it('las áreas de EMT son las impresas en la Tabla 4', () => {
    // Página 954: 196, 343, 556, 968 y 1.314 mm² en total; 78, 137, 222, 387 y 526 mm² al 40 %. La copia digital no trae la primera.
    const emt = TUBERIAS.find((t) => t.id === 'emt')!.tamanos.slice(0, 5).map(areaTuberia_mm2);
    expect(emt.map(Math.round)).toEqual([196, 343, 556, 968, 1314]);
    expect(emt.map((a) => Math.round(a * 0.4))).toEqual([78, 137, 222, 387, 526]);
  });
});

describe('casos publicados', () => {
  const minima = (tipo: TipoTuberia, conductores: [number, string][], mas: { aislamiento?: Aislamiento; niple?: boolean } = {}) =>
    tuberiaMinima({ tipo, aislamiento: 'THHN', conductores: conductores.map(([cantidad, calibre]): GrupoConductores => ({ calibre, cantidad })), ...mas }).valor!;
  // EC&M, "Sizing Conduits, Chapter 9" y "Code Q&A: Sizing a Raceway" (Mike Holt). Las respuestas vienen en pulgadas.
  it('18 conductores 10 THWN en RMC: 1 1/4"', () => { expect(minima('rmc', [[18, '10']]).tamano.pulgadas).toBe('1 1/4'); });
  it('dos 6, dos 8 y cuatro 10 THWN en EMT: 0,259 pulg², 1"', () => {
    const r = minima('emt', [[2, '6'], [2, '8'], [4, '10']]);
    expect(r.ocupada_mm2 / 645.16).toBeCloseTo(0.259, 3);
    expect([r.tamano.pulgadas, r.conductores, r.limite_pct]).toEqual(['1', 8, 40]);
  });
  it('28 conductores 12 THWN en un niple de EMT, al 60 %: 1"', () => { expect(minima('emt', [[28, '12']], { niple: true }).tamano.pulgadas).toBe('1'); });
  it('tres 500, un 250 y un 3 THHN en PVC cédula 40: 2,6162 pulg², 3"', () => {
    const r = minima('pvc40', [[3, '500'], [1, '250'], [1, '3']]);
    expect(r.ocupada_mm2 / 645.16).toBeCloseTo(2.6162, 3);
    expect(r.tamano.pulgadas).toBe('3');
  });
});

describe('reglas', () => {
  const uno = (tipo: TipoTuberia, designacion_mm: number, calibre: string, cantidad: number, aislamiento: Aislamiento = 'THHN') => llenadoTuberia({ tipo, designacion_mm, aislamiento, conductores: [{ calibre, cantidad }] });
  it('53, 31 y 40 %, y 60 % en un niple', () => { expect([1, 2, 3, 9].map((n) => ocupacionMaxima_pct(n))).toEqual([53, 31, 40, 40]); expect(ocupacionMaxima_pct(5, true)).toBe(60); });
  it('avisa si tres conductores se pueden trabar', () => {
    // 350 kcmil en EMT de 2 1/2": 2,731 ÷ 0,817 = 3,34, fuera de 2,8 a 3,2 (EC&M). 4/0 en PVC de 53 mm: 52,0 ÷ 16,3 = 3,19, dentro.
    expect(uno('emt', 63, '350', 3).advertencias).toEqual([]);
    expect(uno('pvc40', 53, '4/0', 3).advertencias[0]).toContain('3,2 veces');
  });
  it('dice cuándo pasa solo por la nota 7', () => {
    // EMT de 21 mm: 137,2 mm² al 40 % ÷ 23,61 = 5,81 conductores 8 AWG. El decimal pasa de 0,8 y el Anexo C permite 6.
    const r = uno('emt', 21, '8', 6);
    expect(r.valor!.cumple).toBe(true);
    expect(r.valor!.llenado_pct).toBeGreaterThan(40);
    expect(r.advertencias[0]).toContain('nota 7');
    expect(uno('emt', 21, '8', 5).advertencias).toEqual([]);
    expect(uno('emt', 21, '8', 7).valor!.cumple).toBe(false);
  });
  it('no inventa: calibre sin área, cantidad que no sirve o más de lo que cabe', () => {
    expect(uno('pvc40', 53, '600', 3, 'XHHW').valor).toBeNull();
    expect(uno('pvc40', 53, '12', 2.5).valor).toBeNull();
    expect(uno('pvc40', 100, '12', 3).valor).toBeNull();
    expect(tuberiaMinima({ tipo: 'pvcA', aislamiento: 'THHN', conductores: [{ calibre: '500', cantidad: 12 }] }).advertencias[0]).toContain('Reparte');
  });
});
