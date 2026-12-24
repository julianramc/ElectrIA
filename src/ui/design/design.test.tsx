// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import tabla from '../../norms/tables/retie-3-5-a.json';
import { CampoNumero, ChipNorma, MedidorLimite, PanelLateral, Selector, Sello, TarjetaCalculo, leerNumero, numero, type TarjetaCalculoProps } from './componentes';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');
const tokens = leer('tokens.css');

function bloque(selector: string): Record<string, string> {
  const i = tokens.indexOf(`\n${selector} {`);
  expect(i, selector).toBeGreaterThanOrEqual(0);
  return Object.fromEntries([...tokens.slice(i, tokens.indexOf('\n}', i)).matchAll(/(--ed-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1].slice(5), m[2]]));
}
const oscuro = bloque(':root, [data-tema="oscuro"], [data-tema="amoled"]');
const claro = bloque(':root[data-theme="light"], [data-tema="claro"]');
const amoled = { ...oscuro, ...bloque('[data-tema="amoled"]') };

const luz = (h: string) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contraste = (a: string, b: string) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('tokens de ElectrIA', () => {
  it('conserva la paleta oscura del plan', () => {
    expect(oscuro).toMatchObject({
      fondo: '#0E1116', 'superficie-1': '#161B22', 'superficie-2': '#1F2630', borde: '#2D3643', texto: '#E6EAF0', 'texto-suave': '#9AA4B2',
      acento: '#FFB020', cumple: '#2FBF71', revisar: '#F5A524', 'no-cumple': '#F0524F', info: '#4C9AFF'
    });
    expect(Object.keys(claro).sort()).toEqual(Object.keys(oscuro).sort());
  });

  it.each([['oscuro', oscuro], ['claro', claro], ['amoled', amoled]])('se lee en modo %s (WCAG AA)', (_, t) => {
    for (const c of ['texto', 'texto-suave', 'acento', 'cumple', 'revisar', 'no-cumple', 'info'])
      for (const f of ['fondo', 'superficie-1']) expect(contraste(t[c], t[f]), `${c} sobre ${f}`).toBeGreaterThanOrEqual(4.5);
    for (const c of ['texto', 'texto-suave']) expect(contraste(t[c], t['superficie-2']), `${c} sobre superficie-2`).toBeGreaterThanOrEqual(4.5);
    for (const c of ['cumple', 'revisar', 'no-cumple', 'borde-campo']) expect(contraste(t[c], t['superficie-2']), `${c} sobre superficie-2`).toBeGreaterThanOrEqual(3);
    expect(contraste(t['sobre-acento'], t.acento)).toBeGreaterThanOrEqual(4.5);
  });

  it('no deja colores sueltos ni tokens sin definir en los componentes', () => {
    const css = leer('componentes.css');
    expect(css.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi)).toBeNull();
    const definidos = new Set([...(tokens + css).matchAll(/(--ed-[\w-]+)\s*:/g)].map((m) => m[1]));
    // También las que pone cada componente: style={{ '--ed-n': … }}.
    for (const f of ['componentes.tsx', 'Conductores.tsx']) for (const m of leer(f).matchAll(/'(--ed-[\w-]+)':/g)) definidos.add(m[1]);
    expect([...css.matchAll(/var\((--ed-[\w-]+)/g)].map((m) => m[1]).filter((v) => !definidos.has(v))).toEqual([]);
  });

  it('empaqueta las fuentes: nada se pide por internet', () => {
    const urls = [...leer('fuentes.css').matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]);
    expect(urls.length).toBe(8);
    for (const u of urls) expect(existsSync(join(__dirname, '../../../node_modules', u)), u).toBe(true);
  });
});

it('con el dedo, los controles heredados miden 44 px o más', () => {
  const [, dedo] = /@media \(pointer: coarse\) \{\n(.*?)\n\}/s.exec(leer('heredado.css'))!;
  expect(dedo).toContain('--control-h: 44px');
  // Ninguna regla para el dedo puede dejar algo más bajo que 44; las casillas crecen con su renglón.
  const altos = [...dedo.replace(/^.*input\[type="checkbox"\], input\[type="radio"\]\) \{.*$/m, '').matchAll(/min-(?:height|width): (\d+)px/g)].map((m) => Number(m[1]));
  expect(altos.length).toBeGreaterThan(3);
  expect(Math.min(...altos)).toBe(44);
});

