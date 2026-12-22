#!/usr/bin/env node
// Lee los PDF de normas de NORMAS_DIR y arma la base local de búsqueda en datos/normas.sqlite.
// Los PDF y la base nunca entran al repositorio. Por ahora solo el RETIE, que es público.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RUTA_BASE, abrirBase, crearBase } from './base.mjs';
import { partir } from './partir.mjs';
import { cortesDeAnexos, leerPdf } from './pdf.mjs';

const EDICION = 'Resolución 40284 del 23 de junio de 2026';
export const FUENTES = [1, 2, 3, 4].map((libro) => ({ norma: 'RETIE', edicion: EDICION, libro, patron: new RegExp(`^Libro-${libro}-Resolucion-40284.*\\.pdf$`, 'i') }))
  .concat({ norma: 'RETIE', edicion: EDICION, libro: null, patron: /^Anexos-Resolucion-40284.*\.pdf$/i });

export async function leerFuente(dir, fuente) {
  const archivos = readdirSync(dir).filter((f) => fuente.patron.test(f));
  const nombre = fuente.libro ? `Libro ${fuente.libro}` : 'Anexos';
  if (archivos.length !== 1) throw new Error(`${nombre}: se esperaba un PDF y hay ${archivos.length}`);
  const pdf = await leerPdf(join(dir, archivos[0]));
  const cortes = fuente.libro ? pdf.cortes.filter((c) => !/^LIBRO \d/.test(c.titulo)) : cortesDeAnexos(pdf.lineas);
  const r = partir(pdf.lineas, cortes, fuente.libro);
  const problemas = [...pdf.paginasMal, ...r.problemas];
  if (!r.articulos.length) problemas.push('no se encontró ningún artículo');
  // Antes del primer artículo solo puede estar la portada, la tabla de contenido y el nombre del libro.
  const primera = Math.min(...r.articulos.map((a) => a.pagina));
  for (const l of r.antesDelPrimero) if (l.pagina === primera && !/^LIBRO \d/.test(l.texto.trim())) problemas.push(`texto sin artículo en la página ${l.pagina}: "${l.texto.slice(0, 80)}"`);
  const { patron: _, ...datos } = fuente;
  return { ...datos, nombre, archivo: archivos[0], sha256: createHash('sha256').update(pdf.datos).digest('hex'), paginas: pdf.paginas, articulos: r.articulos, antesDelPrimero: r.antesDelPrimero, problemas, avisos: r.avisos };
}

/** Qué artículos cambiaron frente a la base anterior: los cálculos que los citan hay que revisarlos. */
export function comparar(antes, ahora) {
  const clave = (a) => `${a.norma} ${a.libro ?? ''} ${a.numeral} ${a.titulo}`;
  const m = new Map(antes.map((a) => [clave(a), a]));
  const nuevos = ahora.filter((a) => !m.has(clave(a)));
  const cambiados = ahora.filter((a) => m.has(clave(a)) && m.get(clave(a)).texto !== a.texto);
  const quedan = new Set(ahora.map(clave));
  return { nuevos, cambiados, quitados: antes.filter((a) => !quedan.has(clave(a))) };
}

async function main() {
  const dir = process.env.NORMAS_DIR;
  if (!dir || !existsSync(dir)) throw new Error('NORMAS_DIR no apunta a una carpeta que exista. Debe tener la ruta de tu carpeta de normas.');
  const fuentes = [];
  for (const f of FUENTES) {
    const r = await leerFuente(dir, f);
    console.log(`${r.nombre}: ${r.paginas} páginas, ${r.articulos.length} artículos`);
    for (const a of r.avisos) console.log(`  Aviso: ${a}`);
    for (const p of r.problemas) console.error(`  Problema: ${p}`);
    fuentes.push(r);
  }
  if (fuentes.some((f) => f.problemas.length)) throw new Error('La base no se tocó: hay cortes que no coinciden con el PDF.');

  const planos = fuentes.flatMap((f) => f.articulos.map((a) => ({ ...a, norma: f.norma, libro: f.libro })));
  if (existsSync(RUTA_BASE)) {
    const db = abrirBase();
    const antes = db.prepare('SELECT f.norma, f.libro, a.numeral, a.titulo, a.texto FROM articulos a JOIN fuentes f ON f.id = a.fuente_id').all();
    db.close();
    const c = comparar(antes, planos);
    for (const [k, v] of Object.entries(c)) if (v.length) console.log(`Artículos ${k}: ${v.length} (${v.slice(0, 15).map((a) => a.numeral).join(', ')}${v.length > 15 ? '…' : ''})`);
    if (!Object.values(c).some((v) => v.length)) console.log('Sin cambios frente a la base anterior.');
  }
  // Se arma aparte y se cambia de una vez: si algo falla, la base anterior queda intacta.
  mkdirSync(dirname(RUTA_BASE), { recursive: true });
  const nueva = `${RUTA_BASE}.nueva`;
  rmSync(nueva, { force: true });
  crearBase(nueva, fuentes);
  renameSync(nueva, RUTA_BASE);
  console.log(`Base lista: ${planos.length} artículos en ${RUTA_BASE}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
