import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { torreColombia } from '../../tests/fixtures/torreColombia';
import { setPerfil } from '../calc/perfilActivo';
import { runCalculations } from '../calc/runs';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { loadScheduleRows } from '../docs/loadScheduleDoc';
import { usarDiccionario } from '../idioma';
import es from '../idioma/es.json';
import { nuevoEnColombia } from '../model/perfil';
import { updateCircuit } from '../model/schedule';
import { newProject, type Project } from '../types';
import { agregarCircuito, editarCircuito, filasDe, porQueEsteCable, TIPOS, tablerosDe, totalDe } from './circuitos';
import { agregarConjunto, agregarTablero, ajustarAlimentadores, armar, CLASES_PROYECTO, transformadoresDeRed } from './crear';
import { avance, revisar, siguientePaso } from './pendientes';

/** La casa de ejemplo, el proyecto nuevo y la lista única de pendientes. */
beforeEach(() => { setPerfil('co'); usarDiccionario(es as Record<string, string>); });
afterEach(() => { setPerfil(undefined); usarDiccionario(null); });
const nuevo = (que: Parameters<typeof armar>[1], s: Parameters<typeof nuevoEnColombia>[1] = '1f3h-120-240') => armar(nuevoEnColombia(newProject('Prueba'), s), que);
const de = (p: Project, nombre: string) => p.feeders.find((f) => f.room === nombre)!;

describe('la tabla de circuitos', () => {
  it('dice cada circuito como en la obra, con los números del motor', () => {
    const filas = filasDe(viviendaEjemplo(), 'TD-1');
    expect(filas.map((f) => [f.numero, f.nombre, f.salidas, f.carga_W, f.breaker_A, f.polos, f.cable, f.largo_m, +f.caida_pct.toFixed(2), f.estado])).toEqual([
      ['1', 'Alumbrado zona social', '8 luces', 800, 15, 1, '14 AWG', 18, 2.7, 'cumple'], ['2', 'Alumbrado alcobas', '7 luces', 700, 15, 1, '14 AWG', 22, 2.85, 'cumple'],
      ['3', 'Tomas sala y comedor', '8 tomas', 1440, 15, 1, '12 AWG', 20, 3.29, 'cumple'], ['4', 'Tomas alcobas', '8 tomas', 1440, 15, 1, '12 AWG', 24, 3.83, 'cumple'],
      ['5', 'Tomas cocina', '3 tomas', 1500, 20, 1, '12 AWG', 10, 2.02, 'cumple'], ['6', 'Lavadora y plancha', '1 toma', 1500, 20, 1, '12 AWG', 12, 2.29, 'cumple'],
      ['9-11', 'Calentador de agua', '1 equipo, 240 V', 3500, 20, 2, '12 AWG', 14, 1.75, 'cumple'], ['10-12', 'Aire acondicionado', '1 equipo, 240 V', 1400, 15, 2, '12 AWG', 16, 1.15, 'cumple']
    ]);
  });
  it('numera y ordena igual que el cuadro de cargas', () => {
    const p = viviendaEjemplo(), cuadro = loadScheduleRows(p, 'TD-1')!.entries.flatMap((e) => (e.type === 'circuit' ? [e.row.ref] : []));
    expect(filasDe(p, 'TD-1').map((f) => f.numero)).toEqual(cuadro);
  });
  it('el tablero de circuitos sale antes que el medidor, y el medidor muestra su alimentador', () => {
    const p = viviendaEjemplo();
    expect(tablerosDe(p).map((t) => [t.id, t.deCircuitos, t.filas])).toEqual([['TD-1', true, 8], ['MEDIDOR', false, 1]]);
    expect(filasDe(p, 'MEDIDOR').map((f) => [f.nombre, f.alimenta, f.polos, f.estado])).toEqual([['Alimentador de TD-1', 'TD-1', 2, 'cumple']]);
    const t = totalDe(p, 'TD-1');
    expect(t.fases.map((f) => f.nombre)).toEqual(['Fase A', 'Fase B']);
    expect(t.fases.reduce((a, f) => a + f.carga_W, 0)).toBe(Math.round(t.conectada_kW * 1000));
  });
  it('explica el cable con el calibre anterior y la razón por la que no sirve', () => {
    const p = viviendaEjemplo(), tomas = porQueEsteCable(p, de(p, 'Tomas alcobas')), luces = porQueEsteCable(p, de(p, 'Alumbrado alcobas'));
    expect(tomas.titulo).toBe('Por qué 12 AWG');
    expect(tomas.pasos[0]).toBe('Pide 12,6 A: 1.440 W a 120 V, con factor de potencia 0,95.');
    expect(tomas.pasos.join(' ')).toMatch(/14 AWG no sirve: la tensión caería|14 AWG/);
    expect(tomas.pasos[tomas.pasos.length - 2]).toMatch(/^Con 12 AWG la tensión cae 3,83 % desde la red hasta la última salida, a 24 m\. El límite es 5 %\.$/);
    expect(luces.pasos[luces.pasos.length - 1]).toMatch(/^La tierra es /);
    expect(tomas.referencias.map((r) => r.numeral)).toContain('Tabla 310.15(B)(16)');
  });
});

