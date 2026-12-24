// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import ProteccionesNormas from './ProteccionesNormas';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root, actual: Project;
function Marco({ inicial }: { inicial: Project }) {
  const [p, setP] = useState(inicial);
  actual = p;
  return <ProteccionesNormas project={p} onChange={setP} />;
}
beforeEach(() => { setPerfil('co'); caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); act(() => raiz.render(<Marco inicial={viviendaEjemplo()} />)); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); });

const tarjeta = () => caja.querySelector<HTMLElement>('.ed-tarjeta')!;
const lista = (etiqueta: string) => [...caja.querySelectorAll('label.ed-campo')].find((l) => l.querySelector('.ed-etiqueta')!.textContent === etiqueta)!.querySelector('select')!;
const elegir = (etiqueta: string, v: string) => act(() => { const s = lista(etiqueta); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); });
const marcar = (texto: string) => act(() => [...caja.querySelectorAll('.ed-varios label')].find((l) => l.textContent === texto)!.querySelector('input')!.click());

it('empieza en un circuito que la exige y lista los demás', () => {
  expect(tarjeta().querySelector('output')!.textContent).toContain('Sí');
  expect(tarjeta().querySelector('.ed-sello')!.textContent).toBe('Cumple');
  expect(caja.querySelectorAll('.ed-estados li')).toHaveLength(2);
  expect(caja.textContent).toContain('Todos los circuitos que la exigen la tienen.');
});
it('al quitarla no cumple, y un diferencial en el tablero la reemplaza', () => {
  elegir('Protección', 'nada');
  expect(tarjeta().querySelector('.ed-sello')!.textContent).toBe('No cumple');
  expect(caja.textContent).toContain('La exigen 2 de 8 circuitos y a 1 le falta.');
  elegir('Protección', '30');
  expect(tarjeta().querySelector('.ed-sello')!.textContent).toBe('Cumple');
  expect(actual.feeders.find((f) => f.name === 'Tomas cocina')).toMatchObject({ rcdMa: 30, rcbo: true });
});
it('marcar un lugar lo guarda en el circuito', () => {
  const sala = actual.feeders.find((f) => f.name === 'Tomas sala y comedor')!.id;
  elegir('Circuito', sala);
  expect(tarjeta().querySelector('output')!.textContent).toContain('No');
  marcar('Exterior: patio, balcón, jardín o fachada');
  expect(tarjeta().querySelector('output')!.textContent).toContain('Sí');
  expect(actual.feeders.find((f) => f.id === sala)!.tierra).toEqual({ lugares: ['exterior'] });
});
it('la coordinación dice la razón y hasta dónde llega en cortocircuito', () => {
  const s = caja.querySelector('[aria-label="Coordinación por corriente"]')!;
  expect(s.querySelector('output')!.textContent).toContain('4,00');
  expect(s.textContent).toContain('hasta 640 A');
});
