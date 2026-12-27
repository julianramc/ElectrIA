import { describe, expect, it } from 'vitest';
import { circuitoCompleto, type PedidoCircuito } from './circuitoCompleto';

const base: PedidoCircuito = { fases: 1, tension_V: 120, activa_kW: 2.16, factorPotencia: 0.9, longitud_m: 10, continua: false, material: 'cobre', tramo: 'ramal', tipoTuberia: 'pvc40', ambiente_C: 30 };

describe('un circuito de punta a punta', () => {
  // A mano: 2,16 kW ÷ 0,9 ÷ 120 V = 20 A. No continua: interruptor de 20 A y 12 AWG en cobre, 240.4(D). Con la Tabla 9 en PVC (R 6,6 y X 0,177 Ω/km),
  // Z = 6,6 × 0,9 + 0,177 × 0,436 = 6,017 Ω/km y a 10 m la caída es 2 × 20 × 6,017 × 10 ÷ 1000 = 2,41 V, el 2,01 %.
  it('cerca del tablero manda la corriente', () => {
    const v = circuitoCompleto(base).valor!;
    expect(v.corriente_A).toBeCloseTo(20, 9);
    expect(v).toMatchObject({ proteccion_A: 20, calibre: '12', calibrePorCorriente: '12', tierra: '12', conductores: 3 });
    expect(v.regulacion.total_pct).toBeCloseTo(2.01, 1);
  });

  // La misma carga a 30 m: 12 AWG da 6,0 %, 10 AWG (R 3,9) da 3,6 % y 8 AWG (R 2,56) da 2,4 %. El 3 % del ramal se cumple desde 8 AWG.
  // La tierra crece igual que las fases, 250.122(B): de 12 a 8 AWG en las dos.
  it('lejos manda la caída, y la tierra crece con las fases', () => {
    const r = circuitoCompleto({ ...base, longitud_m: 30 }), v = r.valor!;
    expect(v).toMatchObject({ proteccion_A: 20, calibre: '8', calibrePorCorriente: '12', tierra: '8' });
    expect(v.regulacion.total_pct).toBeCloseTo(2.38, 1);
    expect(r.advertencias[0]).toContain('Por corriente bastaba 12 AWG');
  });

  // 220 V no es tensión nominal del RETIE, pero es lo que dice la gente: 10 kW trifásicos con 0,9 son 29,16 A. Continua: 1,25 × 29,16 = 36,5 A, interruptor de
  // 40 A y 8 AWG por los terminales de 60 °C (40 A en la Tabla 310.15(B)(16)).
  it('trifásico a 220 V y carga continua', () => {
    const v = circuitoCompleto({ ...base, fases: 3, tension_V: 220, activa_kW: 10, longitud_m: 20, continua: true }).valor!;
    expect(v.corriente_A).toBeCloseTo(29.16, 2);
    expect(v).toMatchObject({ proteccion_A: 40, calibre: '8', conductores: 5 });
    expect(v.regulacion.estado).toBe('cumple');
  });

  it('sin un dato, o si nada alcanza, no inventa', () => {
    expect(circuitoCompleto({ ...base, activa_kW: 0 }).valor).toBeNull();
    expect(circuitoCompleto({ ...base, longitud_m: NaN }).valor).toBeNull();
    const lejos = circuitoCompleto({ ...base, activa_kW: 30, longitud_m: 5000 });
    expect(lejos.valor).toBeNull();
    expect(lejos.advertencias[0]).toContain('más grueso');
  });
});
