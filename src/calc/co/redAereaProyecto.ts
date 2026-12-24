import type { Project } from '../../types';
import { CAIDA_MAXIMA_PCT, type RedAerea, type TramoRed } from './redAerea';
import { EJEMPLO_EPM, transformadorDelProyecto } from './transformadorProyecto';

/** Lo que alguien escogió para la red aérea de un proyecto. Lo que falta sale de POR_DEFECTO. */
export type RedElegida = Partial<Omit<RedAerea, 'tramos'>> & { tramos: TramoRed[] };

export const RED_POR_DEFECTO = {
  sistema: 'trifasica', conductor: 'Raven', disposicion: 'delta', clima: 'templado', factorPotencia: 0.9, factorCarga: EJEMPLO_EPM.factorCarga, conductor_C: 75, operador: 'EPM', caidaMaxima_pct: CAIDA_MAXIMA_PCT, cable: 'neutro', terreno: 'plano'
} as const satisfies Omit<RedAerea, 'tramos'>;

export const pedidoRed = (e: RedElegida | undefined): RedAerea => ({ ...RED_POR_DEFECTO, tramos: [], ...Object.fromEntries(Object.entries(e ?? {}).filter(([, v]) => v !== undefined)) });

const siguiente = (tramos: readonly TramoRed[]): string => String(Math.max(0, ...tramos.map((t) => Number(t.id)).filter(Number.isFinite)) + 1);
/** Un tramo más, al final del último. El primero lleva el transformador del proyecto, si ya tiene uno. */
export function agregarTramo(red: RedElegida, project?: Project): RedElegida {
  const ultimo = red.tramos[red.tramos.length - 1], kVA = red.tramos.length ? 0 : (project && transformadorDelProyecto(project)?.potencia_kVA) || 0;
  return { ...red, tramos: [...red.tramos, { id: siguiente(red.tramos), ...(ultimo ? { desde: ultimo.id } : {}), longitud_m: ultimo?.longitud_m ?? 100, carga_kVA: kVA }] };
}
/** Sin ese tramo. Los que salían de él pasan a salir del anterior. */
export function quitarTramo(red: RedElegida, id: string): RedElegida {
  const va = red.tramos.find((t) => t.id === id);
  return { ...red, tramos: red.tramos.filter((t) => t.id !== id).map((t) => { if (t.desde !== id) return t; const { desde: _d, ...resto } = t; return va?.desde ? { ...resto, desde: va.desde } : resto; }) };
}
/** De dónde puede salir un tramo sin que se alimente de sí mismo. */
export function origenesPosibles(tramos: readonly TramoRed[], id: string): string[] {
  const abajo = new Set([id]);
  for (let crece = true; crece;) { crece = false; for (const t of tramos) if (t.desde && abajo.has(t.desde) && !abajo.has(t.id)) { abajo.add(t.id); crece = true; } }
  return tramos.filter((t) => !abajo.has(t.id)).map((t) => t.id);
}

/** Un ramal inventado para ver cómo funciona: una troncal trifásica con dos transformadores y un ramal monofásico. */
export const RAMAL_EJEMPLO: RedElegida = {
  tramos: [
    { id: '1', longitud_m: 1200, carga_kVA: 0, angulo_deg: 6 }, { id: '2', desde: '1', longitud_m: 900, carga_kVA: 225, angulo_deg: 12 }, { id: '3', desde: '2', longitud_m: 1100, carga_kVA: 150 },
    { id: '4', desde: '1', longitud_m: 800, carga_kVA: 50, sistema: 'monofasica', conductor: 'Sparrow' }
  ]
};
