import { z } from 'zod';
import { cita, type Articulo, type Buscador, type Hallazgo } from '../consulta/buscador';
import { raiz, sinTildes } from '../consulta/raiz';
import { herramientaIA, type HerramientaIA } from './herramienta';

/** Las herramientas de la norma: buscar en el RETIE y leer un artículo. El texto es el de la app, con su numeral y su página. */

/** Cuánto lee el modelo de cada artículo que se encontró. Los párrafos del RETIE son largos y la cifra suele estar al final: el primero va casi entero. */
const LARGOS = [2400, 1000, 500, 500], LARGO_ARTICULO = 2600;
const corto = (t: string, largo: number) => (t.length <= largo ? t : `${t.slice(0, largo).replace(/\s+\S*$/, '')} […]`);

/** Las tablas de distancias llegan del RETIE en un solo renglón, «66/57,5 2,5 44/34,5/33 2,3», y el modelo corre las parejas: leyó 1,10 m (33 kV) para 13,2 kV. Aquí cada tensión vuelve
 * a quedar con su distancia. Se reconocen porque traen grupos de tensiones con barra. */
const TENSION = '(?:hasta \\d+|<\\s?\\d+|\\d+(?:[.,]\\d+)?-\\d+(?:[.,]\\d+)?|\\d+(?:,\\d+)?(?:/\\d+(?:,\\d+)?)+|\\d{2,3})', METROS = '\\d{1,2}(?:,\\d{1,2})?(?![\\d,/])';
const PAREJAS = new RegExp(`(?<![\\d,/])${TENSION} ${METROS}(?:\\s+${TENSION} ${METROS})*`, 'g'), PAREJA = new RegExp(`(${TENSION}) (${METROS})`, 'g');
export const separarTabla = (t: string): string => t.replace(PAREJAS, (filas, en: number) => (/\d\/\d+(?:,\d+)? \d/.test(filas) && !/^\s+\d/.test(t.slice(en + filas.length)) ? `${[...filas.matchAll(PAREJA)].map((f) => `${f[1]} kV → ${f[2]} m`).join('; ')}.` : filas));

/** Los primeros van con los párrafos del artículo que tocan la pregunta: el que mejor se parece no siempre es el que la contesta. */
const paraModelo = (h: Hallazgo, i: number, pregunta: string, b: Buscador) => `[${cita(h.articulo)}] ${h.articulo.titulo}, página ${h.pagina}${h.seguro ? '' : ' (parecido, puede que no hable de esto)'}:\n${separarTabla(conPasaje(h, pregunta, b, LARGOS[Math.min(i, LARGOS.length - 1)]))}`;

/** Un artículo largo no cabe en lo que lee el modelo: se dejan los párrafos que tocan la pregunta, en su orden. */
export function recortarArticulo(a: Articulo, pregunta: string, b: Pick<Buscador, 'marcar'>, largo = LARGO_ARTICULO): string {
  const parrafos = a.texto.flatMap((t) => t.texto.split('\n').map((texto) => ({ texto, pagina: t.pagina })));
  if (parrafos.reduce((s, p) => s + p.texto.length + 1, 0) <= largo) return parrafos.map((p) => p.texto).join('\n');
  const puntos = parrafos.map((p, i) => ({ i, n: p.texto.length, v: new Set(b.marcar(pregunta, p.texto).filter((x) => x.marca).map((x) => x.texto.toLowerCase())).size }));
  const quedan = new Set<number>([0]);
  let usado = parrafos[0].texto.length;
  for (const { i, n } of puntos.filter((x) => x.v).sort((x, y) => y.v - x.v || x.i - y.i)) if (usado + n <= largo && !quedan.has(i)) { quedan.add(i); usado += n; }
  return `${parrafos.filter((_, i) => quedan.has(i)).map((p) => p.texto).join('\n')}\n(Es un resumen: el artículo completo está en la app.)`;
}

function conPasaje(h: Hallazgo, pregunta: string, b: Buscador, largo: number): string {
  const pasaje = corto(h.pasaje, Math.round(largo * 0.7)), queda = largo - pasaje.length;
  if (queda < 300) return pasaje;
  return [pasaje, ...recortarArticulo(h.articulo, pregunta, b, queda).split('\n').filter((l) => !h.pasaje.includes(l.trim()))].join('\n');
}

