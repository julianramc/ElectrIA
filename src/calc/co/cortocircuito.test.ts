import { describe, expect, it } from 'vitest';
import { C, cortocircuito, cortoSuelto, modulo, type Impedancia, type PedidoCorto } from './cortocircuito';

/** Ejemplos de "Short-Circuit Current Calculations" de Bussmann, sistema A (trifásico) y circuito monofásico con derivación
 * central. Allá no se usa el factor de tensión c, así que aquí se divide por él. Las constantes C de sus tablas son el
 * inverso de la impedancia de un pie de conductor; el ángulo es el de la Tabla 9 del NEC: 0,029 + j0,048 Ω por cada mil pies. */
const PIE = 1 / 22185, ANGULO = Math.atan2(0.048, 0.029);
const cable = (pies: number, porFase = 1): Impedancia => ({ r_ohm: (pies * PIE * Math.cos(ANGULO)) / porFase, x_ohm: (pies * PIE * Math.sin(ANGULO)) / porFase });
const tramo = (z: Impedancia) => ({ nombre: 'Cable', fase: z, neutro: z, tierra: z });
const sinC = (i_A: number) => i_A / C.maxima;

describe('cortocircuito en una red 120/240 V', () => {
  const trafo = { tipo: 'transformador', potencia_kVA: 75, impedancia_pct: 1.4, xr: 1.22 / 0.68 } as const;
  const base: PedidoCorto = { sistema: '1f3h', tension_V: 240, fuente: trafo, tramos: [] };

  it('ejemplo de Bussmann: 75 kVA y 1,4 % dan 22.322 A entre fases en bornes', () => {
    expect(sinC(cortocircuito(base).valor!.entreFases_A)).toBeCloseTo(22322, -1);
  });

  it('en bornes, la falla a neutro queda entre 1,33 y 1,67 veces la de fases, cerca de las 1,5 de Bussmann', () => {
    const v = cortocircuito(base).valor!;
    expect(v.faseNeutro_A! / v.entreFases_A).toBeGreaterThan(1.33);
    expect(v.faseNeutro_A! / v.entreFases_A).toBeLessThan(1.67);
    expect(v.mayor_A).toBe(v.faseNeutro_A);
  });

  it('ejemplo de Bussmann: a 25 pies de 500 kcmil, 18.453 A entre fases y 20.555 A a neutro', () => {
    const v = cortocircuito({ ...base, tramos: [tramo(cable(25))] }).valor!;
    expect(Math.abs(sinC(v.entreFases_A) / 18453 - 1)).toBeLessThan(0.01);
    expect(Math.abs(sinC(v.faseNeutro_A!) / 20555 - 1)).toBeLessThan(0.03);
  });

  it('coincide con el modelo de tres devanados de Kersting para el transformador entrelazado', () => {
    // Distribution System Modeling and Analysis: Z0 = 0,5 R + j0,8 X en el primario; Z1 = Z2 = R + j0,4 X en cada medio devanado.
    const S = 25000, R = 0.012, X = 0.0165, U = 240, zb = (U * U) / S, zm = (120 * 120) / S;
    const lazoFases = { r_ohm: 0.5 * R * zb + 2 * R * zm, x_ohm: 0.8 * X * zb + 2 * 0.4 * X * zm };
    const lazoNeutro = { r_ohm: (0.5 * R + R) * zm, x_ohm: (0.8 * X + 0.4 * X) * zm };
    const v = cortocircuito({ ...base, fuente: { tipo: 'transformador', potencia_kVA: 25, impedancia_pct: 100 * Math.hypot(R, X), xr: X / R } }).valor!;
    expect(v.entreFases_A).toBeCloseTo((C.maxima * 240) / modulo(lazoFases), 6);
    expect(v.faseNeutro_A).toBeCloseTo((C.maxima * 120) / modulo(lazoNeutro), 6);
  });

  it('la red de media tensión entra dos veces en el lazo de fases y media en el de neutro', () => {
    const red = { r_ohm: 0.0002, x_ohm: 0.002 }, a = cortocircuito(base).valor!, b = cortocircuito({ ...base, fuente: { ...trafo, red } }).valor!;
    expect(b.lazoFases.x_ohm - a.lazoFases.x_ohm).toBeCloseTo(0.004, 9);
    expect(b.lazoNeutro!.x_ohm - a.lazoNeutro!.x_ohm).toBeCloseTo(0.001, 9);
  });

  it('con el nivel de la entrega devuelve ese mismo nivel, y sin el dato a neutro supone el lado seguro', () => {
    const nivel = { ...base, fuente: { tipo: 'nivel', entreFases_kA: 8, faseNeutro_kA: 9 } } as const;
    expect(cortocircuito(nivel).valor).toMatchObject({ entreFases_A: expect.closeTo(8000, 6), faseNeutro_A: expect.closeTo(9000, 6) });
    const sin = { ...base, fuente: { tipo: 'nivel', entreFases_kA: 8 } } as const;
    expect(cortocircuito(sin).valor!.faseNeutro_A).toBeCloseTo(12000, 6);
    expect(cortocircuito({ ...sin, modo: 'minima' }).valor!.faseNeutro_A).toBeCloseTo(4000, 6);
    expect(cortocircuito(sin).advertencias[0]).toContain('Se supone 1,5 veces');
  });

  it('sin neutro en el camino no hay falla a neutro, y sin datos no hay número', () => {
    expect(cortocircuito({ ...base, tramos: [{ nombre: 'Cable', fase: cable(25) }] }).valor!.faseNeutro_A).toBeUndefined();
    expect(cortocircuito({ ...base, fuente: { ...trafo, potencia_kVA: 0 } }).valor).toBeNull();
  });
});

