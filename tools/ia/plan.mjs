#!/usr/bin/env node
// Decide qué corre la medición a partir de un texto: «banco=ajuste modelos=gemma-4-e2b partes=2 grupo=norma». Sin «modelos=» no corre nada.
import { readFileSync } from 'node:fs';

const { motor, modelos } = JSON.parse(readFileSync(new URL('./modelos.json', import.meta.url), 'utf8'));
const pedido = Object.fromEntries([...(process.env.QUE ?? '').matchAll(/\b(banco|modelos|partes|grupo)=([a-z0-9.,_-]+)/g)].map((m) => [m[1], m[2]]));
const ids = pedido.modelos?.split(',') ?? [], partes = Math.min(10, Math.max(1, Number(pedido.partes ?? 1) || 1));
const matriz = modelos.filter((m) => ids.includes('todos') || ids.includes(m.id)).flatMap(({ id, repo, revision, archivo, sha256 }) => Array.from({ length: partes }, (_, i) => ({ id, repo, revision, archivo, sha256, parte: `${i + 1}/${partes}` })));
const extra = [/^(?:ajuste|banco|examen\d?|practica)$/.test(pedido.banco ?? '') ? `--banco ${pedido.banco}` : '', pedido.grupo ? `--grupo ${pedido.grupo}` : ''].filter(Boolean).join(' ');
console.log(`matriz=${JSON.stringify(matriz)}\nmotor=${motor}\nextra=${extra}`);
