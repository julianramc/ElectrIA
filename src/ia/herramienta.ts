import { z } from 'zod';
import type { Articulo, Buscador, Hallazgo } from '../consulta/buscador';
import type { RespuestaTabla } from '../consulta/leerTablas';
import { llano } from '../consulta/raiz';
import type { Calculo } from '../consulta/herramientas';
import type { Project } from '../types';
import type { MainView } from '../views';
import type { EsquemaHerramienta } from './motor';
import { dichoPara, enSuUnidad, fueDicho, leerNumero, medidasDe, type Medida } from './numeros';

/** Lo que un agente puede usar. Una herramienta devuelve dos cosas: un texto corto para el modelo y lo que se le muestra a la persona, que sale de la app y no del modelo. */

export type Muestra =
  | { tipo: 'calculo'; herramienta: string; /** Los que dijo la persona. */ datos: Record<string, unknown>; /** Lo que nadie dijo y la herramienta supuso. */ supuestos: string[]; calculo: Calculo }
  | { tipo: 'norma'; hallazgos: Hallazgo[] }
  | { tipo: 'articulo'; articulo: Articulo }
  | { tipo: 'tabla'; respuestas: RespuestaTabla[] }
  | { tipo: 'datos'; titulo: string; filas: { etiqueta: string; valor: string }[]; nota?: string }
  | { tipo: 'cambio'; resumen: string }
  | { tipo: 'abrir'; vista: MainView | 'settings'; nombre: string; paraQue: string; guia?: string; /** Las otras pantallas que se parecían: si la respuesta nombra una de ellas, el botón es de esa. */ otras?: { vista: MainView | 'settings'; nombre: string; paraQue: string }[] };

export interface Hecho {
  paraModelo: string;
  muestra?: Muestra;
  /** La respuesta ya escrita, cuando no hace falta que el modelo la cuente. */
  lista?: string;
  /** No sirvió: el modelo puede corregir y volver a intentar. */
  error?: boolean;
  /** Los datos que faltan para poder hacerlo, como se le piden a la persona. */
  faltan?: string[];
}

/** Lo que dura una conversación: el proyecto abierto y, aparte, el borrador con los cambios que la persona todavía no aplica. */
export interface Sesion {
  /** Lo último que se preguntó, tal cual: buscar con las palabras de la persona encuentra más que con las del modelo. */
  pregunta?: string;
  proyecto?: Project;
  borrador?: Project;
  cambios: string[];
  /** Todo lo que ha escrito la persona en esta conversación y lo que dice el proyecto abierto: una ciudad que no esté aquí se la inventó el modelo. */
  dicho?: string;
  /** Lo que ya se leyó de la norma para esta pregunta: buscar otra vez es para encontrar algo distinto. */
  leido?: { articulos: Set<string>; parrafos: Set<string> };
  buscador(): Promise<Buscador>;
}
export const actual = (s: Sesion): Project | undefined => s.borrador ?? s.proyecto;

export interface HerramientaIA {
  nombre: string;
  descripcion: string;
  entradas: z.ZodRawShape;
  /** Datos que se aceptan aunque la persona no los haya dicho con números: los escogió de una lista o los puede inferir. */
  libres?: readonly string[];
  /** Cambia el proyecto: solo toca el borrador. */
  cambia?: boolean;
  usar(e: Record<string, unknown>, s: Sesion, supuestos: string[]): Hecho | Promise<Hecho>;
}

/** Une el esquema con la función, para que los datos lleguen con su tipo. */
export const herramientaIA = <E extends z.ZodRawShape>(h: Omit<HerramientaIA, 'entradas' | 'usar'> & { entradas: E; usar(e: z.infer<z.ZodObject<E>>, s: Sesion, supuestos: string[]): Hecho | Promise<Hecho> }): HerramientaIA => h as unknown as HerramientaIA;

interface Propiedad { type?: string; enum?: unknown[]; anyOf?: { const?: unknown; type?: string }[]; description?: string; default?: unknown; items?: unknown }
interface Objeto { properties?: Record<string, Propiedad>; required?: string[] }
const objetoDe = (h: HerramientaIA) => z.toJSONSchema(z.object(h.entradas), { io: 'input' }) as Objeto;

/** Una lista de más de doce valores (los calibres) no se le manda entera al modelo: gasta fichas y él ya sabe escribir «12». */
const MAXIMO_LISTA = 12;