describe('cortocircuito trifásico', () => {
  // Bussmann, sistema A: 1500 kVA, 480 V y 3,5 %.
  const base: PedidoCorto = { sistema: '3f', tension_V: 480, fuente: { tipo: 'transformador', potencia_kVA: 1500, impedancia_pct: 3.5 }, tramos: [] };
  it('ejemplo de Bussmann: 51.540 A en bornes', () => {
    expect(Math.abs(sinC(cortocircuito(base).valor!.entreFases_A) / 51540 - 1)).toBeLessThan(0.001);
  });
  it('ejemplo de Bussmann: 49.803 A en el tablero y 35.445 A a 50 pies de 500 kcmil', () => {
    const a = tramo(cable(25, 6)), b = tramo(cable(50));
    expect(Math.abs(sinC(cortocircuito({ ...base, tramos: [a] }).valor!.entreFases_A) / 49803 - 1)).toBeLessThan(0.005);
    expect(Math.abs(sinC(cortocircuito({ ...base, tramos: [a, b] }).valor!.entreFases_A) / 35445 - 1)).toBeLessThan(0.015);
  });
});

describe('la cuenta de bolsillo', () => {
  const d = { sistema: '1f3h', tension_V: 240, potencia_kVA: 25, impedancia_pct: 3, calibre: '2', material: 'cobre', tuberia: 'pvc', longitud_m: 20 } as const;
  it('sin cable da la falla en bornes: 1,05 · 25 kVA / (240 V · 3 %)', () => {
    expect(cortoSuelto({ ...d, longitud_m: 0 }).valor!.entreFases_A).toBeCloseTo((1.05 * 25000) / 240 / 0.03, 6);
  });
  it('el cable la baja, más si es de aluminio', () => {
    const cu = cortoSuelto(d).valor!, al = cortoSuelto({ ...d, material: 'aluminio' }).valor!;
    expect(cu.mayor_A).toBeLessThan(cortoSuelto({ ...d, longitud_m: 0 }).valor!.mayor_A);
    expect(al.mayor_A).toBeLessThan(cu.mayor_A);
  });
  it('un calibre que no está en la tabla no da número', () => expect(cortoSuelto({ ...d, calibre: '99' }).valor).toBeNull());
});
