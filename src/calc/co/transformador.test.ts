import { describe, expect, it } from 'vitest';
import { capacidadTransformador, factorK, factorPerdidas, perdidasTransformador, placas, proteccionTransformador, regulacionTransformador, type Placa } from './transformador';
import { EPM } from '../../norms/operadores';

const placa = (fases: 1 | 3, kVA: number, kV = 13.2): Placa => placas(fases, kV, EPM).find((x) => x.potencia_kVA === kVA)!;

describe('capacidad del transformador', () => {
  // GM-05, anexo A: 32 viviendas de estrato 1 con alumbrado público, 23,228 kVA; 3,1 % al año durante 5 años dan 27,06 kVA.
  it('viviendas: el ejemplo de la GM-05 crece a 27,06 kVA', () => {
    const v = capacidadTransformador({ demanda_kVA: 23.228, fases: 1, primario_kV: 7.62, futuro: { modo: 'crece', tasa_pct: 3.1 } }, EPM).valor!;
    expect(v.futura_kVA).toBeCloseTo(27.06, 2);
    expect(v.placa.potencia_kVA).toBe(37.5); // la guía escoge uno de 30 kVA, que no está entre los monofásicos de la NTC 818
  });
  // GM-05, tablas 13 y 14: 4.855 + 20.000 VA y 30 % de reserva dan 32.312 VA, 45 kVA y 71,8 % de carga.
  it('industria: el ejemplo de la GM-05 pide 45 kVA y queda al 71,8 %', () => {
    const v = capacidadTransformador({ demanda_kVA: 24.855, fases: 3, primario_kV: 13.2, futuro: { modo: 'reserva', reserva_pct: 30 } }, EPM).valor!;
    expect(v.futura_kVA).toBeCloseTo(32.312, 3);
    expect(v.placa.potencia_kVA).toBe(45);
    expect(v.cargaFutura_pct).toBeCloseTo(71.8, 1);
  });
  it('con los de bajas pérdidas de EPM usa la potencia real, y lo avisa', () => {
    const r = capacidadTransformador({ demanda_kVA: 23.228, fases: 1, primario_kV: 7.62, futuro: { modo: 'crece', tasa_pct: 3.1 }, bajasPerdidas: true }, EPM);
    expect(r.valor).toMatchObject({ real_kVA: 37.5, placa: { potencia_kVA: 25 } });
    expect(r.advertencias.join()).toContain('por encima de sus 25 kVA nominales');
  });
  it('dice cuándo no alcanza ninguno, y cuándo la reserva no es la de EPM', () => {
    expect(capacidadTransformador({ demanda_kVA: 300, fases: 1, primario_kV: 7.62, futuro: { modo: 'reserva', reserva_pct: 25 } }, EPM).valor).toBeNull();
    expect(capacidadTransformador({ demanda_kVA: 40, fases: 3, primario_kV: 13.2, futuro: { modo: 'reserva', reserva_pct: 10 } }, EPM).advertencias[0]).toContain('entre 20 % y 30 %');
    expect(capacidadTransformador({ demanda_kVA: 0, fases: 3, primario_kV: 13.2, futuro: { modo: 'reserva', reserva_pct: 25 } }, EPM).valor).toBeNull();
  });
  it('revisa una potencia ya escogida', () => {
    const estado = (potencia_kVA: number) => capacidadTransformador({ demanda_kVA: 40, fases: 3, primario_kV: 13.2, futuro: { modo: 'reserva', reserva_pct: 25 }, potencia_kVA }, EPM).valor?.estado;
    expect([30, 45, 75, 33].map(estado)).toEqual(['no-cumple', 'revisar', 'cumple', undefined]);
  });
  // GM-05, tabla 2. El ejemplo industrial, con 8 % de distorsión, pide K = 4.
  it('factor K según la distorsión de corriente', () => expect([2, 8, 35, 60, 99, 120].map((t) => factorK(t, EPM))).toEqual([1, 4, 7, 13, 20, undefined]));
});

