// @vitest-environment jsdom
import './idioma/activar';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { escribe, espera, prepararNavegador, texto, tira, toca, tocaEnLaTira } from './appDePrueba';
import { PRIMERA_CASA } from './aprender/primeraCasa';
import { leerProgreso } from './aprender/progreso';
import { setPerfil } from './calc/perfilActivo';

/** La guía de uso se puede terminar: la app real, haciendo lo que dice cada tarea con los nombres que señala. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 60000 });

let host: HTMLDivElement, root: Root;

const HACER: Record<string, () => Promise<void>> = {
  crear: async () => { await toca('Diseñar una instalación'); await toca('Crear y escribir circuitos'); },
  circuitos: () => toca('Empezar con los de una casa'),
  ducha: async () => { await toca('Ducha eléctrica'); await escribe('Cada una', '5500'); },
  aire: async () => { await toca('Agregar circuito'); await escribe('Qué alimenta', 'aire'); await toca('Agregar'); },
  mano: async () => { await toca('Ducha eléctrica'); await escribe('Breaker', '20'); },
  arreglar: async () => { await toca('Revisar'); await toca('Que lo escoja la app'); },
  unifilar: () => toca('Unifilar'),
  acometida: () => toca('Acometida'),
  portada: async () => { await toca('Datos'); for (const x of ['Propietario', 'Dirección o lote', 'Quién diseña']) await escribe(x, 'Prueba'); },
  memoria: async () => { await toca('Entregar'); await toca('Memoria'); },
  presupuesto: async () => { await toca('Presupuesto'); await toca('Usar precios de referencia'); },
  guardar: async () => { await act(async () => document.querySelector<HTMLElement>('.or-guardar')!.click()); }
};

beforeEach(() => { prepararNavegador(); host = document.body.appendChild(document.createElement('div')); });
afterEach(() => { act(() => root.unmount()); host.remove(); document.body.innerHTML = ''; vi.unstubAllGlobals(); setPerfil(undefined); });

it('«Tu primera casa» se hace completa, y cada tarea señala algo que está en la pantalla', async () => {
  await act(async () => { root = createRoot(host); root.render(<App />); });
  await espera('el inicio', () => texto().includes('Haz tu primera casa'));
  await toca('Empezar');
  const n = PRIMERA_CASA.tareas.length;
  for (const [i, t] of PRIMERA_CASA.tareas.entries()) {
    await espera(`la tarea ${t.id}`, () => tira().includes(`${i + 1} de ${n}`));
    expect(tira()).toContain(t.haz);
    await espera(`la señal de ${t.id}`, () => !!document.querySelector('[data-ap-toca]'));
    await HACER[t.id]();
  }
  await espera('el final', () => tira().includes('Terminada'));
  expect(tira()).toContain(PRIMERA_CASA.fin);
  expect(leerProgreso()['primera-casa']).toMatchObject({ practica: true });
  // Lo que dice la guía del circuito de la ducha es lo que da el motor.
  await tocaEnLaTira('Volver a Aprender');
  await espera('Aprender', () => texto().includes('Ya la hiciste') && texto().includes('Cómo se hace'));
});
