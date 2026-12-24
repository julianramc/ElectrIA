// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import PuestaTierraNormas, { TarjetaPuestaTierra } from './PuestaTierraNormas';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, caja: HTMLElement, ultimo: Project;
beforeEach(() => { caja = document.createElement('div'); document.body.append(caja); root = createRoot(caja); });
afterEach(() => { act(() => root.unmount()); caja.remove(); setPerfil(undefined); });

function Pagina() {
  const [project, setProject] = useState(viviendaEjemplo);
  ultimo = project;
  return <PuestaTierraNormas project={project} onChange={setProject} />;
}
const control = (etiqueta: string) => [...caja.querySelectorAll('label')].find((l) => l.textContent!.includes(etiqueta))!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
const poner = (etiqueta: string, valor: string) => act(() => {
  const c = control(etiqueta), lista = c instanceof HTMLSelectElement;
  Object.getOwnPropertyDescriptor(lista ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(c, valor);
  c.dispatchEvent(new Event(lista ? 'change' : 'input', { bubbles: true }));
});

describe('puesta a tierra en el proyecto', () => {
  it('sin la resistividad no inventa un número; con ella, dice cuántas varillas faltan y el conductor', () => {
    act(() => root.render(<Pagina />));
    expect(caja.querySelector('output')!.textContent).toBe('Faltan datos');
    expect(caja.textContent).not.toContain('NaN');
    poner('Resistividad del terreno', '100');
    expect(ultimo.puestaTierra).toEqual({ resistividad_ohm_m: 100 });
    expect(caja.querySelector('output')!.textContent).toBe('40,43 Ω');
    expect(caja.textContent).toContain('2 varillas con esa separación');
    expect(caja.textContent).toContain('8 AWG en cobre'); // acometida de 3 AWG
    poner('Cantidad de varillas', '2');
    expect(caja.querySelectorAll('.ed-esquema circle')).toHaveLength(2);
  });
  it('con medidas de campo usa la resistividad de diseño', () => {
    act(() => root.render(<Pagina />));
    poner('Medidas en Ω·m', '37; 31,8; 23,3; 18,9; 27,8; 36,4');
    expect(ultimo.puestaTierra!.medidas_ohm_m).toEqual([37, 31.8, 23.3, 18.9, 27.8, 36.4]);
    expect(caja.textContent).toContain('Ω·m con 6 medidas');
  });
  it('una malla compara contacto y paso con lo que aguanta una persona', () => {
    act(() => root.render(<Pagina />));
    poner('Resistividad del terreno', '100');
    poner('Qué vas a construir', 'malla');
    expect(caja.textContent).toContain('Los da el operador de red');
    poner('Corriente que sale por la malla', '1000');
    expect([...caja.querySelectorAll('.ed-medidor-textos')].map((x) => x.firstChild!.textContent)).toEqual(['Tensión de contacto', 'Tensión de paso', 'Resistencia']);
    expect(caja.textContent).toContain('No cumple');
    expect(caja.querySelectorAll('.ed-esquema line')).toHaveLength(6);
    poner('Piso sobre la malla', 'si');
    expect(ultimo.puestaTierra).toMatchObject({ capa_ohm_m: 2500, capa_m: 0.1 });
    expect(caja.textContent).not.toContain('NaN');
  });
});

it('en Cálculos rápidos arranca con dos varillas en 100 Ω·m', () => {
  act(() => root.render(<TarjetaPuestaTierra />));
  expect(caja.querySelector('output')!.textContent).toMatch(/^2\d,\d\d Ω$/);
});
