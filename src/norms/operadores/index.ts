import type { Con, Operador, TemaOperador } from './contrato';
import { EPM } from './epm';

/** Los operadores de red que se pueden escoger en un proyecto. Los que solo tienen nombre están en la lista para que el proyecto diga la verdad de
 * dónde queda: sus temas salen como «sin datos», nunca con los de EPM. */

export type { Con, Operador, TablasOperador, TemaOperador } from './contrato';
export { EPM } from './epm';

export const OPERADORES_RED: readonly Operador[] = [
  EPM,
  { id: 'essa', nombre: 'ESSA', zona: 'Santander' },
  { id: 'cens', nombre: 'CENS', zona: 'Norte de Santander' },
  { id: 'enel', nombre: 'Enel Colombia', zona: 'Bogotá y Cundinamarca' },
  { id: 'celsia', nombre: 'Celsia', zona: 'Valle del Cauca y Tolima' },
  { id: 'aire', nombre: 'Air-e', zona: 'Atlántico, Magdalena y La Guajira' },
  { id: 'chec', nombre: 'CHEC', zona: 'Caldas y Risaralda' },
  { id: 'edeq', nombre: 'EDEQ', zona: 'Quindío' }
];

/** El operador de un proyecto. Uno viejo, o sin escoger, es de EPM. Uno que esta versión no conoce no se cambia por EPM: queda sin datos. */
export const operadorDe = (p: { operadorRed?: string }, lista: readonly Operador[] = OPERADORES_RED): Operador =>
  !p.operadorRed ? EPM : lista.find((o) => o.id === p.operadorRed) ?? { id: p.operadorRed, nombre: p.operadorRed, zona: '' };

export const tiene = <T extends TemaOperador>(o: Operador, ...temas: T[]): o is Con<T> => temas.every((t) => o[t] !== undefined);

const TEMAS: Record<TemaOperador, string> = { acometida: 'acometidas', demanda: 'demanda de varias viviendas', red: 'redes aéreas', estructuras: 'estructuras', retenidas: 'retenidas', transformador: 'transformadores' };
/** Lo que dice la app cuando a un operador le falta un tema. */
export const sinDatos = (o: Operador, tema: TemaOperador): string =>
  `Sin datos de este operador: la app todavía no tiene las normas de ${TEMAS[tema]} de ${o.nombre}. No se calcula con las de otro, porque pueden pedir algo distinto.`;
