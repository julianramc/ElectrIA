import type { Resultado } from '../resultado';
import { codificar, ESCALA, VARIABLES, type DatosSolares, type Variable } from './datosSolares';
import { posicionSolar } from './posicionSolar';

/** Lee un año de datos de la NSRDB traído por el usuario:
 *  - el CSV que entrega el NSRDB Viewer (formato SAM: una línea de nombres, una de datos del sitio, y las columnas), o
 *  - el JSON que escribe `tools/solar/nsrdb.py`.
 * Un hueco corto se interpola y se avisa; uno largo se rechaza. Nada se rellena en silencio. */

/** Hueco más largo que se interpola. Decisión de ElectrIA: más de tres horas ya cambia la forma del día. */
const HUECO_MAX_H = 3;
/** Parte del año que puede venir interpolada. Decisión de ElectrIA. */
const RELLENO_MAX_PCT = 5;
/** Un sensor marca hasta −4 W/m² de noche; menos que eso no es posible (BSRN, límites físicos: Long y Dutton, 2010). */
const NEGATIVO_POSIBLE_Wm2 = -4;
/** Año con el que se fecha un año típico, cuyos meses vienen de años distintos. No es bisiesto, como el dato. */
const ANIO_TIPICO = 2025;
const HORA_ms = 3600000;

interface Fila { t_ms: number; v: Record<Variable, number> }
type Origen = Omit<DatosSolares, 'formato' | 'inicio_utc' | 'paso_min' | 'avisos' | 'series'>;
type Leido = { filas: Fila[]; origen: Origen; zonaDatos_h: number };

const COLUMNAS: Record<Variable, { csv: string[]; json: string; nombre: string }> = {
  ghi_Wm2: { csv: ['ghi'], json: 'ghi', nombre: 'GHI' },
  dni_Wm2: { csv: ['dni'], json: 'dni', nombre: 'DNI' },
  dhi_Wm2: { csv: ['dhi'], json: 'dhi', nombre: 'DHI' },
  ambiente_C: { csv: ['temperature', 'air temperature'], json: 'air_temperature', nombre: 'Temperature' },
  viento_ms: { csv: ['wind speed'], json: 'wind_speed', nombre: 'Wind Speed' },
  albedo: { csv: ['surface albedo'], json: 'surface_albedo', nombre: 'Surface Albedo' }
};

class NoSirve extends Error {}
const no: (motivo: string) => never = (motivo) => { throw new NoSirve(motivo); };
const fecha = (t_ms: number, zona_h: number) => {
  const d = new Date(t_ms + zona_h * HORA_ms), dos = (x: number) => String(x).padStart(2, '0');
  return `${dos(d.getUTCDate())}/${dos(d.getUTCMonth() + 1)} a las ${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}`;
};
const cifra = (x: number) => x.toLocaleString('es-CO', { maximumFractionDigits: 1 });
const coordenada = (x: number) => x.toLocaleString('es-CO', { maximumFractionDigits: 2 });
const numero = (x: unknown) => (typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN);
const texto = (x: unknown) => (typeof x === 'string' && x.trim() !== '-' ? x.trim() : '');
/** Un lugar escrito a partir de lo que trae el archivo; si no trae nombre, sus coordenadas. */
const nombreSitio = (partes: unknown[], lat: number, lon: number) => partes.map(texto).filter(Boolean).join(', ').slice(0, 120) || `${coordenada(lat)}°, ${coordenada(lon)}°`;

