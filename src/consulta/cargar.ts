import type { Ref } from '../calc/resultado';
import type { Articulo, Buscador } from './buscador';

let cargado: Promise<Buscador> | undefined;

/** El buscador con el texto del RETIE y lo que aprendió de él. */
export async function armarBuscador(): Promise<Buscador> {
  const [{ crearBuscador, PESOS }, articulos, aprendido] = await Promise.all([import('./buscador'), import('../data/retie').then((m) => m.cargarRetie()), import('../data/retie/aprendido').then((m) => m.cargarAprendido())]);
  return crearBuscador(articulos, PESOS, aprendido);
}

/** El buscador del RETIE, armado una sola vez y solo cuando alguien lo necesita. Si falla, la próxima vez vuelve a intentar. */
export function cargarBuscador(): Promise<Buscador> {
  cargado ??= armarBuscador().catch((e) => { cargado = undefined; throw e; });
  return cargado;
}

/** true si la app trae el texto de esa norma y puede abrir el artículo. */
export const tieneTexto = (r: Ref) => /^RETIE L\d/.test(r.norma);

/** El artículo que cita una referencia de un cálculo: «Título 26, literal f», «Artículo 3.8.1, literal a», «Tabla 3.5.a». */
export function articuloDeReferencia({ norma, numeral }: Ref, b: Pick<Buscador, 'articulo'>): Articulo | undefined {
  const libro = Number(/L(\d)/.exec(norma)?.[1]) || undefined;
  const titulo = /T[ií]tulo (\d+)/.exec(numeral)?.[1];
  const partes = (titulo ? `${libro}.${titulo}` : /\d+(?:\.\d+)+/.exec(numeral)?.[0] ?? '').split('.');
  // Un numeral sin entrada propia está en el texto del que lo contiene.
  for (let n = partes.length; n > 1; n--) { const a = b.articulo(partes.slice(0, n).join('.'), libro); if (a) return a; }
  return undefined;
}
