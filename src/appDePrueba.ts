import { act } from 'react';
import { vi } from 'vitest';
import { setPerfil } from './calc/perfilActivo';

/** Para las pruebas que manejan la app completa como lo haría una persona: tocar por el nombre y escribir por la etiqueta. */

export const texto = () => document.body.textContent ?? '';
export const tira = () => document.querySelector('.ap-tira')?.textContent ?? '';
const nombre = (e: Element) => (e.querySelector('b') ?? e).textContent?.trim();
const fuera = (e: Element) => !e.closest('.ap-tira, .or-barra');
/** Los botones y desplegables con ese nombre, fuera de la barra de lugares y de la tira de la práctica. */
export const botones = (t: string) => [...document.querySelectorAll<HTMLElement>('button, summary')].filter((b) => nombre(b) === t && fuera(b));
export async function espera(que: string, listo: () => boolean) {
  const limite = Date.now() + 15000;
  while (!listo()) {
    if (Date.now() > limite) throw new Error(`No llegó: ${que}. En pantalla: ${texto().slice(0, 1200)}`);
    await act(async () => { await new Promise((r) => { setTimeout(r, 20); }); });
  }
}
export async function toca(t: string) { await espera(`«${t}»`, () => botones(t).length > 0); await act(async () => botones(t)[0].click()); }
export async function tocaEnLaTira(t: string) { await act(async () => [...document.querySelectorAll<HTMLElement>('.ap-tira button')].find((b) => b.textContent === t || b.getAttribute('aria-label') === t)!.click()); }

const poner = (e: HTMLInputElement | HTMLSelectElement, v: string) => { const de = e instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement; Object.getOwnPropertyDescriptor(de.prototype, 'value')!.set!.call(e, v); e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true })); };
const campo = (etiqueta: string) => [...document.querySelectorAll('label.ed-campo')].find((l) => l.querySelector('.ed-etiqueta')?.textContent === etiqueta)?.querySelector<HTMLInputElement | HTMLSelectElement>('input, select');
/** Escribe un valor, o lo escoge en una lista por su valor o por el comienzo de su texto, y sale del campo. */
export async function escribe(etiqueta: string, v: string) {
  await espera(`el campo «${etiqueta}»`, () => !!campo(etiqueta));
  const e = campo(etiqueta)!, opcion = e instanceof HTMLSelectElement ? [...e.options].find((o) => o.value === v || o.text.startsWith(v)) : undefined;
  await act(async () => poner(e, opcion?.value ?? v));
  await act(async () => { campo(etiqueta)?.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
}
export async function marca(etiqueta: string) {
  const casilla = () => [...document.querySelectorAll('label')].find((l) => l.textContent?.trim() === etiqueta)?.querySelector<HTMLInputElement>('input[type=checkbox]');
  await espera(`la casilla «${etiqueta}»`, () => !!casilla());
  await act(async () => casilla()!.click());
}

/** Lo que a jsdom le falta para abrir la app. */
export function prepararNavegador() {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView ??= () => {};
  HTMLDialogElement.prototype.showModal ??= function abre(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function cierra(this: HTMLDialogElement) { this.open = false; };
  localStorage.clear(); setPerfil(undefined);
}
