// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import CortocircuitoNormas, { TarjetaCortocircuito } from './CortocircuitoNormas';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, caja: HTMLElement, ultimo: Project;
beforeEach(() => { caja = document.createElement('div'); document.body.append(caja); root = createRoot(caja); });
afterEach(() => { act(() => root.unmount()); caja.remove(); setPerfil(undefined); });

function Pagina({ p }: { p: Project }) {
  const [project, setProject] = useState(p);
  ultimo = project;
  return <CortocircuitoNormas project={project} onChange={setProject} />;
}
const escribir = (etiqueta: string, texto: string) => act(() => {
  const campo = [...caja.querySelectorAll('label')].find((l) => l.textContent!.includes(etiqueta))!.querySelector('input')!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(campo, texto);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
});
const elegir = (valor: string) => act(() => {
  const lista = [...caja.querySelectorAll('label')].find((l) => l.textContent!.includes('Qué sabes de la red'))!.querySelector('select')!;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(lista, valor);
  lista.dispatchEvent(new Event('change', { bubbles: true }));
});

describe('cortocircuito en la página de protecciones', () => {
  it('muestra la falla del medidor y que los interruptores aguantan', () => {
    act(() => root.render(<Pagina p={viviendaEjemplo()} />));
    expect(caja.textContent).toContain('5,43');
    expect(caja.textContent).toContain('Los 9 interruptores aguantan la mayor falla de su tablero.');
  });
  it('con un transformador más grande nombra los que no aguantan', () => {
    act(() => root.render(<Pagina p={viviendaEjemplo()} />));
    escribir('Potencia del transformador', '75');
    expect(ultimo.boards[0].supply).toMatchObject({ trafoKva: 75, trafoZPct: 3 });
    expect(caja.textContent).toContain('1 de 9 interruptores no aguantan');
    expect(caja.querySelector('.ed-estados')!.textContent).toContain('ACOMETIDA');
  });
  it('se puede dar el cortocircuito de la entrega en vez del transformador, y volver', () => {
    act(() => root.render(<Pagina p={viviendaEjemplo()} />));
    elegir('nivel');
    escribir('Entre fases, en la entrega', '4');
    expect(ultimo.boards[0].supply).toMatchObject({ faultKa: 4 });
    expect(caja.textContent).toContain('De fase a neutro');
    elegir('trafo');
    expect(ultimo.boards[0].supply!.faultKa).toBeUndefined();
    expect(ultimo.boards[0].supply!.trafoKva).toBe(25);
  });
  it('sin datos no da un número', () => {
    const p = viviendaEjemplo();
    act(() => root.render(<Pagina p={{ ...p, boards: p.boards.map((b) => ({ ...b, supply: undefined })) }} />));
    expect(caja.textContent).toContain('Falta la potencia y la impedancia del transformador');
    expect(caja.textContent).not.toContain('NaN');
  });
});

describe('cortocircuito de bolsillo', () => {
  it('25 kVA, 3 % y 20 m de 2 AWG', () => {
    act(() => root.render(<TarjetaCortocircuito />));
    expect(caja.textContent).toContain('Entre fases');
    expect(caja.textContent).not.toContain('NaN');
    escribir('Longitud del cable', '');
    expect(caja.textContent).toContain('3,65 kA');
  });
});
