import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error — script ESM sin declaraciones de tipos
import { abrirBase, buscar, cita, crearBase } from '../tools/ingest/base.mjs';
// @ts-expect-error — script ESM sin declaraciones de tipos
import { FUENTES, comparar, leerFuente } from '../tools/ingest/ingest.mjs';
// @ts-expect-error — script ESM sin declaraciones de tipos
import { consulta, fragmentar, leerTitulo, partir } from '../tools/ingest/partir.mjs';

const carpeta = mkdtempSync(join(tmpdir(), 'ingesta-'));
afterAll(() => rmSync(carpeta, { recursive: true, force: true }));

/** Líneas de prueba: texto inventado, ninguno sale de una norma. */
const linea = (pagina: number, y: number, texto: string, mas = {}) => ({ pagina, x: 85, y, alto: 11, letra: 'normal', derecha: 525, texto, ...mas });

describe('cortar una norma en artículos', () => {
  it('distingue numerales de valores y citas', () => {
    expect(leerTitulo('Artículo 3.12.3. Valores de referencia', 3)).toEqual({ tipo: 'articulo', numeral: '3.12.3', titulo: 'Valores de referencia' });
    expect(leerTitulo('4.4.2.1 Áreas de certificación', 4)).toMatchObject({ tipo: 'numeral', numeral: '4.4.2.1' });
    expect(leerTitulo('TÍTULO 12 – SISTEMA DE PUESTA A TIERRA', 3)).toMatchObject({ tipo: 'titulo', numeral: '3.12' });
    expect(leerTitulo('LIBRO 3 – INSTALACIONES', 3)).toBeNull();
  });

  it('corta por posición, quita el título de varias líneas y los encabezados, y une los párrafos', () => {
    const r = partir([
      linea(1, 800, 'Tabla de contenido'),
      linea(2, 890, 'Página 2 de 9'),
      linea(2, 700, 'Artículo 3.1.1. Un título que ocupa'),
      linea(2, 688, 'dos líneas'),
      linea(2, 660, 'Primera línea del párrafo'),
      linea(2, 648, 'y su continuación.', { derecha: 200 }),
      linea(2, 620, 'Otro párrafo con 1.000 V y el 3.1.2. citado.'),
      linea(3, 800, 'Sigue en la página tres.'),
      linea(3, 500, '3.1.1.1. Detalle'),
      linea(3, 480, 'Texto del detalle.')
    ], [{ pagina: 3, y: 510, titulo: '3.1.1.1. Detalle' }, { pagina: 2, y: 710, titulo: 'Artículo 3.1.1. Un título que ocupa dos líneas' }], 3);
    expect(r.problemas).toEqual([]);
    expect(r.antesDelPrimero.map((l: { texto: string }) => l.texto)).toEqual(['Tabla de contenido']);
    expect(r.articulos.map((a: { numeral: string; pagina: number; texto: string }) => [a.numeral, a.pagina, a.texto])).toEqual([
      ['3.1.1', 2, 'Primera línea del párrafo y su continuación.\nOtro párrafo con 1.000 V y el 3.1.2. citado.\nSigue en la página tres.'],
      ['3.1.1.1', 3, 'Texto del detalle.']
    ]);
    expect(r.articulos[0].fragmentos.map((f: { pagina: number }) => f.pagina)).toEqual([2, 3]);
  });

  it('completa un título recortado en el índice con lo impreso', () => {
    const r = partir([linea(1, 700, '2.1.1. Un título muy', { letra: 'negra' }), linea(1, 688, 'largo de verdad', { letra: 'negra' }), linea(1, 660, 'Cuerpo.')], [{ pagina: 1, y: 710, titulo: '2.1.1. Un título muy lar...' }], 2);
    expect([r.problemas, r.articulos[0].titulo, r.articulos[0].texto]).toEqual([[], 'Un título muy largo de verdad', 'Cuerpo.']);
  });

  it('avisa si el índice no coincide con lo impreso, y si la norma repite un numeral', () => {
    const l = [linea(1, 700, '2.1.1. Uno'), linea(1, 600, '2.1.1. Dos')];
    expect(partir(l, [{ pagina: 1, y: 710, titulo: '2.1.1. Otra cosa' }], 2).problemas).toHaveLength(1);
    const r = partir(l, [{ pagina: 1, y: 710, titulo: '2.1.1. Uno' }, { pagina: 1, y: 610, titulo: '2.1.1. Dos' }], 2);
    expect([r.problemas.length, r.avisos.length, r.articulos.length]).toEqual([0, 1, 2]);
  });

  it('no mezcla páginas ni pierde texto al fragmentar', () => {
    const pars = [{ pagina: 1, texto: 'a'.repeat(700) }, { pagina: 1, texto: 'b'.repeat(700) }, { pagina: 2, texto: 'c' }];
    expect(fragmentar(pars).map((f: { pagina: number; texto: string }) => [f.pagina, f.texto.length])).toEqual([[1, 700], [1, 700], [2, 1]]);
  });
});

