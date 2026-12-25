// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { setPerfil } from './calc/perfilActivo';
import type Ribbon from './components/Ribbon';
import { sampleProject } from './data/sampleProject';
import { CRITERIO_VISTA } from './model/criterio';
import { cambiarPerfil, cambiarSistema } from './model/perfil';
import { migrateProject } from './model/projectMigrate';
import { saveProjectFile } from './model/projectStore';
import type { MainView } from './views';

/** La app real, página por página: en perfil Colombia cada una está adaptada, lleva su etiqueta u oculta su contenido; en perfil IEC, ninguna
 * dice nada. Una página nueva entra sola en el recorrido, porque sale de la lista que la obliga a declarar su criterio. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 120000 });

let cinta: ComponentProps<typeof Ribbon> | null = null;
vi.mock('./components/Ribbon', async (original) => ({
  ...await original<typeof import('./components/Ribbon')>(),
  default: (props: ComponentProps<typeof Ribbon>) => { cinta = props; return null; }
}));
let host: HTMLDivElement, root: Root;
const boton = (texto: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(texto));
async function espera(que: string, listo: () => boolean) {
  const limite = Date.now() + 20000;
  while (!listo()) {
    if (Date.now() > limite) throw new Error(`No llegó: ${que}. En pantalla: ${host.textContent?.slice(0, 800)}`);
    await act(async () => { await new Promise((r) => { setTimeout(r, 5); }); });
  }
}
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView ??= () => {};
  host = document.body.appendChild(document.createElement('div'));
  localStorage.clear();
  cinta = null;
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); setPerfil(undefined); });

const VISTAS = Object.keys(CRITERIO_VISTA) as MainView[];
/** Lo que dice cada página: la primera etiqueta que le sigue al inicio de la página, o que está oculta. */
async function recorrer(entrada: string): Promise<Record<string, string | undefined>> {
  await act(async () => { root = createRoot(host); root.render(<App />); });
  await espera('la lista de proyectos', () => !!boton(entrada));
  await act(async () => boton(entrada)!.click());
  await espera('la cinta', () => !!cinta);
  const dicho: Record<string, string | undefined> = {};
  for (const v of VISTAS) {
    await act(async () => cinta!.a.onView(v));
    await espera(`la página ${v}`, () => ![...host.querySelectorAll('p.m')].some((p) => p.textContent === 'Loading…'));
    dicho[v] = host.textContent!.includes('Esta página no aplica en Colombia') ? 'oculta' : [...host.querySelectorAll('.ed-criterio')].map((e) => e.textContent).join(' | ') || undefined;
  }
  return dicho;
}

it('en perfil Colombia, cada página está adaptada, etiquetada u oculta', async () => {
  // La torre de muestra en 120/208 V: en una red trifásica también se ofrecen el flujo de carga y el factor de potencia.
  await saveProjectFile(undefined, migrateProject({ ...cambiarSistema(cambiarPerfil(sampleProject, 'co'), '3f4h-120-208'), name: 'Torre guardada' }));
  const dicho = await recorrer('Torre guardada');
  for (const v of VISTAS) {
    const f = CRITERIO_VISTA[v];
    if (f.criterio === 'oculta') expect(dicho[v], v).toBe('oculta');
    else if (f.criterio === 'referencia') expect(dicho[v], v).toBe(`${f.etiqueta}${f.nota}`);
    else expect(dicho[v], v).not.toBe('oculta');
  }
  // Dentro de una página adaptada, la tarjeta que sigue otra norma lo dice.
  expect(dicho.earthing).toContain('IEC 60364-4-41');
  expect(dicho.coordination).toContain('IEC 60898');
  expect(dicho.calculators).toContain('IEC');
});

it('en perfil IEC no sale ninguna etiqueta y todas las páginas están', async () => {
  expect(Object.values(await recorrer('sample')).filter(Boolean)).toEqual([]);
});
