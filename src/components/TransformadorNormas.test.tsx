// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import TransformadorNormas, { TarjetaTransformador } from './TransformadorNormas';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, caja: HTMLElement, ultimo: Project;
beforeEach(() => { caja = document.createElement('div'); document.body.append(caja); root = createRoot(caja); });
afterEach(() => { act(() => root.unmount()); caja.remove(); setPerfil(undefined); });

function Pagina({ inicial }: { inicial: Project }) {
  const [project, setProject] = useState(inicial);
  ultimo = project;
  return <TransformadorNormas project={project} onChange={setProject} />;
}
const control = (etiqueta: string) => [...caja.querySelectorAll('label')].find((l) => l.textContent!.startsWith(etiqueta))!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
const poner = (etiqueta: string, valor: string) => act(() => {
  const c = control(etiqueta), lista = c instanceof HTMLSelectElement;
  Object.getOwnPropertyDescriptor(lista ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(c, valor);
  c.dispatchEvent(new Event(lista ? 'change' : 'input', { bubbles: true }));
});
const dato = (nombre: string) => [...caja.querySelectorAll('.ed-datos > div')].find((d) => d.querySelector('dt')!.textContent === nombre)?.querySelector('dd')!.textContent;
const boton = () => [...caja.querySelectorAll('button')].find((b) => b.textContent!.startsWith('Usar '));

describe('transformador del proyecto', () => {
  it('abre con la demanda del proyecto y no lo cambia', () => {
    const inicial = viviendaEjemplo();
    act(() => root.render(<Pagina inicial={inicial} />));
    expect(ultimo).toBe(inicial);
    expect(control('Tipo').value).toBe('1');
    expect(dato('En tu proyecto')).toBe('25 kVA, 3,0 % de impedancia, de la red');
    expect(dato('Media tensión')).toContain('Fusible de expulsión de');
    expect(caja.textContent).not.toMatch(/NaN|undefined/);
  });
  it('deja en el proyecto el transformador calculado', () => {
    act(() => root.render(<Pagina inicial={viviendaEjemplo()} />));
    poner('Demanda', '30');
    act(() => boton()!.click());
    expect(ultimo.boards.find((b) => !b.upstreamId)!.supply).toMatchObject({ trafoKva: 37.5, trafoZPct: 3 });
    expect(boton()).toBeUndefined();
    expect(caja.textContent).toContain('ya trabaja con este transformador');
  });
  it('con transformador propio cambia el suyo y no la red', () => {
    const p = viviendaEjemplo(), propio = { ...p, boards: p.boards.map((b) => (b.upstreamId ? b : { ...b, supply: undefined, sourceKva: 15, sourceImpedancePct: 4 })) };
    act(() => root.render(<Pagina inicial={propio} />));
    poner('Demanda', '30');
    act(() => boton()!.click());
    expect(ultimo.boards.find((b) => !b.upstreamId)).toMatchObject({ sourceKva: 37.5, sourceImpedancePct: 3, sourcePkKw: 0.405, sourcePrimaryKv: 7.62, supply: undefined });
  });
});

describe('transformador en cálculos rápidos', () => {
  it('avisa cuando el escogido queda pequeño, y vuelve a los valores del tipo al cambiarlo', () => {
    act(() => root.render(<TarjetaTransformador />));
    poner('Potencia', '30');
    expect(caja.textContent).toContain('Con la demanda de hoy ya queda sobrecargado.');
    poner('Tipo', '1');
    expect(control('Potencia').value).toBe('');
    expect(control('Media tensión').value).toBe('7.62');
    expect(control('Baja tensión').value).toBe('240');
  });
  it('pide factor K cuando hay armónicos y muestra la reserva', () => {
    act(() => root.render(<TarjetaTransformador />));
    poner('Distorsión de corriente', '40');
    expect(dato('Armónicos')).toBe('Pídelo con factor K de 7');
    poner('Carga a futuro', 'reserva');
    expect(control('Reserva').value).toBe('25');
    expect(caja.querySelector('.ed-medidor')!.textContent).toContain('Carga con la reserva');
  });
  it('sin demanda no muestra números', () => {
    act(() => root.render(<TarjetaTransformador />));
    poner('Demanda', '');
    expect(caja.querySelector('.ed-datos')).toBeNull();
    expect(caja.textContent).not.toMatch(/NaN|undefined/);
  });
});
