// Lo que comparten vectores.mjs y comparar.mjs: en qué orden van los textos y cómo se leen los vectores del registro de un trabajo de GitHub.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const leer = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
/** Las preguntas de los bancos y las del entrenamiento, sin repetir, en el orden en que se convierten. */
export const preguntasDe = (entrenamiento) => {
  const consulta = ['ajuste', 'banco', 'examen'].map((f) => leer(`../consulta/${f}.json`)), [, banco, examen] = consulta;
  return [...new Set([...consulta.flatMap((b) => b.preguntas.map((p) => p.pregunta)), ...examen.fuera, ...banco.fuera,
    ...['banco', 'ajuste', 'examen', 'examen2', 'examen3', 'practica'].flatMap((f) => leer(`./${f}.json`).casos.filter((c) => c.grupo === 'norma').map((c) => c.pregunta)), ...entrenamiento.flat()])];
};

/** Los vectores que escribió vectores.mjs: de(texto) da el de un párrafo («título. texto») o el de una pregunta, sin lo que todos los párrafos tienen en común. */
export function leerRegistro(archivo, parrafos, preguntas) {
  const renglones = readFileSync(archivo, 'utf8').split('\n').map((l) => l.slice(Math.max(0, l.indexOf('@@')))).filter((l) => l.startsWith('@@'));
  const { modelo, dim, pasajes: P, preguntas: Q } = JSON.parse(renglones.pop().slice(6)), crudo = new Int8Array(gunzipSync(Buffer.from(renglones.map((l) => l.slice(2).trim()).join(''), 'base64')));
  if (P !== parrafos.length || Q !== preguntas.length) throw new Error(`${modelo}: ${P} párrafos y ${Q} preguntas; aquí hay ${parrafos.length} y ${preguntas.length}`);
  const donde = new Map([...parrafos.map((t, i) => [t, i]), ...preguntas.map((q, i) => [q, P + i])]);
  const norma = (v) => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; for (let k = 0; k < dim; k++) v[k] /= n; return v; }, punto = (i) => norma(Float32Array.from(crudo.subarray(i * dim, (i + 1) * dim)));
  // Estos modelos encuentran parecido en todo. Se resta lo común para que la diferencia se note.
  const media = new Float32Array(dim);
  for (let i = 0; i < P; i++) { const v = punto(i); for (let k = 0; k < dim; k++) media[k] += v[k] / P; }
  const de = (texto) => { const i = donde.get(texto); if (i === undefined) throw new Error(`Sin vector: ${texto.slice(0, 80)}`); const v = punto(i); for (let k = 0; k < dim; k++) v[k] -= media[k]; return norma(v); };
  return { modelo, dim, de, parecido: (a, b) => { let d = 0; for (let k = 0; k < a.length; k++) d += a[k] * b[k]; return d; } };
}
