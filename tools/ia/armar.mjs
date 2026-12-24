#!/usr/bin/env node
// Pasa lo que escribió «Datos para la IA» (tarea=redactar) al formato de los bancos: cada pregunta con lo que tiene que decir, citar o usar una respuesta buena.
//   node tools/ia/armar.mjs crudo.json salida.json "de dónde salió" [otras.json]     otras.json: { casos } escritos a mano, que se agregan al final
import { readFileSync, writeFileSync } from 'node:fs';

const [de, a, queEs, otras] = process.argv.slice(2);
const llano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Cómo se reconoce un valor de una tabla en una respuesta: «0,3» también es «0,30», y «Menor a 700 kgf» también se dice «menos de 700 kgf». */
export function claveDe(valor) {
  const v = valor.trim(), numero = (n) => `${n.replace(/\./g, '\\.?').replace(/,(\d*?)0*$/, (_m, d) => (d ? `[.,]${d}0*` : '(?:[.,]0+)?')).replace(/^(\d+(?:\\\.\?\d+)*)$/, '$1(?:[.,]0+)?')}(?![\\d]|[.,]\\d)`;
  if (/^\d[\d.]*(?:,\d+)?$/.test(v)) return `(?<![\\d.,])${numero(v)}`;
  const t = llano(v);
  if (/^no (?:es |esta )?permitid/.test(t)) return 'no (?:es |esta |se )?permit';
  const con = /^(?:menor|mayor)(?: o igual)? ?a? (\d[\d.]*(?:,\d+)?) ?([a-z]+)?/.exec(t);
  if (con) return `(?<![\\d.,])${numero(con[1])}${con[2] ? `[^a-z0-9]*${con[2]}` : ''}`;
  return (t.match(/[a-z0-9,.]+/g) ?? []).slice(0, 4).filter((x, i, w) => !(i > 1 && /^(?:de|diametro)$/.test(x) && /^\d/.test(w[0]))).map((x) => x.replace(/[.,]$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/(\d)(?:,|\\\.)(\d)/g, '$1[.,]$2')).join('[^a-z0-9]+');
}

if (de && a) {
  const casos = JSON.parse(readFileSync(de, 'utf8')).map(({ id, grupo, pregunta, espera: e }) => (grupo === 'tabla'
    ? { id, grupo, pregunta, espera: { numerales: e.numerales, claves: [claveDe(e.valor)] }, tabla: e.tabla, valor: `${e.valor} ${e.unidad}`.trim(), caso: e.caso }
    : { id, grupo, pregunta, espera: grupo === 'norma' ? { numerales: e.numerales } : e })).sort((x, y) => (x.id < y.id ? -1 : 1));
  if (otras) casos.push(...JSON.parse(readFileSync(otras, 'utf8')).casos);
  // Un renglón por pregunta: así se revisa y se compara sin perderse.
  writeFileSync(a, `{ "que_es": ${JSON.stringify(queEs ?? '')},\n"casos": [\n${casos.map((c) => JSON.stringify(c)).join(',\n')}\n] }\n`);
  console.log(`${casos.length} preguntas en ${a}`);
}
