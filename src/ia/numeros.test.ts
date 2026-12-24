import { describe, expect, it } from 'vitest';
import { cuenta, fueDicho, leerNumero, numeralesDe, numerosDe, numerosDichos, numerosSinFuente } from './numeros';

describe('los números de la IA', () => {
  it('lee los números como se escriben aquí', () => {
    expect(['1.500', '13,2', '13.2', '0.85', '12.500,5', '1.234.567', '5 500'].map(leerNumero)).toEqual([1500, 13.2, 13.2, 0.85, 12500.5, 1234567, 5500]);
  });
  it('un numeral y un calibre 1/0 no son cantidades', () => {
    expect(numerosDe('RETIE 3.17.15: ducha de 5.500 W en 1/0 AWG a 18 m')).toEqual([5500, 18]);
    expect(numeralesDe('RETIE 3.17.15 y el 3.2.1; la caída es 2.5 %')).toEqual(['3.17.15', '3.2.1']);
  });
  it('acepta el dato con otra unidad y en palabras', () => {
    const dichos = numerosDichos('una ducha de 5500 W a 220 voltios, trifásica, con doce metros y al 90 %');
    expect(([[5.5, 'potencia_kW'], [220, 'tension_V'], [3, 'fases'], [12, 'longitud_m'], [0.9, 'factor_potencia']] as const).map(([v, k]) => fueDicho(v, dichos, k))).toEqual([true, true, true, true, true]);
    expect([20, 208].map((v) => fueDicho(v, dichos, 'tension_V'))).toEqual([false, false]);
    // «Suelo de 100 Ω·m» no dice que la varilla mida 1 m.
    expect(fueDicho(1, [100], 'longitud_m')).toBe(false);
  });
  it('encuentra los que nadie dio y deja pasar los redondeados', () => {
    expect(numerosSinFuente('Toma 22,9 A con breaker de 30 A en 10 AWG y caída de 1,8 %. A 55 A no sirve.', [22.916, 30, 10, 1.76])).toEqual(['55']);
  });
  it('hace cuentas y no corre otra cosa', () => {
    // A mano: 8 × 100 + 3 × 180 = 1.340; √(3² + 4²) = 5; 2^10 = 1.024.
    expect([cuenta('8*100+3*180'), cuenta('raiz(3^2+4^2)'), cuenta('2^10'), cuenta('(1.500 + 500) / 4')]).toEqual([1340, 5, 1024, 500]);
    expect(['alert(1)', '2+', '1/0', '', 'a+1'].map(cuenta)).toEqual([null, null, null, null, null]);
  });
});
