import { describe, expect, it } from 'vitest';
import { enLetras } from './enLetras';

// Ortografía de los numerales cardinales: Diccionario panhispánico de dudas (RAE), entrada «cardinales».
describe('enLetras', () => {
  it.each([
    [0, 'cero'], [21, 'veintiún'], [31, 'treinta y un'], [100, 'cien'], [101, 'ciento un'], [516, 'quinientos dieciséis'],
    [1000, 'mil'], [21000, 'veintiún mil'], [100000, 'cien mil'], [1000000, 'un millón'],
    [1250021, 'un millón doscientos cincuenta mil veintiún'], [2000001000, 'dos mil millones mil']
  ])('%d', (n, texto) => expect(enLetras(n)).toBe(texto));
});
