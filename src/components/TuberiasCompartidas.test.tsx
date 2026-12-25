// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { conductor } from '../calc/co/conductores';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { EMPTY_DATABASE } from '../database/database';
import type { Project } from '../types';
import LoadScheduleView from './docs/LoadScheduleView';

/** Desde el cuadro de cargas: marcar circuitos, ver qué pasaría, juntarlos, cambiar el tubo y separarlos. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root, visto: Project;
function Prueba({ inicial, id }: { inicial: Project; id: string }) {
  const [p, setP] = useState(inicial);
  visto = p;
  return <LoadScheduleView project={p} boardId={id} db={EMPTY_DATABASE} onBoard={() => {}} onChange={(x) => setP(x)} onStatus={() => {}} onSettings={() => {}} />;
}
beforeEach(() => { setPerfil('co'); caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); setPerfil(undefined); });
const abre = (inicial: Project, id = 'TD-1') => act(async () => raiz.render(<Prueba inicial={inicial} id={id} />));
const seccion = () => caja.querySelector('[aria-label="Tuberías compartidas"]');
const boton = (t: string) => [...seccion()!.querySelectorAll('button')].find((b) => b.textContent!.startsWith(t));
const pulsa = (t: string) => act(async () => boton(t)!.click());
const casilla = (t: string) => [...seccion()!.querySelectorAll<HTMLLabelElement>('.ed-varios label')].find((l) => l.textContent!.includes(t))!.querySelector('input')!;
const marca = (...textos: string[]) => textos.reduce((s, t) => s.then(() => act(async () => casilla(t).click())), Promise.resolve());
async function escribe(etiqueta: string, valor: string) {
  const e = [...seccion()!.querySelectorAll('label')].find((l) => l.textContent!.includes(etiqueta))!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor((e instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement).prototype, 'value')!.set!.call(e, valor);
    e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}
const RAMALES = ['Alumbrado zona social', 'Tomas sala', 'Tomas alcobas', 'Tomas cocina', 'Lavadora'];
const mm2 = (c: string) => conductor(c)!.seccion_mm2, circuito = (id: string) => visto.feeders.find((f) => f.id === id)!;

it('muestra lo que pasaría antes de cambiar nada, y junta con un botón', async () => {
  const p = viviendaEjemplo();
  await abre(p);
  await pulsa('Juntar circuitos');
  expect(boton('Juntar')!.disabled).toBe(true);
  await marca(...RAMALES);
  // 5 × 2 = 10 conductores: factor 0,50 de la Tabla 310.15(B)(3)(a).
  expect(seccion()!.querySelector('output')!.textContent).toContain('0,50');
  expect(seccion()!.textContent).toContain('Factor por agrupamiento, con 10 conductores');
  expect(seccion()!.textContent).toContain('Circuito 5, Tomas cocina10 AWG: 20 A en esta tubería, y necesita 20 A. Sube desde 12 AWG');
  expect(seccion()!.textContent).toContain('el cable debe decir THWN-2');
  expect(visto).toBe(p);
  await pulsa('Juntar 5 circuitos');
  expect(visto.boards.find((b) => b.id === 'TD-1')!.tuberias).toMatchObject([{ nombre: 'T1' }]);
  expect(circuito('TD-1-R3').cableCsaMm2).toBe(mm2('10'));
  expect(seccion()!.textContent).toContain('Tubería T1');
  expect(seccion()!.textContent).toContain('Si fuera solo, bastaría 12 AWG');
});

it('cambia tamaño, metros y circuitos, y separar lo deja como estaba', async () => {
  const p = viviendaEjemplo();
  await abre(p);
  await pulsa('Juntar circuitos');
  await marca(...RAMALES);
  await pulsa('Juntar 5');
  await escribe('Tamaño', '16');
  // Tres ramales de 15 A en 12 AWG y dos de 20 A en 10 AWG: 6 × 8,581 + 4 × 13,61 + 8,581 = 114,5 mm² en 183,9 mm²: 62 %.
  expect(seccion()!.querySelector('.ed-medidor')!.textContent).toContain('62 %');
  expect(seccion()!.querySelector('.ed-advertencias')!.textContent).toContain('el máximo es 40 %');
  await escribe('Tamaño', 'auto');
  await escribe('Metros que van juntos', '6');
  expect(visto.boards.find((b) => b.id === 'TD-1')!.tuberias).toMatchObject([{ longitud_m: 6 }]);
  await marca('Tomas cocina', 'Lavadora');
  expect(seccion()!.textContent).toContain('con 6 conductores0,80');
  expect(circuito('TD-1-R3').cableCsaMm2).toBe(mm2('12'));
  await pulsa('Separar');
  expect([visto.boards, visto.feeders]).toEqual([p.boards, p.feeders]);
  expect(boton('Juntar circuitos')).toBeTruthy();
});

it('un calibre puesto a mano queda en rojo y dice dónde cambiarlo', async () => {
  const p = viviendaEjemplo();
  await abre({ ...p, feeders: p.feeders.map((f) => (f.phase ? { ...f, manualSize: true } : f)) });
  await pulsa('Juntar circuitos');
  await marca(...RAMALES);
  await pulsa('Juntar 5');
  expect(seccion()!.textContent).toContain('El calibre está puesto a mano');
  expect(seccion()!.querySelector('.ed-advertencias')!.textContent).toContain('el 12 AWG baja a 15 A y necesita 20 A');
  expect(boton('Subir los calibres')).toBeUndefined();
});

it('no aparece con un solo circuito, ni fuera de Colombia', async () => {
  await abre(viviendaEjemplo(), 'MEDIDOR');
  expect(seccion()).toBeNull();
});
