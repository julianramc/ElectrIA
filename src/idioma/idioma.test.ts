import { afterEach, describe, expect, it } from 'vitest';
import es from './es.json';
import { enEspanol, tr, usarDiccionario } from '.';
import { fmtDate } from '../util/format';

// Los valores esperados son textos escritos a mano aquí y en es.json; no hay cálculo eléctrico.
afterEach(() => usarDiccionario(null));

const marcas = (s: string) => [...new Set(s.match(/\{\d+\}/g) ?? [])].sort();

describe('idioma', () => {
  it('sin diccionario deja el texto original', () => {
    expect(enEspanol()).toBe(false);
    expect(tr('Create project')).toBe('Create project');
    expect(tr`Board ${'MDB-1'} opened`).toBe('Board MDB-1 opened');
  });

  it('traduce, conserva los espacios de los extremos y deja en inglés lo que falta', () => {
    usarDiccionario({ Board: 'Tablero' });
    expect(tr(' Board ')).toBe(' Tablero ');
    expect(tr('Missing text')).toBe('Missing text');
  });

  it('pone los valores donde los pide la traducción, sin reinterpretar lo que escribió el usuario', () => {
    usarDiccionario({ '{0} on {1}': 'En {1}: {0}' });
    expect(tr`${'$& {1}'} on ${'DB-1'}`).toBe('En DB-1: $& {1}');
  });

  it('resuelve el plural con la «s» que trae el inglés', () => {
    usarDiccionario({ '{0} open comment{1}': '{0} comentario(s) abierto(s){1}', '{0} plan sheet{1}': '{0} hoja(s) de planta{1}', '{0} issue{1}': '{0} emisión(es){1}', 'Level{0}': 'Nivel(es) con {0}' });
    const n = (k: number) => (k === 1 ? '' : 's');
    expect([1, 3].map((k) => tr`${k} open comment${n(k)}`)).toEqual(['1 comentario abierto', '3 comentarios abiertos']);
    expect([1, 3].map((k) => tr`${k} plan sheet${n(k)}`)).toEqual(['1 hoja de planta', '3 hojas de planta']);
    expect([1, 3].map((k) => tr`${k} issue${n(k)}`)).toEqual(['1 emisión', '3 emisiones']);
    expect(tr`Level${'TD-1'}`).toBe('Nivel(es) con TD-1');
  });

  it('las traducciones no piden valores que el texto original no tiene', () => {
    expect(Object.entries(es).filter(([k, v]) => marcas(v).some((m) => !marcas(k).includes(m)))).toEqual([]);
  });

  it('ninguna traducción está vacía ni su clave tiene espacios en los extremos', () => {
    expect(Object.entries(es).filter(([k, v]) => !v.trim() || k !== k.trim())).toEqual([]);
  });

  it('escribe las fechas en español solo con el español activo', () => {
    expect(fmtDate('2026-08-01')).toBe('1 Aug 2026');
    usarDiccionario(es);
    expect(fmtDate('2026-08-01')).toBe('1 ago 2026');
  });
});
