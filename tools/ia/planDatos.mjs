#!/usr/bin/env node
// Decide qué escribe la corrida «Datos para la IA» a partir de un texto: «tarea=redactar modelo=ministral-3-14b semilla=2 partes=4». Cuántas de cada clase: tablas=900 calculos=0 app=0 norma=0. Sin «tarea=» no corre nada.
import { readFileSync } from 'node:fs';

const { motor, modelos, redactores, vectores } = JSON.parse(readFileSync(new URL('./modelos.json', import.meta.url), 'utf8'));
const pedido = Object.fromEntries([...(process.env.QUE ?? '').matchAll(/\b(tarea|modelo|partes|semilla|tablas|calculos|app|norma)=([a-z0-9.,_-]+)/g)].map((m) => [m[1], m[2]])), m = [...modelos, ...redactores].find((x) => x.id === (pedido.modelo ?? 'gemma-4-e4b'));
const n = Math.min(16, Math.max(1, Number(pedido.partes ?? 1) || 1));
if (['preguntas', 'redactar'].includes(pedido.tarea) && m) console.log(`plan=${JSON.stringify({ tarea: pedido.tarea, partes: Array.from({ length: n }, (_, i) => `${i + 1}/${n}`), motor, url: `https://huggingface.co/${m.repo}/resolve/${m.revision}/${m.archivo}`, sha256: m.sha256, extra: ['semilla', 'tablas', 'calculos', 'app', 'norma'].flatMap((k) => (/^\d+$/.test(pedido[k] ?? '') ? [`--${k} ${Number(pedido[k])}`] : [])).join(' ') })}`);
else if (pedido.tarea === 'vectores') console.log(`plan=${JSON.stringify({ tarea: 'vectores', motor, partes: vectores.filter((v) => !pedido.modelo || pedido.modelo.split(',').includes(v.id)).map(({ id, repo, cual }) => ({ id, repo, cual })) })}`);
else if (pedido.tarea === 'afinar') console.log(`plan=${JSON.stringify({ tarea: 'afinar', partes: [] })}`);
