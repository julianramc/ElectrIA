import { setPerfil, enColombia } from '../../calc/perfilActivo';
import type { Ref } from '../../calc/resultado';
import type { Practica } from '../practica';

/** El curso: lecciones cortas que explican algo de una instalación y lo practican en la app. Los números salen del motor de cálculo al abrir la lección. */

export type FiguraId = 'camino' | 'tensiones' | 'cadena' | 'caida' | 'tierra' | 'corto' | 'toma' | 'conmutable' | 'trifasica' | 'subestacion' | 'solar';
export interface Cuenta { que: string; como?: string; da: string }
export type Bloque =
  | { es: 'texto'; t: string }
  | { es: 'lista'; filas: readonly (readonly [string, string])[] }
  | { es: 'figura'; id: FiguraId; pie: string; /** Los textos con números que van en el dibujo. */ valores?: readonly string[] }
  | { es: 'cuenta'; titulo: string; filas: readonly Cuenta[]; entonces: string }
  /** El error que más se ve en obra. */
  | { es: 'ojo'; t: string }
  | { es: 'normas'; refs: readonly Ref[] };
export interface Pregunta { p: string; opciones: readonly string[]; buena: number; porque: string }
/** Se resuelve en la misma lección: poner en orden, o decir dónde va cada cosa. */
export type Ejercicio =
  | { es: 'orden'; titulo: string; /** En el orden correcto. */ pasos: readonly string[]; bien: string }
  | { es: 'parejas'; titulo: string; pares: readonly (readonly [string, string])[]; bien: string };
export interface Contenido { bloques: readonly Bloque[]; practica?: Practica; ejercicios?: readonly Ejercicio[]; preguntas: readonly [Pregunta, Pregunta]; /** Las guías de Instalar que siguen con el tema. */ guias?: readonly string[] }
export interface Leccion { id: string; modulo: ModuloId; titulo: string; /** Lo que se sabe hacer al terminar. */ aprendes: string; arma: () => Contenido }
export type ModuloId = 'empezar' | 'casa' | 'obra' | 'grandes';

/** Calcula con las normas de Colombia aunque el proyecto abierto sea de otras. */
export function conNormasCo<X>(f: () => X): X {
  const antes = enColombia() ? 'co' : undefined;
  setPerfil('co');
  try { return f(); } finally { setPerfil(antes); }
}
const hechas = new Map<string, Contenido>();
/** Lo de una lección. Se calcula la primera vez que se abre. */
export function contenido(l: Leccion): Contenido {
  const c = hechas.get(l.id) ?? conNormasCo(l.arma);
  hechas.set(l.id, c);
  return c;
}

export const RETIE = (numeral: string): Ref => ({ norma: 'RETIE L3', numeral, edicion: 'Resolución 40284 del 23 de junio de 2026' });
export const NTC = (numeral: string): Ref => ({ norma: 'NTC 2050', numeral, edicion: 'Segunda actualización, 2020' });
