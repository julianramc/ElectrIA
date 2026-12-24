import { describe, expect, it } from 'vitest';
import { cargarCiudad } from '../../data/radiacion';
import { abrirDatosSolares, resumenRadiacion, type DatosSolares } from './datosSolares';
import { importarDatosSolares } from './importarSolar';

/** Los archivos de prueba se arman con el año típico de Medellín y el encabezado de un CSV real de la NSRDB 4.0.1 (el de las
 * pruebas de pvlib, `tests/data/test_read_psm4.csv`). El total esperado es el de la descarga original: 1.836,683 kWh/m². */
const ANUAL = 1836.683;
const medellin = await cargarCiudad('medellin');
const { serie } = abrirDatosSolares(medellin);
const s = serie!;
type Fila = [t_ms: number, ghi: number, dni: number, dhi: number, ta: number, v: number, alb: number];
const FILAS: Fila[] = Array.from({ length: s.n }, (_, i) => [s.inicio_ms + i * s.paso_ms, s.ghi_Wm2[i], s.dni_Wm2[i], s.dhi_Wm2[i], s.ambiente_C[i], s.viento_ms[i], s.albedo[i]]);
const COLUMNAS = 'Year,Month,Day,Hour,Minute,GHI,DNI,DHI,Temperature,Wind Speed,Surface Albedo';

function csv(filas: Fila[], { zona = 0, anioDe = (f: Date) => f.getUTCFullYear(), columnas = COLUMNAS } = {}): string {
  return ['Source,Location ID,City,State,Country,Latitude,Longitude,Time Zone,Elevation,Local Time Zone,GHI Units,Version',
    `NSRDB,1194865,-,-,-,6.25,-75.54,${zona},1606,-5,w/m2,4.0.1`, columnas,
    ...filas.map(([t, ...v]) => { const f = new Date(t + zona * 3600000); return [anioDe(f), f.getUTCMonth() + 1, f.getUTCDate(), f.getUTCHours(), f.getUTCMinutes(), ...v].join(','); })].join('\r\n');
}
const leer = (texto: string) => importarDatosSolares(texto, 'sitio.csv');
const anual = (d: DatosSolares | null) => resumenRadiacion(d!).valor!.anual_kWhm2;

