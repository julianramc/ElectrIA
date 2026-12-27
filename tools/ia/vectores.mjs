#!/usr/bin/env node
// Convierte en vectores, con un modelo más grande que la red de la app, los párrafos del RETIE y las preguntas con que se entrena y se mide. Sirve para dos cosas: saber si un
// modelo así busca mejor (tools/ia/comparar.mjs) y, si busca mejor, enseñarle a la red pequeña lo que él sabe. Corre en GitHub, con llama-server prendido en modo --embedding.
//   node tools/ia/vectores.mjs --modelo e5-small --url http://127.0.0.1:8080 > salida.txt
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const arg = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const url = arg('url', 'http://127.0.0.1:8080'), m = JSON.parse(readFileSync(new URL('./modelos.json', import.meta.url), 'utf8')).vectores.find((x) => x.id === arg('modelo'));
if (!m) throw new Error('Falta --modelo, uno de los «vectores» de tools/ia/modelos.json');

async function pedir(textos) {
  const r = await fetch(`${url}/v1/embeddings`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(600000), body: JSON.stringify({ input: textos }) });
  if (r.ok) return (await r.json()).data.sort((a, b) => a.index - b.index).map((x) => x.embedding);
  const error = await r.text();
  // Una tabla llena de números gasta más de lo que el modelo recibe: ese texto va recortado.
  if (!/larger than/.test(error)) throw new Error(`${r.status} ${error.slice(0, 300)}`);
  if (textos.length === 1) return pedir([textos[0].slice(0, Math.floor(textos[0].length * 0.8))]);
  const uno = []; for (const t of textos) uno.push(...await pedir([t]));
  return uno;
}
async function convertir(textos) {
  const salida = [];
  for (let i = 0; i < textos.length; i += 16) {
    // Las primeras posiciones guardan casi todo: así entrenaron estos modelos.
    for (const embedding of await pedir(textos.slice(i, i + 16).map((t) => t.slice(0, m.letras)))) { const v = embedding.slice(0, m.dim), n = Math.hypot(...v) || 1; salida.push(...v.map((x) => Math.max(-127, Math.min(127, Math.round((x / n) * 400))))); }
    if (i % 1600 === 0) console.error(`${i}/${textos.length}`);
  }
  return salida;
}

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
let pasajes, preguntas;
try {
  const [{ cargarRetie }, { partirEnPasajes }, { cargarAprendido }] = await Promise.all(['/src/data/retie/index.ts', '/src/consulta/buscador.ts', '/src/data/retie/aprendido.ts'].map((x) => vite.ssrLoadModule(x)));
  const utiles = (await cargarRetie()).filter((a) => a.texto.length);
  pasajes = partirEnPasajes(utiles).map((p) => [utiles[p.de].titulo, p.texto]);
  const leer = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
  preguntas = [...new Set([...['ajuste', 'banco', 'examen'].flatMap((f) => leer(`../consulta/${f}.json`).preguntas.map((p) => p.pregunta)), ...leer('../consulta/examen.json').fuera, ...leer('../consulta/banco.json').fuera,
    ...['banco', 'ajuste', 'examen', 'examen2', 'examen3', 'practica'].flatMap((f) => leer(`./${f}.json`).casos.filter((c) => c.grupo === 'norma').map((c) => c.pregunta)), ...(await cargarAprendido()).preguntas.flat()])];
} finally { await vite.close(); }
const t0 = Date.now(), P = await convertir(pasajes.map(([t, x]) => m.parrafo.replace('{t}', () => t).replace('{x}', () => x))), Q = await convertir(preguntas.map((q) => m.pregunta.replace('{x}', () => q)));
console.error(`${pasajes.length} párrafos y ${preguntas.length} preguntas en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
// Va comprimido al registro del trabajo, en renglones cortos.
const datos = gzipSync(Int8Array.from([...P, ...Q])).toString('base64');
for (let i = 0; i < datos.length; i += 4000) console.log(`@@${datos.slice(i, i + 4000)}`);
console.log(`@@FIN ${JSON.stringify({ modelo: m.id, dim: m.dim, pasajes: pasajes.length, preguntas: preguntas.length })}`);
