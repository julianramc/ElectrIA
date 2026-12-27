import type { Project } from '../../types';
import { operadorDe, sinDatos, tiene, type Con, type Operador, type TemaOperador } from '../../norms/operadores';
import type { Resultado } from '../resultado';
import { estructurasDeRed, type EstructurasRed } from './estructuras';
import { redAerea, type RedAerea, type RedCalculada, type TramoRed } from './redAerea';
import { retenidasDeRed, type RetenidasRed } from './retenidas';
import { transformadorDelProyecto } from './transformadorProyecto';

/** Lo que alguien escogió para la red aérea de un proyecto. Lo que falta sale de POR_DEFECTO y del operador. */
export type RedElegida = Partial<Omit<RedAerea, 'tramos'>> & { tramos: TramoRed[] };

const POR_DEFECTO = {
  sistema: 'trifasica', conductor: 'Raven', disposicion: 'delta', clima: 'templado', factorPotencia: 0.9, conductor_C: 75, cable: 'neutro', terreno: 'plano'
} as const satisfies Omit<RedAerea, 'tramos' | 'operador' | 'caidaMaxima_pct' | 'factorCarga'>;

/** La red con lo escogido y, en lo que falta, los límites del operador. */
export function pedidoRed(e: RedElegida | undefined, o: Operador): RedAerea {
  const empresas = Object.keys(o.red?.perdidasMaximas_pct.filas ?? {}), propia = empresas.includes(o.nombre) ? o.nombre : empresas[0] ?? o.nombre;
  const red = { ...POR_DEFECTO, factorCarga: o.red?.ejemplo.factorCarga ?? NaN, caidaMaxima_pct: o.red?.caidaMaxima_pct.valor ?? NaN, tramos: [], ...Object.fromEntries(Object.entries(e ?? {}).filter(([, v]) => v !== undefined)) } as unknown as Omit<RedAerea, 'operador'> & { operador?: string };
  /** Lo escogido, si este operador lo tiene. Si no, lo primero de su lista. */
  const suyo = <T extends string>(id: T, lista?: readonly { id: string }[]): T => (!lista?.length || lista.some((x) => x.id === id) ? id : (lista[0].id as T));
  return { ...red, disposicion: suyo(red.disposicion, o.red?.disposiciones), clima: suyo(red.clima, o.red?.climas.filas), operador: red.operador && empresas.includes(red.operador) ? red.operador : propia };
}

export interface RedDeProyecto { operador: Operador; red: RedAerea; calculo: Resultado<RedCalculada | null>; estructuras: Resultado<EstructurasRed | null>; retenidas: Resultado<RetenidasRed | null> }
/** La red de un proyecto con las normas de su operador. Lo que el operador no tiene sale sin valor, con el aviso. */
export function redDeProyecto(project: Project): RedDeProyecto {
  const o = operadorDe(project), red = pedidoRed(project.redAerea, o);
  const con = <T extends TemaOperador, V>(temas: readonly T[], hacer: (x: Con<T>) => Resultado<V | null>): Resultado<V | null> =>
    (tiene(o, ...temas) ? hacer(o) : { valor: null, pasos: [], advertencias: [sinDatos(o, temas.find((t) => !o[t])!)], referencias: [] });
  return { operador: o, red, calculo: con(['red'], (x) => redAerea(red, x)), estructuras: con(['red', 'estructuras'], (x) => estructurasDeRed(red, x)), retenidas: con(['red', 'estructuras', 'retenidas'], (x) => retenidasDeRed(red, x)) };
}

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
