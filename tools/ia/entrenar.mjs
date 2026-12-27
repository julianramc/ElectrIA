#!/usr/bin/env node
// Entrena el buscador del RETIE: aprende qué palabras de la calle apuntan a qué párrafo, con las preguntas que escribió un modelo para cada uno (src/data/retie/preguntas.json).
// Es una red pequeña: cada palabra es una lista de 48 números y un texto es la suma de las suyas; se entrena para que una pregunta quede cerca de su párrafo y lejos de los
// demás. Corre en un computador normal en minutos y en el celular responde en milésimas.
//   npm run ia:entrenar                       con las preguntas que ya tiene la app, y guarda el resultado en src/data/retie/aprendido.json
//   … -- --preguntas crudo.json               con las que escribió «Datos para la IA» (tarea=preguntas): [[pasaje, [preguntas]], …]
//   … -- --repaso tools/ia/practica.json,…    suma las preguntas de los bancos que ya se usaron para corregir; nunca el del examen que falta por correr
//   … -- --probar a.json,b.json --sin-guardar mide con [{ pregunta, numerales }], sin tocar la app
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const arg = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const D = Number(arg('dim', 48)), EPOCAS = Number(arg('epocas', 15)), LOTE = 160, TEMP = 0.06, PASO = Number(arg('paso', 0.004));
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const [{ cargarRetie }, { partirEnPasajes, crearBuscador, huellaDe, PESOS }, { rasgos, crearVectores }, { cargarAprendido }] = await Promise.all(['/src/data/retie/index.ts', '/src/consulta/buscador.ts', '/src/consulta/vectores.ts', '/src/data/retie/aprendido.ts'].map((m) => vite.ssrLoadModule(m)));

