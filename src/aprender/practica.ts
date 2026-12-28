import type { Project } from '../types';
import type { MainView } from '../views';

/** Una práctica: tareas que se hacen en la app de verdad, una por una. La app mira el proyecto y pasa sola a la siguiente cuando la tarea quedó hecha.
 * La usan la guía de uso y las lecciones del curso. */

/** Cómo está todo ahora. Es lo único que mira una tarea. */
export interface Momento { project: Project; vista: MainView; guardado: boolean; /** El proyecto que había al empezar la práctica. */ antes: Project }
export interface Tarea {
  id: string;
  haz: string;
  /** Lo que se dice cuando queda hecha: qué pasó y por qué. */
  bien: string;
  /** En qué pantalla se hace. */
  en: MainView;
  /** El texto de lo que hay que tocar, para señalarlo. Se señala el último de la lista que esté a la vista. */
  toca?: readonly string[];
  hecha: (m: Momento) => boolean;
}
export interface Practica {
  id: string; titulo: string;
  /** El proyecto con que empieza. Ausente: se crea en la primera tarea. */
  proyecto?: () => Project;
  abre: MainView;
  tareas: readonly Tarea[];
  /** Lo que se dice al terminar. */
  fin: string;
}

/** Cuántas tareas van hechas, contando desde las que ya iban. Una tarea hecha no se devuelve, aunque después se cambie el proyecto. */
export function avanzar(p: Practica, hechas: number, m: Momento): number {
  let i = hechas;
  while (i < p.tareas.length && p.tareas[i].hecha(m)) i++;
  return i;
}
