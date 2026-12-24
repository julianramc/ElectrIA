import { z } from 'zod';
import { cita, type Articulo, type Buscador, type Hallazgo } from '../consulta/buscador';
import { herramientaIA, type HerramientaIA } from './herramienta';

/** Las herramientas de la norma: buscar en el RETIE y leer un artículo. El texto es el de la app, con su numeral y su página. */

const LARGO_PASAJE = 700, LARGO_ARTICULO = 2600;
const corto = (t: string, largo: number) => (t.length <= largo ? t : `${t.slice(0, largo).replace(/\s+\S*$/, '')} […]`);

const paraModelo = (h: Hallazgo) => {
  const mas = h.ademas && h.pasaje.length < LARGO_PASAJE ? `\n${corto(h.ademas.pasaje, LARGO_PASAJE - h.pasaje.length)}` : '';
  return `[${cita(h.articulo)}] ${h.articulo.titulo}, página ${h.pagina}${h.seguro ? '' : ' (parecido, puede que no hable de esto)'}:\n${corto(h.pasaje, LARGO_PASAJE)}${mas}`;
};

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

export const NORMA: HerramientaIA[] = [
  herramientaIA({
    nombre: 'buscar_retie',
    descripcion: 'Busca en el RETIE 2026 (reglamento técnico de instalaciones eléctricas) qué exige, permite o prohíbe la norma: alturas, distancias, colores, protecciones, materiales, certificación. Devuelve los párrafos con su numeral.',
    entradas: { consulta: z.string().min(3).describe('Lo que se busca, con las palabras de la pregunta') },
    async usar({ consulta }, s) {
      const hallazgos = (await s.buscador()).buscar(consulta, 3);
      if (!hallazgos.length) return { paraModelo: 'El RETIE no dice nada de eso. Dilo así, sin suponer la respuesta.', muestra: { tipo: 'norma', hallazgos: [] } };
      return { paraModelo: hallazgos.map(paraModelo).join('\n\n'), muestra: { tipo: 'norma', hallazgos } };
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
