// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import HerramientasBolsillo from './HerramientasBolsillo';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root;
beforeEach(() => { caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); act(() => raiz.render(<HerramientasBolsillo />)); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); });

const salida = (i: number) => caja.querySelectorAll('output')[i].textContent;
const escribir = (tarjeta: number, campo: number, v: string) => act(() => {
  const c = caja.querySelectorAll('.ed-tarjeta')[tarjeta].querySelectorAll<HTMLInputElement>('input.ed-numero')[campo];
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(c, v);
  c.dispatchEvent(new Event('input', { bubbles: true }));
});

it('muestra los cuatro resultados iniciales', () => {
  // 120 V ÷ 14,4 Ω; 120 × 15 × 0,9; 50 kW × (0,75 − 0,32868); 12 AWG en la tabla 8.
  expect([0, 1, 2, 3].map(salida)).toEqual(['8,33 A', '1,62 kW', '21,07 kvar', '3,31 mm²']);
});
it('recalcula al escribir y avisa si falta un dato', () => {
  escribir(0, 0, '240');
  expect(salida(0)).toBe('16,67 A');
  escribir(0, 0, '');
  expect(salida(0)).toBe('Faltan datos');
});
it('cambia lo que se busca', () => {
  const radios = caja.querySelectorAll<HTMLInputElement>('.ed-tarjeta')[0].querySelectorAll<HTMLInputElement>('input[type=radio]');
  act(() => radios[3].click());
  expect(salida(0)).toBe('1.200,00 W');
});
