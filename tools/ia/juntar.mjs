#!/usr/bin/env node
// Junta las partes que dejó medir.mjs en un informe por modelo y una tabla para comparar: node tools/ia/juntar.mjs carpeta
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { informe } from './calificar.mjs';

const carpeta = process.argv[2], modelos = new Map();
for (const f of readdirSync(carpeta, { recursive: true }).map(String).filter((x) => x.endsWith('.json')).sort()) {
  const { nombre, filas } = JSON.parse(readFileSync(`${carpeta}/${f}`, 'utf8'));
  modelos.set(nombre, [...(modelos.get(nombre) ?? []), ...filas]);
}
const grupos = [...new Set([...modelos.values()].flat().map((f) => f.grupo))], bien = (fs) => fs.filter((f) => !f.mal.length).length;
const orden = [...modelos].map(([n, fs]) => [n, fs.sort((a, b) => a.id.localeCompare(b.id))]).sort((a, b) => bien(b[1]) / b[1].length - bien(a[1]) / a[1].length);
const tabla = [`| Modelo | Bien | ${grupos.join(' | ')} | s por pregunta |`, `| --- | --- | ${grupos.map(() => '---').join(' | ')} | --- |`,
  ...orden.map(([n, fs]) => `| ${n} | ${bien(fs)} de ${fs.length} | ${grupos.map((g) => { const x = fs.filter((f) => f.grupo === g); return `${bien(x)}/${x.length}`; }).join(' | ')} | ${(fs.reduce((s, f) => s + f.segundos, 0) / fs.length).toFixed(0)} |`)].join('\n');
const todo = `# El ingeniero junior, medido\n\n${tabla}\n\n${orden.map(([n, fs]) => informe(n, fs)).join('\n\n')}\n`;
writeFileSync(`${carpeta}/informe.md`, todo);
console.log(todo);
