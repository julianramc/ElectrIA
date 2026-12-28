import { z } from 'zod';
import { GUIAS } from '../guias';
import { marcaDe, marcaTexto } from '../model/criterio';
import type { Project } from '../types';
import { crearClasificador } from '../consulta/clasificador';
import { llano, raiz } from '../consulta/raiz';
import { actual, herramientaIA, type HerramientaIA, type Muestra } from './herramienta';
import { COMO, LUGARES, pasosDe, segunOrden, type Lugar } from './mapa';
import PANTALLAS from './pantallas.json';

/** Las herramientas para usar la app: encontrar una función, abrir su pantalla y abrir una guía de instalación. */

const raices = (t: string) => new Set((llano(t).match(/[a-z]{3,}/g) ?? []).map(raiz));
const vacias = raices('como donde para que una uno con los las del por cual cuales hago hace hacen hacer puedo puede quiero ver veo pongo pone poner saco sacar esta este estan estoy app electria aplicacion pantalla seccion parte pestana menu opcion abre abrir muestra llevame necesito calculo calcular calculando diseno disenar cambio cambiar entro entrar encuentro encontrar proyecto proyectos actual completa solo sola todo todos cada mientras frente segun tambien hoy ahora mismo aqui alli forma manera instalacion trabajando tengo tiene hay mira oye retie ntc norma');

const igual = (a: string, b: string) => llano(a).trim() === llano(b).trim();

