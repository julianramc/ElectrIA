import { describe, expect, it } from 'vitest';
import { explicarConcepto } from './conceptos';

describe('los conceptos de todos los días', () => {
  it.each([
    ['¿para qué sirve un totalizador?', /protege.*desconecta/i], ['¿qué es la potencia reactiva?', /campo magnético/], ['¿qué es la caída de tensión?', /se pierde/], ['explícame qué es el factor de potencia', /activa/],
    ['¿qué diferencia hay entre un breaker y un fusible?', /una sola vez/], ['¿cuál es la diferencia entre kW y kVA?', /aparente/], ['¿qué es la corriente alterna?', /60 ciclos/], ['oye, ¿para qué sirve el neutro?', /regresa/], ['¿qué son los armónicos?', /frecuencias/]
  ])('%s', (q, dice) => { expect(explicarConcepto(q)).toMatch(dice); });
  it.each(['¿qué es una acometida subterránea en media tensión?', '¿qué es lo mínimo que debe medir la varilla?', '¿para qué sirve la app?', '¿qué diferencia de altura debe haber entre dos líneas?', '¿qué calibre lleva la ducha?'])('%s no es un concepto de la lista', (q) => { expect(explicarConcepto(q)).toBeUndefined(); });
});
