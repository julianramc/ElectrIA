import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import { AVISO_PREINSPECCION, fechaCorta, preinspeccionHtml } from './preinspeccion';

beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));
const texto = (p: Project) => { const h = preinspeccionHtml(p); return h.slice(h.indexOf('<body')).replace(/<style>.*?<\/style>/gs, '').replace(/<[^>]+>/g, '|').replace(/\s+/g, ' '); };

describe('la lista en PDF', () => {
  const p: Project = { ...viviendaEjemplo(), name: 'Casa <Robledo>', preinspeccion: { fecha: '2026-12-27', reviso: 'Quien revisa', items: { tapa: { estado: 'cumple' }, altura: { estado: 'no-cumple', nota: 'Está a 2,2 m & sin marco' }, escalera: { estado: 'no-aplica' } } } };
  it('lleva proyecto, fecha, quién revisó, tipo de obra y el conteo', () => {
    const t = texto(p);
    for (const x of ['Quien revisa', '27/12/2026', 'Vivienda', 'Cumple: 1. No cumple: 1. No aplica: 1. Sin revisar: 49. Son 52 puntos.']) expect(t).toContain(x);
    expect(preinspeccionHtml(p)).not.toContain('<Robledo>');
  });
  it('cada punto sale con su numeral, su estado y su nota', () => {
    const t = texto(p);
    expect(t).toMatch(/2 m del piso o menos\.\|+L3, 3\.17\.19, literal g\|+No cumple\|+Está a 2,2 m &amp; sin marco/);
    expect(t).toMatch(/El tablero tiene su tapa[^|]*\|+L3, 3\.17\.19, literal e\|+Cumple/);
    expect(t).toContain('L4, 4.3.2.1');
    expect(t.match(/Sin revisar\|/g)).toHaveLength(49);
  });
  it('dice que no reemplaza el dictamen ni la declaración', () => {
    expect(texto(p)).toContain(AVISO_PREINSPECCION);
    expect(AVISO_PREINSPECCION).toMatch(/No es el dictamen .* ni la declaración de cumplimiento/);
  });
  it('lo que el diseño contradice queda escrito, aunque se haya marcado que cumple', () => {
    const q = { ...p, feeders: p.feeders.map((f) => (f.name === 'Tomas cocina' ? { ...f, tierra: undefined } : f)), preinspeccion: { items: { gfci: { estado: 'cumple' as const } } } };
    expect(texto(q)).toContain('El diseño dice que no cumple. En el diseño les falta: Circuito');
  });
  it('una casa no lleva los puntos de media tensión', () => {
    expect(texto(p)).not.toContain('13,2 kV');
    expect(texto({ ...p, preinspeccion: { tipos: ['mt'] } })).toContain('13,2 kV');
  });
  it.each([['2026-12-27', '27/12/2026'], [undefined, ''], ['mañana', '']])('la fecha %s', (f, sale) => expect(fechaCorta(f)).toBe(sale));
});
