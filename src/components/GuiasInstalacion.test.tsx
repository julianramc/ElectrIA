// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import GuiasInstalacion from './GuiasInstalacion';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root;
const volver = vi.fn();
const abrir = () => { caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); act(() => raiz.render(<GuiasInstalacion onVolver={volver} />)); };
const cerrar = () => { act(() => raiz.unmount()); caja.remove(); };
const boton = (t: string) => [...caja.querySelectorAll('button')].find((b) => b.textContent?.includes(t))!;
const paso = (t: string) => [...caja.querySelectorAll('label')].find((l) => l.textContent?.includes(t))!.querySelector('input')!;
beforeEach(() => { localStorage.clear(); volver.mockClear(); abrir(); });
afterEach(cerrar);

it('abre la guía, y lo elegido y lo hecho siguen ahí al volver a abrir la app', () => {
  act(() => boton('Luz exterior con fotocelda').click());
  expect(caja.querySelector('h2')!.textContent).toBe('Luz exterior con fotocelda');
  expect(caja.textContent).toContain('Empalme 3: la salida a la lámpara');
  act(() => paso('Comprueba que el probador sirve').click());
  act(() => paso('En la luminaria').click());
  expect(caja.textContent).not.toContain('la salida a la lámpara');
  cerrar(); abrir();
  act(() => boton('Luz exterior con fotocelda').click());
  expect(paso('En la luminaria').checked).toBe(true);
  expect(paso('Comprueba que el probador sirve').checked).toBe(true);
  expect(caja.querySelector('[role=status]')!.textContent).toMatch(/^1 de \d+ hechos$/);
  act(() => boton('Empezar de nuevo').click());
  expect(paso('Comprueba que el probador sirve').checked).toBe(false);
});

it('el esquema de un paso atenúa lo que no toca', () => {
  act(() => boton('Luz exterior con fotocelda').click());
  const dibujo = [...caja.querySelectorAll('.ed-paso')].find((p) => p.querySelector('label')!.textContent!.includes('el neutro'))!.querySelector('svg')!;
  expect(dibujo.querySelector('[data-hilo="neutro-base"]')!.hasAttribute('data-apagado')).toBe(false);
  expect(dibujo.querySelector('[data-hilo="fase"]')!.hasAttribute('data-apagado')).toBe(true);
});

it('vuelve a la lista y de ahí al inicio; un avance dañado no la tumba', () => {
  localStorage.setItem('electria.guia.fotocelda', '{"elegido":{"red":"otra"},"hechos":7}');
  act(() => boton('Luz exterior con fotocelda').click());
  expect(paso('Sencillo').checked).toBe(true);
  act(() => boton('Todas las guías').click());
  act(() => boton('Volver').click());
  expect(volver).toHaveBeenCalledOnce();
});