function leerCsv(contenido: string, archivo: string): Leido {
  const lineas = contenido.split(/\r?\n/);
  const celdas = (i: number) => (lineas[i] ?? '').split(',').map((c) => c.trim());
  const nombres = celdas(0).map((c) => c.toLowerCase()), valores = celdas(1);
  const sitio = (n: string) => valores[nombres.indexOf(n)];
  const columnas = celdas(2).map((c) => c.toLowerCase());
  const lat = numero(sitio('latitude')), lon = numero(sitio('longitude')), altitud = numero(sitio('elevation')), zona = numero(sitio('time zone')), local = numero(sitio('local time zone'));
  if (![lat, lon, altitud, zona].every(Number.isFinite)) no('Al archivo le faltan las coordenadas, la altitud o la zona horaria del sitio.');
  const col = (alias: string[]) => alias.map((a) => columnas.indexOf(a)).find((i) => i >= 0) ?? -1;
  const [anio, mes, dia, hora, minuto] = ['year', 'month', 'day', 'hour', 'minute'].map((c) => col([c]));
  if ([anio, mes, dia, hora, minuto].some((i) => i < 0)) no('Al archivo le faltan las columnas de fecha y hora (Year, Month, Day, Hour, Minute).');
  const donde = Object.fromEntries(VARIABLES.map((k) => [k, col(COLUMNAS[k].csv)])) as Record<Variable, number>;
  const faltan = VARIABLES.filter((k) => donde[k] < 0).map((k) => COLUMNAS[k].nombre);
  if (faltan.length) no(`Al archivo le faltan estas columnas: ${faltan.join(', ')}. Márcalas al descargarlo de la NSRDB.`);

  const crudas = lineas.slice(3).filter((l) => l.replace(/[,\s]/g, '')).map((l) => l.split(','));
  const anios = new Set(crudas.map((f) => numero(f[anio])));
  const tipico = anios.size > 1;
  const filas = crudas
    .filter((f) => !(tipico && numero(f[mes]) === 2 && numero(f[dia]) === 29))
    .map((f): Fila => ({
      t_ms: Date.UTC(tipico ? ANIO_TIPICO : numero(f[anio]), numero(f[mes]) - 1, numero(f[dia]), numero(f[hora]), numero(f[minuto])) - zona * HORA_ms,
      v: Object.fromEntries(VARIABLES.map((k) => [k, numero(f[donde[k]])])) as Record<Variable, number>
    }));
  return {
    filas, zonaDatos_h: zona,
    origen: {
      sitio: nombreSitio([sitio('city'), sitio('state')], lat, lon), fuente: texto(sitio('source')) || 'NSRDB', version: texto(sitio('version')).replace(/^v/i, ''),
      tipo: tipico ? 'tipico' : 'real', conjunto: tipico ? 'TMY' : String([...anios][0] ?? ''), celda: Number.isFinite(numero(sitio('location id'))) ? numero(sitio('location id')) : undefined,
      latitud_deg: lat, longitud_deg: lon, altitud_m: altitud, zona_h: Number.isFinite(local) ? local : zona, alturaMedida_m: 2, archivo
    }
  };
}

function leerJson(contenido: string, archivo: string): Leido {
  let d: Record<string, unknown>;
  try { d = JSON.parse(contenido) as Record<string, unknown>; } catch { return no('El archivo está cortado o no es un JSON válido.'); }
  const c = (typeof d.celda === 'object' && d.celda !== null ? d.celda : {}) as Record<string, unknown>;
  const lat = numero(c.latitude), lon = numero(c.longitude), altitud = numero(c.elevation), zona = numero(c.timezone);
  if (!Array.isArray(d.time) || ![lat, lon, altitud, zona].every(Number.isFinite)) no('No reconozco este JSON: necesito el que escribe tools/solar/nsrdb.py.');
  const faltan = VARIABLES.filter((k) => !Array.isArray(d[COLUMNAS[k].json])).map((k) => COLUMNAS[k].json);
  if (faltan.length) no(`Al archivo le faltan estas variables: ${faltan.join(', ')}.`);
  const tipico = typeof d.anio !== 'number';
  const [, fuente = 'NSRDB', version = ''] = /^(.*?)\s*([\d.]+)?$/.exec(texto(d.fuente)) ?? [];
  return {
    zonaDatos_h: 0,
    filas: (d.time as unknown[]).map((t, i): Fila => ({
      t_ms: Date.parse(`${String(t).replace(' ', 'T')}Z`),
      v: Object.fromEntries(VARIABLES.map((k) => [k, numero((d[COLUMNAS[k].json] as unknown[])[i])])) as Record<Variable, number>
    })),
    origen: {
      sitio: nombreSitio([c.county, c.state], lat, lon), fuente: fuente || 'NSRDB', version, tipo: tipico ? 'tipico' : 'real', conjunto: String(d.anio ?? 'TMY'),
      celda: typeof d.gid === 'number' ? d.gid : undefined, latitud_deg: lat, longitud_deg: lon, altitud_m: altitud, zona_h: zona, alturaMedida_m: 2, archivo
    }
  };
}

