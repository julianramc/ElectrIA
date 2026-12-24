import { z } from 'zod';
import { CONDUCTORES } from '../calc/co/conductores';
import { TUBOS, type Calculo, type Herramienta } from './herramientas';

/** Las entradas de una herramienta como campos de una pantalla: salen de su esquema, así que una herramienta nueva tiene formulario sin
 * escribir nada más que el nombre de sus datos. */

export interface Campo {
  clave: string; etiqueta: string; unidad: string;
  /** Solo en las listas: lo que se puede escoger. */
  opciones?: [valor: string, texto: string][];
  /** El valor con que cuenta la herramienta si no se dice otro. */
  supuesto?: string;
  obligatorio: boolean;
}

const UNIDADES: [RegExp, string][] = [[/_ohm_m$/, 'Ω·m'], [/_kW$/, 'kW'], [/_kVA$/, 'kVA'], [/_hp$/, 'hp'], [/_ohm$/, 'Ω'], [/_pct$/, '%'], [/_V$/, 'V'], [/_A$/, 'A'], [/_W$/, 'W'], [/_COPkWh$/, '$/kWh'], [/_C$/, '°C'], [/_m$/, 'm']];
const unidadDe = (clave: string) => UNIDADES.find(([re]) => re.test(clave))?.[1] ?? '';

const ETIQUETAS: Record<string, string> = {
  tension_V: 'Tensión', corriente_A: 'Corriente', resistencia_ohm: 'Resistencia', potencia_W: 'Potencia', potencia_kW: 'Potencia', potencia_hp: 'Potencia', fases: 'Fases', factor_potencia: 'Factor de potencia',
  actual: 'Factor de potencia de hoy', deseado: 'Factor de potencia que buscas', calibre: 'Calibre', material: 'Conductor', ambiente_C: 'Ambiente', portadores: 'Conductores con corriente en el tubo',
  continua_A: 'Carga continua (3 horas o más)', no_continua_A: 'Carga no continua', aislamiento_C: 'Aislamiento', proteccion_A: 'Protección', longitud_m: 'Longitud', tuberia: 'Tubería', tramo: 'Tramo', cantidad: 'Conductores, con neutro y tierra',
  tipo: 'Tubería', aislamiento: 'Aislamiento', dispositivo: 'Protección', factor_servicio: 'Factor de servicio de 1,15 o más', transformador_kVA: 'Transformador', impedancia_pct: 'Impedancia de la placa',
  resistividad_ohm_m: 'Resistividad del terreno', separacion_m: 'Separación entre varillas', demanda_kVA: 'Demanda de hoy', crecimiento_pct: 'Crecimiento por año', anios: 'Años que debe alcanzar',
  continua: 'Trabaja tres horas seguidas o más', horas_dia: 'Horas de uso al día', dias_mes: 'Días de uso al mes', tarifa_COPkWh: 'Tarifa',
  'varillas_de_tierra.cantidad': 'Varillas', 'circuito_completo.longitud_m': 'Distancia del tablero a la carga', 'varillas_de_tierra.longitud_m': 'Largo de cada varilla', 'cortocircuito.longitud_m': 'Cable desde el transformador', 'caida_de_tension.longitud_m': 'Longitud, solo de ida'
};
const OPCIONES: Record<string, Record<string, string>> = {
  fases: { 1: 'Monofásico', 3: 'Trifásico' }, material: { cobre: 'Cobre', aluminio: 'Aluminio' }, tuberia: { pvc: 'PVC', aluminio: 'Aluminio', acero: 'Acero' }, tramo: { acometida: 'Acometida', alimentador: 'Alimentador', ramal: 'Circuito ramal' },
  tipo: TUBOS, dispositivo: { interruptor: 'Interruptor', 'fusible-retardo': 'Fusible con retardo', 'fusible-rapido': 'Fusible rápido' }, factor_servicio: { true: 'Sí', false: 'No' }, continua: { true: 'Sí', false: 'No' },
  'circuito_completo.tuberia': TUBOS,
  calibre: Object.fromEntries(CONDUCTORES.map((c) => [c.calibre, `${c.calibre} ${c.unidad}`]))
};

interface Propiedad { type?: string; enum?: (string | number)[]; anyOf?: { const?: number }[]; default?: unknown }
const conComa = (v: unknown) => (typeof v === 'number' ? String(v).replace('.', ',') : String(v));

export function camposDe(h: Herramienta): Campo[] {
  const { properties = {}, required = [] } = z.toJSONSchema(z.object(h.entradas), { io: 'input' }) as { properties?: Record<string, Propiedad>; required?: string[] };
  return Object.entries(properties).map(([clave, p]) => {
    const unidad = unidadDe(clave), lista = p.enum ?? p.anyOf?.map((o) => o.const!) ?? (p.type === 'boolean' ? [true, false] : undefined);
    return {
      clave, unidad, etiqueta: ETIQUETAS[`${h.nombre}.${clave}`] ?? ETIQUETAS[clave] ?? clave, obligatorio: required.includes(clave),
      ...(lista ? { opciones: lista.map((v): [string, string] => [String(v), (OPCIONES[`${h.nombre}.${clave}`] ?? OPCIONES[clave])?.[String(v)] ?? `${v} ${unidad}`.trim()]) } : {}),
      ...(p.default === undefined ? {} : { supuesto: conComa(p.default) })
    };
  });
}

/** Lo que se supuso, para decirlo en una frase. «cobre» se entiende solo; «90 °C» necesita decir de qué, y un «no» se dice con palabras. */
const EN_FRASE: Record<string, string> = { 'continua.false': 'uso de menos de tres horas seguidas', 'factor_servicio.false': 'factor de servicio menor de 1,15' };
export function nombrarSupuesto(c: Campo, valor: string, texto: string): string {
  return EN_FRASE[`${c.clave}.${valor}`] ?? (c.opciones && /^\p{L}{3}/u.test(texto) ? texto.replace(/^\p{Lu}(?=\p{Ll})/u, (l) => l.toLowerCase()) : `${c.etiqueta.toLowerCase()} ${texto}`);
}

export type Textos = Record<string, string>;
/** Lo que se muestra al abrir el formulario: lo leído de la pregunta y, en lo demás, lo que supone la herramienta. */
export function textosIniciales(campos: Campo[], datos: Record<string, number | string>): Textos {
  return Object.fromEntries(campos.map((c) => {
    const leido = datos[c.clave] === undefined ? undefined : conComa(datos[c.clave]);
    return [c.clave, leido !== undefined && (!c.opciones || c.opciones.some(([v]) => v === leido)) ? leido : c.supuesto ?? ''];
  }));
}

/** Corre la herramienta con lo escrito en los campos. Si falta un dato o no sirve, dice cuáles, sin suponerlos. */
export function correrConTextos(h: Herramienta, campos: Campo[], textos: Textos): { calculo: Calculo; faltan?: undefined } | { calculo?: undefined; faltan: string[] } {
  const entradas = Object.fromEntries(campos.flatMap((c) => {
    const t = (textos[c.clave] ?? '').trim();
    if (!t) return [];
    return [[c.clave, t === 'true' ? true : t === 'false' ? false : /^\d+(?:,\d+)?$/.test(t) && c.clave !== 'calibre' ? Number(t.replace(',', '.')) : t]];
  }));
  const r = z.object(h.entradas).safeParse(entradas);
  if (r.success) return { calculo: h.correr(entradas) };
  const claves = new Set(r.error.issues.map((i) => String(i.path[0])));
  return { faltan: campos.filter((c) => claves.has(c.clave)).map((c) => c.etiqueta) };
}
