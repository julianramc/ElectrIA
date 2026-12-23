import { describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { leerOrden, nivel } from './espanol';
import { previewSetup } from './setup';

const orden = (t: string) => { const r = leerOrden(t); return r.type === 'setup' ? r.command : r; };
const pregunta = (t: string) => { const r = leerOrden(t); return r.type === 'question' ? r.question : r; };

describe('órdenes en español', () => {
  it.each([
    ['Elimina el tablero TD-2', { kind: 'deleteBoard', panel: 'TD-2' }],
    ['borra el circuito TD-1-C4', { kind: 'deleteCircuit', circuit: 'TD-1-C4' }],
    ['Mueve TD-2 debajo de TG-1', { kind: 'moveBoard', panel: 'TD-2', to: 'TG-1' }],
    ['copia el tablero TD-1 como TD-3', { kind: 'copyBoard', from: 'TD-1', to: 'TD-3' }],
    ['Renombra TD-1 a TD-COCINA', { kind: 'rename', mode: 'one', from: 'TD-1', to: 'TD-COCINA' }],
    ['renombra los tableros por piso', { kind: 'rename', mode: 'byLevel' }],
    ['agrega 3 circuitos al tablero TD-1', { kind: 'addCircuits', panel: 'TD-1', count: 3, spare: false }],
    ['Añade dos reservas en TD-1', { kind: 'addCircuits', panel: 'TD-1', count: 2, spare: true }],
    ['crea el tablero TD-2 alimentado desde MEDIDOR', { kind: 'addBoard', name: 'TD-2', under: 'MEDIDOR' }],
    ['emite una revisión: cambio de acometida', { kind: 'issueRevision', description: 'cambio de acometida' }],
    ['El diseñador es Obras Ñapa', { kind: 'projectDetails', consultant: 'Obras Ñapa' }],
    ['1 tablero general que alimenta 3 subtableros', { kind: 'boards', groups: [{ type: 'MDB', count: 1, basis: 'total' }, { type: 'SMDB', count: 3, basis: 'total', under: 'MDB' }] }],
    ['Torre A con sótano, pisos 1 a 3 y cubierta', { kind: 'building', name: 'Torre A', levels: ['B1', 'GF', '1F', '2F', 'RF'] }]
  ])('%s', (t, esperado) => expect(orden(t)).toEqual(esperado));
});

describe('preguntas en español', () => {
  it.each([
    ['¿Qué está fallando?', { tool: 'run_checks', failing: true }],
    ['que no cumple', { tool: 'run_checks', failing: true }],
    ['Tableros cargados a más del 80%', undefined],
    ['Tableros con más del 80 %', { tool: 'circuit_results', filter: { field: 'loadingPct', op: '>', value: 80 } }],
    ['circuitos con más de 20 A', { tool: 'circuit_results', filter: { field: 'currentA', op: '>', value: 20 } }],
    ['circuitos con caída de tensión mayor a 2,5 %', { tool: 'circuit_results', filter: { field: 'vdPct', op: '>', value: 2.5 } }],
    ['¿Cuál es la demanda de TD-1?', { tool: 'load_demand', panel: 'TD-1' }],
    ['Resumen del proyecto', { tool: 'project_summary' }],
    ['¿Qué tableros hay?', { tool: 'list_panels' }]
  ])('%s', (t, esperado) => { if (esperado) expect(pregunta(t)).toEqual(esperado); else expect(leerOrden(t).type).not.toBe('setup'); });
});

describe('límites', () => {
  it.each(['Pon el interruptor de 80 A', '¿Qué calibre uso para la estufa?', 'cambia el cable del circuito 3 a 10 AWG', 'sube la carga a 5 kW'])('no elige valores: %s', (t) =>
    expect(leerOrden(t)).toMatchObject({ type: 'refused', reason: 'engineering-value' }));
  it.each(['agrega 60 circuitos a TD-1', '60 tableros debajo de MEDIDOR', 'renombra TD-1 a TD-ÑU'])('respeta los topes y los nombres válidos: %s', (t) => expect(leerOrden(t).type).toBe('unclear'));
  it('abrir una pantalla usa las palabras del menú', () => expect(leerOrden('Abre el cuadro de cargas')).toEqual({ v: 1, type: 'goto', words: ['cuadro', 'cargas'] }));
  it('el inglés sigue funcionando', () => expect(leerOrden('delete DB-03')).toMatchObject({ type: 'setup', command: { kind: 'deleteBoard' } }));
  it('una frase cualquiera no hace nada', () => expect(leerOrden('hola, cómo vas').type).toBe('unclear'));
  it('borrar varios de una vez no es una orden', () => expect(leerOrden('borra todos los tableros').type).not.toBe('setup'));
  it('los pisos se cuentan como en Colombia: el primero es la planta baja', () => expect(['piso 1', 'segundo piso', 'sexto piso', 'séptimo piso', 'décimo piso', 'sótano 2', 'terraza'].map(nivel)).toEqual(['GF', '1F', '5F', '6F', '9F', 'B2', 'RF']));
});

describe('sobre el proyecto', () => {
  it('agrega un tablero TD al ejemplo', () => {
    const r = leerOrden('crea el tablero TD-2 alimentado desde TD-1');
    if (r.type !== 'setup') throw new Error('no es una orden');
    const v = previewSetup(viviendaEjemplo(), r.command);
    expect(v.kind).toBe('edit');
    if (v.kind === 'edit') expect(v.next.boards.find((b) => b.id === 'TD-2')).toMatchObject({ kind: 'DB', upstreamId: 'TD-1' });
  });
  it('usa la carpeta de consultoría', () => expect(orden('Usa la carpeta de consultoría')).toEqual({ kind: 'jobFolder', template: 'consultant' }));
});
