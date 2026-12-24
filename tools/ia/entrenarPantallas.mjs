#!/usr/bin/env node
// Entrena con qué pantalla de la app se hace lo que alguien pide (src/ia/pantallas.json), con las preguntas de los bancos que ya se gastaron. Tarda segundos en cualquier computador.
//   npm run ia:pantallas
//   … -- --bancos practica,examen2 --probar examen3 --sin-guardar     cuántas acierta en un banco que no se le enseñó
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const arg = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const lee = (b) => JSON.parse(readFileSync(`tools/ia/${b}.json`, 'utf8')).casos.filter((c) => c.grupo === 'app' && c.espera?.vista?.length === 1 && !c.espera.vista[0].startsWith('_')).map((c) => ({ q: c.pregunta, y: c.espera.vista[0] }));
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const [{ rasgosDePregunta, crearClasificador }, { LUGARES }] = await Promise.all(['/src/consulta/clasificador.ts', '/src/ia/mapa.ts'].map((m) => vite.ssrLoadModule(m)));
  let s = 11; const azar = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const barajar = (x) => { for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  // Además de las preguntas, cada pantalla enseña con lo que dice de ella el mapa.
  const ej = [...arg('bancos', 'banco,ajuste,examen,practica,examen2,examen3,practica4,examen4').split(',').flatMap(lee), ...LUGARES.flatMap((l) => [l.nombre, l.paraQue, ...l.tambien.split(',')].map((q) => ({ q: q.trim(), y: l.vista })))];
  const clases = LUGARES.map((l) => l.vista), K = clases.length, veces = new Map();
  for (const x of ej) for (const r of (x.r = rasgosDePregunta(x.q))) veces.set(r, (veces.get(r) ?? 0) + 1);
  const rasgos = [...veces].filter(([, n]) => n > 1).map(([r]) => r), id = new Map(rasgos.map((r, i) => [r, i])), W = new Float32Array(rasgos.length * K), G = new Float32Array(rasgos.length * K).fill(1e-3);
  const cod = ej.map((x) => ({ c: x.r.map((r) => id.get(r)).filter((i) => i !== undefined), y: clases.indexOf(x.y) })).filter((x) => x.c.length && x.y >= 0);
  for (let vuelta = 0; vuelta < 40; vuelta++) for (const { c, y } of barajar(cod)) {
    const n = Math.sqrt(c.length), p = new Float64Array(K); for (const i of c) for (let k = 0; k < K; k++) p[k] += W[i * K + k] / n;
    const m = Math.max(...p); let t = 0; for (let k = 0; k < K; k++) t += p[k] = Math.exp(p[k] - m);
    for (let k = 0; k < K; k++) { const g = p[k] / t - (k === y ? 1 : 0); for (const i of c) { const j = i * K + k, d = g / n + 3e-4 * W[j]; G[j] += d * d; W[j] -= (0.12 * d) / Math.sqrt(G[j]); } }
  }
  const escala = W.reduce((m, x) => Math.max(m, Math.abs(x)), 0) / 127, datos = { clases, rasgos: rasgos.join(' '), votos: Buffer.from(Int8Array.from(W, (x) => Math.round(x / escala)).buffer).toString('base64'), escala };
  const escoge = crearClasificador(datos), mejor = (q) => [...escoge(q)].sort((a, b) => b[1] - a[1])[0];
  console.log(`${ej.length} ejemplos, ${rasgos.length} rasgos, ${K} pantallas, ${Math.round(JSON.stringify(datos).length / 1024)} KB`);
  for (const b of arg('probar', '').split(',').filter(Boolean)) { const c = lee(b), mal = c.filter((x) => mejor(x.q)[0] !== x.y); console.log(`${b}: ${c.length - mal.length} de ${c.length}`); for (const x of mal) console.log(`  ${x.y} → ${mejor(x.q).map((z) => (typeof z === 'number' ? z.toFixed(2) : z)).join(' ')} «${x.q.slice(0, 130)}»`); }
  if (!process.argv.includes('--sin-guardar')) writeFileSync('src/ia/pantallas.json', `${JSON.stringify(datos)}\n`);
} finally { await vite.close(); }
