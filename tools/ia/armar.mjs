#!/usr/bin/env node
// Pasa lo que escribió «Datos para la IA» (tarea=redactar) al formato de los bancos: cada pregunta con lo que tiene que decir, citar o usar una respuesta buena.
//   node tools/ia/armar.mjs crudo.json salida.json "de dónde salió" [otras.json]     otras.json: { casos } escritos a mano, que se agregan al final
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const [de, a, queEs, otras] = process.argv.slice(2);
const llano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Cómo se reconoce un valor de una tabla en una respuesta: «0,3» también es «0,30», y «Menor a 700 kgf» también se dice «menos de 700 kgf». */
export function claveDe(valor) {
  const v = valor.trim(), numero = (n) => `${n.replace(/\./g, '\\.?').replace(/,(\d*?)0*$/, (_m, d) => (d ? `[.,]${d}0*` : '(?:[.,]0+)?')).replace(/^(\d+(?:\\\.\?\d+)*)$/, '$1(?:[.,]0+)?')}(?![\\d]|[.,]\\d)`;
  if (/^\d[\d.]*(?:,\d+)?$/.test(v)) return `(?<![\\d.,])${numero(v)}`;
  const porciento = /^(\d[\d.]*(?:,\d+)?) ?%$/.exec(v);
  if (porciento) return `(?<![\\d.,])${numero(porciento[1])} ?(?:%|por ciento)`;
  const t = llano(v);
  // «alto» no es «muy alto», y «trabajo» no es «bajo».
  if (/^(?:alto|bajo)$/.test(t)) return `(?<!muy )\\b${t}\\b`;
  if (t === 'na') return '\\bna\\b|no (?:aplica|existe|hay|trae)';
  if (/^no (?:es |esta )?permitid/.test(t)) return 'no (?:es |esta |se )?permit';
  const con = /^(?:menor|mayor)(?: o igual)? ?a? (\d[\d.]*(?:,\d+)?) ?([a-z]+)?/.exec(t);
  if (con) return `(?<![\\d.,])${numero(con[1])}${con[2] ? `[^a-z0-9]*${con[2]}` : ''}`;
  return (t.match(/[a-z0-9,.]+/g) ?? []).slice(0, 4).filter((x, i, w) => !(i > 1 && w[2] === 'de' && /^\d/.test(w[0]))).map((x) => x.replace(/[.,]$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/(\d)(?:,|\\\.)(\d)/g, '$1[.,]$2')).join('[^a-z0-9]+');
}

/** El RETIE repite requisitos casi con las mismas palabras en varios artículos (3.17.6.1 b y 3.17.6.4 a): citar cualquiera de ellos está bien. */
export function tambienEn(parrafo, articulos) {
  const palabras = (t) => new Set(llano(t).replace(/^(?:[a-z]{1,2}|\d{1,2})[.)] ?/, '').match(/[a-z0-9]{3,}/g) ?? []);
  const cifras = (x) => [...x].filter((w) => /\d/.test(w)).sort().join(' ');
  const iguales = (x, y) => { const n = [...x].filter((w) => y.has(w)).length; return n / (x.size + y.size - n) >= 0.8 && cifras(x) === cifras(y); };
  const suyas = parrafo.split('\n').map(palabras).filter((x) => x.size >= 8);
  return suyas.length ? articulos.filter(([, , , , , texto]) => { const l = texto.flatMap(([, t]) => t.split('\n')).map(palabras); return suyas.every((x) => l.some((y) => iguales(x, y))); }).map((x) => x[2]) : [];
}

if (de && a) {
  const retie = JSON.parse(gunzipSync(Buffer.from(JSON.parse(readFileSync('src/data/retie/texto.json', 'utf8')).articulos, 'base64')));
  const casos = JSON.parse(readFileSync(de, 'utf8')).map(({ id, grupo, pregunta, espera: e }) => (grupo === 'tabla'
    ? { id, grupo, pregunta, espera: { numerales: e.numerales, claves: [claveDe(e.valor)] }, tabla: e.tabla, valor: `${e.valor} ${e.unidad}`.trim(), caso: e.caso }
    : grupo === 'norma'
      // El comienzo del párrafo queda para que «datosAfinar» no enseñe justo lo que se va a medir.
      ? { id, grupo, pregunta, espera: { numerales: [...new Set([...e.numerales, ...tambienEn(e.parrafo ?? '', retie)])] }, parrafo: (e.parrafo ?? '').replace(/\s+/g, ' ').slice(0, 80) }
      : { id, grupo, pregunta, espera: e })).sort((x, y) => (x.id < y.id ? -1 : 1));
  if (otras) casos.push(...JSON.parse(readFileSync(otras, 'utf8')).casos);
  // Un renglón por pregunta: así se revisa y se compara sin perderse.
  writeFileSync(a, `{ "que_es": ${JSON.stringify(queEs ?? '')},\n"casos": [\n${casos.map((c) => JSON.stringify(c)).join(',\n')}\n] }\n`);
  console.log(`${casos.length} preguntas en ${a}`);
  for (const c of casos) if (c.grupo === 'norma' && c.espera.numerales.length > 1) console.log(`Revisa a mano si vale citar cualquiera: ${c.id} ${c.espera.numerales.join(' o ')} «${c.pregunta}»`);
}
