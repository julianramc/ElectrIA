import { describe, expect, it } from 'vitest';
import { barrajeSolar, type PedidoBarraje } from './barrajeSolar';

/** NTC 2050, 705.12(B)(2)(3). Los esperados salen de aplicar el numeral a mano. Los dos casos de 200 A son los de siempre en los
 * manuales del NEC, que tiene la misma regla: barraje y principal de 200 A dejan 40 A; barraje de 225 A con principal de 200 A, 70 A. */

const caso = (p: Partial<PedidoBarraje>) => barrajeSolar({ barraje_A: 125, principal_A: 100, salida_A: 20, ...p });
const v = (p: Partial<PedidoBarraje>) => caso(p).valor!;

describe('barraje con una fuente propia', () => {
  it('en cualquier puesto cuando la suma cabe en el barraje: 1,25 × 20 + 100 = 125 A (literal a)', () => {
    const r = v({});
    expect(r.fuente_A).toBe(25);
    expect(r).toMatchObject({ estado: 'cumple', camino: { literal: 'a', suma_A: 125, limite_A: 125 }, cambios: [] });
    expect(caso({}).advertencias).toEqual([]);
    expect(caso({}).referencias[0].numeral).toBe('705.12(B)(2)(3)(a)');
  });

  it('solo en la punta opuesta entre el 100 % y el 120 %: 1,25 × 30 + 100 = 137,5 A de 150 A (literal b)', () => {
    expect(v({ salida_A: 30, lugar: 'opuesta' })).toMatchObject({ estado: 'cumple', camino: { literal: 'b', suma_A: 137.5, limite_A: 150 } });
    expect(v({ salida_A: 30, lugar: 'opuesta' }).rotulos.join(' ')).toContain('no se puede cambiar de puesto');
    // En una vivienda con el principal en el centro vale en cualquiera de las dos puntas (literal d).
    expect(v({ salida_A: 30, lugar: 'centro' }).camino).toMatchObject({ literal: 'd', limite_A: 150 });
    // Sin saber dónde queda no se da por bueno.
    expect(v({ salida_A: 30 }).estado).toBe('revisar');
    expect(caso({ salida_A: 30 }).advertencias[0]).toContain('punta del barraje opuesta');
    const mal = caso({ salida_A: 30, lugar: 'otro' });
    expect(mal.valor!.estado).toBe('no-cumple');
    expect(mal.valor!.cambios[0]).toContain('Pasar el interruptor de la fuente a la punta');
    expect(mal.valor!.cambios[1]).toContain('138 A o más, con la fuente en cualquier puesto');
  });

  it('regla del 120 % de los manuales: 200/200 A deja 40 A y 225/200 A deja 70 A', () => {
    expect(v({ barraje_A: 200, principal_A: 200 }).salidaMaxima_A * 1.25).toBeCloseTo(40, 9);
    expect(v({ barraje_A: 225, principal_A: 200 }).salidaMaxima_A * 1.25).toBeCloseTo(70, 9);
    expect(v({ barraje_A: 200, principal_A: 200, salida_A: 32, lugar: 'opuesta' }).estado).toBe('cumple');
    expect(v({ barraje_A: 200, principal_A: 200, salida_A: 32.1, lugar: 'opuesta' }).estado).toBe('no-cumple');
  });

  it('el que no cumple dice qué cambiar: 5 kW a 240 V en un tablero de 100 A con principal de 100 A', () => {
    const r = caso({ barraje_A: 100, principal_A: 100, salida_A: 5000 / 240, lugar: 'opuesta', demanda_A: 45 }), c = r.valor!.cambios;
    // 1,25 × 20,83 = 26,04 A; con 100 A suman 126,04 A y el tope es 120 A.
    expect(r.valor).toMatchObject({ estado: 'no-cumple' });
    expect(r.advertencias[0]).toContain('suman 126 A, y el límite es 120 A');
    expect(c[0]).toContain('barraje de 106 A o más y la fuente en la punta opuesta, o de 127 A'); // 126,04 ÷ 1,2 = 105,03
    expect(c[1]).toContain('principal de 90 A'); // 120 − 26,04 = 93,96 A: el normalizado que sigue hacia abajo
    expect(c[2]).toContain('16 A o menos'); // (120 − 100) ÷ 1,25
    expect(c[3]).toContain('705.12(A)');
    expect(r.referencias.map((x) => x.numeral)).toContain('705.12(A)');
  });

  it('no ofrece un principal donde ya no cabe la demanda', () => {
    const c = v({ barraje_A: 100, principal_A: 100, salida_A: 5000 / 240, lugar: 'opuesta', demanda_A: 95 }).cambios.join(' ');
    expect(c).not.toContain('Un principal de');
  });

  it('por la suma de los interruptores, sin el principal, sin importar el puesto (literal c)', () => {
    const r = v({ barraje_A: 100, principal_A: 100, salida_A: 24, lugar: 'otro', interruptores_A: [30, 20, 20, 30] });
    expect(r).toMatchObject({ estado: 'cumple', camino: { literal: 'c', suma_A: 100, limite_A: 100 } });
    expect(r.rotulos.join(' ')).toContain('no puede pasar de 100 A');
    expect(v({ barraje_A: 100, principal_A: 100, salida_A: 24, lugar: 'otro', interruptores_A: [30, 20, 20, 30, 15] }).estado).toBe('no-cumple');
  });

  it('un principal mayor que el barraje, o una demanda que no cabe, no se arregla con ningún camino', () => {
    const r = caso({ barraje_A: 100, principal_A: 110, salida_A: 8, lugar: 'opuesta', interruptores_A: [20] });
    expect(r.valor!.caminos.map((c) => c.estado)).toEqual(['no-cumple', 'no-cumple', 'no-cumple']);
    expect(r.advertencias[0]).toContain('no protege');
    expect(r.valor!.cambios.join(' ')).toContain('Un principal de 100 A');
    expect(caso({ demanda_A: 130 }).valor!.estado).toBe('no-cumple');
  });

  it('sin el dato de la placa no calcula ni lo supone', () => {
    for (const p of [{ barraje_A: NaN }, { principal_A: 0 }, { salida_A: NaN }]) expect(caso(p)).toMatchObject({ valor: null, pasos: [] });
    expect(caso({ barraje_A: NaN }).advertencias[0]).toContain('placa del tablero');
  });
});
