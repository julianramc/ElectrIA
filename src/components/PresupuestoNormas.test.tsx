// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import BomView from './docs/BomView';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, caja: HTMLElement, ultimo: Project, aviso = '';
beforeEach(() => { caja = document.createElement('div'); document.body.append(caja); root = createRoot(caja); aviso = ''; act(() => root.render(<Pagina />)); });
afterEach(() => { act(() => root.unmount()); caja.remove(); setPerfil(undefined); });

function Pagina() {
  const [project, setProject] = useState(viviendaEjemplo);
  ultimo = project;
  return <BomView project={project} results={[]} onChange={setProject} onStatus={(m) => { aviso = m; }} />;
}
const escribir = (c: HTMLInputElement | HTMLSelectElement, valor: string) => act(() => {
  const lista = c instanceof HTMLSelectElement;
  Object.getOwnPropertyDescriptor(lista ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(c, valor);
  c.dispatchEvent(new Event(lista ? 'change' : 'input', { bubbles: true }));
  c.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
});
const precio = (cual: string) => caja.querySelector<HTMLInputElement>(`input[aria-label^="${cual}"]`)!;
const campo = (etiqueta: string) => [...caja.querySelectorAll('label.ed-campo')].find((l) => l.textContent!.startsWith(etiqueta))!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
const dato = (nombre: string) => [...caja.querySelectorAll('.ed-datos > div')].find((d) => d.querySelector('dt')!.textContent!.startsWith(nombre))?.querySelector('dd')!.textContent;

describe('presupuesto en pesos', () => {
  it('sin precios lo dice, y no muestra un total de cero', () => {
    expect(caja.textContent).toContain('Aún no hay precios');
    expect(caja.querySelector('.ed-principal')!.textContent).toBe('Faltan datos');
    expect(caja.textContent).not.toMatch(/Margen 0|falta el precio/);
  });
  it('con precios, AIU e IVA suma el total', () => {
    escribir(precio('Suministro: Salida de alumbrado'), '32.000');
    escribir(precio('Instalación: Salida de alumbrado'), '18000');
    expect(dato('Costo directo')).toBe('$ 750.000'); // 15 salidas · 50.000
    escribir(campo('Administración'), '10');
    escribir(campo('Utilidad'), '8');
    escribir(campo('IVA'), 'utilidad');
    expect(dato('IVA')).toBe('$ 11.400'); // 19 % de 60.000
    expect(dato('Total')).toBe('$ 896.400');
    expect(ultimo.boq?.aiu).toEqual({ administracion_pct: 10, utilidad_pct: 8, iva: 'utilidad' });
    expect(caja.textContent).toMatch(/Faltan los precios de \d+ de \d+ ítems/);
  });
  it('un precio que no se entiende no se guarda', () => {
    escribir(precio('Suministro: Salida de alumbrado'), '32,000,5');
    expect(aviso).toContain('No se entiende "32,000,5"');
    expect(precio('Suministro: Salida de alumbrado').value).toBe('');
    expect(ultimo.priceList).toBeUndefined();
  });
});

describe('precios de referencia', () => {
  const boton = (texto: string) => [...caja.querySelectorAll('button')].find((b) => b.textContent === texto)!;
  const usar = () => act(() => boton('Usar precios de referencia').click());
  const origen = (item: string) => precio(`Suministro: ${item}`).closest('li')!.querySelector('.ed-origen')!.textContent!;
  it('con un botón llena lo que falta, y dice qué es estimado y de dónde sale', () => {
    usar();
    expect(ultimo.boq?.referencia).toBe(true);
    expect(caja.textContent).not.toContain('Faltan datos');
    expect(caja.textContent).toMatch(/Van con precio de referencia \d+ de \d+ ítems/);
    expect(precio('Suministro: Salida de alumbrado').value).toBe('7.010'); // caja 1.600 + portalámpara 5.410
    expect(precio('Suministro: Salida de alumbrado').closest('label')!.dataset.origen).toBe('publicado');
    expect(precio('Instalación: Salida de alumbrado').closest('label')!.dataset.origen).toBe('estimado');
    expect(origen('Salida de alumbrado')).toMatch(/^Suministro publicado, instalación estimada.*Electrificadora Capital/);
    expect(ultimo.priceList).toBeUndefined(); // no se guardan como si fueran suyos
  });
  it('el precio propio reemplaza al de referencia, y al borrarlo vuelve', () => {
    usar();
    escribir(precio('Suministro: Salida de alumbrado'), '12.000');
    expect(Object.values(ultimo.priceList!.rates)).toEqual([expect.objectContaining({ rate: 12000 })]);
    expect(precio('Suministro: Salida de alumbrado').closest('label')!.dataset.origen).toBeUndefined();
    expect(origen('Salida de alumbrado')).toMatch(/^Instalación estimada/);
    expect(caja.textContent).toContain('Si tu precio de suministro ya trae la instalación, escribe 0 en Instalación.');
    escribir(precio('Suministro: Salida de alumbrado'), '');
    expect(precio('Suministro: Salida de alumbrado').value).toBe('7.010');
  });
  it('se pueden quitar', () => {
    usar();
    act(() => boton('Quitar los precios de referencia').click());
    expect(ultimo.boq?.referencia).toBeUndefined();
    expect(caja.textContent).toContain('Aún no hay precios');
  });
});