/** Lo que ya dice el nombre del dato y su unidad no se le repite al modelo; lo que se repite en muchas herramientas va en pocas palabras. */
const OBVIAS = /^(?:Material del conductor|Factor de potencia|Qué parte de la instalación es|Tensión, V: a neutro.*|pvc40 = .*|(?:Potencia(?: activa)?|Corriente|Tensión|Resistencia|Temperatura del ambiente), \S+)$/;
const CORTAS: Record<string, string> = { '1 = monofásico o entre dos fases, 3 = trifásico': '3 si es trifásico; si no, 1', 'Calibre: AWG de 18 a 1 y de 1/0 a 4/0, o kcmil desde 250': 'AWG o kcmil, como 12, 1/0 o 250' };
const cortar = (d: string | undefined) => (!d || OBVIAS.test(d) ? undefined : CORTAS[d] ?? d);

/** El esquema que ve el modelo, corto: en un celular cada palabra de aquí se lee antes de responder. */
export function esquemaDe(h: HerramientaIA): EsquemaHerramienta {
  const { properties = {}, required = [] } = objetoDe(h);
  const corto = Object.fromEntries(Object.entries(properties).map(([k, p]) => {
    const lista = p.enum ?? p.anyOf?.map((x) => x.const).filter((x) => x !== undefined), larga = (lista?.length ?? 0) > MAXIMO_LISTA;
    const tipo = p.type ?? (lista?.length ? typeof lista[0] : 'string');
    return [k, { type: tipo === 'integer' ? 'integer' : tipo, ...(lista?.length && !larga ? { enum: lista } : {}), ...(p.items ? { items: p.items } : {}), ...(cortar(p.description) ? { description: cortar(p.description) } : {}) }];
  }));
  return { type: 'function', function: { name: h.nombre, description: h.descripcion, parameters: { type: 'object', properties: corto, required } } };
}

const plano = (t: unknown) => llano(String(t)).trim();

