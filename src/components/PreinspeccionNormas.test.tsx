// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import PreinspeccionNormas from './PreinspeccionNormas';

const guardados: { nombre: string; html: string }[] = [];
vi.mock('../util/files', async (original) => ({ ...await original<object>(), savePdf: async (nombre: string, html: string) => { guardados.push({ nombre, html }); return `Guardado ${nombre}`; } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let raiz: Root, caja: HTMLElement, ultimo: Project, aviso = '';
function Prueba({ inicial }: { inicial: Project }) {
  const [p, setP] = useState(inicial);
  ultimo = p;
  return <PreinspeccionNormas project={p} onChange={setP} onStatus={(m) => { aviso = m; }} />;
}
beforeEach(() => { setPerfil('co'); guardados.length = 0; caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); act(() => raiz.render(<Prueba inicial={viviendaEjemplo()} />)); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); setPerfil(undefined); });

const punto = (texto: string) => [...caja.querySelectorAll<HTMLElement>('.ed-punto')].find((p) => p.textContent!.includes(texto))!;
const pulsa = (texto: string, en: ParentNode = caja) => act(async () => { [...en.querySelectorAll('button')].find((b) => b.textContent!.startsWith(texto))!.click(); });
const marca = (en: ParentNode, texto: string) => act(() => [...en.querySelectorAll('label')].find((l) => l.textContent!.startsWith(texto))!.querySelector('input')!.click());

it('empieza sin nada marcado y con los puntos de una casa', () => {
  expect(caja.querySelectorAll('.ed-punto')).toHaveLength(52);
  expect(caja.querySelectorAll('.ed-punto input[type="radio"]:checked')).toHaveLength(0);
  expect(caja.textContent).toContain('No es el dictamen');
  expect(caja.textContent).toContain('0 de 52 puntos revisados');
  expect(caja.textContent).not.toMatch(/NaN|undefined/);
});

it('marca, anota y quita la marca', async () => {
  marca(punto('La palanca más alta'), 'No cumple');
  expect(ultimo.preinspeccion!.items).toEqual({ altura: { estado: 'no-cumple' } });
  await pulsa('Agregar nota', punto('La palanca más alta'));
  const nota = punto('La palanca más alta').querySelector<HTMLInputElement>('.ed-campo input')!;
  act(() => { nota.focus(); nota.value = 'Está a 2,2 m'; nota.blur(); });
  expect(ultimo.preinspeccion!.items!.altura).toEqual({ estado: 'no-cumple', nota: 'Está a 2,2 m' });
  expect(caja.textContent).toContain('1 de 52 puntos revisados, 1 no cumple');
  await pulsa('Quitar marca', punto('La palanca más alta'));
  expect(ultimo.preinspeccion!.items!.altura).toEqual({ nota: 'Está a 2,2 m' });
});

it('lo que calcula el diseño se acepta con un botón, y dice que falta confirmarlo', async () => {
  await pulsa('Marcar los');
  const items = ultimo.preinspeccion!.items!;
  expect(items.interruptores).toEqual({ estado: 'cumple', nota: 'En el diseño cumplen los 9 circuitos.' });
  expect(items.gfci).toBeUndefined();
  expect(aviso).toContain('Confírmalos en la obra');
  expect([...caja.querySelectorAll('button')].some((b) => b.textContent!.startsWith('Marcar los'))).toBe(false);
});

it('el filtro deja ver lo que falta y lo que no cumple', () => {
  marca(punto('La palanca más alta'), 'No cumple');
  marca(caja, 'No cumplen (1)');
  expect(caja.querySelectorAll('.ed-punto')).toHaveLength(1);
  marca(caja, 'Sin revisar (51)');
  expect(caja.querySelectorAll('.ed-punto')).toHaveLength(51);
});

it('el tipo de obra cambia la lista', () => {
  marca(caja, 'Media tensión');
  expect(ultimo.preinspeccion!.tipos).toEqual(['vivienda', 'mt']);
  expect(caja.textContent).toContain('postes están enterrados');
  marca(caja, 'Media tensión');
  expect(caja.textContent).not.toContain('postes están enterrados');
});

it('guarda el PDF con el nombre del proyecto', async () => {
  await pulsa('Guardar en PDF');
  expect(guardados).toHaveLength(1);
  expect(guardados[0].nombre).toMatch(/pre-inspeccion-RETIE\.pdf$/);
  expect(guardados[0].html).toContain('Pre-inspección RETIE');
  expect(aviso).toContain('Guardado');
});
