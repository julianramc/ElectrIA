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

it('muestra los resultados iniciales', () => {
  // 120 V ÷ 14,4 Ω; 120 × 15 × 0,9; 50 kW × (0,75 − 0,32868); 12 AWG en la tabla 8.
  expect([0, 1, 2, 3].map(salida)).toEqual(['8,33 A', '1,62 kW', '21,07 kvar', '3,31 mm²']);
  // 1,25 × 20 = 25 A, que piden 10 AWG; cuatro 12 AWG son 34,3 mm² y al 40 % caben en media pulgada, 73,5 mm².
  expect([4, 5].map(salida)).toEqual(['10 AWG cobre', '16 mm (1/2") ']);
});
it('recalcula al escribir y avisa si falta un dato', () => {
  escribir(0, 0, '240');
  expect(salida(0)).toBe('16,67 A');
  escribir(0, 0, '');
  expect(salida(0)).toBe('Faltan datos');
});
it('calibre y tubería cambian con lo que se escribe', () => {
  escribir(4, 0, '45');
  escribir(4, 2, '4');
  expect(salida(4)).toBe('4 AWG cobre'); // 56,25 A con terminales de 60 °C: 6 AWG da 55
  expect(caja.querySelectorAll('.ed-tarjeta')[4].textContent).toContain('Protección 60 A · tierra 10 AWG');
  escribir(5, 0, '9');
  expect(salida(5)).toBe('21 mm (3/4") ');
});
it('cambia lo que se busca', () => {
  const radios = caja.querySelectorAll<HTMLInputElement>('.ed-tarjeta')[0].querySelectorAll<HTMLInputElement>('input[type=radio]');
  act(() => radios[3].click());
  expect(salida(0)).toBe('1.200,00 W');
});
it('regulación: el ramal inicial y el aviso al alargarlo', () => {
  const tarjeta = caja.querySelectorAll<HTMLElement>('.ed-tarjeta')[6];
  // Acometida: 4 AWG, Z = 1,02 · 0,9 + 0,157 · 0,4359; 60 A, 15 m, 240 V. Ramal: 12 AWG, 12 A, 20 m, 120 V, 2,41 %.
  expect(tarjeta.textContent).toContain('Ramal: 20 m en 12');
  expect(tarjeta.querySelectorAll('.ed-medidor')).toHaveLength(3);
  expect(tarjeta.querySelector('.ed-sello')!.textContent).toBe('Cumple');
  escribir(6, 5, '45');
  expect(tarjeta.querySelector('.ed-sello')!.textContent).toBe('No cumple');
  expect(tarjeta.textContent).toContain('máximo obligatorio de 5 % del RETIE');
});
it('motor: protección, conductor y cambio a monofásico', () => {
  const tarjeta = () => caja.querySelectorAll<HTMLElement>('.ed-tarjeta')[7];
  // 5 hp a 220 V: 15,2 A de tabla; 250 % son 38 A, interruptor de 40 A; conductor para 19 A, 12 AWG.
  expect(tarjeta().querySelector('output')!.textContent).toBe('40 A');
  expect(tarjeta().textContent).toContain('12 AWG, para 19,0 A');
  act(() => tarjeta().querySelectorAll<HTMLInputElement>('input[type=radio]')[0].click());
  expect(tarjeta().querySelector('output')!.textContent).toBe('70 A'); // 28 A a 230 V
});
it('cargador de vehículo: 32 A piden 40 A, 48 A piden 60 A y la gestión de carga limita el alimentador de tres', () => {
  const i = [...caja.querySelectorAll('.ed-tarjeta')].findIndex((t) => t.textContent!.includes('Cargador de vehículo eléctrico')), tarjeta = () => caja.querySelectorAll<HTMLElement>('.ed-tarjeta')[i];
  const salidaDe = () => tarjeta().querySelector('output')!.textContent;
  expect(salidaDe()).toBe('40 A');
  escribir(i, 0, '48');
  expect(salidaDe()).toBe('60 A');
  escribir(i, 0, '32');
  escribir(i, 1, '3');
  expect(tarjeta().textContent).toContain('125 A con 1/0');
  act(() => [...tarjeta().querySelectorAll<HTMLInputElement>('[aria-label="Gestión automática de carga"] input, fieldset input')].find((e) => e.closest('label')?.textContent === 'Sí')!.click());
  escribir(i, 2, '40');
  expect(tarjeta().textContent).toContain('la gestión deja pasar 40 A');
  expect(tarjeta().textContent).toContain('50 A con 6 AWG');
  expect(tarjeta().textContent).toContain('dictamen de inspección');
});
