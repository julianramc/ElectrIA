// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cargarBuscador } from '../consulta/cargar';
import { PAGINAS } from '../data/retie/paginas';
import { ChipNorma } from '../ui/design';
import Consulta from './Consulta';
import { ProveedorNorma } from './ProveedorNorma';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let div: HTMLDivElement, root: Root;
beforeAll(async () => {
  // jsdom no trae el diálogo.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
  await cargarBuscador();
});
beforeEach(() => { div = document.body.appendChild(document.createElement('div')); root = createRoot(div); });
afterEach(() => { act(() => root.unmount()); div.remove(); });

const boton = (texto: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!;
const escribir = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, v: string) => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, v);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const campo = (etiqueta: string) => [...div.querySelectorAll('.ed-campo')].find((l) => l.textContent!.startsWith(etiqueta))!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
async function preguntar(q: string) {
  await act(async () => { root.render(<Consulta onVolver={() => {}} />); });
  await act(async () => { await cargarBuscador(); });
  escribir(div.querySelector('textarea')!, q);
  await act(async () => { boton('Preguntar').click(); });
}

describe('Preguntar al RETIE', () => {
  it('responde con el párrafo de la norma, su numeral y su página', async () => {
    await preguntar('¿Cuánta caída de tensión se permite en la acometida?');
    const r = div.querySelector('.ed-respuesta')!;
    expect(r.textContent).toContain('RETIE L3 · Título 26, página 144');
    expect(r.querySelector('blockquote')!.textContent).toContain('no supere el 3%');
    expect([...r.querySelectorAll('mark')].map((m) => m.textContent)).toContain('acometida');
    expect(div.querySelectorAll('.ed-consulta-otros li')).toHaveLength(2);
  });

  it('abre el artículo completo en el párrafo que responde', async () => {
    await preguntar('¿Cuánta caída de tensión se permite en la acometida?');
    await act(async () => { boton('Ver el artículo completo').click(); });
    const panel = document.querySelector('dialog')!;
    expect(panel.open).toBe(true);
    expect(panel.querySelector('[data-aqui]')!.textContent).toContain('no supere el 3%');
    expect(panel.textContent).toContain('Página 144');
  });

  it('una tabla se ve en la página publicada, y su texto queda plegado', async () => {
    await preguntar('¿Cada cuánto hay que revisar la puesta a tierra en baja tensión?');
    const img = div.querySelector<HTMLImageElement>('.ed-pagina img')!;
    expect(img.getAttribute('src')).toMatch(/\/3-51\.webp$/);
    expect(div.querySelector('.ed-respuesta details')!.textContent).toContain('Baja 1 5 1');
    act(() => div.querySelector<HTMLButtonElement>('.ed-pagina button')!.click());
    expect(div.querySelector('.ed-pagina button')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('una cuenta la hace el motor, con lo que supuso a la vista', async () => {
    await preguntar('Caída de tensión con 20 A a 30 m en 12 AWG a 120 V');
    // 2 × 30 m × 20 A con R y X de la tabla 9 de la NTC 2050: el mismo 6,02 % de la prueba de la herramienta.
    expect(div.querySelector('.ed-principal')!.textContent).toBe('6,02 %');
    expect(div.querySelector('.ed-sello')!.textContent).toBe('No cumple');
    expect(div.querySelector('.ed-tarjeta .ed-nota')!.textContent).toBe('Supuse monofásico, cobre, PVC, factor de potencia 0,9 y circuito ramal.');
    escribir(campo('Calibre'), '8');
    expect(div.querySelector('.ed-sello')!.textContent).toBe('Cumple');
  });

  it('si falta un dato lo pide', async () => {
    await preguntar('caída de tensión a 30 m en 12 AWG');
    expect(div.querySelector('.ed-principal')!.textContent).toBe('Faltan datos');
    expect(div.querySelector('.ed-advertencias')!.textContent).toBe('Para calcularlo falta: corriente, tensión.');
    escribir(campo('Corriente'), '20'); escribir(campo('Tensión'), '120');
    expect(div.querySelector('.ed-principal')!.textContent).toBe('6,02 %');
  });

  it('cuando la norma no habla de eso, lo dice', async () => {
    await preguntar('¿Cuánto cuesta el kilovatio hora este mes?');
    expect(div.textContent).toMatch(/Puede que el RETIE no hable de esto|No encontré eso en el RETIE/);
    expect(div.textContent).toContain('La NTC 2050 y las normas de EPM no se pueden incluir');
    await act(async () => { root.render(null); });
    await preguntar('xyzzy plugh');
    expect(div.textContent).toContain('No encontré eso en el RETIE');
    expect(div.textContent).not.toContain('Lo más cercano');
  });

  it('si no encuentra la respuesta, deja a la mano los artículos más cercanos sin decir que contestan', async () => {
    await preguntar('¿Sirve el cable dúplex blanco, ese de lámpara, para alambrar una casa?');
    expect(div.textContent).toContain('No encontré eso en el RETIE');
    expect(div.textContent).toContain('Puede que ninguno hable de lo que preguntas.');
    expect(div.querySelector('.ed-respuesta')).toBeNull();
    const cercanos = [...div.querySelectorAll<HTMLButtonElement>('.ed-consulta-otros button')];
    expect(cercanos).toHaveLength(3);
    // El 3.17.13 es el de conductores: dice para qué se permiten los cordones flexibles.
    expect(cercanos[0].textContent).toContain('RETIE L3 · 3.17.13');
    await act(async () => { cercanos[0].click(); });
    expect(document.querySelector('dialog')!.textContent).toContain('3.17.13');
  });
});

it('cada página con tabla o figura trae su imagen, y no sobra ninguna', async () => {
  const b = await cargarBuscador();
  const con = new Set(b.articulos.flatMap((a) => a.texto.filter((t) => a.libro && /^(?:Tabla|Figura) \d/m.test(t.texto)).map((t) => `${a.libro}-${t.pagina}`)));
  expect(Object.keys(PAGINAS).sort()).toEqual([...con].sort());
});

describe('Las citas de toda la app', () => {
  it('la del RETIE abre su artículo; la de otra norma solo se lee', async () => {
    await act(async () => { root.render(<ProveedorNorma><ChipNorma referencia={{ norma: 'RETIE L3', numeral: 'Título 26, literal f', edicion: 'x' }} /><ChipNorma referencia={{ norma: 'NTC 2050', numeral: '310.15', edicion: 'x' }} /></ProveedorNorma>); });
    expect(div.querySelectorAll('button.ed-chip')).toHaveLength(1);
    await act(async () => { div.querySelector<HTMLButtonElement>('button.ed-chip')!.click(); await cargarBuscador(); });
    await vi.waitFor(() => act(async () => { if (!div.querySelector('dialog .ed-norma')) throw new Error('todavía no'); }));
    expect(div.querySelector('dialog')!.textContent).toContain('no supere el 3%');
    await act(async () => { boton('Cerrar').click(); });
    expect(div.querySelector('dialog')!.open).toBe(false);
  });
});