/** Pone los datos en una rejilla sin saltos, corrige lo que se puede corregir y anota qué se hizo. */
function ordenar({ filas, origen, zonaDatos_h }: Leido): DatosSolares {
  const avisos: string[] = [];
  if (filas.length < 2 || filas.some((f) => !Number.isFinite(f.t_ms))) no('El archivo no trae fechas que se puedan leer.');
  filas.sort((a, b) => a.t_ms - b.t_ms);
  // El paso más repetido: una hora que falte no lo cambia.
  const pasos = new Map<number, number>();
  for (let i = 1; i < filas.length; i++) { const p = (filas[i].t_ms - filas[i - 1].t_ms) / 60000; pasos.set(p, (pasos.get(p) ?? 0) + 1); }
  if (pasos.has(0)) no('El archivo trae horas repetidas.');
  const paso_min = [...pasos].sort((a, b) => b[1] - a[1])[0][0];
  if (paso_min !== 60 && paso_min !== 30) no(`Los datos vienen cada ${cifra(paso_min)} minutos. Descárgalos cada 60 o cada 30.`);

  // El año completo en la hora en que está escrito el archivo: así también se ve lo que falte al comienzo o al final.
  const paso_ms = paso_min * 60000;
  const medio = filas[filas.length >> 1].t_ms, anio = new Date(medio + zonaDatos_h * HORA_ms).getUTCFullYear();
  const enero = Date.UTC(anio, 0, 1) - zonaDatos_h * HORA_ms, fin = Date.UTC(anio + 1, 0, 1) - zonaDatos_h * HORA_ms;
  const inicio_ms = enero + ((medio - enero) % paso_ms), n = Math.round((fin - enero) / paso_ms);
  const v = Object.fromEntries(VARIABLES.map((k) => [k, new Float64Array(n).fill(NaN)])) as Record<Variable, Float64Array>;
  let negativos = 0;
  for (const f of filas) {
    const i = (f.t_ms - inicio_ms) / paso_ms;
    if (!Number.isInteger(i)) no(`Las horas no van cada ${paso_min} minutos: revisa el ${fecha(f.t_ms, zonaDatos_h)}.`);
    if (i < 0 || i >= n) no('El archivo trae datos de más de un año. Descarga un solo año.');
    for (const k of VARIABLES) {
      let x = f.v[k];
      if (k.endsWith('_Wm2') && x < 0 && x >= NEGATIVO_POSIBLE_Wm2) { x = 0; negativos++; }
      if (x >= ESCALA[k].min && x <= ESCALA[k].max) v[k][i] = x; // fuera de rango o sin dato (−999): queda como hueco
    }
  }

  const rellenas = new Set<number>();
  for (const k of VARIABLES) {
    for (let i = 0; i < n; i++) {
      if (!Number.isNaN(v[k][i])) continue;
      let j = i;
      while (j < n && Number.isNaN(v[k][j])) j++;
      if ((j - i) * paso_min > HUECO_MAX_H * 60) no(`Faltan ${cifra(((j - i) * paso_min) / 60)} horas seguidas de ${COLUMNAS[k].nombre} desde el ${fecha(inicio_ms + i * paso_ms, zonaDatos_h)}. Se necesita el año completo.`);
      // Entre el dato anterior y el siguiente; en los extremos del año, con el que haya.
      const antes = i > 0 ? v[k][i - 1] : v[k][j], despues = j < n ? v[k][j] : antes;
      for (let m = i; m < j; m++) { v[k][m] = antes + ((despues - antes) * (m - i + 1)) / (j - i + 1); rellenas.add(m); }
      i = j;
    }
  }
  if (rellenas.size > (n * RELLENO_MAX_PCT) / 100) no(`Falta el ${cifra((rellenas.size / n) * 100)} % de los datos del año. Se acepta hasta el ${RELLENO_MAX_PCT} %.`);
  if (rellenas.size) avisos.push(rellenas.size === 1 ? 'Faltaba 1 dato del año. Se calculó con los de las horas vecinas.' : `Faltaban ${cifra(rellenas.size)} datos del año. Se calcularon con los de las horas vecinas.`);
  if (negativos) avisos.push(`Había radiación un poco menor que cero (ruido del sensor) y se tomó como cero. Valores corregidos: ${cifra(negativos)}.`);

  const noche_pct = energiaDeNoche_pct(origen, v.ghi_Wm2, inicio_ms, paso_ms);
  if (noche_pct > NOCHE_MAX_pct) no(`El ${cifra(noche_pct)} % de la radiación cae con el sol bajo el horizonte: la zona horaria o las coordenadas del archivo no corresponden a los datos.`);
  return {
    formato: 1, ...origen, inicio_utc: new Date(inicio_ms).toISOString().replace(':00.000Z', 'Z'), paso_min: paso_min as 30 | 60,
    ...(avisos.length ? { avisos } : {}),
    series: Object.fromEntries(VARIABLES.map((k) => [k, codificar(k, v[k])])) as Record<Variable, string>
  };
}

