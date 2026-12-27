import type { Articulo } from './buscador';
import { llano } from './raiz';

/** Las definiciones del RETIE (1.2.1 y 1.2.2) vienen como «Acometida: derivación de…». «¿Qué es una acometida?» se contesta con ese renglón, sin que el modelo la explique a su manera. */
export interface Definicion { termino: string; texto: string; articulo: Articulo; pagina: number }

const clave = (t: string) => llano(t).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9/ ]+/g, ' ').split(/\s+/).filter((p) => p && !/^(?:un|una|unos|unas|el|la|los|las|de|del|en|a|al|para|por|y|o|electric[oa]s?)$/.test(p)).map((p) => p.replace(/(?<=[a-z]{3})(?:es|s)$/, '')).join(' ');

/** «Sistema de puesta a tierra – SPT», «Cable apantallado o cable blindado», «Capacidad o potencia instalada»: también se busca por la sigla o por el otro nombre. */
function nombresDe(t: string): string[] {
  const [largo, sigla] = t.split(/ – (?=[A-ZÁÉÍÓÚ]{2,}$)/), partes = largo.split(' o '), [uno, otro] = partes.map((x) => x.split(' '));
  return [largo, ...(sigla ? [sigla] : []), ...(partes.length !== 2 ? [] : uno.length === 1 && otro.length > 1 ? [partes[1], [uno[0], ...otro.slice(1)].join(' ')] : partes)];
}
/** Como se dice en obra. */
const OTRO_NOMBRE: [RegExp, string][] = [[/\b(?:breakers?|taco)\b/, 'interruptor automatico'], [/\bpolo a tierra\b/, 'puesta a tierra'], [/\bvoltaje\b/, 'tension'], [/\bcorto\b/, 'cortocircuito'], [/\b(?:tomas?|enchufe)\b(?! de)/, 'tomacorriente'], [/\bplanta electrica\b/, 'grupo electrogeno'], [/\bgfci\b/, 'interruptor de falla a tierra']];

export function definiciones(articulos: readonly Articulo[]): Map<string, Definicion> {
  const m = new Map<string, Definicion>();
  for (const a of articulos) {
    if (!/^1\.2\.\d+$/.test(a.numeral)) continue;
    for (const p of a.texto) for (const l of p.texto.split('\n')) {
      const d = /^([A-ZÁÉÍÓÚÑ][^:.;]{1,90}):\s+(\S.*)$/.exec(l);
      if (!d || d[2].length < 15) continue;
      const nueva = { termino: d[1].trim(), texto: d[2].trim(), articulo: a, pagina: p.pagina };
      for (const n of nombresDe(d[1])) { const k = clave(n); if (k && !m.has(k)) m.set(k, nueva); }
    }
  }
  return m;
}

const PIDE = /^(?:(?:oye|y|hola|bueno|entonces) )*(?:(?:segun el retie |en el retie |para el retie )?(?:que (?:es|son|significa|quiere decir|se entiende por|viene siendo)|define|definicion de|a que se (?:le )?(?:llama|refiere(?: con)?)|como define el retie|como se define|cual es la definicion de))\b(.*)$/;

const loQuePide = (pregunta: string) => PIDE.exec(llano(pregunta).replace(/[¿?¡!.,;:«»"]+/g, ' ').replace(/\s+/g, ' ').trim())?.[1];
export const pideDefinicion = (pregunta: string): boolean => loQuePide(pregunta) !== undefined;
/** Lo que define el RETIE de lo que se pregunta, o nada si no lo define o si la pregunta pide más que la definición. */
export function definir(pregunta: string, de: ReadonlyMap<string, Definicion>): Definicion | undefined {
  const que = loQuePide(pregunta);
  if (!que) return undefined;
  const k = clave(OTRO_NOMBRE.reduce((t, [re, n]) => t.replace(re, n), que).replace(/\b(?:segun|en|para|de acuerdo (?:con|a)) (?:el |la )?(?:retie|reglamento|norma)\b/g, ' ').replace(/^ (?:lo de|eso de) /, ' '));
  return k ? de.get(k) : undefined;
}

/** Las primeras frases, que son la definición; lo demás se lee en la tarjeta. */
export const definicionCorta = (d: Definicion, largo = 420): string => {
  const f = d.texto.split(/(?<=[.;])\s+(?=[A-ZÁÉÍÓÚÑ])/);
  let t = f[0];
  for (const x of f.slice(1)) if (t.length + x.length < largo) t += ` ${x}`; else break;
  return t.replace(/[.;\s]+$/, '');
};
