import { describe, expect, it } from 'vitest';
import datos from './medellin.pvlib.json';
import { instanteFv, type EntradaInstante } from './instante';
import { extraterrestre_Wm2, irradianciaEnPlano, masaDeAire, pasoVidrio, pasoVidrioDifusa } from './irradiancia';
import { posicionSolar } from './posicionSolar';
import { perdidasTotales_pct, potenciaAC_W, potenciaDC_W, temperaturaCelda_C, type Montaje } from './potencia';

// Valores esperados: pvlib 0.16.2, corrido con el año típico de la NSRDB para Medellín (6,25° N, 75,54° O, 1606 m).
const MEDELLIN = { latitud_deg: 6.25, longitud_deg: -75.54, altitud_m: 1606 };
const ms = (t: string) => Date.parse(`${t.replace(' ', 'T')}Z`);
const SISTEMAS: { id: 'sur10' | 'oeste35'; inclinacion_deg: number; azimut_deg: number; montaje: Montaje }[] = [
  { id: 'sur10', inclinacion_deg: 10, azimut_deg: 180, montaje: 'sobreTecho' },
  { id: 'oeste35', inclinacion_deg: 35, azimut_deg: 270, montaje: 'abierto' }
];
type Sistema = (typeof SISTEMAS)[number];
const entrada = (s: Sistema, t: string, [ghi_Wm2, dni_Wm2, dhi_Wm2, ambiente_C, viento_ms, albedo]: number[]): EntradaInstante => ({
  tiempo_ms: ms(t), lugar: MEDELLIN, plano: s, irradiancia: { ghi_Wm2, dni_Wm2, dhi_Wm2 }, ambiente_C, viento_ms, albedo,
  montaje: s.montaje, pico_W: 5000, gammaPmax_pct: -0.35, perdidas_pct: [14], nominalAC_W: 5000, rendimientoInversor_pct: 97
});

describe('posición del sol', () => {
  it('da el ejemplo publicado del algoritmo SPA', () => {
    // NREL/TP-560-34302, tabla A5.1: 17 oct 2003, 12:30:30 UTC-7; 39,742476° N, 105,1786° O, 1830,14 m, 820 mbar, 11 °C.
    const s = posicionSolar(Date.UTC(2003, 9, 17, 19, 30, 30), { latitud_deg: 39.742476, longitud_deg: -105.1786, altitud_m: 1830.14 }, 82000, 11);
    expect(s.cenitAparente_deg).toBeCloseTo(50.11162, 4);
    expect(s.azimut_deg).toBeCloseTo(194.34024, 4);
  });
  it.each(datos.sur10.casos)('coincide con pvlib: $t', (c) => {
    const s = posicionSolar(ms(c.t), MEDELLIN);
    expect(s.cenitAparente_deg).toBeCloseTo(c.z, 5);
    expect(s.cenit_deg).toBeCloseTo(c.zr, 5);
    expect(s.azimut_deg).toBeCloseTo(c.az, 5);
  });
});

describe.each(SISTEMAS)('sistema de 5 kWp $id', (s) => {
  const ref = datos[s.id];
  it('deja pasar por el vidrio la misma luz difusa que pvlib', () => {
    expect(pasoVidrioDifusa(s.inclinacion_deg, 'cielo')).toBeCloseTo(ref.iamCielo, 10);
    expect(pasoVidrioDifusa(s.inclinacion_deg, 'suelo')).toBeCloseTo(ref.iamSuelo, 10);
  });
  it.each(ref.casos)('coincide con pvlib: $t', (c) => {
    const e = entrada(s, c.t, [c.ghi, c.dni, c.dhi, c.ta, c.v, c.alb]);
    const r = instanteFv(e).valor;
    expect(r.incidencia_deg).toBeCloseTo(c.aoi, 4);
    expect(r.irradianciaPlano_Wm2).toBeCloseTo(c.poa, 4);
    expect(r.irradianciaEfectiva_Wm2).toBeCloseTo(c.ef, 4);
    expect(r.celda_C).toBeCloseTo(c.tc, 4);
    expect(r.dc_W).toBeCloseTo(c.dc, 3);
    expect(r.ac_W).toBeCloseTo(c.ac, 3);
  });
  it('suma la misma energía que pvlib en el día 15 de cada mes', () => {
    let poa = 0, ac = 0;
    for (const [t, ...h] of datos.horas) {
      const r = instanteFv(entrada(s, t as string, h as number[])).valor;
      poa += r.irradianciaPlano_Wm2;
      ac += r.ac_W;
    }
    expect(poa / ref.suma.poa).toBeCloseTo(1, 8);
    expect(ac / ref.suma.ac).toBeCloseTo(1, 8);
  });
});

