// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { RAMAL_EJEMPLO } from '../calc/co/redAereaProyecto';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import RedAereaNormas from './RedAereaNormas';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, caja: HTMLElement, ultimo: Project;
beforeEach(() => { caja = document.createElement('div'); document.body.append(caja); root = createRoot(caja); });
afterEach(() => { act(() => root.unmount()); caja.remove(); setPerfil(undefined); });

function Pagina({ inicial }: { inicial: Project }) {
  const [project, setProject] = useState(inicial);
  ultimo = project;
  return <RedAereaNormas project={project} onChange={setProject} />;
}
const abrir = (redAerea?: Project['redAerea']) => act(() => root.render(<Pagina inicial={{ ...viviendaEjemplo(), redAerea }} />));
const pulsar = (texto: string, en: ParentNode = caja) => act(() => [...en.querySelectorAll('button')].find((b) => b.textContent!.startsWith(texto))!.click());
const tramo = (n: number) => caja.querySelectorAll<HTMLElement>('.ed-tramos > li')[n];
const poner = (en: ParentNode, etiqueta: string, valor: string) => act(() => {
  const c = [...en.querySelectorAll('label')].find((l) => l.textContent!.startsWith(etiqueta))!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!, lista = c instanceof HTMLSelectElement;
  Object.getOwnPropertyDescriptor(lista ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(c, valor);
  c.dispatchEvent(new Event(lista ? 'change' : 'input', { bubbles: true }));
});
const dato = (nombre: string) => [...caja.querySelectorAll('.ed-datos > div')].find((d) => d.querySelector('dt')!.textContent === nombre)?.querySelector('dd')!.textContent;

describe('red aérea del proyecto', () => {
  it('empieza vacía, y el primer tramo lleva el transformador del proyecto', () => {
    abrir();
    expect(caja.textContent).toContain('Una red se arma por tramos');
    pulsar('Agregar el primer tramo');
    expect(ultimo.redAerea!.tramos).toEqual([{ id: '1', longitud_m: 100, carga_kVA: 25 }]);
    pulsar('Agregar un tramo');
    expect(ultimo.redAerea!.tramos[1]).toEqual({ id: '2', desde: '1', longitud_m: 100, carga_kVA: 0 });
    expect(caja.textContent).not.toMatch(/NaN|undefined/);
  });
  it('el ramal de ejemplo se dibuja con sus cuatro tramos y se puede editar', () => {
    abrir();
    pulsar('Ver un ramal de ejemplo');
    expect(caja.querySelectorAll('.ed-tramos > li')).toHaveLength(4);
    expect(caja.querySelector('svg[role=img]')!.getAttribute('aria-label')).toContain('Red de 4 tramos y 425 kVA');
    poner(tramo(2), 'Carga al final', '400');
    expect(dato('Carga')).toBe('675 kVA');
    poner(tramo(1), 'Conductor', 'Penguin');
    expect(ultimo.redAerea!.tramos[1].conductor).toBe('Penguin');
    poner(tramo(1), 'Conductor', '');
    expect(ultimo.redAerea!.tramos[1]).not.toHaveProperty('conductor');
  });
  it('un tramo no puede salir de los que alimenta, y al quitarlo se empalman', () => {
    abrir(RAMAL_EJEMPLO);
    const opciones = [...tramo(0).querySelector('select')!.options].map((o) => o.value);
    expect(opciones).toEqual(['']);
    pulsar('Quitar el tramo', tramo(1));
    expect(ultimo.redAerea!.tramos.map((t) => [t.id, t.desde])).toEqual([['1', undefined], ['3', '1'], ['4', '1']]);
  });
  it('deja en toda la red el calibre más pequeño que cumple, que nunca baja de 2 AWG', () => {
    abrir(RAMAL_EJEMPLO);
    expect(dato('Calibre mínimo')).toBe('ACSR 2 AWG (Sparrow)');
    pulsar('Usar 2 AWG en toda la red');
    expect(ultimo.redAerea).toMatchObject({ conductor: 'Sparrow' });
    expect(ultimo.redAerea!.tramos.every((t) => !t.conductor)).toBe(true);
    expect(dato('Calibre mínimo')).toContain('el que tienes');
  });
  it('al cambiar a AAAC toma el calibre equivalente', () => {
    abrir(RAMAL_EJEMPLO);
    poner(caja, 'Conductor', 'aaac');
    expect(ultimo.redAerea!.conductor).toBe('Azusa');
  });
  it('muestra las estructuras del ramal y las cambia con el vano y el giro', () => {
    abrir(RAMAL_EJEMPLO);
    const zona = () => caja.querySelector('section[aria-label=Estructuras]')!;
    expect(zona().textContent).toContain('29 suspensiones');
    expect(zona().textContent).toContain('NC-RA2-133, montaje b');
    expect(dato('Retenidas')).toBe('8');
    poner(zona(), 'Vano entre postes', '200');
    expect(ultimo.redAerea!.vano_m).toBe(200);
    expect(zona().textContent).toContain('el vano más largo que sirve es 140 m');
    poner(zona(), 'Vano entre postes', '80');
    poner(tramo(0), 'Giro de la línea', '');
    expect(ultimo.redAerea!.tramos[0]).not.toHaveProperty('angulo_deg');
    expect(zona().textContent).not.toContain('NC-RA2-122, montaje d. Vano de');
    // El último tramo no tiene hacia dónde girar.
    expect(tramo(2).textContent).not.toContain('Giro de la línea');
    expect(caja.textContent).not.toMatch(/NaN|undefined/);
  });
  it('dibuja la retenida del punto que se escoge y cambia con el suelo y el ángulo', () => {
    abrir(RAMAL_EJEMPLO);
    const zona = () => caja.querySelector('section[aria-label=Retenidas]')!, dibujo = () => zona().querySelector('svg[role=img]')!.getAttribute('aria-label')!;
    poner(zona(), 'Ver', '2 fin');
    expect(dibujo()).toContain('Giro al final del tramo 2: retenida de');
    expect(dibujo()).toContain('a 30° con el poste');
    poner(zona(), 'Ángulo con el poste', '45');
    expect(ultimo.redAerea!.retenidas).toEqual({ retenida_deg: 45 });
    // A 45° el ancla queda tan lejos como alto está el amarre: 9,6 m.
    expect(dibujo()).toContain('El ancla queda a 9,6 m y el amarre a 9,6 m');
    poner(zona(), 'Suelo', 'blando');
    expect(zona().textContent).toContain('Suelo blando');
    expect(caja.textContent).not.toMatch(/NaN|undefined/);
  });
});
