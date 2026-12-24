import { describe, expect, it } from 'vitest';
import { cargarCiudad } from '../../data/radiacion';
import { simularAnio } from './anio';
import { BATERIA_INICIAL, bateriaMala, capacidadAislado, repartirEnergia, type BateriaFv } from './bateria';
import { consumoHorario_W, CURVA_PAREJA, CURVA_RESIDENCIAL_W } from './consumo';
import { abrirDatosSolares } from './datosSolares';
import { simularConsumo, type AlmacenamientoFv } from './flujos';

const MEDELLIN = await cargarCiudad('medellin');
const { serie } = abrirDatosSolares(MEDELLIN);
/** 5 kWp en Medellín, 10° al sur: 6.612,8 kWh al año (medellin.anual.json). */
const anio = simularAnio(MEDELLIN, { plano: { inclinacion_deg: 10, azimut_deg: 180 }, montaje: 'sobreTecho', pico_W: 5000, gammaPmax_pct: -0.35, nominalAC_W: 5000, rendimientoInversor_pct: 97 }).valor!;
const correr = (a: Partial<AlmacenamientoFv> = {}) => simularConsumo(MEDELLIN, anio.ac_W, 5, { consumo: { mensual_kWh: 300 }, ...a });

/** Un día inventado y resuelto a mano: 2 kW de 6 a 18 h y 1 kW de consumo todo el día. Generan y consumen 24 kWh; 12 coinciden,
 * sobran 12 de día y faltan 12 de noche. Se repite 3 días; los totales de abajo son por día. */
const gen = Float64Array.from({ length: 72 }, (_, i) => (i % 24 >= 6 && i % 24 < 18 ? 2000 : 0)), carga = new Float64Array(72).fill(1000);
const dia = (b?: Partial<BateriaFv>) => {
  const f = repartirEnergia(gen, carga, 1, b && { capacidad_kWh: 10, descarga_pct: 100, rendimiento_pct: 100, potencia_kW: 5, ...b });
  return Object.fromEntries(Object.entries(f).filter(([k]) => k.endsWith('_kWh')).map(([k, v]) => [k.replace('_kWh', ''), +((v as number) / 3).toFixed(9)]));
};

describe('casos resueltos a mano', () => {
  it('10 kWh sin pérdidas: guarda 10 de los 12 que sobran y los entrega de noche', () => {
    expect(dia({})).toEqual({ generado: 24, consumo: 24, directo: 12, cargado: 10, descargado: 10, perdido: 0, quedaEnBateria: 0, sobra: 2, falta: 2 });
  });
  it('con 81 % de ida y vuelta entran 10, se guardan 9 y salen 8,1', () => {
    // √0,81 = 0,9. Capacidad útil: 10 · 90 % = 9 kWh; entran 9 ÷ 0,9 = 10 y salen 9 · 0,9 = 8,1. Se pierden 1,9.
    expect(dia({ rendimiento_pct: 81, descarga_pct: 90 })).toEqual({ generado: 24, consumo: 24, directo: 12, cargado: 10, descargado: 8.1, perdido: 1.9, quedaEnBateria: 0, sobra: 2, falta: 3.9 });
  });
  it('con 0,5 kW de potencia solo pasan 6 kWh, aunque quepan 10', () => {
    expect(dia({ potencia_kW: 0.5 })).toEqual({ generado: 24, consumo: 24, directo: 12, cargado: 6, descargado: 6, perdido: 0, quedaEnBateria: 0, sobra: 6, falta: 6 });
  });
  it('aislado: 5 kWh al día, 2 días, 80 % de descarga y 81 % de rendimiento piden 13,89 kWh', () => {
    // 5 · 2 ÷ (0,8 · √0,81) = 10 ÷ 0,72 = 13,889
    expect(capacidadAislado({ consumoDia_kWh: 5, autonomia_dias: 2, descarga_pct: 80, rendimiento_pct: 81 }).valor).toBeCloseTo(13.8889, 4);
  });
});