describe('agregar y cambiar circuitos', () => {
  it('cada tipo entra con breaker y cable del motor, y cumple', () => {
    for (const s of ['1f3h-120-240', '3f4h-120-208'] as const) for (const t of TIPOS) {
      const r = agregarCircuito(nuevo('casa', s), 'TD-1', { tipo: t.id }), p = ajustarAlimentadores(r.project), [fila] = filasDe(p, 'TD-1');
      expect(fila.nombre, t.id).toBe(t.nombre);
      expect(fila.carga_W, t.id).toBe(t.cantidad * t.vatios);
      expect(fila.polos, t.id).toBe(s === '1f3h-120-240' && t.dosFases ? 2 : 1);
      expect(fila.problemas.map((x) => x.texto), `${t.id} en ${s}`).toEqual([]);
    }
  });
  it('el circuito nuevo entra en la fase con menos carga y no repite el nombre', () => {
    let p = nuevo('casa');
    for (const tipo of ['tomas', 'tomas', 'alumbrado', 'tomas'] as const) p = agregarCircuito(p, 'TD-1', { tipo }).project;
    expect(filasDe(p, 'TD-1').map((f) => [f.numero, f.nombre, f.fase])).toEqual([['1', 'Tomas', 'A'], ['2', 'Alumbrado', 'A'], ['3', 'Tomas 2', 'B'], ['4', 'Tomas 3', 'B']]);
  });
  it('al cambiar el largo, la app vuelve a escoger el cable; si se fija a mano, lo respeta', () => {
    const p = viviendaEjemplo(), id = de(p, 'Tomas alcobas').id, largo = editarCircuito(p, id, { largo_m: 60 });
    expect(filasDe(largo, 'TD-1')[3].cable).not.toBe('12 AWG');
    expect(filasDe(largo, 'TD-1')[3].estado).toBe('cumple');
    const fijo = editarCircuito(editarCircuito(p, id, { cable_mm2: de(p, 'Tomas alcobas').cableCsaMm2 }), id, { largo_m: 60 }), fila = filasDe(fijo, 'TD-1')[3];
    expect([fila.cable, fila.estado]).toEqual(['12 AWG', 'no-cumple']);
    expect(fila.problemas[0].texto).toMatch(/^La tensión cae .* y el RETIE permite 5 %\.$/);
    expect(fila.problemas[0].arreglo!.nombre).toBe('Que lo escoja la app');
    expect(filasDe(fila.problemas[0].arreglo!.aplicar(fijo), 'TD-1')[3].estado).toBe('cumple');
    expect(filasDe(editarCircuito(p, id, { cantidad: 4, vatios: 200, nombre: 'Tomas del estudio' }), 'TD-1')[3]).toMatchObject({ nombre: 'Tomas del estudio', salidas: '4 tomas', carga_W: 800 });
  });
  it('sin carga o sin largo falta un dato: no es que no cumpla', () => {
    const p = viviendaEjemplo(), id = de(p, 'Tomas alcobas').id;
    expect(filasDe(updateCircuit(p, id, { loadItems: [], points: {} }), 'TD-1')[3]).toMatchObject({ estado: 'revisar', salidas: 'Sin salidas' });
    expect(filasDe(updateCircuit(p, id, { lengthM: 0 }), 'TD-1')[3].problemas.map((x) => x.texto)).toEqual(['Falta el largo del cable.']);
  });
});