describe('pérdidas del transformador', () => {
  // GM-02, 7.1.1: 75 kVA a 7,62 kV, 61,64 kVA de carga, fp 0,9 y factor de carga 0,636: Fp 0,4739, 227,148 W y 1,2389 %.
  it('el ejemplo de la GM-02 da 1,2389 %', () => {
    expect(factorPerdidas(0.636)).toBeCloseTo(0.4739472, 7);
    const v = perdidasTransformador({ placa: placa(1, 75, 7.62), demanda_kVA: 61.64, factorPotencia: 0.9, factorCarga: 0.636 }, EPM).valor!;
    expect(v.nucleo_W).toBe(210);
    // La guía escribe 227,1481331 W con las cifras que redondeó; con 710 · 0,8219² · 0,4739 dan 227,30.
    expect(v.devanados_W).toBeCloseTo(227.3, 0);
    expect(v.perdidas_pct).toBeCloseTo(1.239, 2);
    expect(v.estado).toBe('cumple');
    expect(v.energia_kWh).toBeCloseTo((8760 * v.total_W) / 1000, 9);
  });
  it('uno grande para su carga pasa del 1,72 %', () => {
    const r = perdidasTransformador({ placa: placa(1, 75, 7.62), demanda_kVA: 15, factorPotencia: 0.9, factorCarga: 0.5 }, EPM);
    expect(r.valor!.estado).toBe('revisar');
    expect(r.advertencias[0]).toContain('queda grande');
  });
  it('un factor mayor que uno no se calcula', () => expect(perdidasTransformador({ placa: placa(3, 45), demanda_kVA: 30, factorPotencia: 1.1, factorCarga: 0.5 }, EPM).valor).toBeNull());
});

describe('regulación del transformador', () => {
  // Chapman, Máquinas eléctricas, ejemplo 2-5: 15 kVA, 2.300/230 V, R = 4,45 Ω y X = 6,45 Ω. Regulación: 2,1 % a 0,8 en atraso y 1,28 % a factor 1.
  it('da lo del ejemplo de Chapman', () => {
    const base_ohm = 2300 ** 2 / 15000, r = (100 * 4.45) / base_ohm, x = (100 * 6.45) / base_ohm;
    const p: Placa = { potencia_kVA: 15, sinCarga_pct: 0, nucleo_W: 0, devanados_W: r * 150, impedancia_pct: Math.hypot(r, x) };
    expect(regulacionTransformador(p, 15, 0.8, EPM).valor!.caida_pct).toBeCloseTo(2.1, 1);
    expect(regulacionTransformador(p, 15, 1, EPM).valor!.caida_pct).toBeCloseTo(1.28, 1);
  });
});

describe('protección del transformador', () => {
  // A mano: 45 kVA a 13,2 kV y 208 V. I1 = 45 / (√3 · 13,2) = 1,968 A; 300 % = 5,9 A, fusible de 6. I2 = 124,9 A; 125 % = 156,1 A, interruptor de 175. Uz 3 %: 4,16 kA.
  it('trifásico de 45 kVA', () => {
    const v = proteccionTransformador({ placa: placa(3, 45), fases: 3, primario_kV: 13.2, secundario_V: 208 }, EPM).valor!;
    expect(v.primaria_A).toBeCloseTo(1.968, 3);
    expect(v.secundaria_A).toBeCloseTo(124.91, 2);
    expect(v).toMatchObject({ fusibleMaximo_A: 6, interruptorBt_A: 175 });
    expect(v.corto_kA).toBeCloseTo(4.164, 3);
    expect(v.limitador_A).toBeUndefined();
  });
  // 25 kVA a 7,62 kV: 3,28 A y 9,84 A de tope, fusible de 10. 240 V: 104,2 A y 130,2 de tope, interruptor de 150.
  it('monofásico de 25 kVA a 7,62 kV', () =>
    expect(proteccionTransformador({ placa: placa(1, 25, 7.62), fases: 1, primario_kV: 7.62, secundario_V: 240 }, EPM).valor).toMatchObject({ fusibleMaximo_A: 10, interruptorBt_A: 150 }));
  // RA8-002, numeral 7: 500 kVA, 40 A; 1.000 kVA, 63 A.
  it('en celda de 13,2 kV trae el fusible limitador de la RA8-002', () => {
    const limitador = (kVA: number) => proteccionTransformador({ placa: placa(3, kVA), fases: 3, primario_kV: 13.2, secundario_V: 440 }, EPM).valor!.limitador_A;
    expect([500, 1000].map(limitador)).toEqual([40, 63]);
    expect(proteccionTransformador({ placa: placa(3, 500, 44), fases: 3, primario_kV: 44, secundario_V: 440 }, EPM).valor!.limitador_A).toBeUndefined();
  });
  it('en un lugar supervisado baja tensión puede llegar al 250 %, sin pasar al tamaño que sigue', () =>
    expect(proteccionTransformador({ placa: placa(3, 45), fases: 3, primario_kV: 13.2, secundario_V: 208, supervisado: true }, EPM).valor!.interruptorBt_A).toBe(300));
});