describe('balance del año', () => {
  const casos: [string, Partial<AlmacenamientoFv>][] = [
    ['sin batería', {}], ['con batería', { bateria: BATERIA_INICIAL }], ['aislado', { bateria: { ...BATERIA_INICIAL, capacidad_kWh: 40 }, aislado: true }], ['consumo parejo', { consumo: { mensual_kWh: 900, curva: [...CURVA_PAREJA] }, bateria: BATERIA_INICIAL }]
  ];
  it.each(casos)('%s: cierra', (_, a) => {
    const f = correr(a).valor!;
    expect(f.generado_kWh).toBeCloseTo(anio.ac_kWh, 6);
    expect(f.generado_kWh).toBeCloseTo(f.directo_kWh + f.cargado_kWh + f.sobra_kWh, 6);
    expect(f.consumo_kWh).toBeCloseTo(f.directo_kWh + f.descargado_kWh + f.falta_kWh, 6);
    expect(f.cargado_kWh).toBeCloseTo(f.descargado_kWh + f.perdido_kWh + f.quedaEnBateria_kWh, 6);
    expect(f.mensualFalta_kWh.reduce((x, y) => x + y)).toBeCloseTo(f.falta_kWh, 6);
    expect(f.mensualSobra_kWh.reduce((x, y) => x + y)).toBeCloseTo(f.sobra_kWh, 6);
    expect(Math.min(...f.sobra_W, ...f.falta_W, f.perdido_kWh)).toBeGreaterThanOrEqual(-1e-9);
  });
  it('en cada hora, lo que entra es lo que sale', () => {
    const consumo = consumoHorario_W({ mensual_kWh: 300 }, serie!, -5), f = correr().valor!;
    for (let i = 0; i < serie!.n; i++) expect(Math.abs(anio.ac_W[i] + f.falta_W[i] - consumo[i] - f.sobra_W[i])).toBeLessThan(1e-9);
  });
  it('una batería de 0 kWh, o de 0 kW, es no tener batería', () => {
    const sin = correr().valor!;
    for (const cero of [{ capacidad_kWh: 0 }, { potencia_kW: 0 }, { descarga_pct: 0 }]) {
      const con = correr({ bateria: { ...BATERIA_INICIAL, ...cero } }).valor!;
      for (const k of ['directo_kWh', 'sobra_kWh', 'falta_kWh', 'cubierto_pct'] as const) expect(con[k]).toBe(sin[k]);
      expect(con.cargado_kWh).toBe(0);
    }
  });
  it('más batería nunca cubre menos', () => {
    const cubre = [0, 5, 10, 20, 40].map((capacidad_kWh) => correr({ bateria: { ...BATERIA_INICIAL, capacidad_kWh } }).valor!.cubierto_pct);
    expect(cubre).toEqual([...cubre].sort((a, b) => a - b));
    expect(cubre[4]).toBeGreaterThan(cubre[0] + 20);
  });
});

describe('consumo', () => {
  it('la curva medida suma los 5,62 kWh al día de la tabla IV', () => {
    // La tesis da 168,866 kWh al mes; con 30 días, 5,629. La suma de la tabla queda a menos de 0,2 %.
    expect(CURVA_RESIDENCIAL_W.reduce((a, b) => a + b, 0) / 1000).toBeCloseTo(168.866 / 30, 1);
  });
  it('reparte la factura en el año con la hora legal: a las 19 h consume más que a las 2 h', () => {
    const w = consumoHorario_W({ mensual_kWh: 300 }, serie!, -5);
    expect(w.reduce((a, b) => a + b, 0) / 1000).toBeCloseTo(3600, 6);
    // El primer dato es 00:30 UTC del 1 de enero: 19:30 del día anterior en Colombia.
    expect(w[0]).toBeCloseTo((3600000 / 365) * (329.949 / CURVA_RESIDENCIAL_W.reduce((a, b) => a + b, 0)), 6);
    expect(w[0] / w[7]).toBeCloseTo(329.949 / 118.284, 9);
  });
});

describe('sistema aislado', () => {
  it('sin batería lo dice, y con la recomendada queda casi todo cubierto', () => {
    expect(correr({ aislado: true }).advertencias.join(' ')).toContain('necesita batería');
    const a = { aislado: true, autonomia_dias: 2, consumo: { mensual_kWh: 300 } }, chica = correr({ ...a, bateria: BATERIA_INICIAL });
    // 300 · 12 ÷ 365 = 9,863 kWh al día; 9,863 · 2 ÷ (0,8 · √0,85) = 26,745 kWh.
    expect(chica.valor!.bateriaNecesaria_kWh).toBeCloseTo(26.745, 2);
    expect(chica.advertencias.join(' ')).toContain('hacen falta 26,7 kWh');
    const buena = correr({ ...a, bateria: { ...BATERIA_INICIAL, capacidad_kWh: 27 } });
    expect(buena.valor!.cubierto_pct).toBeGreaterThan(97);
    expect(buena.valor!.falta_kWh).toBeLessThan(chica.valor!.falta_kWh);
  });
  it('los paneles del mes de menos sol cubren ese mes con la batería recomendada', () => {
    const v = correr({ aislado: true, bateria: { ...BATERIA_INICIAL, capacidad_kWh: 27 } }).valor!;
    expect(v.panelesNecesarios_kWp).toBeGreaterThan(1);
    expect(v.panelesNecesarios_kWp).toBeLessThan(5);
  });
});

describe('datos que no sirven', () => {
  it('se rechazan con el motivo', () => {
    expect(correr({ consumo: { mensual_kWh: 0 } }).advertencias[0]).toContain('consumo del mes');
    expect(correr({ consumo: { mensual_kWh: 300, curva: [1, 2, 3] } }).valor).toBeNull();
    expect(correr({ bateria: { ...BATERIA_INICIAL, rendimiento_pct: 0 } }).valor).toBeNull();
    expect(bateriaMala({ ...BATERIA_INICIAL, descarga_pct: 120 })).toContain('100 %');
    expect(simularConsumo(MEDELLIN, new Float64Array(10), 5, { consumo: { mensual_kWh: 300 } }).valor).toBeNull();
  });
});
