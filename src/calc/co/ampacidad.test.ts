import { describe, expect, it } from 'vitest';
import tabla from '../../norms/tables/ntc-2050-ampacidad.json';
import protecciones from '../../norms/tables/ntc-2050-protecciones.json';
import { ampacidadConductor, ampacidadTabla_A, columnaTerminal, factorAgrupamiento, factorAmbiente, INTERRUPTORES_A, tierraEquipos } from './ampacidad';
import { CONDUCTORES, conductor } from './conductores';

// Valores esperados: NTC 2050 segunda actualización, tablas 310.15(B)(16), 310.15(B)(2)(a), 310.15(B)(3)(a), 240.6(A) y 250.122.
const amp = (calibre: string, ambiente_C = 30, portadores = 3, material: 'cobre' | 'aluminio' = 'cobre') =>
  ampacidadConductor({ calibre, material, ambiente_C, portadores }).valor;

describe('tablas de ampacidad', () => {
  it('trae los mismos calibres que la tabla de conductores y crece con la sección y con la temperatura', () => {
    expect(tabla.ampacidad_A.map((f) => f.calibre)).toEqual(CONDUCTORES.map((c) => c.calibre));
    for (const m of ['cobre', 'aluminio'] as const) {
      for (const f of tabla.ampacidad_A) { const v = f[m].filter((x) => x !== null); expect([...v].sort((a, b) => a! - b!)).toEqual(v); }
      for (let i = 0; i < 3; i++) { const v = tabla.ampacidad_A.map((f) => f[m][i]).filter((x) => x !== null) as number[]; expect(v.every((x, k) => !k || x > v[k - 1])).toBe(true); }
    }
    for (const f of tabla.ampacidad_A) f.aluminio.forEach((al, i) => { if (al !== null) expect(al).toBeLessThan(f.cobre[i]!); });
  });

  it('los factores de ambiente son la fórmula de la propia norma, √((Tc − Ta) ÷ (Tc − 30)), redondeada', () => {
    for (const f of tabla.factorAmbiente) f.factor.forEach((k, i) => {
      if (k !== null) expect(Math.abs(k - Math.sqrt((tabla.columnas_C[i] - f.hasta_C) / (tabla.columnas_C[i] - 30)))).toBeLessThanOrEqual(0.0051);
    });
  });
});

describe('ampacidad de un conductor', () => {
  it('hasta 1 AWG manda la columna de 60 °C de los terminales', () => {
    expect(['14', '12', '10', '8', '6', '1'].map((c) => amp(c).ampacidad_A)).toEqual([15, 20, 30, 40, 55, 110]);
    expect(amp('12').porTerminales).toBe(true);
  });
  it('desde 1/0 manda la de 75 °C', () => {
    expect(['1/0', '4/0', '500'].map((c) => amp(c).ampacidad_A)).toEqual([150, 230, 380]);
    expect(columnaTerminal(conductor('1/0')!)).toBe(75);
  });
  it('corrige desde la columna del aislamiento: 12 AWG a 40 °C con 6 conductores, 25 · 0,88 · 0,8 = 17,6 A', () => {
    expect(amp('12', 40, 6)).toMatchObject({ ampacidad_A: expect.closeTo(17.6, 6), porTerminales: false, base_A: 25 });
  });
  it('con aislamiento de 90 °C corrige desde esa columna, y los terminales siguen poniendo el tope', () => {
    const a90 = (calibre: string, ambiente_C: number, portadores: number) => ampacidadConductor({ calibre, material: 'cobre', ambiente_C, portadores, aislamiento_C: 90 });
    // NTC 2050, Anexo D, ejemplo D3(a), página 1077: 2/0 AWG XHHW-2 a 35 °C con 8 conductores, 195 × 0,96 × 0,7 = 131 A.
    expect(a90('2/0', 35, 8).valor).toMatchObject({ ampacidad_A: expect.closeTo(131.04, 6), porTerminales: false, base_A: 195 });
    // Diez conductores: 12 AWG, 30 × 0,50 = 15 A; 10 AWG, 40 × 0,50 = 20 A.
    expect([a90('12', 30, 10), a90('10', 30, 10)].map((r) => r.valor.ampacidad_A)).toEqual([15, 20]);
    // Sin nada que corregir no se gana nada: 110.14(C) deja 20, 30 y 150 A.
    expect(['12', '10', '1/0'].map((c) => a90(c, 30, 3).valor.ampacidad_A)).toEqual([20, 30, 150]);
    expect(a90('10', 30, 10).pasos.map((x) => x.nombre)).toEqual(['Ampacidad a 90 °C', 'Corregida por ambiente y agrupamiento', 'Tope de los terminales a 60 °C']);
    expect([a90('12', 85, 3).valor.ampacidad_A, a90('12', 86, 3).valor.ampacidad_A]).toEqual([expect.closeTo(8.7, 6), null]); // 30 × 0,29
    expect(a90('12', 86, 3).advertencias[0]).toContain('hasta 85 °C');
  });
  it('un ambiente fresco no pasa del tope de los terminales', () => { expect(amp('10', 15).ampacidad_A).toBe(30); expect(amp('1/0', 15).ampacidad_A).toBe(150); });
  it('aluminio: 4/0 a 30 °C son 180 A, y 14 AWG no existe', () => { expect(amp('4/0', 30, 3, 'aluminio').ampacidad_A).toBe(180); expect(amp('14', 30, 3, 'aluminio').ampacidad_A).toBeNull(); });
  it('cumple 240.4(D) sin regla aparte: cobre 15, 20 y 30 A; aluminio 15 y 25 A', () => {
    expect(['14', '12', '10'].map((c) => ampacidadTabla_A(c, 'cobre', 60))).toEqual([15, 20, 30]);
    expect(['12', '10'].map((c) => ampacidadTabla_A(c, 'aluminio', 60))).toEqual([15, 25]);
  });
  it('sin dato no inventa', () => {
    for (const v of [amp('12', 71), amp('12', NaN), amp('12', 30, 0), amp('18'), amp('9')]) expect(v.ampacidad_A).toBeNull();
  });
});

