#!/usr/bin/env node
// Decide qué corre la medición a partir de un texto: «banco=ajuste modelos=gemma-4-e2b partes=2 grupo=norma». Sin «modelos=» no corre nada.
import { readFileSync } from 'node:fs';

const { motor, modelos } = JSON.parse(readFileSync(new URL('./modelos.json', import.meta.url), 'utf8'));
const pedido = Object.fromEntries([...(process.env.QUE ?? '').matchAll(/\b(banco|modelos|partes|grupo|pensar)=([a-z0-9.,_-]+)/g)].map((m) => [m[1], m[2]]));
const ids = pedido.modelos?.split(',') ?? [], partes = Math.min(10, Math.max(1, Number(pedido.partes ?? 1) || 1));
// «pensar=id,id»: esos se miden además dejándolos razonar en voz alta antes de contestar.
const conPensar = pedido.pensar?.split(',') ?? [], cuales = modelos.flatMap((m) => [...(ids.includes('todos') || ids.includes(m.id) ? [m] : []), ...(conPensar.includes(m.id) ? [{ ...m, id: `${m.id}-pensar`, modo: '--pensar si' }] : [])]);
const matriz = cuales.flatMap(({ id, repo, revision, archivo, sha256, modo = '' }) => Array.from({ length: partes }, (_, i) => ({ id, repo, revision, archivo, sha256, modo, parte: `${i + 1}/${partes}` })));
const extra = [/^(?:ajuste|banco|examen\d?|practica)$/.test(pedido.banco ?? '') ? `--banco ${pedido.banco}` : '', pedido.grupo ? `--grupo ${pedido.grupo}` : ''].filter(Boolean).join(' ');
console.log(`matriz=${JSON.stringify(matriz)}\nmotor=${motor}\nextra=${extra}`);
