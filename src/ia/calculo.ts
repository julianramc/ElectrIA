import { z } from 'zod';
import { energiaDeSistema, sistemaParaConsumo } from '../calc/fv/rapido';
import { numeroEs } from '../calc/numeroEs';
import type { Resultado } from '../calc/resultado';
import { camposDe } from '../consulta/campos';
import { HERRAMIENTAS, type Calculo } from '../consulta/herramientas';
import { sinTildes } from '../consulta/raiz';
import { CIUDADES, cargarCiudad } from '../data/radiacion';
import { herramientaIA, type Hecho, type HerramientaIA } from './herramienta';
import { cuenta } from './numeros';

/** Las herramientas de cálculo: las mismas de la consulta y del servidor MCP, y dos de energía solar que necesitan los datos del sitio. */

const es = (n: number, d = 2) => numeroEs(n, d);
const ESTADO = { cumple: 'Cumple.', revisar: 'Por revisar: pasa de lo recomendado.', 'no-cumple': 'NO cumple.' } as const;

/** El resultado en pocas palabras. Los pasos no van: la persona los ve en la tarjeta. */
export function resumenCalculo(c: Calculo, supuestos: string[] = []): string {
  const { principal: p, resultado: r } = c;
  if (p.valor === null && !p.texto) return `No se pudo calcular: ${r.advertencias.join(' ') || 'faltan datos.'}`;
  const valor = p.texto ? `${p.texto}${p.unidad && p.unidad !== p.texto ? ` (${p.unidad})` : ''}` : `${es(p.valor!, p.decimales ?? 2)} ${p.unidad}`;
  const normas = [...new Set(r.referencias.map((x) => `${x.norma} ${x.numeral}`))].slice(0, 4);
  return [
    `${c.titulo}. ${p.etiqueta}: ${valor}.`, ...c.datos.map((d) => `${d.etiqueta}: ${d.valor}.`), c.estado ? ESTADO[c.estado] : '',
    r.advertencias.length ? `Avisos: ${r.advertencias.join(' ')}` : '', normas.length ? `Normas: ${normas.join('; ')}.` : '', supuestos.length ? `Supuse: ${supuestos.join(', ')}.` : ''
  ].filter(Boolean).join('\n');
}

const hechoDe = (herramienta: string, calculo: Calculo, datos: Record<string, unknown>, supuestos: string[]): Hecho => ({
  paraModelo: resumenCalculo(calculo, supuestos), muestra: { tipo: 'calculo', herramienta, datos, supuestos, calculo }, ...(calculo.principal.valor === null && !calculo.principal.texto ? { error: true } : {})
});

/** Lo que puede escoger el modelo sin que la persona lo diga con cifras: se deduce de cómo lo cuenta, y la tarjeta lo deja cambiar. */
const LIBRES = ['fases'];

const DE_LA_CONSULTA: HerramientaIA[] = HERRAMIENTAS.map((h) => {
  const campos = camposDe(h);
  // «cobre» se entiende solo; «0,9» y «no» necesitan decir de qué.
  const nombre = (k: string, v: unknown) => { const c = campos.find((x) => x.clave === k), op = c?.opciones?.find(([x]) => x === String(v))?.[1]; return op && /^\p{L}{3}/u.test(op) ? op.replace(/^\p{Lu}(?=\p{Ll})/u, (l) => l.toLowerCase()) : `${(c?.etiqueta ?? k).toLowerCase()} ${op?.toLowerCase() ?? `${typeof v === 'number' ? es(v) : v} ${c?.unidad ?? ''}`}`.trim(); };
  return { nombre: h.nombre, descripcion: h.descripcion, entradas: h.entradas, libres: LIBRES, usar: (e: Record<string, unknown>, _s, supuestos: string[]) => hechoDe(h.nombre, h.correr(e), Object.fromEntries(Object.entries(e).filter(([k]) => !supuestos.includes(k))), supuestos.map((k) => nombre(k, e[k]))) };
});

