import { describe, expect, it } from 'vitest';
import { EJEMPLO, ejemploCaida } from './ejemploCaida';
import { rOperatingOhmPerKm } from './electrical';

// Esperado a mano: monofásico con fp 1, ΔV = 2 · I · L · R / 1000, con la R del catálogo a temperatura de trabajo.
const aMano = (i: number, l: number) => ((2 * i * l * rOperatingOhmPerKm(4)) / 1000 / 120) * 100;

describe('ejemplo de caída para /estilo', () => {
  it.each([[8, 30], [15, 20], [32, 45]])('%d A y %d m coinciden con la fórmula a mano', (i, l) => {
    expect(ejemploCaida(i, l).valor.caida_pct).toBeCloseTo(aMano(i, l), 9);
    expect(ejemploCaida(i, l).pasos[2].valor).toBe(ejemploCaida(i, l).valor.caida_pct);
  });

  it('da los tres veredictos alrededor del límite de ejemplo', () => {
    const porAmperio = aMano(1, 30);
    const en = (pct: number) => ejemploCaida(pct / porAmperio, 30).estado;
    expect([en(1), en(EJEMPLO.revisarDesde_pct + 0.01), en(EJEMPLO.limite_pct + 0.01)]).toEqual(['cumple', 'revisar', 'no-cumple']);
  });

  it('no inventa un número con entradas inválidas', () => {
    for (const [i, l] of [[NaN, 30], [-1, 30], [8, NaN]]) {
      expect(ejemploCaida(i, l).valor.caida_pct).toBeNaN();
      expect(ejemploCaida(i, l).pasos).toEqual([]);
    }
  });
});
