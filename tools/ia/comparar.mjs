#!/usr/bin/env node
// Compara la búsqueda de la app con la misma búsqueda usando un modelo más grande, con los vectores que escribió «Datos para la IA» (tarea=vectores).
//   node tools/ia/comparar.mjs registros/   un archivo .txt por modelo, copiado del registro del trabajo
// El peso de cada modelo se escoge con las preguntas de ajuste; el examen solo se mira con ese peso.
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { calificar } from '../consulta/calificar.mjs';
import { leerRegistro, preguntasDe } from './registro.mjs';

const carpeta = process.argv[2], leer = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const [{ cargarRetie }, { partirEnPasajes, crearBuscador, PESOS }, { cargarAprendido }] = await Promise.all(['/src/data/retie/index.ts', '/src/consulta/buscador.ts', '/src/data/retie/aprendido.ts'].map((x) => vite.ssrLoadModule(x)));
  const articulos = await cargarRetie(), utiles = articulos.filter((a) => a.texto.length), aprendido = await cargarAprendido(), pasajes = partirEnPasajes(utiles).map((p) => `${utiles[p.de].titulo}. ${p.texto}`);
  const norma = (f) => ({ preguntas: leer(`./${f}.json`).casos.filter((c) => c.grupo === 'norma' && c.espera.numerales).map((c) => ({ pregunta: c.pregunta, numerales: c.espera.numerales })) });
  const examen = leer('../consulta/examen.json'), ajuste = leer('../consulta/ajuste.json');
  const lista = preguntasDe(aprendido.preguntas);
  const nota = (b, banco) => { const n = calificar({ preguntas: banco.preguntas }, (q) => { const h = b.buscar(q, 10); return { numerales: h.map((x) => x.articulo.numeral), seguro: h[0]?.seguro ?? false }; }); return `${n.primero}/${n.tres} de ${n.total}`; };
  const medir = (nombre, b) => console.log(`${nombre.padEnd(46)} ajuste ${nota(b, ajuste)} · examen3 ${nota(b, norma('examen3'))} · EXAMEN ${nota(b, examen)}`);
  const con = (vectores, p = {}) => crearBuscador(articulos, { ...PESOS, minimoAprendido: 0, ...p }, { preguntas: aprendido.preguntas, vectores });
  medir('solo palabras', crearBuscador(articulos));
  medir('la de la app', crearBuscador(articulos, PESOS, aprendido));
  medir('la de la app, sin puntaje mínimo', con(aprendido.vectores));
  medir('las palabras y las preguntas, sin la red', con(undefined));
  for (const f of readdirSync(carpeta).filter((x) => x.endsWith('.txt'))) {
    const grande = leerRegistro(`${carpeta}/${f}`, pasajes, lista), { modelo, parecido } = grande;
    const solo = (q) => { const v = grande.de(q), m = new Map(); pasajes.forEach((t, i) => { const s = parecido(v, puntos[i]), a = dueno[i]; if (s > (m.get(a) ?? -9)) m.set(a, s); }); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n]) => n); };
    const puntos = pasajes.map((t) => grande.de(t)), dueno = partirEnPasajes(utiles).map((p) => utiles[p.de].numeral);
    medir(`${modelo} solo`, { buscar: (q) => solo(q).map((numeral) => ({ articulo: { numeral } })) });
    for (const entrenado of [0.7, 1, 1.5, 2, 3]) medir(`${modelo} con las palabras y preguntas, peso ${entrenado}`, con(grande, { entrenado }));
    for (const g of [0.5, 1, 2]) medir(`${modelo} y la red de la app juntos, ${g} a 1`, con({ de: (t) => { const a = grande.de(t), b = aprendido.vectores.de(t), n = Math.sqrt(1 + g); return Float32Array.from([...a.map((x) => x * Math.sqrt(g) / n), ...b.map((x) => x / n)]); }, parecido }, { entrenado: PESOS.entrenado * (1 + g) }));
  }
} finally { await vite.close(); }
