import { afterEach, describe, expect, it } from 'vitest';
import { usarDiccionario } from '../idioma';
import es from '../idioma/es.json';
import { whenText } from './projectStore';

describe('hace cuánto se guardó un proyecto', () => {
  const ahora = new Date(2026, 11, 24, 15, 0).getTime(), min = 60_000;
  afterEach(() => usarDiccionario(null));
  it.each([[0, 'ahora mismo'], [10 * min, 'hace 10 min'], [3 * 60 * min, 'hace 3 h'], [24 * 60 * min, 'ayer'], [3 * 24 * 60 * min, 'hace 3 días']])('hace %i ms: «%s»', (antes, texto) => {
    usarDiccionario(es);
    expect(whenText(ahora - antes, ahora)).toBe(texto);
  });
  it('sin diccionario sigue en inglés', () => expect(whenText(ahora - 10 * min, ahora)).toBe('10 min ago'));
});