/** Lo que se encuentra con las palabras de la persona y con las del modelo, sin repetir y empezando por las primeras. */
function buscarDoble(b: Buscador, pregunta: string | undefined, consulta: string): Hallazgo[] {
  const a = pregunta ? b.buscar(pregunta, 4) : [], c = consulta === pregunta ? [] : b.buscar(consulta, 3), junto: Hallazgo[] = [];
  for (let i = 0; i < 4; i++) for (const h of [a[i], c[i]]) if (h && !junto.some((x) => x.articulo.numeral === h.articulo.numeral && x.articulo.libro === h.articulo.libro)) junto.push(h);
  // El libro 2 es para quien fabrica y certifica productos: quien instala pregunta por el 3 y el 4.
  const producto = (h: Hallazgo) => h.articulo.libro === 2;
  // Las definiciones nombran casi todo y no exigen nada: van de últimas, salvo que se pregunte qué es algo.
  const define = /\b(?:que (?:es|son|significa|quiere decir)|defin\w+)\b/.test(sinTildes(`${pregunta ?? ''} ${consulta}`).toLowerCase()), ultimo = (h: Hallazgo) => !define && /^definiciones/i.test(h.articulo.titulo) || producto(h);
  const seguros = junto.filter((h) => h.seguro), orden = seguros.length ? seguros : junto;
  return [...orden.filter((h) => !ultimo(h)), ...orden.filter(ultimo)].slice(0, 4);
}

const raices = (t: string) => new Set((sinTildes(t).toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).map(raiz));

/** El artículo del que salió una respuesta que se escribió sin su cita: el que comparte la mitad de sus palabras en el párrafo que se encontró o, si no, seis de cada diez en
 * todo el artículo, porque el modelo también lee otros párrafos. undefined si no es claro. */
export function citaQueFalta(texto: string, hallazgos: readonly Hallazgo[]): string | undefined {
  const r = [...raices(texto)];
  const mejor = (de: (h: Hallazgo) => string, minimo: number) => {
    const m = hallazgos.map((h) => { const a = raices(`${h.articulo.titulo} ${de(h)}`); return { h, n: r.filter((x) => a.has(x)).length / Math.max(1, r.length) }; }).sort((x, y) => y.n - x.n)[0];
    return m && m.n >= minimo ? m.h : undefined;
  };
  const h = mejor((x) => `${x.pasaje} ${x.ademas?.pasaje ?? ''}`, 0.5) ?? mejor((x) => x.articulo.texto.map((t) => t.texto).join(' '), 0.6);
  return h && `RETIE ${h.articulo.numeral}`;
}

export const NORMA: HerramientaIA[] = [
  herramientaIA({
    nombre: 'buscar_retie',
    descripcion: 'Busca en el RETIE 2026 (reglamento técnico de instalaciones eléctricas) qué exige, permite o prohíbe la norma: alturas, distancias, colores, protecciones, materiales, certificación. Devuelve los párrafos con su numeral.',
    entradas: { consulta: z.string().min(3).describe('Lo que se busca, con las palabras de la pregunta') },
    async usar({ consulta }, s) {
      const b = await s.buscador(), hallazgos = buscarDoble(b, s.pregunta, consulta);
      if (!hallazgos.length) return { paraModelo: 'El RETIE no dice nada de eso. Dilo así, sin suponer la respuesta.', muestra: { tipo: 'norma', hallazgos: [] } };
      return { paraModelo: hallazgos.map((h, i) => paraModelo(h, i, s.pregunta ?? consulta, b)).join('\n\n'), muestra: { tipo: 'norma', hallazgos } };
    }
  }),
  herramientaIA({
    nombre: 'leer_retie',
    descripcion: 'Lee un artículo del RETIE cuando ya se conoce su numeral, por ejemplo 3.17.15.',
    entradas: { numeral: z.string().describe('Numeral, como 3.17.15'), tema: z.string().optional().describe('Qué se quiere saber de él') },
    async usar({ numeral, tema }, s) {
      const b = await s.buscador(), n = /\d+(?:\.\d+)+/.exec(numeral)?.[0] ?? numeral, a = b.articulo(n);
      if (!a) return { error: true, paraModelo: `El numeral ${n} no existe en el RETIE. Usa buscar_retie.` };
      return { paraModelo: `[${cita(a)}] ${a.titulo}, página ${a.pagina}:\n${recortarArticulo(a, tema ?? a.titulo, b)}`, muestra: { tipo: 'articulo', articulo: a } };
    }
  })
];
