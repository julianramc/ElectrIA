import { z } from 'zod';
import { cita, crearBuscador, type Articulo, type Buscador } from '../consulta/buscador';
import { HERRAMIENTAS, type Calculo } from '../consulta/herramientas';
import { cargarRetie } from '../data/retie';
import type { Tool } from './tools';

/** Los cálculos con normas de Colombia y la consulta del RETIE para el servidor MCP, la línea de comandos y la API local. Son las mismas
 * herramientas de la pantalla de consulta (src/consulta/herramientas.ts), así que dan lo mismo que la app. */

const redondo = (n: number) => n.toLocaleString('es-CO', { maximumSignificantDigits: 4 });

/** Corto, para no gastar lo que lee el modelo: el resultado, los otros números, lo que hay que mirar y de dónde sale. */
export function respuesta(c: Calculo) {
  const { principal: p, resultado: r } = c;
  return {
    resultado: `${p.etiqueta}: ${p.valor === null ? 'sin resultado' : [p.texto ?? redondo(p.valor), p.unidad].filter(Boolean).join(' ')}`,
    ...(c.estado ? { estado: c.estado } : {}),
    ...(c.datos.length ? { datos: Object.fromEntries(c.datos.map((d) => [d.etiqueta, d.valor])) } : {}),
    ...(r.advertencias.length ? { advertencias: r.advertencias } : {}),
    ...(r.referencias.length ? { normas: [...new Set(r.referencias.map((x) => `${x.norma}, ${x.numeral}`))] } : {})
  };
}

let listo: Promise<Buscador> | undefined;
const buscador = () => (listo ??= cargarRetie().then((a) => crearBuscador(a)));
const texto = (a: Articulo) => a.texto.map((t) => t.texto).join('\n');

const CONSULTA: Tool[] = [
  {
    name: 'buscar_retie',
    title: 'Buscar en el RETIE',
    description: 'Busca en el RETIE de Colombia (Resolución 40284 de 2026) con una pregunta en español y devuelve los numerales que mejor responden, con su página y su texto. Cita siempre el numeral. Si "seguro" es false, puede que la norma no hable de eso: dilo en vez de responder de memoria.',
    input: { pregunta: z.string().min(2).max(300).describe('La pregunta, como se haría en la obra, o un numeral como 3.12.3'), limite: z.number().int().min(1).max(10).default(3).describe('Cuántos numerales devolver') },
    run: async (a) => {
      const h = (await buscador()).buscar(String(a.pregunta), Number(a.limite));
      return h.length ? { hallazgos: h.map((x) => ({ cita: cita(x.articulo), titulo: x.articulo.titulo, pagina: x.pagina, seguro: x.seguro, texto: x.pasaje })) } : { hallazgos: [], aviso: 'No lo encontré en el RETIE.' };
    }
  },
  {
    name: 'leer_retie',
    title: 'Leer un numeral del RETIE',
    description: 'El texto completo de un numeral del RETIE de Colombia, por ejemplo 3.17.15. Las tablas vienen como texto corrido y las figuras no vienen.',
    input: { numeral: z.string().min(1).max(20).describe('Numeral, como 3.12.3, o Anexo 5'), desde: z.number().int().min(0).default(0).describe('Desde qué letra seguir, si el texto quedó cortado') },
    run: async (a) => {
      const art = (await buscador()).articulo(String(a.numeral).trim());
      if (!art) throw new Error(`El RETIE no tiene el numeral ${String(a.numeral).trim()}.`);
      const t = texto(art), desde = Number(a.desde), MAX = 6000;
      return { cita: cita(art), titulo: art.titulo, pagina: art.pagina, edicion: art.edicion, texto: t.slice(desde, desde + MAX), ...(t.length > desde + MAX ? { sigueEn: desde + MAX } : {}) };
    }
  }
];

export const CO_TOOLS: Tool[] = [
  ...CONSULTA,
  ...HERRAMIENTAS.map((h): Tool => ({ name: `co_${h.nombre}`, title: h.titulo, description: `${h.descripcion} Con las normas de Colombia (NTC 2050, RETIE, EPM).`, input: h.entradas, run: (a) => respuesta(h.correr(a)) }))
];
