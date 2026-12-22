#!/usr/bin/env node
// Busca en la base local de normas: npm run normas:buscar -- "puesta a tierra"
import { abrirBase, buscar } from './base.mjs';

const args = process.argv.slice(2);
const json = args.includes('--json');
const texto = args.filter((a) => a !== '--json').join(' ').trim();
try {
  if (!texto) throw new Error('Escribe qué buscar, por ejemplo: npm run normas:buscar -- "puesta a tierra"');
  const db = abrirBase();
  const filas = buscar(db, texto);
  db.close();
  if (json) console.log(JSON.stringify(filas, null, 2));
  else if (!filas.length) console.log(`No encontré "${texto}" en las normas cargadas.`);
  else for (const r of filas) console.log(`${r.cita} · ${r.titulo} (página ${r.pagina})\n    ${r.extracto.replace(/\s+/g, ' ').trim()}\n`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