describe('buscar', () => {
  const art = (numeral: string, titulo: string, fragmentos: { pagina: number; texto: string }[], tipo = 'articulo') => ({ tipo, numeral, titulo, pagina: 10, texto: fragmentos.map((f) => f.texto).join('\n'), fragmentos });
  const ruta = join(carpeta, 'prueba.sqlite');
  crearBase(ruta, [{ norma: 'PRUEBA', edicion: '1', libro: 3, archivo: 'x.pdf', sha256: '', paginas: 1, articulos: [
    art('3.12', 'Puesta a tierra', [], 'titulo'),
    art('3.12.1', 'Puesta a tierra de equipos', [{ pagina: 10, texto: 'Generalidades.' }, { pagina: 11, texto: 'La puesta a tierra une la carcasa.' }]),
    art('3.5.1', 'Señalización', [{ pagina: 5, texto: 'Usa rótulos en cada electrodo.' }])
  ] }]);
  const db = abrirBase(ruta);
  afterAll(() => db.close());
  const citas = (q: string) => buscar(db, q).map((r: { cita: string; pagina: number }) => `${r.cita} p${r.pagina}`);

  it('cita la página donde está lo buscado y deja al final los que solo agrupan', () => {
    expect(citas('puesta a tierra')).toEqual(['PRUEBA L3 · 3.12.1 p11', 'PRUEBA L3 · Título 12 p10']);
  });

  it('encuentra sin tildes, en plural y por numeral', () => {
    expect(citas('senalizacion')).toEqual(['PRUEBA L3 · 3.5.1 p5']);
    expect(citas('ELECTRODOS')).toEqual(['PRUEBA L3 · 3.5.1 p5']);
    expect(citas('artículo 3.12.1')).toEqual(['PRUEBA L3 · 3.12.1 p10']);
  });

  it('no inventa resultados ni se rompe con símbolos de búsqueda', () => {
    for (const q of ['', '   ', 'de la', '"', '*', 'zzz', 'AND OR NOT', 'a:b^2 (']) expect(citas(q), q).toEqual([]);
    expect(consulta('NEAR("x")')).not.toContain('NEAR');
  });

  it('dice qué artículos cambiaron frente a la base anterior', () => {
    const a = (numeral: string, texto: string) => ({ norma: 'N', libro: 1, numeral, titulo: 't', texto });
    const c = comparar([a('1', 'x'), a('2', 'x'), a('3', 'x')], [a('1', 'x'), a('2', 'y'), a('4', 'x')]);
    expect([c.nuevos, c.cambiados, c.quitados].map((l: { numeral: string }[]) => l.map((x) => x.numeral))).toEqual([['4'], ['2'], ['3']]);
  });
});

// Solo en un equipo con las normas: los PDF no están en el repositorio.
const dir = process.env.NORMAS_DIR;
const hay = !!dir && existsSync(dir) && readdirSync(dir).some((f) => /^Libro-3-Resolucion-40284/.test(f));
describe.skipIf(!hay)('RETIE real', () => {
  it.each(FUENTES as { libro: number | null }[])('libro $libro: cada corte coincide con el PDF y con su tabla de contenido impresa', async (fuente: { libro: number | null }) => {
    const r = await leerFuente(dir!, fuente);
    expect(r.problemas).toEqual([]);
    if (!fuente.libro) { expect(r.articulos).toHaveLength(5); return; }
    // La tabla de contenido es independiente del índice interno con el que se cortó.
    const contenido: [string, number][] = [];
    let abierto: string | null = null;
    for (const l of r.antesDelPrimero as { texto: string }[]) {
      const cab = /^(LIBRO|CAP)/i.test(l.texto) ? null : leerTitulo(l.texto, fuente.libro);
      if (cab) abierto = cab.numeral;
      const pagina = /(?:\.{2,}|\s)\s*(\d+)\s*$/.exec(l.texto);
      if (abierto && pagina) { contenido.push([abierto, Number(pagina[1])]); abierto = null; }
    }
    expect(contenido.length).toBeGreaterThan(8);
    const porNumeral = new Map(r.articulos.map((a: { numeral: string; pagina: number }) => [a.numeral, a.pagina]));
    expect(contenido.filter(([n, p]) => porNumeral.get(n) !== p).map(([n, p]) => `${n}: contenido ${p}, corte ${porNumeral.get(n)}`)).toEqual([]);
  }, 60000);
});

it('cita como el chip de norma', () => {
  expect(cita({ norma: 'RETIE', libro: null, tipo: 'anexo', numeral: 'Anexo 5' })).toBe('RETIE · Anexo 5');
});
