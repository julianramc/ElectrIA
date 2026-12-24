import { z } from 'zod';
import { cita, type Articulo, type Buscador, type Hallazgo } from '../consulta/buscador';
import { tablasDe } from '../consulta/leerTablas';
import { raiz, sinTildes } from '../consulta/raiz';
import { herramientaIA, type HerramientaIA } from './herramienta';

/** Las herramientas de la norma: buscar en el RETIE y leer un artículo. El texto es el de la app, con su numeral y su página. */

/** Cuánto lee el modelo de cada artículo que se encontró. Los párrafos del RETIE son largos y la cifra suele estar al final: el primero va casi entero. */
const LARGOS = [2400, 1500, 900, 600], LARGO_ARTICULO = 2600;
const corto = (t: string, largo: number) => (t.length <= largo ? t : `${t.slice(0, largo).replace(/\s+\S*$/, '')} […]`);

/** Una tabla del RETIE llega en un solo renglón, «66/57,5 2,5 44/34,5/33 2,3», y el modelo corre las parejas: leyó 1,10 m (33 kV) para 13,2 kV. Las que están en el código
 * (src/data/retie/tablas.ts) se le dan con un renglón por fila y solo con las filas que se preguntan. */
const idDe = (p: string) => /^Tabla ([\d.]+?)\.? ?([a-z])?\.(?= |$)/.exec(p)?.slice(1).filter(Boolean).join('.');
function enLimpio(a: Articulo, pregunta: string): (p: string) => string {
  const datos = new Map(tablasDe(a.numeral, pregunta).map((x) => [x.id, x.texto])), bloques = datos.size ? parrafosDe(a).filter((p) => datos.has(idDe(p) ?? '')) : [];
  // Un pasaje puede ser un pedazo de la tabla, sin su título.
  return (p) => datos.get(idDe(p) ?? '') ?? datos.get(idDe(bloques.find((x) => /\d/.test(p) && x.includes(p.split('\n')[0].trim())) ?? '') ?? '') ?? separarTabla(p);
}

/** Un trozo de tabla que no se reconoció llega en un solo renglón, «66/57,5 2,5 44/34,5/33 2,3», y el modelo corre las parejas: leyó 1,10 m (33 kV) para 13,2 kV. Aquí cada tensión vuelve
 * a quedar con su distancia. Se reconocen porque traen grupos de tensiones con barra. */
const TENSION = '(?:hasta \\d+|<\\s?\\d+|\\d+(?:[.,]\\d+)?-\\d+(?:[.,]\\d+)?|\\d+(?:,\\d+)?(?:/\\d+(?:,\\d+)?)+|\\d{2,3})', METROS = '\\d{1,2}(?:,\\d{1,2})?(?![\\d,/])';
const PAREJAS = new RegExp(`(?<![\\d,/])${TENSION} ${METROS}(?:\\s+${TENSION} ${METROS})*`, 'g'), PAREJA = new RegExp(`(${TENSION}) (${METROS})`, 'g');
export const separarTabla = (t: string): string => t.replace(PAREJAS, (filas, en: number) => (/\d\/\d+(?:,\d+)? \d/.test(filas) && !/^\s+\d/.test(t.slice(en + filas.length)) ? `${[...filas.matchAll(PAREJA)].map((f) => `${f[1]} kV → ${f[2]} m`).join('; ')}.` : filas));

/** Los primeros van con los párrafos del artículo que tocan la pregunta: el que mejor se parece no siempre es el que la contesta. */
const paraModelo = (h: Hallazgo, i: number, pregunta: string, b: Buscador) => `[${cita(h.articulo)}] ${h.articulo.titulo}, página ${h.pagina}${h.seguro ? '' : ' (parecido, puede que no hable de esto)'}:\n${conPasaje(h, pregunta, b, LARGOS[Math.min(i, LARGOS.length - 1)])}`;

/** Los párrafos de un artículo. Una tabla va entera, desde su título hasta su fuente, aunque cambie de página: por renglones sueltos no dice nada. */
function parrafosDe(a: Articulo): string[] {
  const salida: string[] = [];
  let enTabla = false;
  for (const l of a.texto.flatMap((t) => t.texto.split('\n'))) {
    if (enTabla && (l.length < 160 || (l.match(/\d+(?:,\d+)?/g)?.length ?? 0) > 9) && !/^(?:Tabla \d|Figura \d|Nota\b|[a-z]\. )/.test(l) && salida[salida.length - 1].length < 1400) salida[salida.length - 1] += `\n${l}`;
    else { salida.push(l); enTabla = false; }
    if (/^Tabla \d/.test(l)) enTabla = true;
    if (/^Fuente\b/.test(l)) enTabla = false;
  }
  return salida;
}

