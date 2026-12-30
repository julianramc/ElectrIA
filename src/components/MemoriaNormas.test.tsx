// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import * as archivos from '../util/files';
import MemoriaNormas from './MemoriaNormas';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, caja: HTMLElement;
beforeEach(() => { caja = document.createElement('div'); document.body.append(caja); root = createRoot(caja); });
afterEach(() => { act(() => root.unmount()); caja.remove(); setPerfil(undefined); vi.restoreAllMocks(); });
const boton = (t: string) => [...caja.querySelectorAll('button')].find((b) => b.textContent === t)!;

it('exporta en PDF y en Word lo mismo que se ve, y deja quitar capítulos', async () => {
  const pdf = vi.spyOn(archivos, 'savePdf').mockResolvedValue('listo'), word = vi.spyOn(archivos, 'saveBinary').mockResolvedValue('listo'), estado = vi.fn(), p = viviendaEjemplo();
  act(() => root.render(<MemoriaNormas project={p} onDocNo={() => {}} onStatus={estado} informe={<p>informe viejo</p>} />));
  expect(caja.textContent).toMatch(/\d+ notas del cálculo quedan escritas|Ningún cálculo dejó/);
  expect(caja.textContent).not.toContain('informe viejo');
  await act(async () => { boton('Guardar en PDF').click(); });
  expect(pdf.mock.calls[0][0]).toBe('Vivienda-de-ejemplo-memoria-de-calculo.pdf');
  expect(pdf.mock.calls[0][1]).toContain('Puesta a tierra</h2>');
  act(() => [...caja.querySelectorAll('.ed-varios label')].find((l) => l.textContent === 'Puesta a tierra')!.querySelector('input')!.click());
  await act(async () => { boton('Guardar en PDF').click(); });
  expect(pdf.mock.calls[1][1]).not.toContain('Puesta a tierra</h2>');
  await act(async () => { boton('Guardar en Word').click(); await vi.waitFor(() => expect(word).toHaveBeenCalled()); });
  expect(word.mock.calls[0][0]).toBe('Vivienda-de-ejemplo-memoria-de-calculo.docx');
  expect([...word.mock.calls[0][1].slice(0, 2)]).toEqual([0x50, 0x4b]); // un .docx es un zip
  expect(estado).toHaveBeenCalledTimes(3);
});
