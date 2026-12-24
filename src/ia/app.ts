import { z } from 'zod';
import { GUIAS } from '../guias';
import { sinTildes, raiz } from '../consulta/raiz';
import { actual, herramientaIA, type HerramientaIA } from './herramienta';
import { COMO, LUGARES, type Lugar } from './mapa';

/** Las herramientas para usar la app: encontrar una función, abrir su pantalla y abrir una guía de instalación. */

const raices = (t: string) => new Set((sinTildes(t).toLowerCase().match(/[a-z]{3,}/g) ?? []).map(raiz));
const vacias = raices('como donde para que una con los las del por hago hacer puedo quiero ver veo pongo poner saco sacar esta este app pantalla abre abrir muestra llevame parte necesito');

const igual = (a: string, b: string) => sinTildes(a).toLowerCase().trim() === sinTildes(b).toLowerCase().trim();

/** Los lugares que más se parecen a lo que se pide. */
export function buscarLugar(pedido: string, cuantos = 3): Lugar[] {
  const q = [...raices(pedido)].filter((r) => !vacias.has(r));
  const nota = (l: Lugar) => { const n = raices(l.nombre), t = raices(l.tambien), d = raices(`${l.paraQue} ${l.como ?? ''}`); return q.reduce((s, r) => s + (n.has(r) ? 3 : 0) + (t.has(r) ? 2 : 0) + (d.has(r) ? 1 : 0), 0) + (n.size && [...n].every((r) => q.includes(r)) ? 4 : 0) + (igual(l.nombre, pedido) ? 100 : 0); };
  return LUGARES.map((l) => ({ l, n: nota(l) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, cuantos).map((x) => x.l);
}
const comoSeHace = (pedido: string) => { const q = [...raices(pedido)].filter((r) => !vacias.has(r)); return COMO.map((c) => ({ c, n: q.filter((r) => raices(c.tema).has(r)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0]?.c; };

export const APP: HerramientaIA[] = [
  herramientaIA({
    nombre: 'ayuda_de_la_app', descripcion: 'Explica cómo se hace algo en ElectrIA o dónde está una función: en qué pantalla, por dónde se entra y qué se toca.', entradas: { tema: z.string().min(2).describe('Lo que se quiere hacer, con sus palabras') },
    usar({ tema }, s) {
      const lugares = buscarLugar(tema), como = comoSeHace(tema);
      if (!lugares.length && !como) return { paraModelo: 'La app no tiene una función para eso, o no la encontré. Dilo así.' };
      const [l] = lugares;
      return {
        paraModelo: [como && `Cómo se hace: ${como.pasos}`, ...lugares.map((x) => `${x.nombre}. Está en: ${x.donde}. Sirve para: ${x.paraQue}${x.como ? ` Cómo: ${x.como}` : ''}`), !actual(s) && 'Ojo: no hay un proyecto abierto.'].filter(Boolean).join('\n'),
        ...(l && !como ? { muestra: { tipo: 'abrir' as const, vista: l.vista, nombre: l.nombre, paraQue: l.paraQue } } : {})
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
