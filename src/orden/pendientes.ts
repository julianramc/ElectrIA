import { buildDashboard } from '../calc/dashboard';
import { evaluateFeeder } from '../calc/electrical';
import { withNetwork } from '../calc/network';
import type { Estado } from '../calc/resultado';
import type { CalcRun } from '../calc/runs';
import { memoria, type CapituloId } from '../docs/memoria';
import type { Project } from '../types';
import type { MainView } from '../views';
import { cuantosCircuitos, nombreCircuito, problemas, type Problema } from './circuitos';
import { nombreDe, pasoDe, type PasoId } from './mapa';

/** Lo que falta por arreglar en un proyecto. Una sola lista: de aquí sale el número que muestran el camino, el inicio, «Revisar», «Entregar» y la memoria, para
 * que no digan cosas distintas del mismo proyecto. Los avisos que no obligan a cambiar nada van aparte, en `notas`. */

export interface Pendiente { id: string; estado: Exclude<Estado, 'cumple'>; /** De qué circuito, tablero o cálculo se habla. */ donde: string; texto: string; ir?: { view: MainView; boardId?: string; feederId?: string }; arreglo?: Problema['arreglo'] }
export interface Nota { donde: string; texto: string }
export interface Revision { circuitos: number; pendientes: Pendiente[]; notas: Nota[]; /** Lo que piden los formularios y la portada, y está en blanco. */ enBlanco: string[] }

/** Los capítulos de la memoria con su pantalla. Los de circuitos, regulación y protecciones ya salen circuito por circuito. */
const CAPITULO: Partial<Record<CapituloId, MainView>> = { acometida: 'acometida', cortocircuito: 'coordination', alumbrado: 'cad', transformador: 'transformador', redAerea: 'red-aerea', solar: 'solar' };
const PROPIOS: readonly CapituloId[] = ['circuitos', 'regulacion', 'protecciones', 'tierra'];

const enBlanco = (p: Project): string[] => {
  const i = p.info ?? {};
  return ([['Propietario', i.owner], ['Dirección o lote', i.plotNo], ['Quién diseña', p.drawing?.drawnBy ?? i.consultant]] as const).filter(([, v]) => !v?.trim()).map(([k]) => k);
};

/** Lo que dice la memoria y no sale en otra parte: lo que no cumple es un pendiente, y las advertencias son notas. */
function deLaMemoria(p: Project): { pendientes: Pendiente[]; notas: Nota[] } {
  const pendientes: Pendiente[] = [], notas: Nota[] = [], ponNota = (x: Nota) => { if (!notas.some((y) => y.donde === x.donde && y.texto === x.texto)) notas.push(x); };
  for (const c of memoria(p).capitulos) {
    const view = CAPITULO[c.id], propio = PROPIOS.includes(c.id);
    for (const [i, x] of c.calculos.entries()) {
      const malo = x.estado === 'no-cumple' && view && !propio, texto = x.resultado.advertencias.join(' ');
      if (malo) pendientes.push({ id: `${c.id}-${i}`, estado: 'no-cumple', donde: x.titulo, texto: texto || `${x.principal ?? 'El resultado'}: no cumple.`, ir: { view } });
      else for (const t of x.resultado.advertencias) ponNota({ donde: x.titulo, texto: t });
    }
  }
  return { pendientes, notas };
}

function calcular(p: Project, run?: CalcRun): Revision {
  return withNetwork(p, () => {
    const pendientes: Pendiente[] = [], notas: Nota[] = [];
    for (const f of p.feeders) for (const [i, x] of problemas(p, f, evaluateFeeder(p, f)).entries()) pendientes.push({
      id: `${f.id}-${i}`, estado: x.estado, donde: f.feedsBoardId ? `Alimentador de ${f.feedsBoardId}` : nombreCircuito(f), texto: x.texto, ir: { view: 'cargas', boardId: f.boardId, feederId: f.id }, arreglo: x.arreglo
    });
    for (const [i, t] of buildDashboard(p, run).todo.entries()) {
      if (t.clase === 'circuito' || t.clase === 'viejo' || t.clase === 'formularios') continue;
      // Un banco de condensadores se recomienda; que no esté no hace que la instalación incumpla.
      if (t.go?.view === 'pfc') { notas.push({ donde: 'Factor de potencia', texto: t.text }); continue; }
      if (t.clase === 'iec' || t.clase === 'red') { notas.push({ donde: t.clase === 'iec' ? 'Criterio IEC' : 'Cálculo de la red', texto: t.text }); continue; }
      if (t.status !== 'ok') pendientes.push({ id: `p-${i}`, estado: t.status === 'bad' ? 'no-cumple' : 'revisar', donde: t.go?.boardId ?? (t.go ? nombreDe(t.go.view) : 'Proyecto'), texto: t.text, ir: t.go ?? { view: 'datos' } });
    }
    const m = deLaMemoria(p);
    const orden = (x: Pendiente) => (x.estado === 'no-cumple' ? 0 : 1);
    return { circuitos: cuantosCircuitos(p), pendientes: [...pendientes, ...m.pendientes].sort((a, b) => orden(a) - orden(b)), notas: [...notas, ...m.notas], enBlanco: enBlanco(p) };
  });
}

const guardadas = new WeakMap<Project, { run?: CalcRun; r: Revision }>();
/** La revisión del proyecto. Se guarda mientras el proyecto no cambie: la piden varias partes de la pantalla. */
export function revisar(p: Project, run?: CalcRun): Revision {
  const g = guardadas.get(p);
  if (g && g.run === run) return g.r;
  const r = calcular(p, run);
  guardadas.set(p, { run, r });
  return r;
}

export type EstadoPaso = 'listo' | 'falta' | 'nada';
/** Cómo va cada paso, con lo que dice debajo de su nombre. `red` es la tensión y el operador, ya escritos. */
export function avance(p: Project, r: Revision, red: string): Record<PasoId, { estado: EstadoPaso; texto: string }> {
  const de = (id: PasoId) => r.pendientes.filter((x) => x.ir && pasoDe(x.ir.view)?.id === id).length, n = r.circuitos, faltan = r.pendientes.length;
  const plural = (k: number, uno: string, varios: string) => `${k} ${k === 1 ? uno : varios}`;
  return {
    datos: { estado: 'listo', texto: red },
    cargas: { estado: !n ? 'nada' : de('cargas') ? 'falta' : 'listo', texto: n ? plural(n, 'circuito', 'circuitos') : 'Sin circuitos todavía' },
    unifilar: { estado: !n ? 'nada' : de('unifilar') ? 'falta' : 'listo', texto: 'Acometida, tierra, solar' },
    revisar: { estado: !n ? 'nada' : faltan ? 'falta' : 'listo', texto: !n ? 'Cuando haya circuitos' : faltan ? `${faltan} por revisar` : 'Todo cumple' },
    entregar: { estado: 'nada', texto: 'Memoria y presupuesto' }
  };
}

/** El paso en que conviene seguir. */
export const siguientePaso = (r: Revision): PasoId => (!r.circuitos ? 'cargas' : r.pendientes.length ? 'revisar' : 'entregar');