it('factores en los bordes de cada rango', () => {
  expect([25, 26, 30, 31, 45, 46, 70].map((t) => factorAmbiente(t))).toEqual([1.05, 1, 1, 0.94, 0.82, 0.75, 0.33]);
  expect([3, 4, 6, 7, 9, 10, 20, 21, 31, 41].map(factorAgrupamiento)).toEqual([1, 0.8, 0.8, 0.7, 0.7, 0.5, 0.5, 0.45, 0.4, 0.35]);
});

it('interruptores normalizados: 37 valores en orden, sin los europeos', () => {
  expect(INTERRUPTORES_A).toHaveLength(37);
  expect([...INTERRUPTORES_A].sort((a, b) => a - b)).toEqual(INTERRUPTORES_A);
  expect([16, 32, 63, 160].some((a) => INTERRUPTORES_A.includes(a))).toBe(false);
});

describe('conductor de tierra de equipos', () => {
  const t = (proteccion_A: number, fase: string, material: 'cobre' | 'aluminio' = 'cobre') => tierraEquipos({ proteccion_A, seccionFase_mm2: conductor(fase)!.seccion_mm2, material }).valor.calibre;
  it('sale de la protección', () => { expect([t(15, '14'), t(20, '12'), t(30, '10'), t(100, '1'), t(200, '3/0'), t(225, '4/0')]).toEqual(['14', '12', '10', '8', '6', '4']); });
  it('nunca se exige mayor que la fase', () => { expect(t(60, '12')).toBe('12'); });
  it('aluminio, y sin fila no hay valor', () => { expect(t(100, '1/0', 'aluminio')).toBe('6'); expect(t(7000, '500')).toBeNull(); expect(t(0, '12')).toBeNull(); });
  it('crece con las fases cuando se engrosan, 250.122(B)', () => {
    const crece = (proteccion_A: number, fase: string, minima: string, corridas = 1) => tierraEquipos({ proteccion_A, seccionFase_mm2: conductor(fase)!.seccion_mm2, seccionMinima_mm2: conductor(minima)!.seccion_mm2, material: 'cobre', corridas }).valor.calibre;
    // 20 A de 12 a 10 AWG y 40 A de 8 a 6 AWG: la tierra sube lo mismo, un calibre.
    expect([crece(20, '10', '12'), crece(40, '6', '8')]).toEqual(['10', '8']);
    // Electrical Contractor, "Sizing Equipment Grounding Conductors": 400 A, de 600 a 800 kcmil, 3 AWG × 1,33 = 1 AWG.
    expect(crece(400, '800', '600')).toBe('1');
    expect(crece(20, '12', '12')).toBe('12'); // sin aumento, la de la tabla
    expect(crece(20, '14', '12')).toBe('14'); // y nunca por encima de la fase
  });
  it('crece con la protección en las dos columnas', () => {
    for (const m of ['cobre', 'aluminio'] as const) { const s = protecciones.tierraEquipos.map((f) => (f[m] === '1200' ? 608 : conductor(f[m])!.seccion_mm2)); expect(s.every((x, i) => !i || x >= s[i - 1])).toBe(true); }
  });
});
