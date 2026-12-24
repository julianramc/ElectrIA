// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { boardTotals } from '../calc/summary';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import { EMPTY_DATABASE } from '../database/database';
import LoadScheduleView from './docs/LoadScheduleView';

/** Desde la página Cuadro de cargas: elegir el método, escribir el área y leer la demanda y el factor. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root, visto: Project;
function Prueba({ inicial, id }: { inicial: Project; id: string }) {
  const [p, setP] = useState(inicial);
  visto = p;
  return <LoadScheduleView project={p} boardId={id} db={EMPTY_DATABASE} onBoard={() => {}} onChange={(x) => setP(x)} onStatus={() => {}} onSettings={() => {}} />;
}
beforeEach(() => { setPerfil('co'); caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); setPerfil(undefined); });
const abre = (inicial: Project, id: string) => act(async () => raiz.render(<Prueba inicial={inicial} id={id} />));
const seccion = () => caja.querySelector('[aria-label="Demanda del tablero"]')!;
async function escribe(etiqueta: string, valor: string) {
  const e = [...seccion().querySelectorAll('label')].find((l) => l.textContent!.includes(etiqueta))!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor((e instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement).prototype, 'value')!.set!.call(e, valor);
    e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}

it('elegir la NTC 2050 y escribir el área cambia la demanda y dice el factor', async () => {
  await abre(viviendaEjemplo(), 'TD-1');
  await escribe('Cómo se calcula', 'general');
  expect(seccion().querySelector('output')!.textContent).toBe('Faltan datos');
  await escribe('Área construida', '140');
  // 9.199 VA × 0,56 = 5.170 VA y total 10.728 VA: resuelto a mano en calc/co/demandaTablero.test.ts.
  expect(seccion().querySelector('output')!.textContent).toBe('10,73 kVA');
  expect(seccion().textContent).toContain('9.199 VA × 0,56 = 5.170 VA');
  expect(seccion().textContent).toContain('dos circuitos de 20 A');
  expect(visto.boards.find((b) => b.id === 'TD-1')!.demanda).toEqual({ metodo: 'general', area_m2: 140 });
  // Marcar otro circuito como de cocina quita el aviso y no toca nada más.
  await escribe('Tomas alcobas', 'cocina');
  expect(seccion().textContent).not.toContain('dos circuitos de 20 A');
  expect(visto.feeders.filter((f) => f.claseDemanda === 'cocina')).toHaveLength(2);
  // Volver a los factores de cada circuito deja la demanda de antes.
  await escribe('Cómo se calcula', 'propios');
  expect(boardTotals(visto, 'TD-1').demandKw).toBeCloseTo(12.28, 6);
});

it('EPM pregunta por viviendas, no por área', async () => {
  await abre(viviendaEjemplo(), 'MEDIDOR');
  await escribe('Cómo se calcula', 'epm');
  await escribe('Estrato', 'e234');
  await escribe('Viviendas', '20');
  expect(seccion().textContent).not.toContain('Área construida');
  // 20 viviendas de estrato 3 o 4: 18,28 kVA (RA8-009 de 2017, tabla 1).
  expect(seccion().querySelector('output')!.textContent).toBe('18,28 kVA');
});

it('un proyecto IEC no muestra esta tarjeta', async () => {
  setPerfil(undefined);
  await abre({ ...viviendaEjemplo(), perfil: undefined, supplySystem: undefined }, 'TD-1');
  expect(caja.querySelector('[aria-label="Demanda del tablero"]')).toBeNull();
});
