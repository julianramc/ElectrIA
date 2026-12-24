import { z } from 'zod';
import { esTrifilar } from '../calc/sistema';
import { numeroEs } from '../calc/numeroEs';
import { runCalculations } from '../calc/runs';
import { applyRecommendation, recommend } from '../calc/sizing';
import { CONDUCTORES } from '../calc/co/conductores';
import { sinTildes } from '../consulta/raiz';
import { buildPanel } from '../model/addPanel';
import { pasteBoard } from '../model/copyBoard';
import { boardAndDescendants, deleteBoard } from '../model/edit';
import { removeDanglingReferences } from '../model/integrity';
import { moveBlocked, moveBoard } from '../model/moveBoard';
import { circuitRow, listPanelsOf, projectSummaryOf, runChecksOf, type CircuitRow } from '../model/projectQueries';
import { renamePanels, renameProblems } from '../model/renamePanels';
import { addCircuit, deleteCircuit, updateCircuit } from '../model/schedule';
import type { Board, Feeder, PointType, Project } from '../types';
import { actual, herramientaIA, type Hecho, type HerramientaIA, type Sesion } from './herramienta';

/** Las herramientas del proyecto abierto. Las que leen dan los números del motor; las que cambian solo tocan un borrador: la persona ve la lista de cambios y
 * los aplica todos con un botón, o ninguno. Los calibres e interruptores los pone la app con sus reglas; la IA no los escoge. */

