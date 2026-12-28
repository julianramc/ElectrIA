import { newProjectId } from '../../model/projectMigrate';
import type { Project } from '../../types';
import type { Practica } from '../practica';
import type { Hecho } from '../progreso';
import { CASA, EMPEZAR } from './modulo1';
import { GRANDES, OBRA } from './modulo2';
import { conNormasCo, type Leccion, type ModuloId } from './tipos';

export * from './tipos';

export const MODULOS: readonly { id: ModuloId; nombre: string; paraQue: string }[] = [
  { id: 'empezar', nombre: 'Empezar', paraQue: 'Lo que hay que tener claro antes de diseñar.' },
  { id: 'casa', nombre: 'Diseñar una casa', paraQue: 'De los circuitos a la memoria.' },
  { id: 'obra', nombre: 'En la obra', paraQue: 'Conectar, medir y no equivocarse.' },
  { id: 'grandes', nombre: 'Proyectos más grandes', paraQue: 'Trifásica, media tensión y solar.' }
];
export const LECCIONES: readonly Leccion[] = [...EMPEZAR, ...CASA, ...OBRA, ...GRANDES];
export const leccion = (id: string | undefined): Leccion | undefined => LECCIONES.find((l) => l.id === id);
export const siguiente = (id: string): Leccion | undefined => LECCIONES[LECCIONES.findIndex((l) => l.id === id) + 1];

/** Una lección va hecha si se practicó, o si quien la leyó dijo que ya la sabe. */
export const vaHecha = (h: Hecho | undefined): boolean => !!h && (!!h.practica || h.marca === 'la-se');
export const porRepasar = (h: Hecho | undefined): boolean => h?.marca === 'dudosa' || h?.marca === 'no-la-se';
/** La primera sin hacer. undefined: ya están todas. */
export const queSigue = (progreso: Record<string, Hecho>): Leccion | undefined => LECCIONES.find((l) => !vaHecha(progreso[l.id]));

/** El proyecto de una práctica, nuevo cada vez que se empieza. */
export const proyectoDe = (p: Practica): Project => ({ ...conNormasCo(p.proyecto!), id: newProjectId() });
