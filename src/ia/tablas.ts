import type { Hallazgo } from '../consulta/buscador';
import { definicionCorta, definiciones, definir, pideDefinicion, type Definicion } from '../consulta/definir';
import { consultarTablas, cuantoDice, seguirTabla, tablaDelArticulo, type RespuestaTabla } from '../consulta/leerTablas';
import { explicarConcepto } from './conceptos';
import type { Hecho, Sesion } from './herramienta';

/** Lo que la app contesta sin el modelo: un valor de una tabla del RETIE o una definición suya. Sale al instante y no se puede equivocar al copiar una cifra, que era el error de los
 * modelos pequeños. Si la pregunta no es clara, no contesta y sigue el camino de siempre. */
export interface Directa { texto: string; herramienta: 'tabla_retie' | 'definicion_retie' | 'concepto'; datos: Record<string, unknown>; hecho: Hecho }

const deConcepto = (pregunta: string): Directa | undefined => { const texto = explicarConcepto(pregunta); return texto === undefined ? undefined : { texto, herramienta: 'concepto', datos: {}, hecho: { paraModelo: texto } }; };

const deTablas = (r: RespuestaTabla[]): Directa => {
  const texto = r.map((x) => x.texto).join('\n');
  return { texto, herramienta: 'tabla_retie', datos: { tablas: r.map((x) => x.tabla.id).join(', ') }, hecho: { paraModelo: texto, muestra: { tipo: 'tabla', respuestas: r } } };
};

let glosario: { de: unknown; mapa: Map<string, Definicion> } | undefined;

export async function contestarSinModelo(pregunta: string, s: Sesion, antes?: readonly RespuestaTabla[]): Promise<Directa | undefined> {
  if (antes?.length) {
    const r = antes.map((x) => seguirTabla(x, pregunta)).filter((x) => x !== undefined);
    if (r.length === antes.length) return deTablas(r);
  }
  const tablas = consultarTablas(pregunta);
  if (tablas.length && tablas.every((x) => cuantoDice(x) === 'todo')) return deTablas(tablas);
  const b = await s.buscador();
  if (!pideDefinicion(pregunta)) {
    // Sin todos los datos, las reglas solas no bastan: el buscador tiene que traer el mismo artículo.
    const numerales = b.buscar(pregunta, 3).map((h) => h.articulo.numeral), cerca = tablas.length ? numerales.indexOf(tablas[0].tabla.numeral) : -1;
    if (tablas.length) return cerca === 0 || cerca > 0 && tablas.every((x) => cuantoDice(x) === 'parte') ? deTablas(tablas) : undefined;
    const otra = tablaDelArticulo(pregunta, numerales);
    return otra.length ? deTablas(otra) : deConcepto(pregunta);
  }
  if (glosario?.de !== b) glosario = { de: b, mapa: definiciones(b.articulos) };
  const d = definir(pregunta, glosario.mapa);
  if (!d) return deConcepto(pregunta);
  const h: Hallazgo = { articulo: d.articulo, pagina: d.pagina, pasaje: `${d.termino}: ${d.texto}`, puntaje: 1, cobertura: 1, orden: [], seguro: true }, texto = `${d.termino}: ${definicionCorta(d)} (RETIE ${d.articulo.numeral}).`;
  return { texto, herramienta: 'definicion_retie', datos: { termino: d.termino }, hecho: { paraModelo: texto, muestra: { tipo: 'norma', hallazgos: [h] } } };
}
