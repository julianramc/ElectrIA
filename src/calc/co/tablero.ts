import colores from '../../norms/tables/retie-3-5-a.json';
import type { Feeder, Project } from '../../types';
import type { Ref } from '../resultado';
import { entreFases, esTrifilar, fasesDe, faseUnica, type Fase } from '../sistema';
import { SISTEMAS_BT } from './perfil';

/** Fases, posiciones y colores de los circuitos de un tablero en Colombia.
 *
 * El motor heredado guarda las fases como R, Y y B, y cada circuito como fase + vía. Aquí se traducen a lo que se lee en
 * el país; los datos del proyecto no cambian. */

type Proyecto = Partial<Pick<Project, 'perfil' | 'supplySystem' | 'voltageV'>>;
type Circuito = Pick<Feeder, 'cores' | 'phase' | 'way'>;

export const REF_FASES: Ref = { norma: 'RETIE L3', numeral: 'Título 5', edicion: colores.edicion };
export const REF_COLORES: Ref = { norma: 'RETIE L3', numeral: `Tabla ${colores.tabla}`, edicion: colores.edicion };

/** RETIE, Libro 3, Título 5 (página 27): las fases se identifican con las letras A, B y C. */
const LETRA: Record<Fase, 'A' | 'B' | 'C'> = { R: 'A', Y: 'B', B: 'C' };
const enColombia = (p: Proyecto) => p.perfil === 'co';

export const letraFase = (p: Proyecto, f: Fase): string => (enColombia(p) ? LETRA[f] : f);
/** 'A', 'AB' o 'ABC' en Colombia; 'R' o 'RYB' en los demás perfiles. Vacío si el circuito no tiene fase. */
export const letrasFase = (p: Proyecto, f: Fase | 'RYB' | '' | undefined): string =>
  !f ? '' : f === 'RYB' ? (enColombia(p) ? fasesDe(p).map((x) => LETRA[x]).join('') : 'RYB') : letraFase(p, f);

/** Encabezado de la columna de una fase: 'FASE A kW' en Colombia, o el texto del formulario heredado. */
export const rotuloFase = (p: Proyecto, f: Fase, heredado: string, unidad = ' kW'): string => (enColombia(p) ? `FASE ${LETRA[f]}${unidad}` : heredado);

/** Fases que toca un circuito: una, o todas las de la red. */
export function fasesCircuito(p: Proyecto, f: Circuito): readonly Fase[] {
  if (entreFases(p, f) || f.cores >= 3 || f.phase === 'RYB') return fasesDe(p);
  const una = faseUnica(p, f);
  return una ? [una] : [];
}

/** Posiciones que ocupa en un tablero de dos columnas (impares a la izquierda, pares a la derecha), donde cada fila cambia
 * de fase: con dos fases, 1 y 2 son A, 3 y 4 son B, 5 y 6 son A. Vacío si el circuito no tiene fase o vía. */
export function posiciones(p: Proyecto, fase: Fase | 'RYB' | undefined, via: number | undefined): number[] {
  const fases = fasesDe(p);
  if (!fase || !via || via < 1) return [];
  const toca = fase === 'RYB' ? fases : fases.includes(fase) ? [fase] : [];
  return toca.map((f) => (Math.floor((via - 1) / 2) * fases.length + fases.indexOf(f)) * 2 + (via % 2 ? 1 : 2));
}

/** Nombre del circuito para mostrar: su posición ('3', '1-3') en Colombia, o fase + vía ('R1') en los demás perfiles. */
export function nombreCircuito(p: Proyecto, fase: Fase | 'RYB' | undefined, via: number | undefined): string | undefined {
  if (!fase || !via) return undefined;
  return enColombia(p) ? posiciones(p, fase, via).join('-') || undefined : `${fase}${via}`;
}

export interface ColoresRed {
  fases: Partial<Record<Fase, string>>;
  neutro: string;
  tierra: string;
  /** Lo que la tabla deja abierto y la app eligió. */
  nota?: string;
}

/** Colores de los conductores de la red de baja tensión. undefined si el perfil o la tensión no son de Colombia. */
export function coloresRed(p: Proyecto): ColoresRed | undefined {
  if (!enColombia(p)) return undefined;
  const s = SISTEMAS_BT.find((x) => x.tensionFaseFase_V === p.voltageV && (x.fases === 1) === esTrifilar(p));
  const fila = s && colores.sistemas.find((x) => x.id === s.coloresId);
  if (!fila) return undefined;
  const comun = { neutro: fila.neutro[0], tierra: 'verde' };
  if (fila.fases) return { ...comun, fases: Object.fromEntries(fasesDe(p).map((f, i) => [f, fila.fases![i]])) };
  // La tabla no fija los dos colores de la red trifilar: pide el de las fases de donde deriva, o una en negro.
  return { ...comun, fases: { R: 'negro', Y: 'rojo' }, nota: 'El RETIE pide el color de las fases de la red de donde deriva, o una en negro. Aquí se dibujan negro y rojo: confirma la segunda con tu red.' };
}

/** Lo contrario de nombreCircuito, para leer lo que alguien escribe en una hoja: '3' o '1-3' en Colombia, 'R1' en los demás. */
export function viaDeNombre(p: Proyecto, texto: string): { phase: Fase | 'RYB'; way: number } | undefined {
  if (!enColombia(p)) {
    const m = /^(RYB|[RYB])\s*-?\s*(\d+)$/i.exec(texto);
    return m ? { phase: m[1].toUpperCase() as Fase | 'RYB', way: Number(m[2]) } : undefined;
  }
  if (!/^\d+(\s*-\s*\d+)*$/.test(texto)) return undefined;
  const fases = fasesDe(p), n = texto.split('-').map(Number);
  if (n[0] < 1) return undefined;
  const fila = Math.floor((n[0] - 1) / 2), way = Math.floor(fila / fases.length) * 2 + (n[0] % 2 ? 1 : 2);
  const phase = n.length === 1 ? fases[fila % fases.length] : 'RYB';
  return posiciones(p, phase, way).join('-') === n.join('-') ? { phase, way } : undefined;
}

export type ConductorCircuito = { rol: 'fase' | 'neutro' | 'tierra'; color: string };

/** Los conductores de un circuito con su color, para dibujarlos sobre su cable. Vacío si la red no tiene colores o el
 * circuito no tiene fase asignada. Con 4 conductores, o 3 en la red trifilar, hay neutro; el bipolar de 240 V no lo lleva. */
export function conductoresCircuito(p: Proyecto, f: Circuito): ConductorCircuito[] {
  const red = coloresRed(p), fases = fasesCircuito(p, f);
  if (!red || !fases.length) return [];
  const neutro = fases.length === 1 || f.cores > fases.length;
  return [
    ...fases.map((x): ConductorCircuito => ({ rol: 'fase', color: red.fases[x]! })),
    ...(neutro ? [{ rol: 'neutro' as const, color: red.neutro }] : []),
    { rol: 'tierra', color: red.tierra }
  ];
}