/** Con la hora bien puesta casi nada de la radiación llega con el sol oculto. Medido con el año típico de las 32 capitales: hasta
 * 0,012 % con la hora correcta y desde 0,44 % con una hora corrida. */
const NOCHE_MAX_pct = 0.2;

/** Un día de cada diez basta para notar una hora corrida. */
function energiaDeNoche_pct(o: Origen, ghi: Float64Array, inicio_ms: number, paso_ms: number): number {
  const porDia = 86400000 / paso_ms, lugar = { latitud_deg: o.latitud_deg, longitud_deg: o.longitud_deg, altitud_m: o.altitud_m };
  let noche = 0, total = 0;
  for (let i = 0; i < ghi.length; i++) {
    if (Math.floor(i / porDia) % 10 || ghi[i] <= 0) continue;
    total += ghi[i];
    if (posicionSolar(inicio_ms + i * paso_ms, lugar).cenitAparente_deg >= 90) noche += ghi[i];
  }
  return total ? (100 * noche) / total : 0;
}

/** Los datos listos para guardar en el proyecto. `valor: null` y el motivo en `advertencias` si el archivo no sirve. */
export function importarDatosSolares(contenido: string, archivo: string): Resultado<DatosSolares | null> {
  try {
    const limpio = contenido.replace(/^\uFEFF/, '');
    const leido = /^\s*\{/.test(limpio) ? leerJson(limpio, archivo)
      : /^\s*source,/i.test(limpio) ? leerCsv(limpio, archivo)
        : no('No reconozco el archivo. Necesito el CSV de la NSRDB con sus tres líneas de encabezado, o el JSON de tools/solar/nsrdb.py.');
    const valor = ordenar(leido);
    return { valor, pasos: [], advertencias: valor.avisos ?? [], referencias: [] };
  } catch (e) {
    if (!(e instanceof NoSirve)) throw e;
    return { valor: null, pasos: [], advertencias: [e.message], referencias: [] };
  }
}