describe('CSV de la NSRDB', () => {
  it('lee un año completo con todos sus datos de origen', () => {
    const r = leer(csv(FILAS));
    expect(r.advertencias).toEqual([]);
    expect(r.valor).toMatchObject({
      sitio: '6,25°, -75,54°', fuente: 'NSRDB', version: '4.0.1', tipo: 'real', conjunto: '2025', celda: 1194865, latitud_deg: 6.25, longitud_deg: -75.54,
      altitud_m: 1606, zona_h: -5, inicio_utc: '2025-01-01T00:30Z', paso_min: 60, alturaMedida_m: 2, archivo: 'sitio.csv'
    });
    expect(r.valor!.series).toEqual(medellin.series);
    expect(anual(r.valor)).toBeCloseTo(ANUAL, 3);
  });
  it('reconoce un año típico: cada mes viene de un año distinto y se quita el 29 de febrero', () => {
    const bisiesto = FILAS.filter(([t]) => new Date(t).toISOString().startsWith('2025-02-28')).map(([t, ...v]): Fila => [t + 86400000, ...v]);
    const texto = csv([...FILAS], { anioDe: (f) => 2004 + f.getUTCMonth() }) + '\r\n' + csv(bisiesto).split('\r\n').slice(3).map((l) => l.replace('2025,3,1,', '2004,2,29,')).join('\r\n');
    const r = leer(texto);
    expect(r.valor).toMatchObject({ tipo: 'tipico', conjunto: 'TMY', inicio_utc: '2025-01-01T00:30Z' });
    expect(anual(r.valor)).toBeCloseTo(ANUAL, 3);
  });
  it('en hora de Colombia da los mismos instantes que en UTC', () => {
    // El año local empieza cinco horas después: esas horas, de noche, pasan al final.
    const local = FILAS.map(([t, ...v]): Fila => [t < Date.UTC(2025, 0, 1, 5) ? t + 365 * 86400000 : t, ...v]);
    const r = leer(csv(local, { zona: -5 }));
    expect(r.valor!.inicio_utc).toBe('2025-01-01T05:30Z');
    expect(anual(r.valor)).toBeCloseTo(ANUAL, 3);
    const otra = abrirDatosSolares(r.valor!).serie!;
    expect(otra.ghi_Wm2[1000]).toBe(s.ghi_Wm2[1005]);
  });
  it('rechaza un archivo con la zona horaria mal puesta', () => {
    const r = leer(csv(FILAS).replace('-75.54,0,1606', '-75.54,-5,1606'));
    expect(r.valor).toBeNull();
    expect(r.advertencias[0]).toContain('zona horaria');
    expect(leer(csv(FILAS).replace('-75.54,0,1606', '-75.54,1,1606')).valor).toBeNull(); // una sola hora
  });
  it('un hueco de tres horas se interpola y se avisa', () => {
    // 2 de enero, 14:30 a 16:30 UTC. La recta entre los datos de las 13:30 y las 17:30.
    const i = 24 + 14, r = leer(csv(FILAS.filter((_, k) => k < i || k > i + 2)));
    expect(r.advertencias).toEqual(['Faltaban 3 datos del año. Se calcularon con los de las horas vecinas.']);
    expect(r.valor!.avisos).toEqual(r.advertencias);
    const g = abrirDatosSolares(r.valor!).serie!.ghi_Wm2, [a, b] = [s.ghi_Wm2[i - 1], s.ghi_Wm2[i + 3]];
    expect([g[i], g[i + 1], g[i + 2]]).toEqual([a + (b - a) / 4, a + (b - a) / 2, a + (3 * (b - a)) / 4].map(Math.round));
  });
  it('un valor −999 es un dato que falta, no una radiación negativa', () => {
    const f = FILAS.map((x, k): Fila => (k === 40 ? [x[0], -999, ...x.slice(2)] as Fila : x));
    expect(leer(csv(f)).advertencias).toEqual(['Faltaba 1 dato del año. Se calculó con los de las horas vecinas.']);
  });
  it('rechaza un hueco de cuatro horas y dice dónde está', () => {
    const r = leer(csv(FILAS.filter((_, k) => k < 38 || k > 41)));
    expect(r.valor).toBeNull();
    expect(r.advertencias[0]).toContain('Faltan 4 horas seguidas de GHI desde el 02/01 a las 14:30');
  });
  it('rechaza un año al que le falta el final', () => {
    expect(leer(csv(FILAS.slice(0, 8000))).advertencias[0]).toContain('Faltan 760 horas');
  });
  it('rechaza demasiados huecos cortos', () => {
    expect(leer(csv(FILAS.filter((_, k) => k % 10 !== 5))).advertencias[0]).toContain('Falta el 10 % de los datos');
  });
  it('un negativo pequeño es ruido del sensor y se toma como cero', () => {
    const f = FILAS.map((x, k): Fila => (k === 30 || k === 31 ? [x[0], -2, ...x.slice(2)] as Fila : x));
    const r = leer(csv(f));
    expect(r.advertencias[0]).toContain('Valores corregidos: 2.');
    expect(abrirDatosSolares(r.valor!).serie!.ghi_Wm2[30]).toBe(0);
  });
  it('acepta datos cada media hora sin contar doble la energía', () => {
    const medias = FILAS.flatMap(([t, ...v]): Fila[] => [[t - 900000, ...v], [t + 900000, ...v]]);
    const r = leer(csv(medias));
    expect(r.valor).toMatchObject({ paso_min: 30, inicio_utc: '2025-01-01T00:15Z' });
    expect(anual(r.valor)).toBeCloseTo(ANUAL, 3);
  });
  it('dice qué columna falta', () => {
    expect(leer(csv(FILAS, { columnas: COLUMNAS.replace('Surface Albedo', 'Pressure') })).advertencias[0]).toContain('faltan estas columnas: Surface Albedo');
  });
  it.each([['', 'No reconozco'], ['hola,mundo', 'No reconozco'], ['{"time":', 'cortado'], ['{"a":1}', 'No reconozco este JSON'], [csv(FILAS.slice(0, 1)), 'fechas'], [csv([...FILAS, FILAS[9]]), 'repetidas'],
    [csv(FILAS.filter((_, k) => k % 3 === 0)), 'cada 180 minutos'], [csv(FILAS).replace('6.25,-75.54', ',-75.54'), 'coordenadas']])('explica por qué no sirve (%#)', (texto, motivo) => {
    const r = leer(texto);
    expect(r.valor).toBeNull();
    expect(r.advertencias[0]).toContain(motivo);
  });
});

describe('JSON de tools/solar/nsrdb.py', () => {
  const json = (anio: string | number) => JSON.stringify({
    fuente: 'NSRDB GOES 4.0.0', anio, gid: 1194865, celda: { latitude: 6.25, longitude: -75.54, elevation: 1606, timezone: -5, country: 'Colombia', state: 'Antioquia', county: 'Medellín' },
    time: FILAS.map(([t]) => new Date(t).toISOString().slice(0, 19).replace('T', ' ')),
    ghi: FILAS.map((f) => f[1]), dni: FILAS.map((f) => f[2]), dhi: FILAS.map((f) => f[3]), air_temperature: FILAS.map((f) => f[4]), wind_speed: FILAS.map((f) => f[5]), surface_albedo: FILAS.map((f) => f[6])
  });
  it('lee el año típico y el año real', () => {
    const r = importarDatosSolares(json('TMY 2025'), 'medellin.json');
    expect(r.valor).toMatchObject({ sitio: 'Medellín, Antioquia', fuente: 'NSRDB GOES', version: '4.0.0', tipo: 'tipico', conjunto: 'TMY 2025', celda: 1194865, zona_h: -5 });
    expect(r.valor!.series).toEqual(medellin.series);
    expect(importarDatosSolares(json(2025), 'x.json').valor).toMatchObject({ tipo: 'real', conjunto: '2025' });
  });
  it('dice qué variable falta', () => {
    expect(importarDatosSolares(json(2025).replace('"wind_speed"', '"viento"'), 'x.json').advertencias[0]).toContain('wind_speed');
  });
});
