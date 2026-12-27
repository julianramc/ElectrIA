import { describe, expect, it } from 'vitest';
import { circuitoMotorCompleto, type PedidoMotorCompleto } from './circuitoMotorCompleto';
import { tamanoMotor } from './motor';

const base: PedidoMotorCompleto = { fases: 1, tension_V: 120, potencia: 1, unidad: 'hp', longitud_m: 10, dispositivo: 'interruptor', material: 'cobre', factorServicio: false, tramo: 'ramal', tipoTuberia: 'pvc40', ambiente_C: 30 };
const v = (p: Partial<PedidoMotorCompleto>) => circuitoMotorCompleto({ ...base, ...p }).valor!;

describe('el circuito de un motor de punta a punta', () => {
  // A mano, 1 HP a 120 V: 16 A (Tabla 430.248). Conductor de 1,25 × 16 = 20 A, 12 AWG a 60 °C. Interruptor de 2,5 × 16 = 40 A. La tierra de 40 A es 10 AWG
  // (Tabla 250.122), pero no se exige más gruesa que las fases: 12 AWG. Con Z = √(6,6² + 0,177²) = 6,602 Ω/km, a 10 m caen 2 × 16 × 6,602 × 10 ÷ 1000 = 2,11 V, 1,76 %.
  it('monofásico de 1 HP cerca del tablero: manda la corriente', () => {
    expect(v({})).toMatchObject({ corriente_A: 16, conductor_A: 20, proteccion_A: 40, calibre: '12', calibrePorCorriente: '12', tierra: '12', conductores: 3, ajuste_A: 16, soloCortos: true, nombre_hp: '1' });
    expect(v({}).regulacion.total_pct).toBeCloseTo(1.76, 2);
    expect(v({}).tuberia!.tamano.designacion_mm).toBe(16);
  });

  // La misma bomba más lejos. A 25 m, 12 AWG da 4,40 % y 10 AWG (Z = 3,903) da 2,60 %. A 30 m, 10 AWG da 3,12 % y 8 AWG (Z = 2,566), 2,05 %.
  it('al alejarse, la caída obliga a subir el calibre y la protección no cambia', () => {
    expect(v({ longitud_m: 25 })).toMatchObject({ calibre: '10', calibrePorCorriente: '12', tierra: '10', proteccion_A: 40 });
    expect(v({ longitud_m: 25 }).regulacion.total_pct).toBeCloseTo(2.6, 2);
    expect(v({ longitud_m: 30 })).toMatchObject({ calibre: '8', proteccion_A: 40 });
    expect(v({ longitud_m: 30 }).regulacion.total_pct).toBeCloseTo(2.05, 2);
  });

  // 5 HP a 208 V: 16,7 A (Tabla 430.250). Conductor de 20,9 A: 10 AWG. Interruptor de 41,75 → 45 A, y su tierra es 10 AWG. √3 × 16,7 × 3,903 × 20 ÷ 1000 = 2,26 V, 1,09 %.
  it('trifásico de 5 HP: tres fases y tierra, sin neutro, y avisa que su tabla está por confirmar', () => {
    const r = circuitoMotorCompleto({ ...base, fases: 3, tension_V: 208, potencia: 5, longitud_m: 20 });
    expect(r.valor).toMatchObject({ corriente_A: 16.7, proteccion_A: 45, calibre: '10', tierra: '10', conductores: 4 });
    expect(r.valor!.regulacion.total_pct).toBeCloseTo(1.09, 2);
    expect(r.advertencias.join()).toContain('pendiente de confirmar');
  });

  it('ejemplo de EC&M, "Low-Voltage Motors, Voltage Drop, and the NEC": 100 HP a 460 V son 155 A y 2/0 AWG por corriente', () => {
    expect(v({ fases: 3, tension_V: 460, potencia: 100, longitud_m: 183 })).toMatchObject({ conductor_A: 155, calibrePorCorriente: '2/0' });
  });

  it('en un sitio muy caliente el cable sube: a 70 °C, 12 AWG queda en 30 × 0,58 = 17,4 A y no llega a 20', () => {
    expect(v({ ambiente_C: 40 }).calibrePorCorriente).toBe('12');
    expect(v({ ambiente_C: 70 }).calibrePorCorriente).toBe('10');
  });

  it('el dial del guardamotor va con la placa, y avisa si la placa no parece de ese motor', () => {
    expect(v({ placa_A: 13.4 }).ajuste_A).toBe(13.4);
    expect(circuitoMotorCompleto({ ...base, placa_A: 13.4 }).advertencias).toEqual([]);
    expect(circuitoMotorCompleto({ ...base, placa_A: 28 }).advertencias.join()).toContain('mucha más corriente');
  });

  it('sin un dato, o fuera de las tablas, no inventa', () => {
    for (const p of [{ potencia: 0 }, { potencia: 20 }, { longitud_m: NaN }, { tension_V: 380 }, { ambiente_C: 95 }]) expect(circuitoMotorCompleto({ ...base, ...p }).valor, JSON.stringify(p)).toBeNull();
  });
});

describe('la potencia de la placa en HP o en kW', () => {
  const tamano = (potencia: number, unidad: 'hp' | 'kw', fases: 1 | 3 = 3) => tamanoMotor({ fases, potencia, unidad });

  // Los tamaños normalizados en kW de la IEC 60072-1 y su par en HP, como los trae cualquier catálogo (WEG W22): 0,37-½, 0,75-1, 1,5-2, 2,2-3, 3,7-5, 5,5-7½, 7,5-10, 11-15, 37-50, 75-100.
  it.each([[0.37, '1/2'], [0.75, '1'], [1.5, '2'], [2.2, '3'], [3.7, '5'], [5.5, '7 1/2'], [7.5, '10'], [11, '15'], [37, '50'], [75, '100']])('%s kW es el tamaño de %s HP', (kw, hp) => {
    expect(tamano(kw, 'kw')).toMatchObject({ valor: { nombre: hp } });
  });
  it.each([[0.37], [0.75], [1.5], [2.2], [3.7], [5.5], [7.5], [11], [37], [75]])('%s kW cae justo y no avisa', (kw) => { expect(tamano(kw, 'kw').advertencias).toEqual([]); });
  it('4 kW son 5,36 HP: la tabla no los trae, toma 7 ½ y lo dice', () => {
    const r = tamano(4, 'kw');
    expect(r.valor).toEqual({ nombre: '7 1/2', potencia_hp: 7.5 });
    expect(r.pasos[0].valor).toBeCloseTo(5.36, 2);
    expect(r.advertencias[0]).toContain('5,36 HP');
  });
  it('un tamaño en HP sale igual, y uno más grande que la tabla no se inventa', () => {
    expect(tamano(0.5, 'hp', 1)).toMatchObject({ valor: { nombre: '1/2' }, advertencias: [], pasos: [] });
    expect(tamano(15, 'hp', 1).valor).toBeNull();
    expect(tamano(-1, 'hp').valor).toBeNull();
  });
});
