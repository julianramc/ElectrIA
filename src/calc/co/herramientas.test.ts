import { describe, expect, it } from 'vitest';
import { corregirFactorPotencia, corrienteDeCarga, energiaDelMes, leyOhm, potencia, seccionDeCalibre } from './herramientas';

describe('ley de Ohm', () => {
  // Hecho a mano: 120 V sobre 14,4 Ω son 8,3333 A y 1000 W.
  const punto = { tension_V: 120, corriente_A: 120 / 14.4, resistencia_ohm: 14.4, potencia_W: 1000 };
  const claves = Object.keys(punto) as (keyof typeof punto)[];
  for (const a of claves) for (const b of claves.slice(claves.indexOf(a) + 1)) {
    it(`con ${a} y ${b} salen las otras dos`, () => {
      const r = leyOhm({ [a]: punto[a], [b]: punto[b] });
      for (const k of claves) expect(r.valor![k]).toBeCloseTo(punto[k], 6);
      expect(r.pasos).toHaveLength(2);
    });
  }
  it('sin dos datos válidos no inventa', () => {
    expect(leyOhm({ tension_V: 120 }).valor).toBeNull();
    expect(leyOhm({ tension_V: 120, resistencia_ohm: 0 }).valor).toBeNull();
    expect(leyOhm({ tension_V: NaN, corriente_A: 2 }).valor).toBeNull();
  });
});

describe('potencia', () => {
  // A mano: 240 × 50 ÷ 1000 = 12 kVA; × 0,8 = 9,6 kW; triángulo 3-4-5: 7,2 kvar.
  it('monofásica', () => expect(potencia({ fases: 1, tension_V: 240, corriente_A: 50, factorPotencia: 0.8 }).valor).toEqual({ aparente_kVA: 12, activa_kW: expect.closeTo(9.6, 9), reactiva_kvar: expect.closeTo(7.2, 9) }));
  // A mano: √3 × 208 × 100 ÷ 1000 = 36,027 kVA.
  it('trifásica', () => expect(potencia({ fases: 3, tension_V: 208, corriente_A: 100, factorPotencia: 1 }).valor).toEqual({ aparente_kVA: expect.closeTo(36.0267, 4), activa_kW: expect.closeTo(36.0267, 4), reactiva_kvar: 0 }));
  // La vuelta de los dos casos de arriba, más uno de los libros: 10 kW trifásicos a 220 V con 0,9 son 29,16 A.
  it('corriente desde la potencia', () => {
    expect(corrienteDeCarga({ fases: 1, tension_V: 240, activa_kW: 9.6, factorPotencia: 0.8 }).valor).toEqual({ corriente_A: expect.closeTo(50, 9), aparente_kVA: expect.closeTo(12, 9) });
    expect(corrienteDeCarga({ fases: 3, tension_V: 208, activa_kW: 36.0267, factorPotencia: 1 }).valor!.corriente_A).toBeCloseTo(100, 3);
    expect(corrienteDeCarga({ fases: 3, tension_V: 220, activa_kW: 10, factorPotencia: 0.9 }).valor!.corriente_A).toBeCloseTo(29.16, 2);
    expect(corrienteDeCarga({ fases: 3, tension_V: 220, activa_kW: 0, factorPotencia: 0.9 }).valor).toBeNull();
    expect(corrienteDeCarga({ fases: 3, tension_V: 220, activa_kW: 1, factorPotencia: 1.1 }).valor).toBeNull();
  });
  it('rechaza un factor de potencia mayor que 1', () => expect(potencia({ fases: 1, tension_V: 120, corriente_A: 1, factorPotencia: 1.2 }).valor).toBeNull());
});

describe('factor de potencia', () => {
  // A mano: tan(acos 0,8) = 0,75 y tan(acos 0,6) = 1,3333. 100 kW: 133,33 − 75 = 58,33 kvar; 166,67 → 125 kVA.
  it('condensadores de 0,6 a 0,8', () => expect(corregirFactorPotencia({ activa_kW: 100, actual: 0.6, deseado: 0.8 }).valor).toEqual({ condensador_kvar: expect.closeTo(58.3333, 4), antes_kVA: expect.closeTo(166.6667, 4), despues_kVA: expect.closeTo(125, 9) }));
  // Hasta 1 se compensa toda la reactiva: 75 kvar.
  it('de 0,8 a 1', () => expect(corregirFactorPotencia({ activa_kW: 100, actual: 0.8, deseado: 1 }).valor!.condensador_kvar).toBeCloseTo(75, 9));
  it('si ya cumple da cero y lo dice', () => {
    const r = corregirFactorPotencia({ activa_kW: 100, actual: 0.95, deseado: 0.9 });
    expect(r.valor!.condensador_kvar).toBe(0);
    expect(r.advertencias).toHaveLength(1);
  });
  it('rechaza datos fuera de rango', () => expect(corregirFactorPotencia({ activa_kW: 100, actual: 0, deseado: 0.9 }).valor).toBeNull());
});

// NTC 2050 segunda actualización, capítulo 9, tabla 8, página 962.
describe('AWG a mm²', () => {
  it.each([['14', 2.08], ['12', 3.31], ['8', 8.367]])('%s AWG', (calibre, seccion) => {
    const r = seccionDeCalibre(calibre);
    expect(r.valor!.seccion_mm2).toBe(seccion);
    expect(r.referencias[0].numeral).toContain('Tabla 8');
  });
  it('un calibre que no existe no se estima', () => expect(seccionDeCalibre('13').valor).toBeNull());
});

describe('energía del mes', () => {
  // A mano: 1.500 W × 2 h × 30 días = 90 kWh; a 800 $/kWh son 72.000 $.
  it('con tarifa da también el costo', () => expect(energiaDelMes({ potencia_W: 1500, horasDia: 2, diasMes: 30, tarifa_COPkWh: 800 }).valor).toEqual({ energia_kWh: 90, costo_COP: 72000 }));
  // Diez bombillos de 9 W, 5 horas, 30 días: 13,5 kWh.
  it('sin tarifa no inventa el costo', () => expect(energiaDelMes({ potencia_W: 90, horasDia: 5, diasMes: 30 }).valor).toEqual({ energia_kWh: 13.5 }));
  it('un día no tiene 25 horas', () => expect(energiaDelMes({ potencia_W: 90, horasDia: 25, diasMes: 30 }).valor).toBeNull());
});
