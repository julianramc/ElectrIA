#!/usr/bin/env node
// Pasa el RETIE de la base local a src/data/retie/texto.json, para consultarlo dentro de la app sin internet:
//   npm run normas:exportar
// Solo sale el RETIE, que es una norma pública. La NTC 2050 y las normas de EPM no salen de la base (AGENTS.md).
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { abrirBase } from '../ingest/base.mjs';
import { reunir } from './reunir.mjs';

const PUBLICAS = ['RETIE'];
const TIPOS = { capitulo: 0, titulo: 1, articulo: 2, numeral: 3, anexo: 4 };
const salida = new URL('../../src/data/retie/texto.json', import.meta.url);
try {
  const db = abrirBase();
  const fuentes = db.prepare('SELECT * FROM fuentes ORDER BY id').all().filter((f) => PUBLICAS.includes(f.norma));
  if (!fuentes.length) throw new Error('La base no trae el RETIE.');
  if (new Set(fuentes.map((f) => f.edicion)).size > 1) throw new Error('La base trae libros del RETIE de ediciones distintas.');
  const trozos = db.prepare('SELECT pagina, texto FROM fragmentos WHERE articulo_id = ? ORDER BY id');
  const articulos = fuentes.flatMap((f) => db.prepare('SELECT * FROM articulos WHERE fuente_id = ? ORDER BY id').all(f.id)
    .map((a) => [f.libro ?? 0, TIPOS[a.tipo], a.numeral, a.titulo, a.pagina, reunir(trozos.all(a.id))]));
  db.close();
  const texto = gzipSync(JSON.stringify(articulos), { level: 9 }).toString('base64');
  writeFileSync(salida, `${JSON.stringify({ norma: 'RETIE', edicion: fuentes[0].edicion, articulos: texto })}\n`);
  console.log(`${articulos.length} artículos del RETIE, ${Math.round(texto.length / 1024)} KB`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