/** Arregla lo que un modelo pequeño escribe parecido: «12 AWG», «220V», «5,5», «Cobre», «trifásico», «sí». Lo que no se entiende queda como vino y lo rechaza el esquema. */
export function arreglar(h: HerramientaIA, crudos: Record<string, unknown>): Record<string, unknown> {
  const { properties = {} } = objetoDe(h);
  return Object.fromEntries(Object.entries(crudos).filter(([k, v]) => k in properties && v !== null && v !== undefined && v !== '').map(([k, v]) => {
    const p = properties[k], lista = p.enum ?? p.anyOf?.map((x) => x.const).filter((x) => x !== undefined);
    if (lista?.length) {
      if (typeof lista[0] === 'number') {
        const n = typeof v === 'number' ? v : /tri|tres/.test(plano(v)) ? 3 : /mono|bi|una|dos/.test(plano(v)) ? 1 : leerNumero(/\d+(?:[.,]\d+)?/.exec(String(v))?.[0] ?? '');
        return [k, n];
      }
      const t = plano(v).replace(/\s*(?:awg|kcmil|mcm)$/, '').replace(/^(?:#|n[°o]\.?|calibre)\s*/, '');
      return [k, lista.find((x) => plano(x) === t) ?? lista.find((x) => plano(x).startsWith(t) || t.startsWith(plano(x))) ?? v];
    }
    if (p.type === 'number' || p.type === 'integer') return [k, typeof v === 'string' && /\d/.test(v) ? leerNumero(/\d+(?:[.,]\d+)*/.exec(v)![0]) : v];
    if (p.type === 'boolean') return [k, typeof v === 'boolean' ? v : /^(?:si|true|1|verdadero)$/.test(plano(v)) ? true : /^(?:no|false|0|falso)$/.test(plano(v)) ? false : v];
    if (p.type === 'string') return [k, String(v)];
    return [k, v];
  }));
}

/** Corre una herramienta con lo que escribió el modelo. Un dato obligatorio que nadie dijo no se acepta: se devuelve para que lo pregunte. Uno opcional
 * que nadie dijo se cambia por el valor de la herramienta. `dichos` son las cifras que escribió la persona o que ya dieron otras herramientas; `medidas`, las suyas con unidad. */
export async function correrHerramienta(h: HerramientaIA, argumentos: string, s: Sesion, dichos: readonly number[], medidas: readonly Medida[] = []): Promise<{ hecho: Hecho; datos: Record<string, unknown> }> {
  let crudos: unknown;
  const { properties = {}, required = [] } = objetoDe(h), nombre = (k: string) => (properties[k]?.description ?? k.replace(/_/g, ' ')).replace(/[.:,(].*$/, '').trim(), sinDecir = required.filter((k) => !dichoPara(k, medidas, {}).length);
  try { crudos = JSON.parse(argumentos || '{}'); } catch { crudos = undefined; }
  if (!crudos || typeof crudos !== 'object' || Array.isArray(crudos)) return { hecho: { error: true, paraModelo: `Error: los datos no son un objeto JSON. Repite con ${required.length ? `todos estos: ${required.map((k) => `"${k}"`).join(', ')}` : '{}'}.`, ...(sinDecir.length ? { faltan: sinDecir.map(nombre).map((n) => n.replace(/^\p{Lu}(?=\p{Ll})/u, (l) => l.toLowerCase())) } : {}) }, datos: {} };
  const datos = arreglar(h, crudos as Record<string, unknown>);
  const inventados: string[] = [], supuestos: string[] = [];
  if (typeof datos.ciudad === 'string' && s.dicho !== undefined && !plano(s.dicho).includes(plano(datos.ciudad).split(' ')[0])) { inventados.push('ciudad'); delete datos.ciudad; }
  for (const [k, v] of Object.entries(datos)) {
    if (typeof v !== 'number' || h.libres?.includes(k)) continue;
    const bien = enSuUnidad(v, k, medidas, dichos);
    if (bien !== undefined && bien !== v) { datos[k] = bien; continue; }
    if (v !== 0 && bien !== undefined && fueDicho(v, dichos, k)) continue;
    // Un cero donde tiene que haber una medida es la manera del modelo de decir «no sé», y uno solo es lo normal en una cantidad.
    if (v === properties[k].default || (v === 1 && properties[k].type === 'integer')) continue;
    if (required.includes(k)) inventados.push(k);
    delete datos[k];
  }
  const etiqueta = (k: string) => `${k} (${nombre(k)})`;
  const faltantes = (ks: string[]) => [...new Set([...ks, ...required.filter((k) => !(k in datos))])].map((k) => nombre(k).replace(/^\p{Lu}(?=\p{Ll})/u, (l) => l.toLowerCase()));
  const olvidados = required.filter((k) => !(k in datos)).map((k) => ({ k, dijo: dichoPara(k, medidas, datos) }));
  if (olvidados.length && olvidados.every((x) => x.dijo.length)) return { hecho: { error: true, paraModelo: `No se hizo: falta ${olvidados.map(({ k, dijo }) => `${etiqueta(k)}, y la persona dijo ${dijo.join(' y ').replace(/\./g, ',')}`).join('; ')}. Pon el que corresponde y repite.` }, datos };
  if (inventados.length) return { hecho: { error: true, faltan: faltantes(inventados), paraModelo: `No se hizo: nadie ha dicho ${inventados.map(etiqueta).join(' ni ')}. No lo inventes ni lo calcules tú: pregúntaselo a la persona en una frase.` }, datos };
  const r = z.object(h.entradas).safeParse(datos);
  if (!r.success) {
    const faltan = r.error.issues.filter((i) => i.path.length && !(String(i.path[0]) in datos)).map((i) => String(i.path[0]));
    const malos = r.error.issues.filter((i) => i.path.length && String(i.path[0]) in datos).map((i) => String(i.path[0]));
    return { hecho: { error: true, ...(faltan.length ? { faltan: faltantes(faltan) } : {}), paraModelo: [faltan.length && `Falta ${[...new Set(faltan)].map(etiqueta).join(' y ')}. Pregúntaselo a la persona, no lo inventes.`, malos.length && `No sirve lo que pusiste en ${[...new Set(malos)].map(etiqueta).join(' y ')}.`].filter(Boolean).join(' ') || 'Los datos no sirven.' }, datos };
  }
  // A 440 o 480 V, o con más de 20 kW, no se alimenta nada con una sola fase.
  const { fases, tension_V, potencia_kW } = r.data as Record<string, number | undefined>;
  if (fases === 1 && !('fases' in datos) && tension_V !== undefined && (tension_V >= 380 || tension_V > 200 && (potencia_kW ?? 0) > 20)) (r.data as Record<string, unknown>).fases = 3;
  for (const k of Object.keys(properties)) if (!(k in datos) && r.data[k] !== undefined) supuestos.push(k);
  // «3 varillas de 2,4 m separadas 3 m»: si iba a suponer la separación y sobra una medida que dijo la persona, es esa. Con dos dudas no se adivina.
  const suyas = medidasDe(s.pregunta ?? ''), sobran = supuestos.map((k) => ({ k, dijo: dichoPara(k, suyas, datos) })).filter((x) => x.dijo.length);
  if (sobran.length === 1 && sobran[0].dijo.length === 1) return correrHerramienta(h, JSON.stringify({ ...datos, [sobran[0].k]: sobran[0].dijo[0] }), s, [...dichos, sobran[0].dijo[0]], medidas);
  try { return { hecho: await h.usar(r.data, s, supuestos), datos: r.data }; } catch (e) { return { hecho: { error: true, paraModelo: `No se pudo: ${e instanceof Error ? e.message : String(e)}` }, datos }; }
}
