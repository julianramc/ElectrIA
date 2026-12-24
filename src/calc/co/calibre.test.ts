import { describe, expect, it } from 'vitest';
import { calibreCircuito, calibreMinimo, protegido, type PedidoCalibre } from './calibre';

const base: PedidoCalibre = { continua_A: 0, noContinua_A: 0, material: 'cobre', aislamiento_C: 90, terminales_C: 75, ambiente_C: 30, portadores: 3 };
const calibre = (p: Partial<PedidoCalibre>) => calibreCircuito({ ...base, ...p });

describe('ejemplo D3(a) de la NTC 2050', () => {
  // Anexo D, página 1077: 56.600 VA continuos y 38.900 VA no continuos a 480 V trifásicos, XHHW-2, terminales de 75 °C.
  const kA = 480 * Math.sqrt(3), carga = { continua_A: 56600 / kA, noContinua_A: 38900 / kA };
  it('a 35 °C con 8 conductores: 132 A de diseño, 150 A y 2/0 AWG por la canalización', () => {
    const r = calibre({ ...carga, ambiente_C: 35, portadores: 8 });
    expect(Math.round(r.pasos[0].valor)).toBe(132);
    expect(r.valor).toMatchObject({ calibre: '2/0', proteccion_A: 150, manda: 'condiciones' });
    expect(Math.round(r.valor!.ampacidad_A)).toBe(131); // 195 × 0,96 × 0,7
  });
  it('a 30 °C con 6 conductores: 1/0 AWG por los terminales', () => {
    expect(calibre({ ...carga, portadores: 6 }).valor).toMatchObject({ calibre: '1/0', proteccion_A: 150, manda: 'terminales' });
  });
});

describe('ejemplos de EC&M, "Conductor Sizing, Part 2 of 2"', () => {
  it('ramal no lineal de 45 A continuos con 4 conductores con corriente: 6 AWG THHN', () => {
    const r = calibre({ continua_A: 45, portadores: 4 });
    expect(r.valor).toMatchObject({ calibre: '6', proteccion_A: 60 });
    expect(r.valor!.ampacidad_A).toBeCloseTo(60, 9); // 75 × 0,8
  });
  it('alimentador de 200 A continuos: 250 A, 250 kcmil', () => { expect(calibre({ continua_A: 200 }).valor).toMatchObject({ calibre: '250', proteccion_A: 250 }); });
  it('alimentador de 100 A continuos y 100 A no continuos: 225 A, 4/0 AWG', () => { expect(calibre({ continua_A: 100, noContinua_A: 100 }).valor).toMatchObject({ calibre: '4/0', proteccion_A: 225 }); });
});

describe('reglas', () => {
  it('240.4(D): 14, 12 y 10 AWG con 15, 20 y 30 A, aunque a 90 °C lleven más', () => {
    expect([15, 20, 25, 30].map((noContinua_A) => calibre({ noContinua_A }).valor!.calibre)).toEqual(['14', '12', '10', '10']);
    expect(calibre({ noContinua_A: 32 }).valor).toMatchObject({ calibre: '8', proteccion_A: 35 });
  });
  it('sin marca, los terminales van a 60 °C hasta 1 AWG: 50 A piden 6 AWG y no 8', () => { expect(calibre({ noContinua_A: 50, terminales_C: undefined }).valor!.calibre).toBe('6'); expect(calibre({ noContinua_A: 50 }).valor!.calibre).toBe('8'); });
  it('240.4(B) y (C): el valor siguiente vale hasta 800 A', () => {
    expect([protegido(150, 131), protegido(175, 131), protegido(800, 760), protegido(1000, 960), protegido(1000, 1000)]).toEqual([true, false, true, false, true]);
  });
  it('aluminio: 100 A no continuos con terminales de 75 °C, 1 AWG', () => { expect(calibre({ noContinua_A: 100, material: 'aluminio' }).valor!.calibre).toBe('1'); });
  it('sin dato no inventa', () => {
    for (const p of [{}, { noContinua_A: -1 }, { noContinua_A: 10, ambiente_C: 95 }, { noContinua_A: 10, portadores: 0 }, { noContinua_A: 3000 }, { noContinua_A: 7000 }]) { const r = calibre(p); expect(r.valor, JSON.stringify(p)).toBeNull(); expect(r.advertencias).toHaveLength(1); }
  });
  it('en paralelo no baja de 1/0', () => { const cubre = (c: { seccion_mm2: number }) => c.seccion_mm2 >= 20; expect(calibreMinimo(cubre)!.calibre).toBe('4'); expect(calibreMinimo(cubre, 2)!.calibre).toBe('1/0'); });
});
