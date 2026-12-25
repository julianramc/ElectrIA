// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { conductor } from '../calc/co/conductores';
import { juntarCircuitos } from '../model/tuberias';
import type { Feeder, Project } from '../types';
import CamposTuberia from './CamposTuberia';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root;
beforeEach(() => { caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); });

const p = viviendaEjemplo(), acometida = p.feeders.find((f) => f.id === 'ACOMETIDA')!;
const ver = (cambios: Partial<Feeder> = {}, proyecto: Project = p) => { const onCambio = vi.fn(); act(() => raiz.render(<CamposTuberia project={proyecto} f={{ ...acometida, ...cambios }} onCambio={onCambio} />)); return onCambio; };
const elegir = (i: number, v: string) => act(() => { const s = caja.querySelectorAll('select')[i]; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); });

it('propone el tamaño mínimo y dice qué tan lleno queda', () => {
  ver({ cableCsaMm2: conductor('2')!.seccion_mm2, breakerRatingA: 100, cores: 3 });
  // 3 × 74,71 + 32,71 (la tierra crece de 8 a 6 AWG si 2 AWG sobra) o 23,61: cabe en 35 mm.
  expect(caja.querySelectorAll('option')[6].textContent).toBe('Mínimo: 35 mm (1 1/4")');
  expect(caja.textContent).toContain('de 40 %, con 4 conductores');
});
it('guarda solo lo que se cambia y suelta el tamaño al cambiar de tubería', () => {
  const c = ver({ tuberia: { designacion_mm: 53 } });
  elegir(0, 'emt');
  expect(c).toHaveBeenLastCalledWith({ tipo: 'emt' });
  elegir(1, '');
  expect(c).toHaveBeenLastCalledWith(undefined);
  elegir(2, 'THW');
  expect(c).toHaveBeenLastCalledWith({ designacion_mm: 53, aislamiento: 'THW' });
});
it('avisa si el tamaño escogido no alcanza', () => { ver({ tuberia: { designacion_mm: 16 } }); expect(caja.querySelector('small.warn')).not.toBeNull(); });
it('las corridas separadas solo aparecen con conductores en paralelo, y nada fuera de Colombia', () => {
  ver(); expect(caja.querySelector('input')).toBeNull();
  const c = ver({ parallel: 2 });
  act(() => caja.querySelector('input')!.click());
  expect(c).toHaveBeenLastCalledWith({ separadas: true });
  ver({}, { ...p, perfil: undefined }); expect(caja.innerHTML).toBe('');
});
it('si comparte tubería dice con cuáles va, y lo que se escoge aquí es para el trecho que sigue solo', () => {
  const j = juntarCircuitos(p, 'TD-1', ['TD-1-Y1', 'TD-1-R3', 'TD-1-R4']), f = (id: string) => j.feeders.find((x) => x.id === id)!;
  // Van juntos 10 m, hasta la carga más cercana: al de 20 m le quedan 10 y al de 10 m, ninguno.
  const c = ver({ ...f('TD-1-Y1') }, j);
  expect(caja.querySelector('p')!.textContent).toBe('Va en la tubería T1 con 5 y 6. Lo de abajo es la que sigue solo, 10 m.');
  elegir(0, 'emt');
  expect(c).toHaveBeenLastCalledWith({ compartida: f('TD-1-Y1').tuberia!.compartida, tipo: 'emt' });
  ver({ ...f('TD-1-R3') }, j);
  expect(caja.querySelector('p')!.textContent).toBe('Va todo el camino en la tubería T1 con 3 y 6.');
});
it('dice desde qué temperatura se corrige y qué cable pedir', () => {
  const nota = () => [...caja.querySelectorAll('small')].map((x) => x.textContent).find((x) => x!.startsWith('La ampacidad'));
  ver(); expect(nota()).toBe('La ampacidad se corrige desde 90 °C. En tubería enterrada o a la intemperie, el cable debe decir THWN-2.');
  ver({ tuberia: { aislamiento: 'THW' } }); expect(nota()).toBe('La ampacidad se corrige desde 75 °C.');
  // Con un THW en la misma tubería, los de 90 °C también se corrigen desde 75.
  const j = juntarCircuitos({ ...p, feeders: p.feeders.map((f) => (f.id === 'TD-1-R4' ? { ...f, tuberia: { aislamiento: 'THW' as const } } : f)) }, 'TD-1', ['TD-1-Y1', 'TD-1-R4']);
  ver({ ...j.feeders.find((x) => x.id === 'TD-1-Y1')! }, j); expect(nota()).toBe('La ampacidad se corrige desde 75 °C, por los que van con él.');
});