describe('RETIE, tabla 3.5.a', () => {
  it('cita su fuente y solo usa colores que existen como token', () => {
    expect(tabla).toMatchObject({ norma: 'RETIE', libro: 3, tabla: '3.5.a', pagina: 26 });
    expect(tabla.sistemas).toHaveLength(10);
    const usados = tabla.sistemas.flatMap((s) => [...(s.fases ?? []), ...s.neutro, ...s.tierraProteccion, ...s.tierraAislada]).flatMap((c) => c.split('/'));
    expect(usados.filter((c) => !tokens.includes(`--ed-conductor-${c}:`))).toEqual([]);
  });

  it('nunca usa blanco ni verde para una fase', () => {
    for (const s of tabla.sistemas) for (const f of s.fases ?? []) expect(['blanco', 'verde'], s.id).not.toContain(f);
  });

  // Solo en un equipo con las normas: los PDF no están en el repositorio.
  const dir = process.env.NORMAS_DIR;
  const pdf = dir && existsSync(dir) ? readdirSync(dir).find((f) => /^Libro-3-Resolucion-40284.*\.pdf$/.test(f)) : undefined;
  it.skipIf(!pdf)('coincide con la página 26 del PDF', async () => {
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await getDocument({ data: new Uint8Array(readFileSync(join(dir!, pdf!))), verbosity: 0 }).promise;
    const items = (await (await doc.getPage(tabla.pagina)).getTextContent()).items;
    const texto = items.map((i) => ('str' in i ? i.str : '')).join(' ').replace(/\s+/g, ' ').toLowerCase().replace(/é/g, 'e');
    const cuerpo = texto.slice(texto.indexOf('tabla 3.5.a. codigo') >= 0 ? texto.indexOf('tabla 3.5.a. codigo') : texto.lastIndexOf('tabla 3.5.a'));
    const fila = (desde: string, hasta: string) => { const i = cuerpo.indexOf(desde); return cuerpo.slice(i + desde.length, cuerpo.indexOf(hasta, i)); };
    const palabras = (s: string) => s.match(/amarillo|azul|rojo|negro|naranja|cafe|violeta|blanco o gris|blanco|no aplica|desnudo o verde|verde o verde\/ ?amarillo/g) ?? [];
    // Los dos monofásicos dicen "color fase o negro": su única palabra de color es "negro".
    expect(palabras(fila('color fase', 'neutro'))).toEqual(tabla.sistemas.flatMap((s) => s.fases ?? ['negro']));
    expect(palabras(fila('neutro', 'tierra'))).toEqual(tabla.sistemas.map((s) => s.neutro.join(' o ') || 'no aplica'));
    expect(palabras(fila('protección', 'tierra aislada'))).toEqual(tabla.sistemas.map((s) => s.tierraProteccion.join(' o ') || 'no aplica'));
    expect(palabras(fila('tierra aislada', 'fuente')).map((p) => p.replace('/ ', '/'))).toEqual(tabla.sistemas.map((s) => s.tierraAislada.join(' o ') || 'no aplica'));
  }, 30000);
});

