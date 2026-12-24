import type { Resultado } from '../resultado';

/** Un año de radiación y clima de un sitio, como se guarda dentro del proyecto (`Project.radiacion`).
 *
 * Cada variable es un texto de dos letras por dato (12 bits), en orden de tiempo. Así un año horario ocupa unos 100 KB; como
 * lista de números en el JSON del proyecto ocuparía varias veces más. La fuente entrega enteros, décimas o centésimas, y ese
 * paso se conserva: guardar y volver a leer no cambia ningún dato. */

export const VARIABLES = ['ghi_Wm2', 'dni_Wm2', 'dhi_Wm2', 'ambiente_C', 'viento_ms', 'albedo'] as const;
export type Variable = (typeof VARIABLES)[number];

/** Unidades por cada paso guardado, desplazamiento para que no haya negativos, y rango físico que declara la NSRDB en los
 * atributos `physical_min` y `physical_max` de cada variable de sus archivos. */
export const ESCALA: Record<Variable, { porUnidad: number; desde: number; min: number; max: number }> = {
  ghi_Wm2: { porUnidad: 1, desde: 0, min: 0, max: 1350 },
  dni_Wm2: { porUnidad: 1, desde: 0, min: 0, max: 1350 },
  dhi_Wm2: { porUnidad: 1, desde: 0, min: 0, max: 800 },
  ambiente_C: { porUnidad: 10, desde: -100, min: -100, max: 70 },
  viento_ms: { porUnidad: 10, desde: 0, min: 0, max: 40 },
  albedo: { porUnidad: 100, desde: 0, min: 0, max: 1 }
};

export interface DatosSolares {
  /** Versión de este formato. Una app anterior a un formato nuevo debe rechazarlo, no adivinarlo. */
  formato: 1;
  sitio: string;
  /** 'NSRDB GOES'. */
  fuente: string;
  /** Versión de la base de datos: '4.0.0'. */
  version: string;
  /** Año típico: cada mes viene de un año distinto. Real: un año tal como ocurrió. */
  tipo: 'tipico' | 'real';
  /** Cómo lo llama la fuente: 'TMY 2025' o '2023'. */
  conjunto: string;
  /** Número de la celda en la fuente. */
  celda?: number;
  /** Centro de la celda, no el punto que se pidió. */
  latitud_deg: number;
  longitud_deg: number;
  altitud_m: number;
  /** Hora legal del sitio frente a UTC. Solo para agrupar por día y mes: los datos están en UTC. */
  zona_h: number;
  /** Instante del primer dato, en UTC: '2025-01-01T00:30Z'. Los datos son valores instantáneos, no promedios de la hora. */
  inicio_utc: string;
  paso_min: 30 | 60;
  /** Altura a la que se dan el viento y la temperatura. */
  alturaMedida_m: number;
  /** Archivo del que se importó; ausente si venía con la app. */
  archivo?: string;
  /** Cambios que hizo la importación, para que se vean siempre. */
  avisos?: string[];
  series: Record<Variable, string>;
}

/** Los datos listos para calcular. */
export interface SerieSolar extends Record<Variable, Float64Array> {
  n: number;
  inicio_ms: number;
  paso_ms: number;
}

const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const CODIGO = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) CODIGO[LETRAS.charCodeAt(i)] = i;

export function codificar(variable: Variable, valores: ArrayLike<number>): string {
  const { porUnidad, desde } = ESCALA[variable];
  let s = '';
  for (let i = 0; i < valores.length; i++) {
    const x = Math.round((valores[i] - desde) * porUnidad);
    if (!(x >= 0 && x < 4096)) throw new RangeError(`${variable}: ${valores[i]} no cabe en el formato`);
    s += LETRAS[x >> 6] + LETRAS[x & 63];
  }
  return s;
}

/** Los números de un texto guardado, o undefined si no es de este formato o trae un valor imposible. */
export function decodificar(variable: Variable, texto: string): Float64Array | undefined {
  const { porUnidad, desde, min, max } = ESCALA[variable];
  if (texto.length % 2) return undefined;
  const v = new Float64Array(texto.length / 2);
  for (let i = 0; i < v.length; i++) {
    const a = CODIGO[texto.charCodeAt(2 * i)] ?? -1, b = CODIGO[texto.charCodeAt(2 * i + 1)] ?? -1;
    const x = (a * 64 + b + desde * porUnidad) / porUnidad;
    if (a < 0 || b < 0 || x < min || x > max) return undefined;
    v[i] = x;
  }
  return v;
}

const finito = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const leidos = new WeakMap<object, SerieSolar>();

