import '../../idioma/activar';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { enColombia, setPerfil } from '../../calc/perfilActivo';
import { GUIAS } from '../../guias';
import { circuitosParaJuntar, juntarCircuitos } from '../../model/tuberias';
import { peorEstado } from '../../orden/circuitos';
import { nombreDe } from '../../orden/mapa';
import { revisar } from '../../orden/pendientes';
import { cambia, casa, fila, TD } from './casa';
import { conNormasCo, contenido, LECCIONES, MODULOS, proyectoDe, queSigue, siguiente, vaHecha } from './index';

beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));

describe('las lecciones', () => {
  it('son 16, van por módulos y en orden', () => {
    expect(LECCIONES).toHaveLength(16);
    expect(new Set(LECCIONES.map((l) => l.id)).size).toBe(16);
    expect(LECCIONES.map((l) => l.modulo)).toEqual(MODULOS.flatMap((m) => LECCIONES.filter((l) => l.modulo === m.id).map(() => m.id)));
    expect(siguiente('c-final')).toBeUndefined();
  });
  it.each(LECCIONES)('«$titulo» explica, practica y pregunta', (l) => {
    const c = contenido(l), textos = c.bloques.flatMap((b) => (b.es === 'texto' || b.es === 'ojo' ? [b.t] : b.es === 'cuenta' ? [b.entonces, ...b.filas.map((f) => f.da)] : b.es === 'lista' ? b.filas.flat() : []));
    expect(c.practica ?? c.ejercicios).toBeTruthy();
    expect(c.preguntas).toHaveLength(2);
    for (const q of c.preguntas) { expect(q.opciones[q.buena], q.p).toBeTruthy(); expect(new Set(q.opciones).size, q.p).toBe(q.opciones.length); }
    for (const t of [...textos, ...c.preguntas.map((q) => q.porque)]) { expect(t, t).not.toMatch(/NaN|undefined|Infinity/); expect(t.length, t).toBeLessThan(420); }
    for (const id of c.guias ?? []) expect(GUIAS.some((g) => g.id === id), id).toBe(true);
    const p = c.practica;
    if (!p) return;
    expect(p.id).toBe(l.id);
    for (const t of p.tareas) { expect(nombreDe(t.en), t.id).toBeTruthy(); expect(t.haz.length, t.haz).toBeLessThan(170); expect(`${t.haz}${t.bien}`).not.toMatch(/NaN|undefined/); }
    // Ninguna tarea viene hecha: hay algo que hacer desde el comienzo.
    const project = proyectoDe(p);
    expect(p.tareas[0].hecha({ project, antes: project, vista: 'projects', guardado: false })).toBe(false);
    expect(project.id).not.toBe(proyectoDe(p).id);
  });
  it('se calculan con las normas de Colombia y dejan las que había', () => {
    setPerfil(undefined);
    expect(conNormasCo(() => enColombia())).toBe(true);
    expect(enColombia()).toBe(false);
  });
});

describe('lo que las lecciones afirman es lo que da el motor', () => {
  it('cinco circuitos en un tubo piden cables más gruesos', () => {
    const p = casa(), ids = circuitosParaJuntar(p, TD).filter((f) => f.phase !== 'RYB').map((f) => f.id), junto = juntarCircuitos(p, TD, ids);
    expect(ids).toHaveLength(5);
    for (const x of ['Tomas de cocina', 'Tomas de cocina 2', 'Lavadora y plancha']) expect(fila(junto, x)).toMatchObject({ cable: '10 AWG', breaker_A: 20 });
    expect(peorEstado(revisar(junto).pendientes)).toBe('cumple');
  });
  it('con LED de 12 W el alumbrado sigue en 14 AWG y 15 A', () => expect(fila(cambia(casa(), 'alumbrado', { vatios: 12 }), 'Alumbrado')).toMatchObject({ cable: '14 AWG', breaker_A: 15 }));
  it('un circuito de 17 A pide 20 A y 12 AWG', () => expect(fila(cambia(casa(), 'tomas', { cantidad: 1, vatios: 1938 }), 'Tomas')).toMatchObject({ cable: '12 AWG', breaker_A: 20 }));
});

it('la lección que sigue es la primera sin hacer', () => {
  expect(queSigue({})!.id).toBe('c-instalacion');
  expect(queSigue({ 'c-instalacion': { practica: true, en: 1 }, 'c-potencia': { marca: 'la-se', en: 1 }, 'c-circuitos': { marca: 'dudosa', en: 1 } })!.id).toBe('c-circuitos');
  expect(queSigue(Object.fromEntries(LECCIONES.map((l) => [l.id, { practica: true as const, en: 1 }])))).toBeUndefined();
  expect(vaHecha({ marca: 'no-la-se', en: 1 })).toBe(false);
});
