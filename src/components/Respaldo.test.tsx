// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { deleteProjectFile, listProjects, loadProject, saveProjectFile } from '../model/projectStore';
import type { Project } from '../types';
import { saveBinaryAt } from '../util/files';
import Respaldo from './Respaldo';

vi.mock('../util/files', async (original) => ({ ...(await original<typeof import('../util/files')>()), saveBinaryAt: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let div: HTMLDivElement, root: Root;
const onCerrar = vi.fn(), onImportado = vi.fn();
beforeAll(() => {
  // jsdom no trae el diálogo.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
});
beforeEach(async () => {
  localStorage.clear();
  vi.clearAllMocks();
  div = document.body.appendChild(document.createElement('div'));
  root = createRoot(div);
  await act(async () => { root.render(<Respaldo onCerrar={onCerrar} onImportado={onImportado} />); });
});
afterEach(() => { act(() => root.unmount()); div.remove(); });

const casa = (n: number, extra: Partial<Project> = {}): Project => ({ ...viviendaEjemplo(), id: `casa-${n}`, name: `Casa ${n}`, updatedAt: `2026-12-2${n}T15:00:00.000Z`, ...extra });
const boton = (texto: string) => [...div.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!;
/** Espera a que termine un paso largo (el .zip se arma y se lee por partes). */
const hasta = (texto: string) => vi.waitFor(async () => { await act(async () => {}); expect(div.textContent).toContain(texto); }, { timeout: 5000 });
async function guardar(): Promise<File> {
  let f: File | undefined;
  vi.mocked(saveBinaryAt).mockImplementation(async (name, bytes) => { f = new File([bytes as BlobPart], name); return { message: '', name }; });
  await act(async () => { boton('Guardar respaldo').click(); });
  await hasta('quedó con');
  return f!;
}
async function escoger(...archivos: File[]) {
  const input = div.querySelector<HTMLInputElement>('input[type=file]')!;
  Object.defineProperty(input, 'files', { value: archivos, configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
}

describe('Respaldo de todo', () => {
  it('guarda, y al traerlo pregunta por lo que choca antes de cambiar nada', async () => {
    const uno = await saveProjectFile(undefined, casa(1)), dos = await saveProjectFile(undefined, casa(2));
    localStorage.setItem('lvds.priceLists', JSON.stringify([{ id: 'pl-1', name: 'Medellín', rates: {} }]));
    const f = await guardar();
    expect(f.name).toMatch(/^ElectrIA-respaldo-\d{4}-\d\d-\d\d\.zip$/);
    expect(div.textContent).toContain('quedó con 2 proyectos y 1 lista o plantilla');

    await saveProjectFile(uno.file, casa(1, { voltageV: 208 }));
    await deleteProjectFile(dos.file);
    await escoger(f);
    await hasta('1 proyecto distinto al de aquí');
    expect(div.textContent).toContain('Todavía no se ha cambiado nada.');
    expect(boton('Importar').textContent).toBe('Importar 1 proyecto'); // solo el nuevo: el que choca se salta mientras no se escoja
    act(() => { [...div.querySelectorAll('label')].find((l) => l.textContent === 'Reemplazar')!.querySelector('input')!.click(); });
    expect(boton('Importar').textContent).toBe('Importar 2 proyectos');
    expect((await loadProject(uno.file)).voltageV).toBe(208);

    await act(async () => { boton('Importar 2 proyectos').click(); });
    await hasta('Quedó importado: 1 proyecto nuevo y 1 reemplazado.');
    expect((await loadProject(uno.file)).voltageV).toBe(casa(1).voltageV);
    expect((await listProjects()).map((m) => m.name).sort()).toEqual(['Casa 1', 'Casa 2']);
    // Cerrar de cualquier forma vuelve a leer todo: la app no puede seguir con lo de antes.
    act(() => boton('Cerrar').click());
    expect([onImportado.mock.calls.length, onCerrar.mock.calls.length]).toEqual([1, 0]);
  });

  it('dice qué archivo falló, y con uno que no sirve no deja importar', async () => {
    await escoger(new File([JSON.stringify(casa(1)).slice(0, 900)], 'casa-1.lvds'));
    await hasta('casa-1.lvds está incompleto o dañado');
    expect(div.textContent).toContain('No trae nada que se pueda importar.');
    expect(boton('Nada por importar').disabled).toBe(true);
    act(() => boton('Volver').click());
    act(() => boton('Cerrar').click());
    expect([onImportado.mock.calls.length, onCerrar.mock.calls.length]).toEqual([0, 1]);
  });

  it('si la persona se devuelve al escoger dónde guardar, lo dice', async () => {
    await saveProjectFile(undefined, casa(1));
    vi.mocked(saveBinaryAt).mockResolvedValue(null);
    await act(async () => { boton('Guardar respaldo').click(); });
    await hasta('No se guardó el respaldo.');
  });
});
