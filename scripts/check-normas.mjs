#!/usr/bin/env node
// Ningún PDF de normas puede entrar al repositorio (AGENTS.md, "Normas y derechos de autor").
//
// No se fía de los nombres: revisa el contenido de lo que git tiene listo para guardar. Falla si encuentra
//   - un PDF, con cualquier nombre o extensión, que no esté en security/pdf-permitidos.json,
//   - una base SQLite (la de normas vive en datos/),
//   - un PDF o una base en el historial, aunque ya se haya borrado: al subir el repositorio también se publica.
// La lista permite cada archivo por su huella de git, así que cambiar uno por otro con el mismo nombre también falla.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const LISTA = new URL('../security/pdf-permitidos.json', import.meta.url);
const EXTENSION = /\.(pdf|sqlite3?|db)$/i;

/** Los lectores de PDF aceptan la marca en los primeros 1024 bytes, no solo al comienzo. */
export function tipoDe(bytes) {
  const inicio = bytes.subarray(0, 1024).toString('latin1');
  if (inicio.startsWith('SQLite format 3\0')) return 'base SQLite';
  return inicio.includes('%PDF-') ? 'PDF' : null;
}

/** Problemas del repositorio en `raiz`. permitidos: huellas de git (blob) aceptadas. */
export function revisar(raiz, permitidos) {
  const git = (...args) => execFileSync('git', ['-C', raiz, ...args], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
  const problemas = new Map();
  const anotar = (huella, ruta, que) => { if (!permitidos.has(huella) && !problemas.has(`${huella} ${ruta}`)) problemas.set(`${huella} ${ruta}`, `${ruta}: ${que}`); };

  const indice = new Map(git('ls-files', '-s', '-z').toString().split('\0').filter(Boolean).map((l) => {
    const [, huella, ruta] = /^\d+ (\w+) \d\t(.*)$/s.exec(l);
    return [ruta, huella];
  }));
  // Candidatos: por contenido (git grep mira el índice, no la carpeta) y por extensión.
  let porContenido = [];
  try {
    porContenido = git('grep', '--cached', '-l', '-a', '-z', '-F', '--full-name', '-e', '%PDF-', '-e', 'SQLite format 3').toString().split('\0').filter(Boolean);
  } catch (e) {
    if (e.status !== 1) throw e; // 1: sin coincidencias
  }
  for (const ruta of new Set([...porContenido, ...[...indice.keys()].filter((r) => EXTENSION.test(r))])) {
    const huella = indice.get(ruta);
    if (!huella || permitidos.has(huella)) continue;
    const tipo = tipoDe(git('cat-file', 'blob', huella)) ?? (EXTENSION.test(ruta) ? 'extensión de PDF o de base de datos' : null);
    if (tipo) anotar(huella, ruta, tipo);
  }

  let historial = '';
  try {
    git('rev-parse', '--verify', '-q', 'HEAD');
    historial = git('rev-list', '--objects', 'HEAD').toString();
  } catch (e) {
    if (e.status !== 1) throw e; // 1: todavía no hay commits
  }
  for (const l of historial.split('\n')) {
    const i = l.indexOf(' ');
    if (i > 0 && EXTENSION.test(l)) anotar(l.slice(0, i), l.slice(i + 1), 'está en el historial de git');
  }
  return [...problemas.values()];
}

export const leerPermitidos = () => new Set(Object.keys(JSON.parse(readFileSync(LISTA, 'utf8')).archivos));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problemas = revisar(RAIZ, leerPermitidos());
  for (const p of problemas) console.error(p);
  if (problemas.length) {
    console.error('\nHay archivos que no pueden entrar al repositorio. Si es una norma, sácala con: git rm --cached "<ruta>"');
    console.error('Si ya quedó en un commit, no lo subas: hay que quitarlo también del historial.');
    process.exitCode = 1;
  } else console.log('Sin PDF de normas ni bases de datos en el repositorio.');
}