const palabras = (pedido: string) => [...raices(pedido.replace(/\bme ayud\w+/gi, ' '))].filter((r) => !vacias.has(r));
/** Las palabras de cada lugar. Una que sale en muchos, como «tableros», dice poco de cuál es; una que sale en uno solo, como «logo», casi lo dice todo. */
const INDICE = LUGARES.map((l) => ({ l, n: raices(l.nombre), t: raices(l.tambien), d: raices(`${l.paraQue} ${l.como ?? ''}`), frases: l.tambien.split(',').map((f) => palabras(f)).filter((f) => f.length) }));
const rareza = (r: string) => 1 / (1 + 0.35 * Math.max(0, INDICE.filter((x) => x.n.has(r) || x.t.has(r) || x.d.has(r)).length - 1));
/** Qué tanto se parece un lugar a lo que se pide: el nombre pesa más que los sinónimos, y estos más que la explicación. */
function parecido({ l, n, t, d, frases }: (typeof INDICE)[number], pedido: string, q = palabras(pedido)): number {
  const propio = [...n].filter((r) => !vacias.has(r));
  return q.reduce((s, r) => s + (n.has(r) || t.has(r) || d.has(r) ? ((n.has(r) ? 2 : 0) + (t.has(r) ? 2 : 0) + (d.has(r) ? 1 : 0)) * rareza(r) : 0), 0)
    + Math.max(0, ...frases.filter((f) => f.every((r) => q.includes(r))).map((f) => f.length)) + (propio.length && propio.every((r) => q.includes(r)) ? 1 + propio.length : 0) + (igual(l.nombre, pedido) ? 100 : 0);
}
const parecidos = (pedido: string, q = palabras(pedido)) => INDICE.map((x) => ({ l: x.l, n: parecido(x, pedido, q) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
const escoge = crearClasificador(PANTALLAS);
/** Los lugares que más se parecen a lo que se pide, del mejor al peor: las palabras del mapa y lo que se aprendió de las preguntas de los bancos (tools/ia/entrenarPantallas.mjs). */
/** Desde qué probabilidad vale lo aprendido cuando no coincide ni una palabra. */
const SOLO = 0.6;
function ordenar(pedido: string) {
  const de = new Map(parecidos(pedido).map((x) => [x.l, x.n])), tope = Math.max(1, ...de.values()), p = escoge(pedido);
  // Lo aprendido solo ordena: una pantalla con la que no coincide ni una palabra entra si está casi seguro.
  return LUGARES.map((l) => { const n = de.get(l) ?? 0, visto = p.get(l.vista) ?? 0; return { l, n, claro: n >= 2 || visto > 0.3, v: n / tope + 2 * visto }; }).filter((x) => x.n > 0 || (p.get(x.l.vista) ?? 0) > SOLO).sort((a, b) => b.v - a.v);
}
export const buscarLugar = (pedido: string, cuantos = 3): Lugar[] => ordenar(pedido).slice(0, cuantos).map((x) => x.l);
/** Lo que no es de una sola pantalla. Se deja pasar solo si se parece más que la mejor pantalla: «exportar el unifilar» es del unifilar. */
function comoSeHace(pedido: string, mejor: number) {
  const q = palabras(pedido);
  return COMO.map((c) => ({ c, n: q.filter((r) => raices(c.tema).has(r)).length * 3 })).filter((x) => x.n > mejor).sort((a, b) => b.n - a.n)[0]?.c;
}

/** «¿Dónde está el cuadro de cargas?», «ábreme la memoria de cálculo»: preguntan por una pantalla y la llaman por su nombre. */
export function pidePantalla(pregunta: string): boolean {
  const q = llano(pregunta).replace(/[^a-z ]+/g, ' ').trim();
  return /^(?:en |por )?(?:donde|abre|abreme|abrir|llevame|muestrame la pantalla)\b/.test(q) && LUGARES.some((l) => q.includes(llano(l.nombre)));
}

/** Si lo que se pide se parece bastante a una pantalla: «¿cómo hago el presupuesto?». */
export const hablaDePantalla = (pregunta: string, minimo = 2): boolean => (parecidos(pregunta)[0]?.n ?? 0) >= minimo;

/** El botón abre la pantalla que nombra la respuesta, no siempre la que más se parecía a la pregunta. */
export function laQueNombra(m: Muestra, texto: string): Muestra {
  if (m.tipo !== 'abrir' || !m.otras?.length) return m;
  const t = llano(texto), { nombre, vista, paraQue } = m;
  // «Planos CAD» también dice «planos»: gana el nombre más largo, y si no nombra ninguna queda la primera.
  const dicha = [{ nombre, vista, paraQue }, ...m.otras].filter((x) => t.includes(llano(x.nombre))).sort((a, b) => b.nombre.length - a.nombre.length)[0];
  return { ...m, ...dicha, otras: undefined };
}

/** La respuesta a «¿dónde se hace esto?», sin el modelo: sale del mapa de la app. Si otra pantalla se parece casi lo mismo, también la nombra. */
function explicar(l: Lugar, otra?: Lugar): string {
  const ruta = l.donde === l.nombre ? 'en la cinta de arriba' : l.donde.replace(/^Paso/, 'paso');
  return `Eso está en «${l.nombre}» (${ruta}). Sirve para ${l.paraQue.charAt(0).toLowerCase()}${l.paraQue.slice(1)}${l.como ? ` ${l.como}` : ''}${otra ? ` Si no es eso, mira «${otra.nombre}» (${otra.donde}).` : ''}`;
}

/** Lo que la persona debe saber antes de usar una pantalla que sigue otra norma: el mismo texto de su etiqueta. Sin proyecto abierto se habla de Colombia. */
const aviso = (l: Lugar, p?: Pick<Project, 'perfil'>): string => (l.vista === 'settings' ? '' : marcaTexto(marcaDe(p ?? { perfil: 'co' }, l.vista)));

export const APP: HerramientaIA[] = [
  herramientaIA({
    nombre: 'ayuda_de_la_app', descripcion: 'Explica cómo se hace algo en ElectrIA o dónde está una función: en qué pantalla, por dónde se entra y qué se toca.', entradas: { tema: z.string().min(2).describe('Lo que se quiere hacer, con sus palabras') },
    usar({ tema }, s) {
      const pedido = `${tema} ${s.pregunta ?? ''}`, p = actual(s), orden = ordenar(pedido), lugares = orden.slice(0, 3).map((x) => segunOrden(x.l, p)), aparte = comoSeHace(pedido, Math.max(0, ...orden.map((x) => x.n))), como = aparte && { pasos: pasosDe(aparte, p) };
      if (!lugares.length && !como) return { paraModelo: 'La app no tiene una función para eso, o no la encontré. Dilo así.' };
      const [l] = lugares;
      return {
        paraModelo: [como && `Cómo se hace: ${como.pasos}`, ...lugares.map((x) => `${x.nombre}. Está en: ${x.donde}. Sirve para: ${x.paraQue}${x.como ? ` Cómo: ${x.como}` : ''}${aviso(x, p) && ` Ojo: ${aviso(x, p)}`}`), !p && 'Ojo: no hay un proyecto abierto.'].filter(Boolean).join('\n'),
        // Con menos de dos puntos apenas comparten una palabra suelta: que lo mire el modelo.
        lista: como?.pasos ?? (orden[0].claro ? explicar(l, orden[1]?.v > 0.75 * orden[0].v ? lugares[1] : undefined) + (aviso(l, p) && ` ${aviso(l, p)}`) : undefined),
        ...(l && !como ? { muestra: { tipo: 'abrir' as const, vista: l.vista, nombre: l.nombre, paraQue: l.paraQue, otras: lugares.slice(1).map(({ vista, nombre, paraQue }) => ({ vista, nombre, paraQue })) } } : {})
      };
    }
  }),
  herramientaIA({
    nombre: 'abrir_pantalla', descripcion: 'Abre una pantalla de ElectrIA cuando la persona pide verla o que la lleven.', entradas: { pantalla: z.string().describe(`Una de: ${LUGARES.map((l) => l.nombre).join(', ')}`) },
    usar({ pantalla }, s) {
      const hay = LUGARES.find((l) => igual(l.nombre, pantalla)) ?? buscarLugar(pantalla, 1)[0], l = hay && segunOrden(hay, actual(s));
      if (!l) return { error: true, paraModelo: `No hay una pantalla «${pantalla}».` };
      return { paraModelo: `Listo el botón para abrir ${l.nombre}. Sirve para: ${l.paraQue}${aviso(l, actual(s)) && ` Dile: ${aviso(l, actual(s))}`}`, muestra: { tipo: 'abrir', vista: l.vista, nombre: l.nombre, paraQue: l.paraQue } };
    }
  }),
  herramientaIA({
    nombre: 'guia_de_instalacion', descripcion: 'Abre la guía paso a paso, con esquema en 3D, para conectar una luz con fotocelda, un toma, un suiche conmutable, una ducha eléctrica, un motor o un sistema solar.',
    entradas: { cual: z.enum(GUIAS.map((g) => g.id) as [string, ...string[]]).describe(GUIAS.map((g) => `${g.id} = ${g.titulo}`).join('; ')) },
    usar({ cual }) {
      const g = GUIAS.find((x) => x.id === cual)!;
      return { paraModelo: `La app muestra un botón para abrir la guía «${g.titulo}», con materiales, pasos y esquema en 3D. ${g.resumen} Dile que la abra con ese botón.`, lista: `Abre la guía «${g.titulo}» con el botón: trae los materiales, los pasos y el esquema en 3D. ${g.resumen}`, muestra: { tipo: 'abrir', vista: 'guias', nombre: g.titulo, paraQue: g.resumen, guia: g.id } };
    }
  })
];
