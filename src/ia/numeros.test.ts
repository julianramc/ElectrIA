import { describe, expect, it } from 'vitest';
import { cuenta, enSuUnidad, fueDicho, leerNumero, limpiarDicho, medidasDe, numeralesDe, numerosDe, numerosDichos, numerosSinFuente } from './numeros';

describe('los números de la IA', () => {
  it('quita lo que trae una pregunta pegada y no es un dato', () => {
    expect(limpiarDicho('un horno de **5100 vatios** a 19 metros (ej: 10 AWG, 30A)')).toBe('un horno de 5100 vatios a 19 metros');
    expect(limpiarDicho('una casa que consume 630 kilovatios al mes, a $820 el kilowatio')).toBe('una casa que consume 630 kWh al mes, a $820 el kilovatio');
    expect(limpiarDicho('un motor de 780 vatos')).toBe('un motor de 780 vatios');
    expect(numerosDichos('en un circuito de media tensión, sin obstáculos de por medio')).toEqual([]);
  });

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
  it('lee la unidad que se le puso a cada cifra', () => {
    expect(medidasDe('ducha de 5.500 W a 220 voltios, a 18 metros en 12 a 30 °C, suelo de 100 Ω·m, 420 kWh, 30 A, tubo de 20 m² y 3 tomas').map((m) => [m.valor, m.familia, m.escala])).toEqual([
      [5500, 'potencia', 1], [220, 'tensión', 1], [18, 'longitud', 1], [30, 'temperatura', 1], [100, 'resistividad', 1], [420, 'energía', 1000], [30, 'corriente', 1]
    ]);
  });
  it('pasa el dato a la unidad del cálculo y rechaza el que se dijo de otra cosa', () => {
    const q = 'carga de 3500 W a 240 V, y un motor de 3 hp a 25 m', m = medidasDe(q), d = numerosDichos(q), en = (v: number, k: string) => enSuUnidad(v, k, m, d);
    // 3.500 W son 3,5 kW; 3 hp × 745,7 W/hp = 2,237 kW (1 hp = 550 pies·libra por segundo).
    expect([en(3500, 'potencia_kW'), en(3.5, 'potencia_kW'), en(3500, 'potencia_W'), en(3, 'potencia_kW'), en(3, 'potencia_hp'), en(25, 'longitud_m')]).toEqual([3.5, 3.5, 3500, 2.237, 3, 25]);
    // Los 240 son voltios: nadie dijo una potencia de 240.
    expect([en(240, 'potencia_kW'), en(25, 'corriente_A')]).toEqual([undefined, undefined]);
    // Sin unidad no se puede saber, y si otra herramienta dio la misma cifra, sirve.
    expect([enSuUnidad(20, 'longitud_m', medidasDe('a 20 del tablero'), [20]), enSuUnidad(25, 'corriente_A', m, [...d, 25])]).toEqual([20, 25]);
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
