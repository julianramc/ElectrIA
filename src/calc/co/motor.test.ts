import { describe, expect, it } from 'vitest';
import { circuitoMotor, FUSIBLES_A, potencias, type PedidoMotor } from './motor';

const base: PedidoMotor = { fases: 3, tension_V: 460, potencia_hp: 25, dispositivo: 'interruptor', material: 'cobre', placa_A: 32, factorServicio: true };
const v = (p: Partial<PedidoMotor>) => circuitoMotor({ ...base, ...p }).valor!;

describe('circuito de un motor', () => {
  it('ejemplo D8 de la NTC 2050: 25 hp a 460 V, placa de 32 A y factor de servicio 1,15', () => {
    expect(v({})).toMatchObject({ corriente_A: 34, conductor_A: 42.5, rele_A: 40, proteccion_A: 90 }); // 250 % × 34 = 85 → 90 A
    expect(v({ dispositivo: 'fusible-rapido' })).toMatchObject({ proteccion_A: 110, maximo_A: 125 }); // 102 → 110; hasta 400 %, 125
    expect(v({ dispositivo: 'fusible-retardo' })).toMatchObject({ proteccion_A: 60, maximo_A: 70 }); // 59,5 → 60; hasta 225 %, 70
  });
  it('ejemplo D8: los dos motores de 30 hp, 40 A de tabla y 38 A de placa', () => {
    const m = v({ potencia_hp: 30, placa_A: 38 });
    expect(m).toMatchObject({ corriente_A: 40, conductor_A: 50 });
    expect(m.rele_A).toBeCloseTo(47.5, 10); // la norma lo redondea a 48
  });
  it('ejemplo de EC&M, "Motor Calculations, Part 2": 7½ hp a 230 V', () => {
    // 22 A, conductor de 27,5 A e interruptor de 55 → 60 A. EC&M usa terminales de 75 °C y le basta 10 AWG; con los de 60 °C también (30 A).
    expect(v({ tension_V: 230, potencia_hp: 7.5 })).toMatchObject({ corriente_A: 22, conductor_A: 27.5, calibre: '10', proteccion_A: 60 });
  });
  it('ejemplo de Bussmann, "Fuseology": fusible sin retardo de 10 hp a 208 V', () => {
    // El folleto usa 200 V, 32,2 A y llega a 100 A. A 208 V son 30,8 A: 92,4 → 100 A.
    expect(v({ tension_V: 208, potencia_hp: 10, dispositivo: 'fusible-rapido' })).toMatchObject({ corriente_A: 30.8, proteccion_A: 100 });
  });
  it('monofásico de 1 hp a 115 V y a 230 V', () => {
    expect(v({ fases: 1, tension_V: 120, potencia_hp: 1 })).toMatchObject({ corriente_A: 16, conductor_A: 20, proteccion_A: 40 });
    expect(v({ fases: 1, tension_V: 240, potencia_hp: 1 }).corriente_A).toBe(8);
  });
  it('el relé: 125 % o 115 %, y hasta 140 % o 130 % si no arranca', () => {
    expect(v({ placa_A: 20 })).toMatchObject({ rele_A: 25, releMaximo_A: 28 });
    expect(v({ placa_A: 20, factorServicio: false })).toMatchObject({ rele_A: 23, releMaximo_A: 26 });
    expect(circuitoMotor({ ...base, placa_A: undefined }).advertencias[0]).toContain('placa');
  });
  it('más de 100 A: el interruptor sube solo hasta 300 %', () => expect(v({ potencia_hp: 100, tension_V: 208 })).toMatchObject({ corriente_A: 273, proteccion_A: 700, maximo_A: 800 })); // 682,5 → 700; 819 → 800
  it('dice qué falta en vez de inventar', () => {
    const r = (p: Partial<PedidoMotor>) => circuitoMotor({ ...base, ...p });
    expect(r({ potencia_hp: 4 }).valor).toBeNull();
    expect(r({ tension_V: 380 }).advertencias[0]).toContain('380 V');
    expect(r({ tension_V: 120 }).valor).toBeNull(); // 25 hp no viene a 115 V
    expect(r({ placa_A: 0 }).valor).toBeNull();
    expect(r({}).advertencias.some((a) => a.includes('página 424'))).toBe(true);
  });
  it('la tabla es coherente: 208 V es 1,1 veces 230 V, y 460 V la mitad', () => {
    for (const f of potencias(3)) {
      expect(f.corriente_A['208']! / f.corriente_A['230']!).toBeCloseTo(1.1, 1);
      expect(f.corriente_A['460']! / f.corriente_A['230']!).toBeCloseTo(0.5, 1);
    }
    expect(FUSIBLES_A.slice(0, 6)).toEqual([1, 3, 6, 10, 15, 20]);
  });
});