/** Los párrafos que tocan la pregunta, en su orden, hasta llenar el espacio. */
function losQueTocan(a: Articulo, pregunta: string, b: Pick<Buscador, 'marcar'>, largo: number): { parrafos: string[]; recortado: boolean } {
  const limpia = enLimpio(a, pregunta), parrafos = parrafosDe(a).map((p) => (idDe(p) ? limpia(p) : p));
  if (parrafos.reduce((s, p) => s + p.length + 1, 0) <= largo) return { parrafos, recortado: false };
  // El párrafo que trae la misma cifra de la pregunta («13,2 kV») casi siempre es el de la respuesta.
  const cifras = (pregunta.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => new RegExp(`(?<![\\d,.])${n.replace(/[.,]/, '[.,]')}(?![\\d]|[.,]\\d)`));
  const puntos = parrafos.map((p, i) => ({ i, n: p.length, v: new Set(b.marcar(pregunta, p).filter((x) => x.marca).map((x) => x.texto.toLowerCase())).size + 3 * cifras.filter((c) => c.test(p)).length }));
  const quedan = new Set<number>([0]);
  let usado = parrafos[0].length;
  for (const { i, n } of puntos.filter((x) => x.v).sort((x, y) => y.v - x.v || x.i - y.i)) if (usado + n <= largo && !quedan.has(i)) { quedan.add(i); usado += n; }
  return { parrafos: parrafos.filter((_, i) => quedan.has(i)), recortado: true };
}

/** Un artículo largo no cabe en lo que lee el modelo: se dejan los párrafos que tocan la pregunta. */
export function recortarArticulo(a: Articulo, pregunta: string, b: Pick<Buscador, 'marcar'>, largo = LARGO_ARTICULO): string {
  const { parrafos, recortado } = losQueTocan(a, pregunta, b, largo);
  return `${parrafos.join('\n')}${recortado ? `\n${RESUMEN}` : ''}`;
}
const RESUMEN = '(Es un resumen: el artículo completo está en la app.)';

/** Lo que lee el modelo de un artículo: el párrafo que mejor responde y, hasta llenar el espacio, los que le siguen en parecido, en el orden en que están. */
function conPasaje(h: Hallazgo, pregunta: string, b: Buscador, largo: number): string {
  const limpia = enLimpio(h.articulo, pregunta), pasaje = corto(limpia(h.pasaje), Math.round(largo * 0.7)), queda = largo - pasaje.length, cabe = h.articulo.texto.reduce((s, t) => s + t.texto.length, 0) <= largo;
  if (queda < 200) return pasaje;
  if (cabe || !h.orden.length) {
    const { parrafos, recortado } = losQueTocan(h.articulo, pregunta, b, queda);
    return [pasaje, ...parrafos.filter((p) => !h.pasaje.includes(p.split('\n')[0].trim()) && !pasaje.startsWith(p.slice(0, 60))), ...(recortado ? [RESUMEN] : [])].join('\n');
  }
  const van: { puesto: number; texto: string }[] = [];
  let usado = 0;
  for (const o of h.orden) {
    const texto = limpia(o.pasaje);
    if (o.pasaje === h.pasaje || van.some((x) => x.texto === texto) || usado + texto.length > queda) continue;
    van.push({ puesto: o.puesto, texto }); usado += texto.length + 1;
  }
  return [pasaje, ...van.sort((x, y) => x.puesto - y.puesto).map((x) => x.texto), RESUMEN].join('\n');
}

/** Lo que se encuentra con las palabras de la persona y con las del modelo, sin repetir y empezando por las primeras. */
function buscarDoble(b: Buscador, pregunta: string | undefined, consulta: string): Hallazgo[] {
  const a = pregunta ? b.buscar(pregunta, 8) : [], c = consulta === pregunta ? [] : b.buscar(consulta, 4), junto: Hallazgo[] = [];
  for (let i = 0; i < 8; i++) for (const h of [a[i], c[i]]) if (h && !junto.some((x) => x.articulo.numeral === h.articulo.numeral && x.articulo.libro === h.articulo.libro)) junto.push(h);
  // El libro 2 es para quien fabrica y certifica productos: quien instala pregunta por el 3 y el 4.
  const producto = (h: Hallazgo) => h.articulo.libro === 2;
  // Las definiciones nombran casi todo y no exigen nada: van de últimas, salvo que se pregunte qué es algo.
  const define = /\b(?:que (?:es|son|significa|quiere decir)|defin\w+)\b/.test(sinTildes(`${pregunta ?? ''} ${consulta}`).toLowerCase()), ultimo = (h: Hallazgo) => !define && /^definiciones/i.test(h.articulo.titulo) || producto(h);
  // Los que se quedan muy atrás del primero solo confunden al modelo.
  const mejor = Math.max(0, ...junto.map((h) => h.puntaje)), orden = junto.filter((h) => h.puntaje >= 0.5 * mejor);
  // Cuatro que hablan de instalar y, al final, los de producto que estaban entre los primeros.
  return [...orden.filter((h) => !ultimo(h)).slice(0, 4), ...orden.slice(0, 4).filter(ultimo)];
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
      const b = await s.buscador(), leidos = (s.leidos ??= new Set()), ya = (h: Hallazgo) => leidos.has(`${h.articulo.libro} ${h.articulo.numeral}`), otra = leidos.size > 0;
      const hallazgos = otra ? b.buscar(consulta, 6).filter((h) => !ya(h)).slice(0, 3) : buscarDoble(b, s.pregunta, consulta);
      for (const h of hallazgos) leidos.add(`${h.articulo.libro} ${h.articulo.numeral}`);
      if (otra && !hallazgos.length) return { paraModelo: 'No hay más artículos que hablen de eso. Responde con lo que ya encontraste o di que no lo encontraste.' };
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