/** Revisa y abre los datos de un proyecto. Un archivo dañado o editado a mano da un motivo, nunca números inventados. */
export function abrirDatosSolares(d: DatosSolares): { serie: SerieSolar; error?: undefined } | { serie?: undefined; error: string } {
  const hecho = typeof d === 'object' && d !== null ? leidos.get(d) : undefined;
  if (hecho) return { serie: hecho };
  if (typeof d !== 'object' || d === null || typeof d.series !== 'object' || d.series === null) return { error: 'Los datos de radiación del proyecto están incompletos.' };
  if (d.formato !== 1) return { error: 'Los datos de radiación se guardaron con una versión más nueva de ElectrIA.' };
  if (!finito(d.latitud_deg, -90, 90) || !finito(d.longitud_deg, -180, 180) || !finito(d.altitud_m, -500, 9000) || !finito(d.zona_h, -12, 14)) {
    return { error: 'Los datos de radiación no dicen bien de qué sitio son.' };
  }
  const inicio_ms = typeof d.inicio_utc === 'string' ? Date.parse(d.inicio_utc) : NaN;
  if (!Number.isFinite(inicio_ms) || (d.paso_min !== 60 && d.paso_min !== 30)) return { error: 'Los datos de radiación no dicen bien a qué hora empiezan.' };
  const porDia = 1440 / d.paso_min;
  const serie = { inicio_ms, paso_ms: d.paso_min * 60000, n: 0 } as SerieSolar;
  for (const k of VARIABLES) {
    const v = typeof d.series[k] === 'string' ? decodificar(k, d.series[k]) : undefined;
    if (!v || (v.length !== 365 * porDia && v.length !== 366 * porDia) || (serie.n && v.length !== serie.n)) return { error: 'Los datos de radiación del proyecto están dañados. Vuelve a cargarlos.' };
    serie.n = v.length;
    serie[k] = v;
  }
  leidos.set(d, serie);
  return { serie };
}

export interface ResumenRadiacion {
  /** Global sobre el plano horizontal, sumada en el año. */
  anual_kWhm2: number;
  /** Enero a diciembre, en la hora legal del sitio. */
  mensual_kWhm2: number[];
  /** Promedio diario: horas a 1.000 W/m² que darían la misma energía. */
  horasSolPico_h: number;
  ambienteMin_C: number;
  ambienteMax_C: number;
  /** Promedio de las horas con sol. */
  ambienteDia_C: number;
}

const num = (x: number, d: number) => x.toLocaleString('es-CO', { maximumFractionDigits: d });

/** Lo que dicen los datos del sitio, sin suponer ningún sistema solar. */
export function resumenRadiacion(d: DatosSolares): Resultado<ResumenRadiacion | null> {
  const { serie: s, error } = abrirDatosSolares(d);
  if (!s) return { valor: null, pasos: [], advertencias: [error], referencias: [] };
  const paso_h = s.paso_ms / 3600000, dias = (s.n * paso_h) / 24;
  const mensual_kWhm2 = new Array<number>(12).fill(0);
  let suma = 0, min = Infinity, max = -Infinity, dia = 0, conSol = 0;
  for (let i = 0; i < s.n; i++) {
    const g = s.ghi_Wm2[i], t = s.ambiente_C[i];
    suma += g;
    mensual_kWhm2[new Date(s.inicio_ms + i * s.paso_ms + d.zona_h * 3600000).getUTCMonth()] += (g * paso_h) / 1000;
    if (t < min) min = t;
    if (t > max) max = t;
    if (g > 0) { dia += t; conSol++; }
  }
  const anual_kWhm2 = (suma * paso_h) / 1000;
  const horasSolPico_h = anual_kWhm2 / dias;
  return {
    valor: { anual_kWhm2, mensual_kWhm2, horasSolPico_h, ambienteMin_C: min, ambienteMax_C: max, ambienteDia_C: conSol ? dia / conSol : NaN },
    pasos: [
      { nombre: 'Radiación horizontal del año', formula: 'Σ GHI · Δt ÷ 1000', sustitucion: `${num(suma, 0)} W/m² · ${num(paso_h, 1)} h ÷ 1000`, valor: anual_kWhm2, unidad: 'kWh/m²' },
      { nombre: 'Horas de sol pico', formula: 'Radiación del año ÷ días', sustitucion: `${num(anual_kWhm2, 1)} ÷ ${num(dias, 0)}`, valor: horasSolPico_h, unidad: 'h al día' }
    ],
    advertencias: d.avisos ?? [],
    referencias: [{ norma: `${d.fuente} ${d.version}`, numeral: d.tipo === 'tipico' ? `Año típico (${d.conjunto})` : `Año real ${d.conjunto}`, edicion: 'National Laboratory of the Rockies' }]
  };
}