describe('piezas sueltas', () => {
  it('masa de aire: 1 con el sol arriba, 37,9 en el horizonte y sin valor debajo (Kasten y Young, 1989)', () => {
    expect(masaDeAire(0)).toBeCloseTo(1, 2);
    expect(masaDeAire(90)).toBeCloseTo(37.92, 2);
    expect(masaDeAire(90.1)).toBeUndefined();
  });
  it('la radiación extraterrestre es mayor en enero que en julio', () => {
    expect(extraterrestre_Wm2(3) / 1366.1).toBeCloseTo(1.035, 3);
    expect(extraterrestre_Wm2(185) / 1366.1).toBeCloseTo(0.967, 3);
  });
  it('un panel acostado recibe la global', () => {
    const sol = { cenitAparente_deg: 60, cenit_deg: 60, azimut_deg: 90 };
    const r = irradianciaEnPlano({ inclinacion_deg: 0, azimut_deg: 180 }, { ghi_Wm2: 500, dni_Wm2: 800, dhi_Wm2: 100 }, 80, sol, 0.2);
    expect(r.global_Wm2).toBeCloseTo(500, 6);
  });
  it('el vidrio deja pasar todo de frente y nada de lado', () => {
    expect(pasoVidrio(0)).toBeCloseTo(1, 10);
    expect(pasoVidrio(90)).toBeCloseTo(0, 10);
  });
  it('potencia pico en condiciones de prueba, y menos con la celda caliente', () => {
    expect(potenciaDC_W(1000, 25, 5000, -0.35)).toBe(5000);
    expect(potenciaDC_W(1000, 45, 5000, -0.35)).toBeCloseTo(4650, 6);
    expect(temperaturaCelda_C(0, 20, 1, 'abierto')).toBe(20);
  });
  it('el inversor recorta en su potencia nominal y no entrega de noche', () => {
    expect(potenciaAC_W(9000, 5000, 97)).toBe(5000);
    expect(potenciaAC_W(0, 5000, 97)).toBe(0);
  });
  it('las pérdidas por defecto de PVWatts dan 14,08 % (NREL/TP-6A20-62641, tabla 6)', () => {
    expect(perdidasTotales_pct([2, 3, 0, 2, 2, 0.5, 1.5, 1, 0, 3])).toBeCloseTo(14.0757, 3);
  });
});

describe('avisos', () => {
  const s = SISTEMAS[0];
  it('avisa de datos con la hora corrida', () => {
    expect(instanteFv(entrada(s, '2025-06-21 04:30', [600, 500, 100, 20, 1, 0.2])).advertencias[0]).toContain('zona horaria');
  });
  it('avisa cuando global, directa y difusa no concuerdan', () => {
    expect(instanteFv(entrada(s, '2025-06-21 17:30', [300, 900, 100, 20, 1, 0.2])).advertencias[0]).toContain('no concuerdan');
  });
  it('no avisa nada con datos buenos', () => {
    const c = datos.sur10.casos[0];
    expect(instanteFv(entrada(s, c.t, [c.ghi, c.dni, c.dhi, c.ta, c.v, c.alb])).advertencias).toEqual([]);
  });
});
