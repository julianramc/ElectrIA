// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { setPerfil } from './calc/perfilActivo';
import medellin from './data/radiacion/medellin.json';
import { viviendaEjemplo } from './data/viviendaEjemplo';
import { migrateProject } from './model/projectMigrate';
import { saveProjectFile } from './model/projectStore';
import type { Project } from './types';

/** La app real: un proyecto de Colombia guardado se abre desde la lista recién arrancada la app, cuando las tablas puestas todavía
 * son las del proyecto IEC con el que inicia. Antes fallaba con "No cable data for 26.67 mm²" (3 AWG). */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 30000 });

let host: HTMLDivElement, root: Root;
const boton = (texto: string) => [...document.querySelectorAll<HTMLElement>('button,[role=tab],a')].find((b) => b.textContent?.trim().includes(texto));
async function espera(que: string, listo: () => boolean) {
  const limite = Date.now() + 20000;
  while (!listo()) {
    if (Date.now() > limite) throw new Error(`No llegó: ${que}. En pantalla: ${document.body.textContent?.slice(0, 1500)}`);
    await act(async () => { await new Promise((r) => { setTimeout(r, 20); }); });
  }
}

beforeEach(async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView ??= () => {};
  host = document.body.appendChild(document.createElement('div'));
  localStorage.clear();
  await saveProjectFile(undefined, migrateProject({ ...viviendaEjemplo(), name: 'Casa guardada', radiacion: medellin as Project['radiacion'] }));
  setPerfil(undefined); // como recién arrancada la app
});
afterEach(() => { act(() => root.unmount()); host.remove(); document.body.innerHTML = ''; vi.unstubAllGlobals(); setPerfil(undefined); });

it('abre un proyecto de Colombia guardado, con sus datos de radiación', async () => {
  await act(async () => { root = createRoot(host); root.render(<App />); });
  await espera('la lista', () => !!boton('Casa guardada'));
  await act(async () => boton('Casa guardada')!.click());
  await espera('el resumen del proyecto', () => !!boton('2 Schematic'));
  expect(document.body.textContent).not.toContain('Could not open');
  await act(async () => boton('2 Schematic')!.click());
  await espera('la página Solar', () => !!boton('Solar PV'));
  await act(async () => boton('Solar PV')!.click());
  await espera('la radiación guardada', () => document.querySelector('.ed-radiacion output')?.textContent === '1.837 kWh/m²');
});
