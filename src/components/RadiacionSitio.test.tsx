// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DatosSolares } from '../calc/fv/datosSolares';
import RadiacionSitio from './RadiacionSitio';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root;
const estado = vi.fn();
function Prueba() {
  const [d, setD] = useState<DatosSolares>();
  return <RadiacionSitio datos={d} onCambio={setD} onEstado={estado} />;
}
beforeEach(() => { estado.mockClear(); caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); act(() => raiz.render(<Prueba />)); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); });
const salida = () => caja.querySelector('output')!.textContent;

it('sin datos lo dice, y al elegir Medellín muestra 1.837 kWh/m² y de dónde salen', async () => {
  expect(salida()).toBe('Faltan datos');
  const lista = caja.querySelector('select')!;
  await act(async () => { lista.value = 'medellin'; lista.dispatchEvent(new Event('change', { bubbles: true })); });
  await vi.waitFor(() => expect(salida()).toBe('1.837 kWh/m²'));
  expect(lista.value).toBe('medellin');
  expect(caja.querySelector('dl')!.textContent).toContain('Año típico, NSRDB GOES 4.0.0');
  expect(caja.querySelector('dl')!.textContent).toContain('6,25° N, 75,54° O, 1.606 m');
  expect(estado).toHaveBeenCalledWith('Datos de radiación de Medellín, Antioquia guardados en el proyecto.');
});

it('un archivo que no sirve dice por qué y no cambia nada', async () => {
  const campo = caja.querySelector<HTMLInputElement>('input[type=file]')!;
  Object.defineProperty(campo, 'files', { value: [new File(['hola'], 'notas.csv')] });
  Object.defineProperty(campo, 'value', { value: '', writable: true });
  await act(async () => { campo.dispatchEvent(new Event('change', { bubbles: true })); });
  await vi.waitFor(() => expect(caja.querySelector('[role=alert]')?.textContent).toContain('No reconozco el archivo'));
  expect(salida()).toBe('Faltan datos');
});
