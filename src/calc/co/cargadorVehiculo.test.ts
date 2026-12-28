import { describe, expect, it } from 'vitest';
import { cargadorVehiculo, type PedidoCargador } from './cargadorVehiculo';

/** NTC 2050, artículo 625: carga continua, protección de 125 % o más y límite de la gestión de carga. RETIE L3, 3.17.7: conductor a
 * 60 °C o menos, 20 A en vivienda, diferencial de 30 mA. Ampacidades de la columna de 60 °C, Tabla 310.15(B)(16): 8 AWG, 40 A; 6 AWG,
 * 55 A; 4 AWG, 70 A; 1 AWG, 110 A; 1/0, 125 A. */

const caso = (p: Partial<PedidoCargador> = {}) => cargadorVehiculo({ fases: 1, tension_V: 240, tensionTierra_V: 120, corriente_A: 32, cantidad: 1, vivienda: true, exterior: false, longitud_m: 10, material: 'cobre', tipoTuberia: 'pvc40', ambiente_C: 30, ...p });
const v = (p?: Partial<PedidoCargador>) => caso(p).valor!;

describe('cargador de vehículo eléctrico', () => {
  it('32 A piden un circuito de 40 A y 48 A, uno de 60 A (625.41: 1,25 × 32 = 40; 1,25 × 48 = 60)', () => {
    expect(v()).toMatchObject({ proteccion_A: 40, calibrePorCorriente: '8', diferencial_mA: 30, desconexion: false });
    expect(v().potencia_kVA).toBeCloseTo(7.68, 6);
    // Con la columna de 60 °C no alcanza el 6 AWG, que da 55 A.
    expect(v({ corriente_A: 48 })).toMatchObject({ proteccion_A: 60, calibrePorCorriente: '4' });
    expect(caso().referencias.map((r) => r.numeral)).toEqual(expect.arrayContaining(['625.40', '625.41', '625.42', 'Artículo 3.17.7, literal a', 'Artículo 3.17.7, literal l']));
  });

  it('tres de 32 A suman 96 A, y con gestión de carga cuentan los 40 A que deja pasar (625.42)', () => {
    // Sin gestión: 1,25 × 96 = 120 A, protección de 125 A.
    expect(v({ cantidad: 3 }).alimentador).toMatchObject({ corriente_A: 96, suma_A: 96, limitada: false, proteccion_A: 125, calibre: '1/0' });
    // Con gestión: 1,25 × 40 = 50 A. El circuito de cada cargador no cambia.
    const r = v({ cantidad: 3, gestion_A: 40 });
    expect(r.alimentador).toMatchObject({ corriente_A: 40, suma_A: 96, limitada: true, proteccion_A: 50, calibre: '6' });
    expect(r.proteccion_A).toBe(40);
    expect(caso({ cantidad: 3, gestion_A: 40 }).advertencias.join(' ')).toContain('debe quedar fijo');
    expect(caso({ cantidad: 3, gestion_A: 120 }).advertencias.join(' ')).toContain('no cambia nada');
    expect(caso({ cantidad: 3, gestion_A: 20 }).advertencias.join(' ')).toContain('ningún cargador llega a sus 32 A');
    expect(v({ gestion_A: 20 }).alimentador).toBeUndefined();
  });

  it('en una vivienda el circuito no baja de 20 A (RETIE L3, 3.17.7 b)', () => {
    expect(v({ corriente_A: 10, tension_V: 120 })).toMatchObject({ proteccion_A: 20, calibrePorCorriente: '12' });
    expect(caso({ corriente_A: 10, tension_V: 120 }).advertencias.join(' ')).toContain('el mínimo es 20 A');
    expect(v({ corriente_A: 10, tension_V: 120, vivienda: false }).proteccion_A).toBe(15);
  });

  it('el calor del sitio sube el calibre: a 40 °C el 8 AWG lleva 32,8 A sin pasar de 60 °C, y a 45 °C, 28,4 A', () => {
    // Tabla 310.15(B)(2)(a), columna de 60 °C: 0,82 hasta 40 °C y 0,71 hasta 45 °C.
    expect(v({ ambiente_C: 40 }).calibrePorCorriente).toBe('8');
    expect(v({ ambiente_C: 45 }).calibrePorCorriente).toBe('6');
    expect(caso({ ambiente_C: 45 }).pasos.find((x) => x.nombre.includes('sin pasar de 60 °C'))!.valor).toBeCloseTo(55 * 0.71, 6);
    expect(caso({ ambiente_C: 60 }).valor).toBeNull();
  });

  it('pide desconexión con bloqueo por encima de 60 A o de 150 V a tierra (RETIE L3, 3.17.7 d)', () => {
    expect(v({ corriente_A: 60, vivienda: false }).desconexion).toBe(false);
    expect(v({ corriente_A: 63, vivienda: false }).desconexion).toBe(true);
    const r = v({ fases: 3, tension_V: 480, tensionTierra_V: 277, vivienda: false });
    expect(r.desconexion).toBe(true);
    expect(r.requisitos.map((x) => x.ref.numeral)).toContain('Artículo 3.17.7, literal d');
    expect(r.requisitos[0].texto).toContain('las tres fases y el neutro');
  });

  it('una corrida larga sube el calibre por caída, y afuera cambia la altura y pide IP', () => {
    const r = v({ longitud_m: 80 });
    expect(Number(r.calibre)).toBeLessThan(8);
    expect(r.calibrePorCorriente).toBe('8');
    expect(v({ exterior: true }).requisitos.map((x) => x.texto).join(' ')).toMatch(/0,6 m o más del terreno.*IPX4/);
    expect(v().requisitos.map((x) => x.texto).join(' ')).toMatch(/0,45 m o más del piso.*ventilación.*dictamen/);
  });

  it('sin la corriente de la placa no calcula', () => {
    for (const p of [{ corriente_A: NaN }, { corriente_A: 0 }, { cantidad: 1.5 }, { cantidad: 0 }, { gestion_A: 0, cantidad: 2 }]) expect(caso(p).valor).toBeNull();
  });
});
