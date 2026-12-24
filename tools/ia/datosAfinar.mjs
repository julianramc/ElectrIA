#!/usr/bin/env node
// Arma los ejemplos para afinar el modelo (tools/ia/afinar.py) sin que los escriba otra IA: cada uno es lo mismo que recibe el modelo en la app (instrucciones, pregunta y párrafos
// encontrados) y la respuesta que debía dar, sacada del texto oficial con su cita. Uno de cada ocho va sin el artículo que contesta: ahí la respuesta buena es decir que no lo encontró.
//   node tools/ia/datosAfinar.mjs --cuantos 4000 --salida afinar.jsonl
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const arg = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const CUANTOS = Number(arg('cuantos', 4000)), salida = arg('salida', 'afinar.jsonl');
let s = Number(arg('semilla', 1)) * 104729;
const azar = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const [{ preguntar }, { armarBuscador }, { partirEnPasajes }, { cargarRetie }, { cargarAprendido }, { contestarSinModelo }, { leerPedido }] = await Promise.all(
    ['/src/ia/junior.ts', '/src/consulta/cargar.ts', '/src/consulta/buscador.ts', '/src/data/retie/index.ts', '/src/data/retie/aprendido.ts', '/src/ia/tablas.ts', '/src/consulta/leerPedido.ts'].map((m) => vite.ssrLoadModule(m)));
  const buscador = await armarBuscador(), utiles = (await cargarRetie()).filter((a) => a.texto.length), pasajes = partirEnPasajes(utiles), { preguntas } = await cargarAprendido();
  // Los párrafos con que se mide no se enseñan: si no, la nota sería de memoria.
  const llano = (t) => t.toLowerCase().replace(/\s+/g, ' '), medidos = new Set(['practica', 'examen', 'examen2', 'banco'].flatMap((f) => { try { return JSON.parse(readFileSync(`tools/ia/${f}.json`, 'utf8')).casos.flatMap((c) => c.espera.parrafo ?? []); } catch { return []; } }).map((t) => llano(t).slice(0, 80)));
  const posibles = preguntas.flatMap((qs, i) => (/^(?:Tabla|Figura|Fuente)/.test(pasajes[i].texto) || medidos.has(llano(pasajes[i].texto).slice(0, 80)) ? [] : qs.map((q) => [i, q]))).map((x) => [azar(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

  /** Las frases del párrafo que contestan, tal como están en la norma. */
  const respuesta = (q, i) => {
    const a = utiles[pasajes[i].de], frases = pasajes[i].texto.split(/\n+|(?<=[.;:])\s+(?=[A-ZÁÉÍÓÚÑ])/).map((f) => f.replace(/^(?:[a-z]{1,2}|\d{1,2})[.)] ?/, '').trim()).filter((f) => f.length > 25);
    const puntos = frases.map((f, k) => [new Set(buscador.marcar(q, f).filter((x) => x.marca).map((x) => llano(x.texto))).size, k]).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
    if (!puntos.length || puntos[0][0] < 2) return undefined;
    const van = puntos.filter(([n]) => n >= Math.max(2, 0.6 * puntos[0][0])).slice(0, 2).map(([, k]) => k).sort((x, y) => x - y), t = van.map((k) => frases[k].replace(/[.;:]$/, '')).join('. ');
    return t.length > 40 && t.length < 480 ? `${t} (RETIE ${a.numeral}).` : undefined;
  };

  const ejemplos = [];
  for (const [i, q] of posibles) {
    if (ejemplos.length >= CUANTOS) break;
    const de = utiles[pasajes[i].de], sin = ejemplos.length % 8 === 7, bien = respuesta(q, i);
    if (!bien || leerPedido(q) || await contestarSinModelo(q, { cambios: [], buscador: async () => buscador })) continue;
    // Se corre la app de verdad con un modelo que solo anota lo que le llega.
    let pedido;
    const suyo = sin ? { ...buscador, buscar: (x, n = 5) => buscador.buscar(x, n + 4).filter((h) => h.articulo.numeral !== de.numeral).slice(0, n) } : buscador;
    const t = await preguntar(q, { cambios: [], buscador: async () => suyo }, [], { pedir: async (p) => { if (p.response_format) return { texto: '{"agentes":["norma"]}', llamadas: [] }; pedido ??= structuredClone(p); return { texto: 'Listo.', llamadas: [] }; } }).catch(() => undefined);
    const leido = pedido?.messages.filter((m) => m.role === 'tool').map((m) => m.content).join('\n') ?? '';
    if (t?.agentes.join() !== 'norma' || !pedido || (!sin && !llano(leido).includes(llano(pasajes[i].texto.split('\n').sort((x, y) => y.length - x.length)[0]).slice(0, 80)))) continue;
    ejemplos.push({ messages: [...pedido.messages, { role: 'assistant', content: sin ? 'No lo encontré en el RETIE.' : bien }], tools: pedido.tools });
  }
  writeFileSync(salida, ejemplos.map((e) => JSON.stringify(e)).join('\n'));
  console.log(`${ejemplos.length} ejemplos en ${salida}`);
} finally { await vite.close(); }
