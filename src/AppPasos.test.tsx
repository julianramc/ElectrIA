// @vitest-environment jsdom
import './idioma/activar';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { setPerfil } from './calc/perfilActivo';
import { sampleProject } from './data/sampleProject';
import { viviendaEjemplo } from './data/viviendaEjemplo';
import { migrateProject } from './model/projectMigrate';
import { saveProjectFile } from './model/projectStore';
import { MAS, PASOS } from './orden/mapa';

/** La app real en español: los cinco pasos de un proyecto de Colombia, de punta a punta, y la cinta donde sigue mandando. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 60000 });

let host: HTMLDivElement, root: Root;
const texto = () => document.body.textContent ?? '';
const boton = (t: string, en: ParentNode = document) => [...en.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent?.trim().startsWith(t));
async function espera(que: string, listo: () => boolean) {
  const limite = Date.now() + 20000;
  while (!listo()) {
    if (Date.now() > limite) throw new Error(`No llegó: ${que}. En pantalla: ${texto().slice(0, 1500)}`);
    await act(async () => { await new Promise((r) => { setTimeout(r, 20); }); });
  }
}
async function toca(t: string, en?: ParentNode) {
  await espera(`el botón «${t}»`, () => !!boton(t, en));
  await act(async () => boton(t, en)!.click());
}
const camino = () => document.querySelector('.or-pasos .or-camino')!;
const paso = async (n: string) => { const b = [...camino().querySelectorAll('button')].find((x) => x.textContent?.includes(n))!; await act(async () => b.click()); };
const abrir = async () => { await act(async () => { root = createRoot(host); root.render(<App />); }); await espera('el inicio', () => texto().includes('¿Qué vas a hacer?') && !texto().includes('cambios sin guardar')); };

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView ??= () => {};
  HTMLDialogElement.prototype.showModal ??= function abre(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function cierra(this: HTMLDialogElement) { this.open = false; };
  host = document.body.appendChild(document.createElement('div'));
  localStorage.clear();
  setPerfil(undefined);
});
afterEach(() => { act(() => root.unmount()); host.remove(); document.body.innerHTML = ''; vi.unstubAllGlobals(); setPerfil(undefined); });

it('una casa nueva: se crea en una pantalla, se llenan los circuitos y se revisa', async () => {
  await abrir();
  await toca('Diseñar una instalación');
  await toca('Crear y escribir circuitos');
  await espera('el tablero vacío', () => texto().includes('¿Qué va a alimentar este tablero?'));
  expect(document.querySelector('.or-tableros [aria-current]')?.textContent).toBe('Tablero TD-1');
  await toca('Empezar con los de una casa');
  await espera('los circuitos', () => document.querySelectorAll('.or-tabla tbody tr').length === 6);
  await espera('la cuenta en el camino', () => camino().textContent!.includes('6 circuitos') && camino().textContent!.includes('Todo cumple'));

  // Un breaker puesto a mano que no protege el cable: sale en el circuito y en Revisar, y se arregla desde ahí.
  await act(async () => document.querySelectorAll<HTMLElement>('.or-tabla tbody tr')[5].click());
  const breaker = [...document.querySelectorAll<HTMLSelectElement>('.or-der select')].find((s) => [...s.options].some((o) => o.text === '40 A'))!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(breaker, '40'); breaker.dispatchEvent(new Event('change', { bubbles: true })); });
  await espera('el circuito que falla', () => document.querySelectorAll('.or-tabla [data-estado="no-cumple"]').length === 1);
  await espera('el camino', () => camino().textContent!.includes('1 por revisar'));
  await paso('Revisar');
  await espera('la lista', () => texto().includes('Una cosa no cumple'));
  await toca('Que lo escoja la app');
  await espera('que todo cumpla', () => !!document.querySelector('.or-vacio') && texto().includes('Los 6 circuitos cumplen'));
  await toca('Seguir con la entrega');
  await espera('la entrega', () => texto().includes('Antes de entregar') && texto().includes('Memoria de cálculo'));
});

it('cada pantalla de los pasos y de «Más herramientas» abre, y en Planos se hacen las hojas del unifilar', async () => {
  await abrir();
  await toca('Abrir la casa de ejemplo');
  await espera('los circuitos', () => document.querySelectorAll('.or-tabla tbody tr').length === 8);
  const pestana = (n: string) => [...document.querySelectorAll<HTMLElement>('.or-pestanas nav button')].find((b) => b.textContent === n)!;
  for (const p of PASOS) {
    await paso(p.nombre);
    if (p.pestanas.length > 1) for (const t of p.pestanas) {
      await act(async () => pestana(t.nombre).click());
      expect(document.querySelector('.crash-box'), t.nombre).toBeNull();
      expect(document.querySelector('.or-pestanas [aria-current]')?.textContent, t.nombre).toBe(t.nombre);
    }
  }
  await act(async () => pestana('Planos').click());
  await toca('Crear hojas');
  await espera('la hoja del unifilar', () => texto().includes('E-SLD-001') && texto().includes('Exportar el juego'));
  for (const h of MAS.flatMap((g) => g.herramientas)) {
    await toca('Más herramientas');
    const b = [...document.querySelectorAll<HTMLElement>('.or-papeles button')].find((x) => x.querySelector('b')?.textContent === h.nombre)!;
    expect(b, h.nombre).toBeTruthy();
    await act(async () => b.click());
    expect(document.querySelector('.crash-box'), h.nombre).toBeNull();
    expect(texto(), h.nombre).toContain(h.nombre);
  }
});

it('la cinta sigue completa en un proyecto IEC y para quien la escoge en Ajustes', async () => {
  await saveProjectFile(undefined, migrateProject({ ...structuredClone(sampleProject), id: 'torre', name: 'Torre IEC' }));
  await saveProjectFile(undefined, migrateProject({ ...viviendaEjemplo(), id: 'casa-guardada', name: 'Casa guardada' }));
  setPerfil(undefined); // como recién arrancada la app
  await abrir();
  await toca('Torre IEC');
  await espera('la cinta', () => !!document.querySelector('.ribbon-tabs'));
  expect(document.querySelector('.or-pasos')).toBeNull();
  await act(async () => { root.unmount(); });
  localStorage.setItem('lvds.preferences', JSON.stringify({ ...JSON.parse(localStorage.getItem('lvds.preferences') ?? '{}'), app: { autosaveMin: 2, navegacion: 'cinta' } }));
  await act(async () => { root = createRoot(host); root.render(<App />); });
  await espera('la lista de siempre', () => !!boton('Casa guardada') || texto().includes('Casa guardada'));
  expect(document.querySelector('.or-barra')).toBeNull();
});

it('después de una casa se abre un proyecto IEC, y al revés', async () => {
  await saveProjectFile(undefined, migrateProject({ ...structuredClone(sampleProject), id: 'torre', name: 'Torre IEC' }));
  await saveProjectFile(undefined, migrateProject({ ...viviendaEjemplo(), id: 'casa-guardada', name: 'Casa guardada' }));
  setPerfil(undefined);
  await abrir();
  await toca('Casa guardada');
  await espera('los circuitos', () => document.querySelectorAll('.or-tabla tbody tr').length === 8);
  await act(async () => document.querySelector<HTMLElement>('.or-barra button')!.click());
  await toca('Torre IEC');
  await espera('la cinta', () => !!document.querySelector('.ribbon-tabs'));
  await toca('Proyectos');
  await toca('Casa guardada');
  await espera('la casa otra vez', () => !!document.querySelector('.or-pasos'));
});

it('recién instalada, el inicio ofrece traer el respaldo sin abrir nada antes', async () => {
  await abrir();
  expect(document.querySelector('.or-proyectos')!.textContent).toContain('Todavía no has guardado ninguno');
  await toca('Respaldo de todo', document.querySelector('.or-proyectos')!);
  await espera('el respaldo', () => !!document.querySelector('.ed-respaldo') && !!boton('Guardar respaldo') && !!boton('Escoger archivos'));
});

it('el inicio dice cuántos proyectos hay y los muestra todos', async () => {
  const p = viviendaEjemplo();
  for (let i = 1; i <= 11; i++) await saveProjectFile(undefined, migrateProject({ ...p, id: `casa-${i}`, name: `Casa número ${i}` }));
  setPerfil(undefined); // como recién arrancada la app
  await abrir();
  const cuantos = () => document.querySelectorAll('.or-proyectos li').length;
  await espera('los más recientes', () => cuantos() === 8);
  await toca('Ver los 11 proyectos');
  expect(cuantos()).toBe(11);
  expect(boton('Ver los')).toBeUndefined();
});
