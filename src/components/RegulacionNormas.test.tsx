// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { peoresCasos } from '../calc/co/regulacionProyecto';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import RegulacionNormas from './RegulacionNormas';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root;
beforeEach(() => { setPerfil('co'); caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); });
const pintar = (p: Project, id?: string) => act(() => raiz.render(<RegulacionNormas project={p} f={p.feeders.find((f) => f.id === id)} />));
const textos = (sel: string) => [...caja.querySelectorAll(sel)].map((d) => d.textContent);
const tramos = () => [...caja.querySelector('.ed-columna .ed-datos')!.querySelectorAll('dt')].map((d) => d.textContent);

it('empieza en el circuito más exigido, con sus tramos, los límites y cuáles obligan', () => {
  const p = viviendaEjemplo(), peor = peoresCasos(p).find((c) => c.id === 'interior')!.f;
  pintar(p);
  expect(caja.querySelector('select')!.value).toBe(peor.id);
  expect(tramos()).toEqual(['Acometida', 'Ramal']);
  expect(textos('.ed-medidor-textos span:first-child')).toEqual(['Acometida, obligatorio', 'Alimentadores y ramal, obligatorio', 'Solo el ramal, recomendado']);
  expect(caja.querySelector('.ed-tarjeta-normas')!.textContent).toContain('RETIE L3');
});
it('sigue la fila de la página, y en la lista se puede mirar otro', () => {
  const p = viviendaEjemplo(), otro = p.feeders.find((f) => f.phase === 'R')!.id, lista = () => caja.querySelector('select')!;
  pintar(p, 'ACOMETIDA');
  expect(tramos()).toEqual(['Acometida']);
  act(() => { lista().value = otro; lista().dispatchEvent(new Event('change', { bubbles: true })); });
  expect(tramos()).toEqual(['Acometida', 'Ramal']);
  pintar(p);
  expect(lista().value).toBe(peoresCasos(p).find((c) => c.id === 'interior')!.f.id);
});
it('sin acometida dice cómo ponerla', () => {
  const v = viviendaEjemplo();
  pintar({ ...v, feeders: v.feeders.map((f) => (f.id === 'ACOMETIDA' ? { ...f, tramo: 'alimentador' as const } : f)) });
  expect(caja.textContent).toContain('Falta la acometida');
});
