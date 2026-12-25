// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import GuiasInstalacion from './GuiasInstalacion';

// jsdom no trae WebGL: aquí se prueba la guía y su reemplazo plano; el 3D se arma en src/guias/guias.test.ts.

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
  act(() => paso('En una base').click());
  expect(caja.textContent).not.toContain('la salida a la lámpara');
  cerrar(); abrir();
  act(() => boton('Luz exterior con fotocelda').click());
  expect(paso('En una base').checked).toBe(true);
  expect(paso('Comprueba que el probador sirve').checked).toBe(true);
  expect(caja.querySelector('[role=status]')!.textContent).toMatch(/^1 de \d+ hechos$/);
  act(() => boton('Empezar de nuevo').click());
  expect(paso('Comprueba que el probador sirve').checked).toBe(false);
});

const escribir = (etiqueta: string, texto: string) => {
  const campo = [...caja.querySelectorAll<HTMLElement>('.ed-campo')].find((c) => c.textContent!.startsWith(etiqueta))!.querySelector('input')!;
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(campo, texto); campo.dispatchEvent(new Event('input', { bubbles: true })); });
};

it('en la ducha, los números cambian el cable y los materiales, y siguen ahí al volver', () => {
  act(() => boton('Ducha eléctrica').click());
  const cable = () => caja.querySelector('.ed-principal')!.textContent!.trim();
  expect(cable()).toBe('Faltan datos');
  escribir('Potencia de la ducha', '3,5');
  escribir('Distancia', '5');
  expect(cable()).toBe('10 AWG');
  escribir('Distancia', '25');
  expect(cable()).toBe('6 AWG');
  expect(caja.querySelector('.ed-guia-listas')!.textContent).toContain('6 AWG para la fase y el neutro');
  cerrar(); abrir();
  act(() => boton('Ducha eléctrica').click());
  expect(cable()).toBe('6 AWG');
});

it('si el circuito se sale de la guía, lo dice y no muestra esquema ni pasos', () => {
  act(() => boton('Motor eléctrico').click());
  act(() => paso('120 V').click());
  escribir('Potencia de la placa', '3');
  escribir('Distancia', '20');
  expect(caja.textContent).toContain('Esto ya no cabe en esta guía');
  expect(caja.textContent).toContain('Llama a un electricista');
  expect([caja.querySelector('.ed-guia-dibujo'), caja.querySelector('.ed-guia-pasos')]).toEqual([null, null]);
  escribir('Potencia de la placa', '0,5');
  expect(caja.querySelector('.ed-guia-pasos')).not.toBeNull();
});

it('el esquema de un paso atenúa lo que no toca', () => {
  act(() => boton('Luz exterior con fotocelda').click());
  const dibujo = [...caja.querySelectorAll('.ed-paso')].find((p) => p.querySelector('label')!.textContent!.includes('el neutro'))!.querySelector('svg')!;
  expect(dibujo.querySelector('[data-hilo="neutro-base"]')!.hasAttribute('data-apagado')).toBe(false);
  expect(dibujo.querySelector('[data-hilo="fase"]')!.hasAttribute('data-apagado')).toBe(true);
});

it('si el equipo no puede con el 3D, muestra el esquema plano y lo dice', async () => {
  act(() => boton('Luz exterior con fotocelda').click());
  await vi.waitFor(async () => { await act(async () => { await new Promise((r) => { setTimeout(r, 20); }); }); expect(caja.textContent).toContain('Este equipo no puede mostrar el 3D'); }, { timeout: 15000 });
  expect(caja.querySelector('.ed-guia-dibujo svg.ed-cableado')).not.toBeNull();
  expect(caja.querySelector('canvas')).toBeNull();
  expect(boton('Ver este paso en 3D')).toBeUndefined();
}, 20000);

it('vuelve a la lista y de ahí al inicio; un avance dañado no la tumba', () => {
  localStorage.setItem('electria.guia.fotocelda', '{"elegido":{"red":"otra"},"hechos":7}');
  act(() => boton('Luz exterior con fotocelda').click());
  expect(paso('Sencillo').checked).toBe(true);
  act(() => boton('Todas las guías').click());
  act(() => boton('Volver').click());
  expect(volver).toHaveBeenCalledOnce();
});

it('desde la página Solar abre la guía del sistema con los números del proyecto, y se devuelve a él', () => {
  cerrar();
  caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja);
  act(() => raiz.render(<GuiasInstalacion onVolver={volver} delProyecto={{ guia: 'solar-hibrido', numeros: [{ nombre: 'Paneles', valor: '10 de 550 W' }] }} />));
  expect(caja.querySelector('h2')!.textContent).toBe('Solar híbrido: red y batería');
  expect(caja.textContent).toContain('Los números de tu proyecto');
  expect(caja.textContent).toContain('10 de 550 W');
  act(() => boton('Volver al proyecto').click());
  expect(volver).toHaveBeenCalledOnce();
});

it('una guía abierta desde el inicio no muestra números de ningún proyecto', () => {
  act(() => boton('Solar conectado a la red').click());
  expect(caja.textContent).not.toContain('Los números de tu proyecto');
  expect(caja.textContent).toContain('Antes de comprar');
});
