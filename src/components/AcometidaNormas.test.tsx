// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import AcometidaNormas, { TarjetaAcometida } from './AcometidaNormas';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, caja: HTMLElement, ultimo: Project;
beforeEach(() => { caja = document.createElement('div'); document.body.append(caja); root = createRoot(caja); });
afterEach(() => { act(() => root.unmount()); caja.remove(); setPerfil(undefined); });

function Pagina() {
  const [project, setProject] = useState(viviendaEjemplo);
  ultimo = project;
  return <AcometidaNormas project={project} onChange={setProject} />;
}
const poner = (etiqueta: string, valor: string) => act(() => {
  const c = [...caja.querySelectorAll('label')].find((l) => l.textContent!.includes(etiqueta))!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
  const lista = c instanceof HTMLSelectElement;
  Object.getOwnPropertyDescriptor(lista ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(c, valor);
  c.dispatchEvent(new Event(lista ? 'change' : 'input', { bubbles: true }));
});
const dato = (nombre: string) => [...caja.querySelectorAll('.ed-datos > div')].find((d) => d.querySelector('dt')!.textContent === nombre)?.querySelector('dd')!.textContent;

describe('acometida de EPM en el proyecto', () => {
  it('abre con los datos del proyecto, sin escribir nada', () => {
    act(() => root.render(<Pagina />));
    expect(ultimo.acometidaEpm).toBeUndefined();
    expect(dato('Medida')).toBe('Directa');
    expect(dato('Medidor')).toContain('monofásico trifilar, 240 V');
    expect(dato('En tu proyecto')).toContain('Alcanza');
    expect(caja.textContent).not.toMatch(/NaN|undefined/);
  });
  it('con más carga pasa a semidirecta, con sus transformadores', () => {
    act(() => root.render(<Pagina />));
    poner('Carga instalada', '45');
    poner('Demanda', '40');
    expect(ultimo.acometidaEpm).toEqual({ instalada_kVA: 45, demanda_kVA: 40 });
    expect(dato('Medida')).toBe('Semidirecta');
    expect(dato('Transformadores')).toBe('2 de 200/5 A, clase 0,5. También sirven de 150 A');
    expect(dato('En tu proyecto')).toContain('EPM pide');
  });
  it('subterránea muestra la tubería, y una vía baja no cumple', () => {
    act(() => root.render(<Pagina />));
    poner('Altura si cruza una vía', '5');
    expect(caja.querySelector('.ed-estados')!.textContent).toContain('No cumple');
    poner('Tendido', 'subterranea');
    expect(dato('Tubería')).toBe('PVC tipo 40 de 27 mm (1")');
    expect(caja.querySelector('.ed-estados')!.textContent).not.toContain('Sobre la vía');
  });
  it('con varios medidores dice dónde va el tablero', () => {
    act(() => root.render(<Pagina />));
    poner('Medidores en esta acometida', '8');
    expect(caja.textContent).toContain('Tablero para 8 medidores');
    expect(caja.textContent).toContain('Demanda de todas las cuentas');
  });
});

it('en Cálculos rápidos arranca con una casa de 8 kVA', () => {
  act(() => root.render(<TarjetaAcometida />));
  expect(caja.querySelector('output')!.textContent).toBe('6 AWG');
  expect(dato('Interruptor')).toBe('45 A, 2 polos, desde 6 kA');
});
