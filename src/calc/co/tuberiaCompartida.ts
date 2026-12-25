import type { Board, Feeder, Project } from '../../types';
import type { TipoTuberia } from './tuberia';
import type { TuberiaElegida } from './tuberiaCircuito';

/** Qué circuitos comparten tubería. La tubería se guarda en su tablero y cada circuito dice en cuál va
 * (`Feeder.tuberia.compartida`). Este módulo solo lee el proyecto: lo usa el motor para contar conductores. */

export interface TuberiaCompartida {
  id: string;
  /** 'T1', 'T2'… en su tablero. */
  nombre: string;
  /** Ausente: PVC cédula 40. */
  tipo?: TipoTuberia;
  /** Ausente: la más pequeña que cumple. */
  designacion_mm?: number;
  /** El trecho que van juntos. Ausente: hasta la carga más cercana. */
  longitud_m?: number;
  /** Ausente: una sola tierra para todos, la más gruesa. */
  tierra?: 'por-circuito';
}

export interface GrupoTuberia { tablero: Board; tuberia: TuberiaCompartida; circuitos: Feeder[] }
type Red = Partial<Pick<Project, 'perfil' | 'boards' | 'feeders'>>;

export const corridasDe = (f: Pick<Feeder, 'parallel'>): number => Math.max(1, Math.round(f.parallel ?? 1));

const hechos = new WeakMap<Feeder[], { boards: Board[]; grupos: Map<string, GrupoTuberia> }>(); // el proyecto no se cambia en sitio: listas nuevas, cuenta nueva

/** Las tuberías compartidas del proyecto con sus circuitos. Un cable, una bandeja o un electroducto no van en ella. */
function gruposDe(p: Red): Map<string, GrupoTuberia> {
  if (p.perfil !== 'co' || !p.boards || !p.feeders) return new Map();
  const hecho = hechos.get(p.feeders);
  if (hecho?.boards === p.boards) return hecho.grupos;
  const grupos = new Map<string, GrupoTuberia>();
  for (const tablero of p.boards) for (const tuberia of tablero.tuberias ?? []) grupos.set(`${tablero.id}|${tuberia.id}`, { tablero, tuberia, circuitos: [] });
  if (grupos.size) for (const f of p.feeders) if (f.tuberia?.compartida && !f.busduct && !f.trayRoute && !f.cableType) grupos.get(`${f.boardId}|${f.tuberia.compartida}`)?.circuitos.push(f);
  hechos.set(p.feeders, { boards: p.boards, grupos });
  return grupos;
}

export const tuberiasDeTablero = (p: Red, tableroId: string): GrupoTuberia[] => [...gruposDe(p).values()].filter((g) => g.tablero.id === tableroId);
export const tuberiasCompartidas = (p: Red): GrupoTuberia[] => [...gruposDe(p).values()].filter((g) => g.circuitos.length > 1);

/** La tubería que un circuito comparte con otros. undefined si va solo, aunque la tubería exista. */
export function grupoDe(p: Red | undefined, f: Partial<Pick<Feeder, 'boardId' | 'tuberia'>>): GrupoTuberia | undefined {
  if (!p || !f.tuberia?.compartida) return undefined;
  const g = gruposDe(p).get(`${f.boardId}|${f.tuberia.compartida}`);
  return g && g.circuitos.length > 1 ? g : undefined;
}

/** Conductores que llevan corriente en la tubería que comparte, con `corridas` en paralelo en el circuito que se mira. El neutro
 * cuenta siempre. undefined: el circuito va solo. */
export function portadoresCompartidos(p: Red | undefined, f: Partial<Pick<Feeder, 'id' | 'boardId' | 'tuberia'>>, corridas: number): number | undefined {
  return grupoDe(p, f)?.circuitos.reduce((s, x) => s + x.cores * (x.id === f.id ? corridas : corridasDe(x)), 0);
}

/** Metros que van juntos: lo escrito, o hasta la carga más cercana. */
export const longitudCompartida_m = (g: GrupoTuberia): number => g.tuberia.longitud_m ?? Math.min(...g.circuitos.map((f) => f.lengthM));

/** Metros que un circuito hace solo, en su propia tubería, después de salir de la compartida. */
export const tramoPropio_m = (p: Red | undefined, f: Feeder): number => {
  const g = grupoDe(p, f);
  return g ? Math.max(0, f.lengthM - longitudCompartida_m(g)) : f.lengthM;
};

/** Lo escogido para la tubería propia, sin la compartida: una copia, o un circuito que pasa a otro tablero, empieza solo. */
export function sinCompartir(t: TuberiaElegida | undefined): TuberiaElegida | undefined {
  if (!t?.compartida) return t;
  const { compartida: _, ...propia } = t;
  return Object.keys(propia).length ? propia : undefined;
}