let s = 7; const azar = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const barajar = (x) => { for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

const articulos = await cargarRetie(), utiles = articulos.filter((a) => a.texto.length), pasajes = partirEnPasajes(utiles);
const crudo = arg('preguntas') && new Map(JSON.parse(readFileSync(arg('preguntas'), 'utf8')));
// Las que se salen de tamaño o se repiten en varios párrafos no distinguen nada.
const cuantas = new Map(); for (const qs of crudo?.values() ?? []) for (const q of new Set(qs)) cuantas.set(q, (cuantas.get(q) ?? 0) + 1);
const preguntas = crudo ? pasajes.map((_, i) => [...new Set((crudo.get(i) ?? []).map((q) => q.trim()))].filter((q) => q.length > 12 && q.length <= 140 && cuantas.get(q) < 3)) : (await cargarAprendido()).preguntas;
// Las preguntas de los bancos que ya se gastaron en medir también enseñan: la de norma cuenta tres veces, porque se parece más a lo que pregunta una persona. No se guardan con las demás.
const repasos = [];
if (arg('repaso')) {
  const b = crearBuscador(articulos, { ...PESOS, minimoAprendido: 0 }, await cargarAprendido());
  for (const f of arg('repaso').split(',')) for (const c of JSON.parse(readFileSync(f, 'utf8')).casos) {
    if (!['norma', 'tabla'].includes(c.grupo) || !c.espera.numerales) continue;
    const h = b.buscar(c.pregunta, 30).find((x) => c.espera.numerales.includes(x.articulo.numeral)), j = h?.orden[0]?.puesto;
    if (j !== undefined) for (let i = 0; i < (c.grupo === 'norma' ? 3 : 1); i++) repasos.push([j, c.pregunta]);
  }
  console.log(`${repasos.length} preguntas de repaso`);
}
const pares = barajar(repasos.concat(preguntas.flatMap((qs, i) => qs.map((q) => [i, q]))));

// Vocabulario: lo que sale dos veces o más, con su rareza.
const veces = new Map(), textoDe = (i) => `${utiles[pasajes[i].de].titulo}. ${pasajes[i].texto}`;
const rp = pasajes.map((_, i) => rasgos(textoDe(i))), rq = pares.map(([, q]) => rasgos(q));
for (const r of [...rp, ...rq]) for (const x of new Set(r)) veces.set(x, (veces.get(x) ?? 0) + 1);
const vocab = [...veces].filter(([, n]) => n > 1).map(([x]) => x), id = new Map(vocab.map((x, i) => [x, i])), V = vocab.length, N = rp.length + rq.length;
const idf = Float32Array.from(vocab, (x) => Math.log(1 + N / veces.get(x)) / 5);
const codigo = (r) => Uint32Array.from([...new Set(r)].filter((x) => id.has(x)).map((x) => id.get(x)));
const cp = rp.map(codigo), cq = rq.map(codigo);
console.log(`${pares.length} pares, ${pasajes.length} pasajes, ${V} palabras`);

const E = Float32Array.from({ length: V * D }, () => (azar() - 0.5) * 0.2), W = Float32Array.from(idf), mE = new Float32Array(V * D), vE = new Float32Array(V * D), mW = new Float32Array(V), vW = new Float32Array(V);
const vector = (c, salida = new Float32Array(D)) => {
  salida.fill(0);
  for (const t of c) { const w = W[t], o = t * D; for (let k = 0; k < D; k++) salida[k] += w * E[o + k]; }
  let n = 0; for (let k = 0; k < D; k++) n += salida[k] ** 2; n = Math.sqrt(n) || 1;
  for (let k = 0; k < D; k++) salida[k] /= n;
  return [salida, n];
};
let t = 0;
// Se tapan palabras al azar para que no se aprenda las frases de memoria.
const tapar = (c, parte) => { const r = c.filter(() => azar() > parte); return r.length ? r : c; };
// Una persona cuenta el caso además de preguntar («estoy en una obra y el cliente me dice…»). A la mayoría se le agregan palabras de otras preguntas, para que aprenda a no hacerles caso.
const PAJA = Number(arg('paja', 0.8)), HASTA = Number(arg('hasta', 16));
const conPaja = (c) => { if (azar() > PAJA) return c; const r = new Set(c), n = 2 + Math.floor(azar() * (HASTA - 1)); for (let i = 0; i < n; i++) { const o = cq[Math.floor(azar() * cq.length)]; if (o.length) r.add(o[Math.floor(azar() * o.length)]); } return [...r]; };
function lote(ids) {
  const B = ids.length, tq = ids.map((i) => conPaja(tapar(cq[i], 0.25))), tp = ids.map((i) => tapar(cp[pares[i][0]], 0.3)), q = tq.map((c) => vector(c)), p = tp.map((c) => vector(c)), S = new Float32Array(B * B), gq = ids.map(() => new Float32Array(D)), gp = ids.map(() => new Float32Array(D));
  let perdida = 0;
  for (let i = 0; i < B; i++) for (let j = 0; j < B; j++) { let d = 0; for (let k = 0; k < D; k++) d += q[i][0][k] * p[j][0][k]; S[i * B + j] = d / TEMP; }
  // Dos preguntas del mismo párrafo no compiten entre sí.
  const mismo = (i, j) => i !== j && pares[ids[i]][0] === pares[ids[j]][0];
  for (const alReves of [false, true]) for (let i = 0; i < B; i++) {
    const at = (j) => (alReves ? S[j * B + i] : S[i * B + j]); let m = -1e9, z = 0;
    for (let j = 0; j < B; j++) if (!mismo(i, j)) m = Math.max(m, at(j));
    for (let j = 0; j < B; j++) if (!mismo(i, j)) z += Math.exp(at(j) - m);
    for (let j = 0; j < B; j++) {
      if (mismo(i, j)) continue;
      const g = (Math.exp(at(j) - m) / z - (i === j ? 1 : 0)) / (TEMP * 2 * B), [a, b] = alReves ? [j, i] : [i, j];
      if (i === j) perdida -= (at(j) - m - Math.log(z)) / (2 * B);
      for (let k = 0; k < D; k++) { gq[a][k] += g * p[b][0][k]; gp[b][k] += g * q[a][0][k]; }
    }
  }
  const dE = new Map(), dW = new Map();
  const atras = (c, [v, n], g) => {
    let d = 0; for (let k = 0; k < D; k++) d += g[k] * v[k];
    const u = new Float32Array(D); for (let k = 0; k < D; k++) u[k] = (g[k] - d * v[k]) / n;
    for (const x of c) {
      let e = dE.get(x); if (!e) dE.set(x, e = new Float32Array(D));
      let w = 0; const o = x * D; for (let k = 0; k < D; k++) { e[k] += W[x] * u[k]; w += E[o + k] * u[k]; }
      dW.set(x, (dW.get(x) ?? 0) + w);
    }
  };
  ids.forEach((_, n) => { atras(tq[n], q[n], gq[n]); atras(tp[n], p[n], gp[n]); });
  t++;
  const c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t;
  for (const [x, e] of dE) {
    const o = x * D; for (let k = 0; k < D; k++) { const g = e[k]; mE[o + k] = 0.9 * mE[o + k] + 0.1 * g; vE[o + k] = 0.999 * vE[o + k] + 0.001 * g * g; E[o + k] -= PASO * (mE[o + k] / c1) / (Math.sqrt(vE[o + k] / c2) + 1e-8); }
    const g = dW.get(x); mW[x] = 0.9 * mW[x] + 0.1 * g; vW[x] = 0.999 * vW[x] + 0.001 * g * g; W[x] = Math.max(0.02, W[x] - PASO * 2 * (mW[x] / c1) / (Math.sqrt(vW[x] / c2) + 1e-8));
  }
  return perdida;
}

// ---- Cómo se mide: con preguntas que no son del entrenamiento, en qué puesto queda el artículo correcto.
const pruebas = (arg('probar') ?? '').split(',').filter(Boolean).map((f) => [f.split('/').pop().replace('.json', ''), JSON.parse(readFileSync(f, 'utf8'))]);
const es = (n, x) => n === x || n.startsWith(`${x}.`) || x.startsWith(`${n}.`) && n.split('.').length > 2;
const puestoDe = (orden, numerales) => { const i = orden.findIndex((a) => numerales.some((x) => es(a, x))); return i < 0 ? 99 : i; };
function medir(nombre, ordenar) {
  console.log(`  ${nombre}: ${pruebas.map(([k, x]) => { const r = x.map((c) => puestoDe(ordenar(c.pregunta), c.numerales)), n = r.length; return `${k} ${[1, 3, 4, 8].map((m) => `${m}º ${((100 * r.filter((v) => v < m).length) / n).toFixed(0)}`).join(' ')}`; }).join(' | ')}`);
}
const porArticulo = (puntos) => { const m = new Map(); puntos.forEach((v, i) => { const a = utiles[pasajes[i].de]; if (v > (m.get(a.numeral) ?? -1)) m.set(a.numeral, v); }); return [...m].sort((a, b) => b[1] - a[1]); };
const solo = (vp) => (q) => { const [v] = vector(codigo(rasgos(q))); return porArticulo(vp.map((p) => { let d = 0; for (let k = 0; k < D; k++) d += p[k] * v[k]; return d; })).slice(0, 10).map(([n]) => n); };
/** El buscador de la app con lo aprendido hasta aquí. */
const deLaApp = (vectores, p = {}) => { const b = crearBuscador(articulos, { ...PESOS, minimoAprendido: 0, ...p }, { preguntas, vectores }); return (q) => b.buscar(q, 10).map((h) => h.articulo.numeral); };
if (pruebas.length) { const b = crearBuscador(articulos); medir('solo palabras', (q) => b.buscar(q, 10).map((h) => h.articulo.numeral)); medir('con las preguntas', deLaApp()); }

const orden = pares.map((_, i) => i);
for (let e = 1; e <= EPOCAS; e++) {
  barajar(orden); let suma = 0, n = 0; const t0 = Date.now();
  for (let i = 0; i + LOTE <= orden.length; i += LOTE) { suma += lote(orden.slice(i, i + LOTE)); n++; }
  console.log(`época ${e}: pérdida ${(suma / Math.max(1, n)).toFixed(3)} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (pruebas.length && (e % 5 === 0 || e === EPOCAS)) medir('la red sola', solo(cp.map((c) => vector(c)[0])));
}
// Cada palabra con su peso ya puesto, en números de 8 bits.
const M = new Float32Array(V * D); for (let x = 0; x < V; x++) for (let k = 0; k < D; k++) M[x * D + k] = E[x * D + k] * W[x];
let max = 0; for (const x of M) max = Math.max(max, Math.abs(x));
const vectores = { dim: D, escala: Number((max / 127).toPrecision(5)), palabras: vocab.join(' '), datos: Buffer.from(Int8Array.from(M, (x) => Math.round((x / max) * 127)).buffer).toString('base64') };
if (pruebas.length) for (const entrenado of [0.5, 1, 1.5]) medir(`las palabras, las preguntas y la red (peso ${entrenado})`, deLaApp(crearVectores(vectores), { entrenado }));
if (!process.argv.includes('--sin-guardar')) {
  const datos = gzipSync(JSON.stringify({ preguntas, vectores }), { level: 9 }).toString('base64');
  writeFileSync('src/data/retie/aprendido.json', `${JSON.stringify({ huella: huellaDe(pasajes), datos })}\n`);
  console.log(`Guardado: ${(datos.length / 1024).toFixed(0)} KB`);
}
await vite.close();
