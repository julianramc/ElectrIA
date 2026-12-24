import { z } from 'zod';
import { GUIAS } from '../guias';
import { sinTildes, raiz } from '../consulta/raiz';
import { actual, herramientaIA, type HerramientaIA, type Muestra } from './herramienta';
import { COMO, LUGARES, type Lugar } from './mapa';

/** Las herramientas para usar la app: encontrar una función, abrir su pantalla y abrir una guía de instalación. */

const raices = (t: string) => new Set((sinTildes(t).toLowerCase().match(/[a-z]{3,}/g) ?? []).map(raiz));
const vacias = raices('como donde para que una con los las del por hago hacer puedo quiero ver veo pongo poner saco sacar esta este app pantalla abre abrir muestra llevame parte necesito calculo calcular diseno disenar cambio cambiar entro entrar');

const igual = (a: string, b: string) => sinTildes(a).toLowerCase().trim() === sinTildes(b).toLowerCase().trim();

const palabras = (pedido: string) => [...raices(pedido)].filter((r) => !vacias.has(r));
/** Qué tanto se parece un lugar a lo que se pide: el nombre pesa más que los sinónimos, y estos más que la explicación. */
function parecido(l: Lugar, pedido: string, q = palabras(pedido)): number {
  const n = raices(l.nombre), t = raices(l.tambien), d = raices(`${l.paraQue} ${l.como ?? ''}`);
  return q.reduce((s, r) => s + (n.has(r) ? 3 : 0) + (t.has(r) ? 2 : 0) + (d.has(r) ? 1 : 0), 0) + (n.size && [...n].every((r) => q.includes(r)) ? 4 : 0) + (igual(l.nombre, pedido) ? 100 : 0);
}
/** Los lugares que más se parecen a lo que se pide. */
export function buscarLugar(pedido: string, cuantos = 3): Lugar[] {
  const q = palabras(pedido);
  return LUGARES.map((l) => ({ l, n: parecido(l, pedido, q) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, cuantos).map((x) => x.l);
}
/** Lo que no es de una sola pantalla. Se deja pasar solo si se parece más que la mejor pantalla: «exportar el unifilar» es del unifilar. */
function comoSeHace(pedido: string, mejor: number) {
  const q = palabras(pedido);
  return COMO.map((c) => ({ c, n: q.filter((r) => raices(c.tema).has(r)).length * 3 })).filter((x) => x.n > mejor).sort((a, b) => b.n - a.n)[0]?.c;
}

/** «¿Dónde está el cuadro de cargas?», «ábreme la memoria de cálculo»: preguntan por una pantalla y la llaman por su nombre. */
export function pidePantalla(pregunta: string): boolean {
  const q = sinTildes(pregunta).toLowerCase().replace(/[^a-z ]+/g, ' ').trim();
  return /^(?:en |por )?(?:donde|abre|abreme|abrir|llevame|muestrame la pantalla)\b/.test(q) && LUGARES.some((l) => q.includes(sinTildes(l.nombre).toLowerCase()));
}

/** Si lo que se pide se parece bastante a una pantalla: «¿cómo hago el presupuesto?». */
export const hablaDePantalla = (pregunta: string): boolean => LUGARES.some((l) => parecido(l, pregunta) >= 3);

/** El botón abre la pantalla que nombra la respuesta, no siempre la que más se parecía a la pregunta. */
export function laQueNombra(m: Muestra, texto: string): Muestra {
  if (m.tipo !== 'abrir' || !m.otras?.length) return m;
  const t = sinTildes(texto).toLowerCase(), { nombre, vista, paraQue } = m;
  // «Planos CAD» también dice «planos»: gana el nombre más largo, y si no nombra ninguna queda la primera.
  const dicha = [{ nombre, vista, paraQue }, ...m.otras].filter((x) => t.includes(sinTildes(x.nombre).toLowerCase())).sort((a, b) => b.nombre.length - a.nombre.length)[0];
  return { ...m, ...dicha, otras: undefined };
}

export const APP: HerramientaIA[] = [
  herramientaIA({
    nombre: 'ayuda_de_la_app', descripcion: 'Explica cómo se hace algo en ElectrIA o dónde está una función: en qué pantalla, por dónde se entra y qué se toca.', entradas: { tema: z.string().min(2).describe('Lo que se quiere hacer, con sus palabras') },
    usar({ tema }, s) {
      const pedido = `${tema} ${s.pregunta ?? ''}`, lugares = buscarLugar(pedido), como = comoSeHace(pedido, lugares[0] ? parecido(lugares[0], pedido) : 0);
      if (!lugares.length && !como) return { paraModelo: 'La app no tiene una función para eso, o no la encontré. Dilo así.' };
      const [l] = lugares;
      return {
        paraModelo: [como && `Cómo se hace: ${como.pasos}`, ...lugares.map((x) => `${x.nombre}. Está en: ${x.donde}. Sirve para: ${x.paraQue}${x.como ? ` Cómo: ${x.como}` : ''}`), !actual(s) && 'Ojo: no hay un proyecto abierto.'].filter(Boolean).join('\n'),
        ...(l && !como ? { muestra: { tipo: 'abrir' as const, vista: l.vista, nombre: l.nombre, paraQue: l.paraQue, otras: lugares.slice(1).map(({ vista, nombre, paraQue }) => ({ vista, nombre, paraQue })) } } : {})
      };
    }
  }),
  herramientaIA({
    nombre: 'abrir_pantalla', descripcion: 'Abre una pantalla de ElectrIA cuando la persona pide verla o que la lleven.', entradas: { pantalla: z.string().describe(`Una de: ${LUGARES.map((l) => l.nombre).join(', ')}`) },
    usar({ pantalla }) {
      const exacto = LUGARES.find((l) => igual(l.nombre, pantalla)), l = exacto ?? buscarLugar(pantalla, 1)[0];
      if (!l) return { error: true, paraModelo: `No hay una pantalla «${pantalla}».` };
      return { paraModelo: `Listo el botón para abrir ${l.nombre}. Sirve para: ${l.paraQue}`, muestra: { tipo: 'abrir', vista: l.vista, nombre: l.nombre, paraQue: l.paraQue } };
    }
  }),
  herramientaIA({
    nombre: 'guia_de_instalacion', descripcion: 'Abre la guía paso a paso, con esquema en 3D, para conectar una luz con fotocelda, un toma, un suiche conmutable, una ducha eléctrica o un motor.',
    entradas: { cual: z.enum(GUIAS.map((g) => g.id) as [string, ...string[]]).describe(GUIAS.map((g) => `${g.id} = ${g.titulo}`).join('; ')) },
    usar({ cual }) {
      const g = GUIAS.find((x) => x.id === cual)!;
      return { paraModelo: `La app muestra un botón para abrir la guía «${g.titulo}», con materiales, pasos y esquema en 3D. ${g.resumen} Dile que la abra con ese botón.`, muestra: { tipo: 'abrir', vista: 'guias', nombre: g.titulo, paraQue: g.resumen, guia: g.id } };
    }
  })
];