describe('componentes', () => {
  let caja: HTMLDivElement;
  let root: Root;
  beforeEach(() => { caja = document.body.appendChild(document.createElement('div')); root = createRoot(caja); });
  afterEach(() => { act(() => root.unmount()); caja.remove(); });
  const ver = (n: ReactNode) => act(() => root.render(n));
  const ref = { norma: 'NTC 2050', numeral: '310.16', edicion: '2.ª actualización' };
  const base: TarjetaCalculoProps = {
    titulo: 'Ley de Ohm', children: null, principal: { etiqueta: 'Corriente', valor: 1234.5, unidad: 'A' }, estado: 'cumple',
    resultado: { pasos: [{ nombre: 'Corriente', formula: 'I = V / R', valor: 1234.5, unidad: 'A' }], advertencias: [], referencias: [ref] }
  };

  it('escribe los números como en Colombia', () => {
    expect([numero(1234.5), numero(0.126, 1), numero(-20, 0)]).toEqual(['1.234,50', '0,1', '-20']);
  });

  it('lee la coma decimal y no adivina los puntos de miles', () => {
    expect(['12,5', '12.5', ' 8 ', '0.125', '-3', '1234,5'].map(leerNumero)).toEqual([12.5, 12.5, 8, 0.125, -3, 1234.5]);
    for (const t of ['', '1.234', '1.234,5', '12a', '1,2,3', ',']) expect(leerNumero(t), t).toBeNaN();
    ver(<CampoNumero etiqueta="Corriente" unidad="A" valor="1.234" onCambio={() => {}} />);
    expect(caja.querySelector('input')!.getAttribute('aria-invalid')).toBe('true');
    expect(caja.textContent).toContain('Usa coma');
  });

  it('dice el veredicto con palabras', () => {
    ver(<><Sello estado="cumple" /><Sello estado="revisar" /><Sello estado="no-cumple" /></>);
    expect([...caja.children].map((e) => e.textContent)).toEqual(['Cumple', 'Revisar', 'No cumple']);
  });

  it('abre la norma citada, y sin destino no parece un botón', () => {
    const abrir = vi.fn();
    ver(<><ChipNorma referencia={ref} onAbrir={abrir} /><ChipNorma referencia={ref} /></>);
    expect(caja.querySelectorAll('button')).toHaveLength(1);
    act(() => caja.querySelector('button')!.click());
    expect(abrir).toHaveBeenCalledWith(ref);
    expect(caja.lastElementChild!.textContent).toBe('NTC 2050 · 310.16');
  });

  it('deja ver la línea del límite, también cuando el valor se pasa', () => {
    const m = (valor: number, limite: number) => {
      ver(<MedidorLimite etiqueta="Caída" valor={valor} limite={limite} unidad="%" estado="revisar" />);
      return [parseFloat((caja.querySelector('.ed-medidor-valor') as HTMLElement).style.width), parseFloat((caja.querySelector('.ed-medidor-limite') as HTMLElement | null)?.style.left ?? 'NaN')];
    };
    expect(m(2, 4)).toEqual([40, 80]);
    const [v, l] = m(20, 4);
    expect(v).toBeLessThan(100);
    expect(l).toBeLessThan(v);
    expect(m(NaN, 4)).toEqual([0, NaN]);
    expect(caja.textContent).toContain('Sin dato');
    expect(caja.querySelector('[data-estado]')).toBeNull();
  });

  it('no muestra número ni sello cuando faltan datos', () => {
    for (const valor of [null, NaN, Infinity]) {
      ver(<TarjetaCalculo {...base} principal={{ ...base.principal, valor }} />);
      expect(caja.querySelector('output')!.textContent).toBe('Faltan datos');
      expect(caja.querySelector('.ed-sello')).toBeNull();
    }
  });

  it('destella solo cuando el resultado cambia', () => {
    ver(<TarjetaCalculo {...base} />);
    expect(caja.querySelector('output')!.textContent).toBe('1.234,50 A');
    ver(<TarjetaCalculo {...base} />);
    expect(caja.querySelector('.ed-destello')).toBeNull();
    ver(<TarjetaCalculo {...base} principal={{ ...base.principal, valor: 10 }} />);
    expect(caja.querySelector('.ed-destello')).not.toBeNull();
  });

  it('mueve solo las cifras que cambiaron y deja el número final completo', () => {
    const con = (valor: number) => ver(<TarjetaCalculo {...base} principal={{ ...base.principal, valor }} />);
    con(12.34);
    con(12.84);
    expect([...caja.querySelectorAll('.ed-destello')].map((e) => e.textContent)).toEqual(['8']);
    expect(caja.querySelector('output')!.textContent).toBe('12,84 A');
    con(9.84);
    expect(caja.querySelector('output')!.textContent).toBe('9,84 A');
  });

  it('elige una opción del selector', () => {
    const cambio = vi.fn();
    ver(<Selector etiqueta="Modo" opciones={[{ id: 'a', texto: 'Uno' }, { id: 'b', texto: 'Dos' }]} valor="a" onCambio={cambio} />);
    act(() => (caja.querySelectorAll('input')[1]).click());
    expect(cambio.mock.calls[0][0]).toBe('b');
  });

  it('abre y cierra el panel, y avisa al cerrarse', () => {
    const p = HTMLDialogElement.prototype;
    // jsdom no trae showModal ni close.
    p.showModal = function () { this.open = true; };
    p.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
    const cerrar = vi.fn();
    const con = (abierto: boolean) => ver(<PanelLateral titulo="Norma" abierto={abierto} onCerrar={cerrar}>texto</PanelLateral>);
    con(false);
    expect(caja.querySelector('dialog')!.open).toBe(false);
    con(true);
    expect(caja.querySelector('dialog')!.open).toBe(true);
    act(() => caja.querySelector('button')!.click());
    expect(cerrar).toHaveBeenCalledTimes(1);
  });
});