const es = (n: number | undefined, d = 1) => (n === undefined ? 'sin dato' : numeroEs(n, d));
const plano = (t: string) => sinTildes(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const abierto = (s: Sesion): Project => { const p = actual(s); if (!p) throw new Error('no hay un proyecto abierto. Dile a la persona que abra o cree uno en Proyectos.'); return p; };

/** Un tablero por su código o por su nombre, como lo diga la persona: «TD-1», «td1», «el de distribución». */
export function tableroDe(p: Project, dicho: string): Board {
  const t = plano(dicho).replace(/^(?:el |la )?(?:tablero |caja )?(?:de |del )?/, ''), junto = (x: string) => plano(x).replace(/ /g, '');
  const b = p.boards.find((x) => junto(x.id) === junto(dicho)) ?? p.boards.find((x) => plano(x.name ?? '') === plano(dicho));
  if (b) return b;
  const parecidos = p.boards.filter((x) => t && (plano(x.name ?? '').includes(t) || junto(x.id).includes(junto(t))));
  if (parecidos.length === 1) return parecidos[0];
  if (/^(?:general|principal)$/.test(t)) { const g = p.boards.filter((x) => !x.upstreamId); if (g.length === 1) return g[0]; }
  if (p.boards.length === 1) return p.boards[0];
  throw new Error(`no hay un tablero «${dicho}». Los que hay: ${p.boards.map((x) => `${x.id} (${x.name})`).join(', ')}.`);
}
/** Un circuito por su código o por lo que alimenta. */
export function circuitoDe(p: Project, dicho: string): Feeder {
  const t = plano(dicho).replace(/^(?:el |la )?(?:circuito )?(?:de |del )?(?:la |el |las |los )?/, ''), junto = (x: string) => plano(x).replace(/ /g, '');
  const f = p.feeders.find((x) => junto(x.id) === junto(dicho)) ?? p.feeders.find((x) => plano(x.name) === t) ?? p.feeders.find((x) => `${plano(dicho)} `.startsWith(`${plano(x.id)} `));
  if (f) return f;
  const parecidos = p.feeders.filter((x) => t && (plano(x.name).includes(t) || t.split(' ').filter((w) => !/^(?:de|del|la|el|las|los|en|y)$/.test(w)).every((w) => plano(x.name).includes(w.replace(/s$/, '')))));
  if (parecidos.length === 1) return parecidos[0];
  throw new Error(parecidos.length ? `hay ${parecidos.length} circuitos así: ${parecidos.map((x) => `${x.id} (${x.name})`).join(', ')}. Pregunta cuál.` : `no hay un circuito «${dicho}». Los que hay: ${p.feeders.slice(0, 20).map((x) => `${x.id} (${x.name})`).join(', ')}.`);
}

const calibreDe = (mm2: number) => { const c = CONDUCTORES.find((x) => x.seccion_mm2 === mm2); return c ? `${c.calibre} ${c.unidad}` : `${es(mm2, 2)} mm²`; };
const cableDe = (f: Feeder) => `${(f.parallel ?? 1) > 1 ? `${f.parallel} por fase de ` : ''}${calibreDe(f.cableCsaMm2)}`;
const estado = (s: string) => (s === 'bad' ? 'no cumple' : s === 'warn' ? 'por revisar' : 'cumple');
const renglon = (p: Project, c: CircuitRow) => {
  const f = p.feeders.find((x) => x.id === c.id)!;
  return { etiqueta: `${c.id} · ${c.name || 'sin nombre'}`, valor: `${es(f.loadKw, 2)} kW, ${es(c.ibA)} A, interruptor de ${es(c.breakerA, 0)} A, ${cableDe(f)}, ${es(f.lengthM, 0)} m, caída ${es(c.vdTotalPct ?? c.vdPct, 2)} %, ${estado(c.status)}` };
};
const lista = (filas: { etiqueta: string; valor: string }[]) => filas.map((f) => `${f.etiqueta}: ${f.valor}`).join('\n');
const datos = (titulo: string, filas: { etiqueta: string; valor: string }[], nota?: string): Hecho => ({ paraModelo: `${titulo}\n${lista(filas) || 'Nada.'}${nota ? `\n${nota}` : ''}`, muestra: { tipo: 'datos', titulo, filas, ...(nota ? { nota } : {}) } });

function cambiar(s: Sesion, siguiente: Project, resumen: string): Hecho {
  s.borrador = siguiente;
  s.cambios.push(resumen);
  return { paraModelo: `Queda en el borrador: ${resumen}. La persona lo aplica con el botón.`, muestra: { tipo: 'cambio', resumen } };
}

/** Cómo le dice la gente a una carga y en qué columna del cuadro va. */
const PUNTO: Record<string, PointType> = { alumbrado: 'ltg', tomas: 's15', ducha: 'wh', calentador: 'wh', estufa: 'cooker', aire: 'sac', motor: 'pump', otro: 'spare1' };
const TIPOS = Object.keys(PUNTO) as [string, ...string[]];

/** Si una pregunta nombra un tablero o un circuito del proyecto: «los tomas de la cocina quedaron a 16 m». */
export function nombraAlgoDe(p: Project, pregunta: string): boolean {
  const q = ` ${plano(pregunta).replace(/s\b/g, '')} `, dice = (nombre: string) => { const ws = plano(nombre).replace(/s\b/g, '').split(' ').filter((w) => w.length > 2); return ws.length > 1 && ws.every((w) => q.includes(` ${w} `)); };
  return p.boards.some((b) => (/\d/.test(b.id) && q.includes(` ${plano(b.id)} `)) || dice(b.name ?? '')) || p.feeders.some((f) => dice(f.name));
}

const GENERICAS = new Set(['alumbrado', 'toma', 'circuito', 'tablero', 'salida', 'reserva', 'general', 'caja', 'distribucion', 'zona', 'agua', 'bano']);
/** «El calentador», «la lavadora»: con artículo definido se habla del que ya está en el proyecto; «un calentador» es uno cualquiera. */
const conArticulo = (pregunta: string) => {
  const q = ` ${plano(pregunta).replace(/s\b/g, '')} `;
  return (f: Feeder) => !f.feedsBoardId && plano(f.name).replace(/s\b/g, '').split(' ').some((w) => w.length > 3 && !GENERICAS.has(w) && new RegExp(` (?:el|la|lo|del|al|de la|a la) (?:circuito (?:de la|del|de) )?${w} `).test(q));
};
export const nombraConArticulo = (p: Project, pregunta: string): boolean => p.feeders.some(conArticulo(pregunta));
/** El circuito del que habla la persona, si es uno solo: por su código o por su nombre. */
export function unCircuito(p: Project, pregunta: string): Feeder | undefined {
  const q = ` ${plano(pregunta)} `, porCodigo = p.feeders.filter((f) => /\d/.test(f.id) && q.includes(` ${plano(f.id)} `)), son = porCodigo.length ? porCodigo : p.feeders.filter(conArticulo(pregunta));
  return son.length === 1 && !son[0].feedsBoardId ? son[0] : undefined;
}

const CIRCUITOS_NOMBRADOS = 30;

/** Lo que se le cuenta al modelo del proyecto abierto antes de cada pregunta. Con los nombres de los circuitos entiende «los tomas de la cocina quedaron a 16 m». */
export function contextoProyecto(p: Project): string {
  const cargas = p.feeders.filter((f) => !f.feedsBoardId && f.name), nombres = cargas.slice(0, CIRCUITOS_NOMBRADOS).map((f) => `${f.id} ${f.name}`).join('; ');
  const red = esTrifilar(p) ? '120/240 V monofásico' : `${Math.round(p.voltageV / Math.sqrt(3))}/${p.voltageV} V trifásico`;
  const tableros = p.boards.slice(0, 15).map((b) => `${b.id} (${b.name}${b.upstreamId ? `, alimentado desde ${b.upstreamId}` : ''}, ${p.feeders.filter((f) => f.boardId === b.id && !f.feedsBoardId).length} circuitos)`);
  return `Proyecto abierto: «${p.name}», ${red}. Tableros: ${tableros.join('; ') || 'ninguno'}${p.boards.length > 15 ? ` y ${p.boards.length - 15} más` : ''}.${nombres ? ` Circuitos: ${nombres}${cargas.length > CIRCUITOS_NOMBRADOS ? ` y ${cargas.length - CIRCUITOS_NOMBRADOS} más` : ''}.` : ''}`;
}

const tablero = z.string().describe('Código o nombre del tablero');
const CAMPOS = { corriente: 'ibA', carga: 'loadingPct', caida: 'vdTotalPct', cortocircuito: 'faultKA' } as const;
const UNIDAD = { corriente: 'A', carga: '%', caida: '%', cortocircuito: 'kA' } as const;

export const PROYECTO: HerramientaIA[] = [
  herramientaIA({
    nombre: 'ver_proyecto', descripcion: 'Resumen del proyecto abierto: carga, demanda, corriente, tableros y cuántas cosas no cumplen.', entradas: {},
    usar(_e, s) {
      const p = abierto(s), r = projectSummaryOf(p, runCalculations(p));
      return datos(`Resumen de ${r.name}`, [
        { etiqueta: 'Tableros', valor: String(r.panels) }, { etiqueta: 'Circuitos', valor: String(r.circuits) }, { etiqueta: 'Carga conectada', valor: `${es(r.connectedKw)} kW` },
        { etiqueta: 'Demanda', valor: `${es(r.demandKw)} kW, ${es(r.demandKva)} kVA` }, { etiqueta: 'Corriente de la demanda', valor: `${es(r.demandCurrentA)} A` },
        { etiqueta: 'No cumplen', valor: String(r.todo.fail) }, { etiqueta: 'Por revisar', valor: String(r.todo.check) }
      ]);
    }
  }),
  herramientaIA({
    nombre: 'ver_tablero', descripcion: 'Datos de un tablero: quién lo alimenta, su demanda y sus circuitos con interruptor, calibre y caída.', entradas: { tablero },
    usar(e, s) {
      const p = abierto(s), b = tableroDe(p, e.tablero), run = runCalculations(p), r = listPanelsOf(p).find((x) => x.id === b.id)!;
      const filas = run.results.filter((x) => x.feeder.boardId === b.id).map((x) => renglon(p, circuitRow(x)));
      return datos(`${b.id} · ${b.name}`, [{ etiqueta: 'Alimentado desde', valor: r.fedFrom ?? 'la red' }, { etiqueta: 'Demanda', valor: `${es(r.demandKw)} kW, ${es(r.currentA)} A${r.loadingPct === undefined ? '' : `, ${es(r.loadingPct)} % de ${es(r.ratedA, 0)} A`}` }, ...filas]);
    }
  }),
  herramientaIA({
    nombre: 'buscar_circuitos', descripcion: 'Circuitos del proyecto que pasan de un valor o que son los más altos en corriente, carga del cable, caída de tensión o cortocircuito.',
    entradas: { medida: z.enum(['corriente', 'carga', 'caida', 'cortocircuito']).describe('Qué se compara'), mayor_que: z.number().optional().describe('Límite. Sin él salen los cinco más altos'), tablero: z.string().optional().describe('Solo de este tablero') },
    usar(e, s) {
      const p = abierto(s), k = CAMPOS[e.medida], b = e.tablero ? tableroDe(p, e.tablero).id : undefined;
      const todos = runCalculations(p).results.map(circuitRow).filter((c) => c[k] !== undefined && (!b || c.panel === b)).sort((x, y) => y[k]! - x[k]!);
      const salen = e.mayor_que === undefined ? todos.slice(0, 5) : todos.filter((c) => c[k]! > e.mayor_que!);
      const titulo = e.mayor_que === undefined ? `Los circuitos con más ${e.medida}` : `Circuitos con ${e.medida} mayor que ${es(e.mayor_que, 2)} ${UNIDAD[e.medida]}`;
      return datos(titulo, salen.slice(0, 20).map((c) => ({ etiqueta: `${c.id} · ${c.name}`, valor: `${es(c[k], 2)} ${UNIDAD[e.medida]}, ${estado(c.status)}` })), salen.length ? undefined : 'Ninguno.');
    }
  }),
  herramientaIA({
    nombre: 'revisar_proyecto', descripcion: 'Qué no cumple o falta por revisar en el proyecto abierto, y por qué.', entradas: { solo_fallas: z.boolean().default(false).describe('Solo lo que no cumple') },
    usar(e, s) {
      const p = abierto(s), r = runChecksOf(p, runCalculations(p), e.solo_fallas ? 'bad' : 'warn', 12);
      return datos(`${r.fail} ${r.fail === 1 ? 'cosa no cumple' : 'cosas no cumplen'} y ${r.check} por revisar`, r.items.map((i) => ({ etiqueta: i.status === 'bad' ? 'No cumple' : 'Por revisar', valor: i.text })), r.more ? `Y ${r.more} más en Resumen.` : undefined);
    }
  }),
  herramientaIA({
    nombre: 'agregar_circuito', cambia: true, libres: ['conexion', 'cantidad'],
    descripcion: 'Agrega un circuito con su carga a un tablero del proyecto. La app le pone interruptor, calibre y tierra. Uno por llamada: para varios circuitos se llama varias veces.',
    entradas: {
      tablero, nombre: z.string().min(1).describe('Para qué es, como «Ducha» o «Tomas cocina»'), tipo: z.enum(TIPOS).describe('Clase de carga'), potencia_W: z.number().positive().describe('Potencia de cada salida o equipo, W'),
      cantidad: z.number().int().min(1).default(1).describe('Cuántas salidas o equipos'), longitud_m: z.number().positive().describe('Distancia del tablero a la carga, m'), conexion: z.enum(['120', 'dos fases', 'trifásico']).optional().describe('120 = fase y neutro; dos fases = 208 o 240 V')
    },
    usar(e, s, supuestos) {
      const p = abierto(s), b = tableroDe(p, e.tablero), trifilar = esTrifilar(p), conexion = e.conexion ?? '120';
      if (trifilar && conexion === 'trifásico') return { error: true, paraModelo: 'El proyecto es monofásico de 120/240 V: no hay trifásica. Pregunta si va a dos fases.' };
      if (!trifilar && conexion === 'dos fases') return { error: true, paraModelo: 'En un proyecto trifásico la app todavía no pone circuitos de dos fases: pregunta si va a 120 V o trifásico.' };
      const r = addCircuit(p, b.id, conexion === '120' ? undefined : 'RYB');
      const con = conexion === 'dos fases' ? { ...r.project, feeders: r.project.feeders.map((f) => (f.id === r.id ? { ...f, cores: 2 as const } : f)) } : r.project;
      const next = updateCircuit(con, r.id, { room: e.nombre, lengthM: e.longitud_m, loadItems: [{ name: e.nombre, pointType: PUNTO[e.tipo], quantity: e.cantidad, unitWatts: e.potencia_W }], ...(['ducha', 'calentador', 'estufa'].includes(e.tipo) ? { powerFactor: 1 } : {}) });
      const f = next.feeders.find((x) => x.id === r.id)!, v = circuitRow(runCalculations(next).results.find((x) => x.feeder.id === r.id)!);
      return cambiar(s, next, `circuito ${r.id} «${e.nombre}» en ${b.id}: ${es(f.loadKw, 2)} kW a ${conexion === '120' ? '120 V' : `${p.voltageV} V`}${supuestos.includes('conexion') ? ' (supuse 120 V)' : ''}, interruptor de ${es(f.breakerRatingA, 0)} A, ${cableDe(f)}, ${es(f.lengthM, 0)} m, caída ${es(v.vdTotalPct ?? v.vdPct, 2)} %, ${estado(v.status)}`);
    }
  }),
  herramientaIA({
    nombre: 'cambiar_circuito', cambia: true, descripcion: 'Cambia la longitud, la potencia o el nombre de un circuito que ya está. La app vuelve a calcular interruptor y calibre.',
    entradas: { circuito: z.string().describe('Código o nombre del circuito'), longitud_m: z.number().positive().optional().describe('Nueva longitud, m'), potencia_W: z.number().positive().optional().describe('Nueva potencia total, W'), nombre: z.string().optional().describe('Nombre nuevo') },
    usar(e, s) {
      const p = abierto(s), f = circuitoDe(p, e.circuito);
      if (e.longitud_m === undefined && e.potencia_W === undefined && !e.nombre) return { error: true, paraModelo: 'Falta decir qué se cambia: longitud, potencia o nombre. El calibre y el interruptor los calcula la app: no se ponen a mano desde aquí.' };
      if (f.feedsBoardId && e.potencia_W !== undefined) return { error: true, paraModelo: `${f.id} alimenta un tablero: su carga sale de los circuitos de ese tablero.` };
      const punto = f.loadItems?.[0]?.pointType ?? (Object.keys(f.points ?? {})[0] as PointType | undefined) ?? 'spare1';
      const next = updateCircuit(p, f.id, { ...(e.longitud_m !== undefined ? { lengthM: e.longitud_m } : {}), ...(e.nombre ? { room: e.nombre } : {}), ...(e.potencia_W !== undefined ? { points: {}, loadItems: [{ name: e.nombre ?? f.name, pointType: punto, quantity: 1, unitWatts: e.potencia_W }] } : {}) });
      const n = next.feeders.find((x) => x.id === f.id)!;
      return cambiar(s, next, `${f.id} «${n.name}»: ${[e.longitud_m !== undefined && `longitud de ${es(f.lengthM, 0)} a ${es(n.lengthM, 0)} m`, e.potencia_W !== undefined && `carga de ${es(f.loadKw, 2)} a ${es(n.loadKw, 2)} kW`, e.nombre && `antes «${f.name}»`].filter(Boolean).join(', ')}. Queda con interruptor de ${es(n.breakerRatingA, 0)} A y ${cableDe(n)}`);
    }
  }),
  herramientaIA({
    nombre: 'agregar_tablero', cambia: true, descripcion: 'Agrega un tablero al proyecto y lo alimenta desde otro. Si no dicen la longitud, no la preguntes: queda en 20 m y la app avisa.',
    entradas: { codigo: z.string().min(1).describe('Código corto, como TD-2'), nombre: z.string().optional().describe('Nombre, como «Cocina»'), alimentado_desde: z.string().describe('Tablero que lo alimenta'), longitud_m: z.number().positive().default(20).describe('Longitud del alimentador, m') },
    usar(e, s, supuestos) {
      const p = abierto(s), padre = tableroDe(p, e.alimentado_desde), id = e.codigo.trim().toUpperCase().replace(/\s+/g, '-');
      const r = buildPanel(p, id, 'DB', padre.id, { name: e.nombre ?? id, lengthM: e.longitud_m });
      return cambiar(s, r.project, `tablero ${id}${e.nombre ? ` «${e.nombre}»` : ''} alimentado desde ${padre.id}, con ${es(e.longitud_m, 0)} m${supuestos.includes('longitud_m') ? ' (supuesto: corrígelo)' : ''} de ${cableDe(r.incomer!)} e interruptor de ${es(r.incomer!.breakerRatingA, 0)} A`);
    }
  }),
  herramientaIA({
    nombre: 'copiar_tablero', cambia: true, descripcion: 'Copia un tablero con todos sus circuitos, por ejemplo para otro piso o apartamento igual.',
    entradas: { tablero, codigo_nuevo: z.string().min(1).describe('Código del tablero nuevo'), alimentado_desde: z.string().optional().describe('Tablero que lo alimenta; sin él, el mismo del original') },
    usar(e, s) {
      const p = abierto(s), b = tableroDe(p, e.tablero), a = e.alimentado_desde ? tableroDe(p, e.alimentado_desde).id : b.upstreamId;
      if (!a) return { error: true, paraModelo: `${b.id} es el primero de la red: pregunta desde qué tablero se alimenta la copia.` };
      const id = e.codigo_nuevo.trim().toUpperCase().replace(/\s+/g, '-'), r = pasteBoard(p, b.id, a, { idFind: b.id, idReplace: id, nameFind: '', nameReplace: '' });
      return cambiar(s, r.project, `copia de ${b.id} como ${r.rootId}, alimentada desde ${a}, con ${r.project.feeders.length - p.feeders.length - 1} circuitos`);
    }
  }),
  herramientaIA({
    nombre: 'mover_tablero', cambia: true, descripcion: 'Alimenta un tablero desde otro distinto al de hoy.', entradas: { tablero, alimentado_desde: z.string().describe('El que lo va a alimentar') },
    usar(e, s) {
      const p = abierto(s), b = tableroDe(p, e.tablero), a = tableroDe(p, e.alimentado_desde), no = moveBlocked(p, b.id, a.id);
      return no ? { error: true, paraModelo: `No se puede: ${no}` } : cambiar(s, moveBoard(p, b.id, a.id), `${b.id} pasa a alimentarse desde ${a.id}. Revisa la longitud del alimentador, porque cambió el recorrido`);
    }
  }),
  herramientaIA({
    nombre: 'renombrar_tablero', cambia: true, descripcion: 'Cambia el código de un tablero en todo el proyecto.', entradas: { tablero, codigo_nuevo: z.string().min(1).describe('Código nuevo') },
    usar(e, s) {
      const p = abierto(s), b = tableroDe(p, e.tablero), par = [{ from: b.id, to: e.codigo_nuevo.trim().toUpperCase().replace(/\s+/g, '-') }], mal = renameProblems(p, par);
      return mal.length ? { error: true, paraModelo: `No se puede: ${mal.join('; ')}` } : cambiar(s, renamePanels(p, par), `${b.id} se llama ahora ${par[0].to}`);
    }
  }),
  herramientaIA({
    nombre: 'eliminar', cambia: true, descripcion: 'Quita un circuito o un tablero del proyecto. Un tablero se va con todo lo que alimenta.',
    entradas: { que: z.enum(['circuito', 'tablero']), cual: z.string().describe('Código o nombre') },
    usar(e, s) {
      const p = abierto(s);
      if (e.que === 'tablero') {
        const b = tableroDe(p, e.cual), van = boardAndDescendants(p, b.id), circuitos = p.feeders.filter((f) => van.has(f.boardId)).length;
        return cambiar(s, deleteBoard(p, b.id), `se elimina ${b.id} «${b.name}»${van.size > 1 ? `, ${van.size - 1} tableros que alimenta` : ''} y ${circuitos} circuitos`);
      }
      const f = circuitoDe(p, e.cual);
      if (f.feedsBoardId) return { error: true, paraModelo: `${f.id} alimenta el tablero ${f.feedsBoardId}: para quitarlo se elimina ese tablero.` };
      return cambiar(s, removeDanglingReferences(deleteCircuit(p, f.id)), `se elimina el circuito ${f.id} «${f.name}» de ${f.boardId}`);
    }
  }),
  herramientaIA({
    nombre: 'dimensionar_circuitos', cambia: true, descripcion: 'Vuelve a escoger interruptor y calibre, con las reglas de la app, en los circuitos que no cumplen del proyecto o de un tablero.', entradas: { tablero: z.string().optional().describe('Solo este tablero; sin él, todo el proyecto') },
    usar(e, s) {
      const p = abierto(s), b = e.tablero ? tableroDe(p, e.tablero).id : undefined, malos = runCalculations(p).results.filter((x) => x.status !== 'ok' && (!b || x.feeder.boardId === b));
      let next = p;
      const dichos: string[] = [];
      for (const { feeder } of malos) {
        const f = next.feeders.find((x) => x.id === feeder.id)!, r = recommend(next, f, 'fix');
        if (!r.changed) continue;
        const n = applyRecommendation(f, r);
        next = { ...next, feeders: next.feeders.map((x) => (x.id === f.id ? n : x)) };
        dichos.push(`${f.id}: ${es(n.breakerRatingA, 0)} A y ${cableDe(n)}`);
      }
      return dichos.length ? cambiar(s, next, `nuevos tamaños en ${dichos.length} ${dichos.length === 1 ? 'circuito' : 'circuitos'}: ${dichos.slice(0, 8).join('; ')}${dichos.length > 8 ? '…' : ''}`) : { paraModelo: 'Los circuitos ya tienen el interruptor y el calibre que recomienda la app: no hay nada que cambiar.' };
    }
  }),
  herramientaIA({
    nombre: 'datos_del_proyecto', cambia: true, descripcion: 'Escribe el nombre del proyecto, el propietario, el diseñador o el contratista, que salen en la memoria y en el rótulo.',
    entradas: { nombre: z.string().optional().describe('Nombre del proyecto'), propietario: z.string().optional(), disenador: z.string().optional().describe('Diseñador o consultor'), contratista: z.string().optional() },
    usar(e, s) {
      const p = abierto(s), dichos = [e.nombre && `nombre «${e.nombre}»`, e.propietario && `propietario «${e.propietario}»`, e.disenador && `diseñador «${e.disenador}»`, e.contratista && `contratista «${e.contratista}»`].filter(Boolean);
      if (!dichos.length) return { error: true, paraModelo: 'Falta decir qué dato se escribe.' };
      return cambiar(s, { ...p, ...(e.nombre ? { name: e.nombre } : {}), info: { ...p.info, ...(e.propietario ? { owner: e.propietario } : {}), ...(e.disenador ? { consultant: e.disenador } : {}), ...(e.contratista ? { contractor: e.contratista } : {}) } }, dichos.join(', '));
    }
  })
];