describe('el proyecto nuevo', () => {
  it('una casa nace con medidor, tablero y acometida, y sin nada en rojo', () => {
    const p = nuevo('casa'), r = revisar(p);
    expect(p.boards.map((b) => [b.id, b.kind, b.upstreamId])).toEqual([['MEDIDOR', 'MDB', undefined], ['TD-1', 'DB', 'MEDIDOR']]);
    expect(p.boards[0].supply).toMatchObject({ trafoKva: 25, trafoZPct: 3 });
    expect(r.pendientes.map((x) => x.texto)).toEqual([]);
    expect(r.circuitos).toBe(0);
    expect(siguientePaso(r)).toBe('cargas');
  });
  it('sin circuitos no dice que todo cumple', () => {
    const p = nuevo('casa'), a = avance(p, revisar(p), '120/240 V, EPM');
    expect(a.revisar).toEqual({ estado: 'nada', texto: 'Cuando haya circuitos' });
    expect(a.cargas).toEqual({ estado: 'nada', texto: 'Sin circuitos todavía' });
  });
  it('todas las clases se arman en cada tensión que ofrecen, y la impedancia sale de la guía de EPM', () => {
    for (const c of CLASES_PROYECTO) for (const s of c.sistemas) expect(nuevo(c.id, s).boards.length, `${c.id} ${s}`).toBeGreaterThan(0);
    expect(nuevo('local', '3f4h-120-208').boards[0].supply).toMatchObject({ trafoKva: 75, trafoZPct: 3.5 });
    expect(transformadoresDeRed({ supplySystem: '1f3h' }).map((t) => t.potencia_kVA)).toContain(37.5);
  });
  it('los circuitos de una casa entran de una vez, cumplen, y la acometida crece con ellos', () => {
    const p = agregarConjunto(nuevo('casa'), 'TD-1', 'casa'), filas = filasDe(p, 'TD-1');
    expect(filas).toHaveLength(6);
    expect(filas.filter((f) => f.estado !== 'cumple').map((f) => [f.nombre, f.problemas[0].texto])).toEqual([]);
    expect(filasDe(p, 'MEDIDOR')[0].estado).toBe('cumple');
    expect(revisar(p).pendientes.map((x) => `${x.donde}: ${x.texto}`)).toEqual([]);
  });
  it('se agregan tableros sin repetir nombre', () => {
    const { project, id } = agregarTablero(agregarTablero(nuevo('casa')).project);
    expect(id).toBe('TD-3');
    expect(filasDe(project, 'MEDIDOR').map((f) => f.alimenta)).toEqual(['TD-1', 'TD-2', 'TD-3']);
  });
});

describe('una sola lista de pendientes', () => {
  it('la casa de ejemplo no tiene nada por revisar: lo que avisa el motor son notas', () => {
    const p = viviendaEjemplo(), r = revisar(p, runCalculations(p));
    expect(r.pendientes.map((x) => x.texto)).toEqual([]);
    expect(r.notas.length).toBeGreaterThan(0);
    expect(r.enBlanco).toEqual(['Propietario', 'Dirección o lote', 'Quién diseña']);
    expect(siguientePaso(r)).toBe('entregar');
    expect(avance(p, r, '')).toMatchObject({ cargas: { estado: 'listo', texto: '8 circuitos' }, revisar: { estado: 'listo', texto: 'Todo cumple' } });
  });
  it('un circuito que no cumple es un pendiente, y no tres', () => {
    const p = viviendaEjemplo(), id = de(p, 'Tomas alcobas').id, malo = editarCircuito(editarCircuito(p, id, { cable_mm2: de(p, 'Tomas alcobas').cableCsaMm2 }), id, { largo_m: 60 }), r = revisar(malo, runCalculations(malo));
    expect(r.pendientes.map((x) => [x.estado, x.donde, x.ir?.view, x.ir?.feederId])).toEqual([['no-cumple', 'Tomas alcobas', 'cargas', id]]);
    expect(avance(malo, r, '')).toMatchObject({ cargas: { estado: 'falta' }, revisar: { estado: 'falta', texto: '1 por revisar' } });
    expect(revisar(malo, undefined).pendientes).toHaveLength(1);
  });
  it('quitar la protección de falla a tierra sale en la lista con su arreglo', () => {
    const p = viviendaEjemplo(), f = de(p, 'Tomas cocina'), sin = { ...p, feeders: p.feeders.map((x) => (x.id === f.id ? { ...x, tierra: undefined } : x)) }, r = revisar(sin);
    expect(r.pendientes).toHaveLength(1);
    expect(r.pendientes[0].texto).toMatch(/^Le falta protección de falla a tierra/);
    expect(r.pendientes[0].arreglo!.nombre).toBe('Poner GFCI en el toma');
    expect(revisar(r.pendientes[0].arreglo!.aplicar(sin)).pendientes).toEqual([]);
    const ducha = agregarCircuito(p, 'TD-1', { tipo: 'calentador', nombre: 'Ducha del baño' }).project, d = revisar(ajustarAlimentadores(ducha));
    expect(d.pendientes.map((x) => x.arreglo?.nombre)).toEqual(['Usar breaker con diferencial de 30 mA']);
    expect(revisar(d.pendientes[0].arreglo!.aplicar(ajustarAlimentadores(ducha))).pendientes).toEqual([]);
  });
  it('en un edificio cada pendiente dice de qué es y a dónde ir', () => {
    const p = torreColombia(), r = revisar(p, runCalculations(p));
    for (const x of r.pendientes) { expect(x.texto).not.toBe(''); expect(x.donde).not.toBe(''); expect(x.ir).toBeDefined(); }
    expect(new Set(r.pendientes.map((x) => x.id)).size).toBe(r.pendientes.length);
  });
});