const plano = (t: string) => sinTildes(t).toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const ciudad = z.string().describe('Capital de departamento de Colombia');
async function datosDe(nombre: string) {
  const c = CIUDADES.find((x) => plano(x.sitio).includes(plano(nombre)) || plano(x.id) === plano(nombre));
  if (!c) throw new Error(`no hay datos de sol para ${nombre}. Las ciudades son las capitales de departamento: pregunta cuál le queda más cerca.`);
  return { sitio: c.sitio, datos: await cargarCiudad(c.id) };
}
const solar = (titulo: string, resultado: Resultado<unknown>, principal: Calculo['principal'], datos: Calculo['datos']): Calculo => ({ titulo, resultado, principal, datos });

export const CALCULO: HerramientaIA[] = [
  ...DE_LA_CONSULTA,
  herramientaIA({
    nombre: 'energia_solar', descripcion: 'Energía que genera un sistema solar fotovoltaico en una ciudad de Colombia según su potencia pico.',
    entradas: { ciudad, potencia_kWp: z.number().positive().describe('Potencia pico de los paneles, kWp') },
    async usar(e) {
      const { sitio, datos } = await datosDe(e.ciudad), r = energiaDeSistema(datos, e.potencia_kWp), v = r.valor;
      return hechoDe('energia_solar', solar(`${es(e.potencia_kWp)} kWp en ${sitio}`, r, { etiqueta: 'Energía del año', valor: v?.anual_kWh ?? null, unidad: 'kWh', decimales: 0 },
        v ? [{ etiqueta: 'Promedio del mes', valor: `${es(v.mensual_kWh, 0)} kWh` }, { etiqueta: 'El mes más bajo', valor: `${es(v.peorMes_kWh, 0)} kWh` }] : []), e, []);
    }
  }),
  herramientaIA({
    nombre: 'paneles_para_consumo', descripcion: 'Cuántos paneles solares y cuántos kWp hacen falta en una ciudad de Colombia para generar lo que se consume al mes.',
    entradas: { ciudad, consumo_kWh_mes: z.number().positive().describe('Consumo del mes, kWh, el de la factura'), panel_W: z.number().positive().default(550).describe('Potencia de cada panel, W') },
    async usar(e, _s, supuestos) {
      const { sitio, datos } = await datosDe(e.ciudad), r = sistemaParaConsumo(datos, e.consumo_kWh_mes, e.panel_W), v = r.valor;
      return hechoDe('paneles_para_consumo', solar(`Paneles para ${es(e.consumo_kWh_mes, 0)} kWh al mes en ${sitio}`, r, { etiqueta: 'Paneles', valor: v?.paneles ?? null, unidad: `de ${es(e.panel_W, 0)} W`, decimales: 0 },
        v ? [{ etiqueta: 'Potencia', valor: `${es(v.pico_kW)} kWp` }, { etiqueta: 'Energía del año', valor: `${es(v.anual_kWh, 0)} kWh` }] : []), e, supuestos.map(() => `panel de ${es(e.panel_W, 0)} W`));
    }
  }),
  herramientaIA({
    nombre: 'cuenta', descripcion: 'Suma, resta, multiplica o divide cantidades que dio la persona, por ejemplo la carga de varios equipos: 8*100+3*180.',
    entradas: { expresion: z.string().describe('La cuenta, con números y + - * / ( )'), unidad: z.string().optional().describe('Unidad del resultado') },
    usar({ expresion, unidad }) {
      const v = cuenta(expresion);
      if (v === null) return { error: true, paraModelo: 'Eso no es una cuenta con números.' };
      return { paraModelo: `${expresion} = ${es(v, 4)}${unidad ? ` ${unidad}` : ''}`, muestra: { tipo: 'datos', titulo: 'Cuenta', filas: [{ etiqueta: expresion, valor: `${es(v, 4)}${unidad ? ` ${unidad}` : ''}` }] } };
    }
  })
];
