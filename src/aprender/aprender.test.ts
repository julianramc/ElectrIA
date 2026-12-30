// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { nuevoEnColombia } from '../model/perfil';
import { agregarConjunto, armar } from '../orden/crear';
import { editarCircuito, filasDe } from '../orden/circuitos';
import { pasoDe, PASOS, rutaDe } from '../orden/mapa';
import { newProject } from '../types';
import { AYUDAS, buscarAyuda, NOMBRE_GRUPO } from './comoSeHace';
import { avanzar, type Practica } from './practica';
import { deTipo, PRIMERA_CASA } from './primeraCasa';
import { anotar, leerProgreso } from './progreso';

beforeEach(() => { setPerfil('co'); localStorage.clear(); });
afterEach(() => setPerfil(undefined));

describe('cómo se hace', () => {
  it('cada ayuda está en su paso, lleva a una pantalla que existe y tiene pasos cortos', () => {
    for (const a of AYUDAS) {
      expect(rutaDe(a.vista) ?? (a.vista === 'mas' && 'mas'), a.id).toBeTruthy();
      if (PASOS.some((p) => p.id === a.grupo)) expect(pasoDe(a.vista)?.id, a.id).toBe(a.grupo);
      expect(a.pasos.length, a.id).toBeLessThanOrEqual(3);
      for (const x of a.pasos) expect(x.length, x).toBeLessThan(150);
    }
    expect(new Set(AYUDAS.map((a) => a.id)).size).toBe(AYUDAS.length);
    for (const g of Object.keys(NOMBRE_GRUPO)) expect(AYUDAS.some((a) => a.grupo === g), g).toBe(true);
  });
  it('se busca con las palabras de la obra, sin importar las tildes', () => {
    expect(buscarAyuda('como hago la acometida del medidor').map((a) => a.id)).toEqual(['acometida']);
    expect(buscarAyuda('tuberia').map((a) => a.id)).toContain('tubo');
    expect(buscarAyuda('PRECIOS').map((a) => a.id)).toEqual(['presupuesto', 'respaldo']);
    expect(buscarAyuda('xyz')).toEqual([]);
    expect(buscarAyuda('  ')).toHaveLength(AYUDAS.length);
  });
});

it('una práctica avanza por lo que ya está hecho y no se devuelve', () => {
  const p = newProject('x'), base = { project: p, antes: p, guardado: false };
  const tres: Practica = { id: 'x', titulo: 'x', abre: 'cargas', fin: '', tareas: [['a', 'cargas'], ['b', 'cargas'], ['c', 'design']].map(([id, v]) => ({ id, haz: '', bien: '', en: 'cargas', hecha: (m) => m.vista === v })) };
  expect(avanzar(tres, 0, { ...base, vista: 'projects' })).toBe(0);
  expect(avanzar(tres, 0, { ...base, vista: 'cargas' })).toBe(2);
  expect(avanzar(tres, 2, { ...base, vista: 'projects' })).toBe(2);
  expect(avanzar(tres, 2, { ...base, vista: 'design' })).toBe(3);
});

it('lo que la guía dice de la ducha de 5.500 W es lo que da el motor', () => {
  let p = agregarConjunto(armar(nuevoEnColombia(newProject('x'), '1f3h-120-240'), 'casa'), 'TD-1', 'casa');
  p = editarCircuito(p, deTipo(p, 'ducha')[0].id, { vatios: 5500 });
  const f = filasDe(p, 'TD-1').find((x) => x.nombre === 'Ducha eléctrica')!;
  expect(PRIMERA_CASA.tareas.find((t) => t.id === 'ducha')!.bien).toContain(`${f.breaker_A} A y el cable a ${f.cable}`);
  expect(f.estado).toBe('cumple');
  expect(filasDe(editarCircuito(p, f.id, { breaker_A: 20 }), 'TD-1').find((x) => x.id === f.id)!.estado).toBe('no-cumple');
});

it('el progreso se guarda por separado y aguanta datos dañados', () => {
  anotar('a', { practica: true }, 5);
  anotar('a', { marca: 'dudosa' }, 6);
  expect(leerProgreso()).toEqual({ a: { practica: true, marca: 'dudosa', en: 6 } });
  localStorage.setItem('electria.aprender', '{"a":{"marca":"otra","en":"x"},"b":3}');
  expect(leerProgreso()).toEqual({ a: { en: 0 } });
  localStorage.setItem('electria.aprender', 'nada');
  expect(leerProgreso()).toEqual({});
});
