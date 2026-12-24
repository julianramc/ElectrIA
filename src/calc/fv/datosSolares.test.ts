import { describe, expect, it } from 'vitest';
import medellin from '../../data/radiacion/medellin.json';
import { cargarCiudad, CIUDADES } from '../../data/radiacion';
import { checkProjectShape, projectInputIssues } from '../../model/projectValidate';
import { migrateProject } from '../../model/projectMigrate';
import { diffProjects } from '../../model/revisions';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { Project } from '../../types';
import { abrirDatosSolares, codificar, decodificar, resumenRadiacion, VARIABLES, type DatosSolares } from './datosSolares';
import referencia from './medellin.pvlib.json';

const MEDELLIN = medellin as DatosSolares;
const vivienda: Project = viviendaEjemplo();
const abrirArchivo = (texto: string) => migrateProject(checkProjectShape(JSON.parse(texto)));

describe('datos que trae la app', () => {
  it('Medellín suma 1.837 kWh/m² al año', () => {
    // Suma directa del archivo de la NSRDB con numpy (tools/solar/nsrdb.py): 1.836,683.
    const r = resumenRadiacion(MEDELLIN);
    expect(r.valor!.anual_kWhm2).toBeCloseTo(1836.683, 3);
    expect(r.valor!.mensual_kWhm2.reduce((a, b) => a + b)).toBeCloseTo(1836.683, 3);
    expect(r.valor!.horasSolPico_h).toBeCloseTo(1836.683 / 365, 6);
    // Mínimo y máximo de air_temperature en el mismo archivo.
    expect([r.valor!.ambienteMin_C, r.valor!.ambienteMax_C]).toEqual([13.1, 25.5]);
  });
  it('tiene los mismos datos que la descarga original, en el mismo minuto', () => {
    // 288 horas guardadas en la 2.1 por otro programa (tools/solar/referencia_pvlib.py).
    const { serie: s } = abrirDatosSolares(MEDELLIN);
    for (const [t, ...esperado] of referencia.horas) {
      const i = (Date.parse(`${(t as string).replace(' ', 'T')}Z`) - s!.inicio_ms) / s!.paso_ms;
      expect(VARIABLES.map((k) => s![k][i])).toEqual(esperado);
    }
  });
  it.each([['bogota', 1666], ['barranquilla', 2109], ['quibdo', 1554], ['valledupar', 2203]])('%s suma %d kWh/m² al año', async (id, anual) => {
    expect(Math.round(resumenRadiacion(await cargarCiudad(id)).valor!.anual_kWhm2)).toBe(anual); // numpy, tools/solar/ciudades.py
  });
  it('las 32 capitales abren, están en Colombia y llevan su nombre', async () => {
    expect(CIUDADES).toHaveLength(32);
    for (const c of CIUDADES) {
      const d = await cargarCiudad(c.id);
      expect(abrirDatosSolares(d).error).toBeUndefined();
      expect(d.sitio).toBe(c.sitio);
      expect(d.latitud_deg > -4.3 && d.latitud_deg < 13.5 && d.longitud_deg > -82 && d.longitud_deg < -66.8 && d.zona_h === -5).toBe(true);
    }
  });
});

describe('formato', () => {
  it('codifica 12 bits en dos letras', () => {
    // A mano: 1080 = 16 × 64 + 56 → Q4; (25,5 + 100) × 10 = 1255 = 19 × 64 + 39 → Tn; 0,17 × 100 = 17 → AR.
    expect(codificar('ghi_Wm2', [0, 1080])).toBe('AAQ4');
    expect(codificar('ambiente_C', [25.5])).toBe('Tn');
    expect(codificar('albedo', [0.17])).toBe('AR');
  });
  it('vuelve al mismo número en todo el rango', () => {
    const v = Array.from({ length: 1701 }, (_, i) => (i - 1000) / 10);
    expect([...decodificar('ambiente_C', codificar('ambiente_C', v))!]).toEqual(v);
  });
  it('no acepta valores imposibles ni texto ajeno', () => {
    expect(() => codificar('ghi_Wm2', [-1])).toThrow('no cabe');
    expect(() => codificar('ghi_Wm2', [NaN])).toThrow('no cabe');
    expect(decodificar('ghi_Wm2', '__')).toBeUndefined(); // 4.095 W/m²
    expect(decodificar('ghi_Wm2', 'A')).toBeUndefined();
    expect(decodificar('ghi_Wm2', 'Añ')).toBeUndefined();
  });
  it('dice qué está mal en unos datos dañados', () => {
    const con = (x: object) => abrirDatosSolares({ ...MEDELLIN, ...x } as DatosSolares).error;
    expect(con({ formato: 2 })).toContain('más nueva');
    expect(con({ latitud_deg: 'x' })).toContain('de qué sitio');
    expect(con({ inicio_utc: '' })).toContain('a qué hora');
    expect(con({ series: { ...MEDELLIN.series, ghi_Wm2: 'AAAA' } })).toContain('dañados');
    expect(con({ series: { ...MEDELLIN.series, viento_ms: 5 } })).toContain('dañados');
    expect(abrirDatosSolares(null as unknown as DatosSolares).error).toContain('incompletos');
    expect(resumenRadiacion({ ...MEDELLIN, formato: 2 } as unknown as DatosSolares).valor).toBeNull();
  });
});

describe('dentro del proyecto', () => {
  it('guarda, cierra y abre sin cambiar un dato', () => {
    const texto = JSON.stringify({ ...vivienda, radiacion: MEDELLIN }, null, 2);
    const p = abrirArchivo(texto);
    expect(p.radiacion).toEqual(MEDELLIN);
    expect(resumenRadiacion(p.radiacion!).valor!.anual_kWhm2).toBeCloseTo(1836.683, 3);
    expect(projectInputIssues(p)).toEqual(projectInputIssues(abrirArchivo(JSON.stringify(vivienda))));
    // El proyecto crece unos 105 KB: 6 variables × 8.760 horas × 2 letras.
    expect(texto.length - JSON.stringify(vivienda, null, 2).length).toBeLessThan(107_000);
  });
  it('un proyecto sin datos de radiación abre igual que antes', () => {
    const p = abrirArchivo(JSON.stringify(vivienda));
    expect(p.radiacion).toBeUndefined();
    expect('radiacion' in p).toBe(false);
  });
  it('un proyecto con los datos dañados abre y lo dice en la lista de pendientes', () => {
    const p = abrirArchivo(JSON.stringify({ ...vivienda, radiacion: { ...MEDELLIN, series: {} } }));
    expect(projectInputIssues(p).filter((i) => i.go?.view === 'solar').map((i) => i.text)).toEqual(['Los datos de radiación del proyecto están dañados. Vuelve a cargarlos.']);
  });
  it('comparar revisiones dice qué sitio cambió, sin volcar las series', async () => {
    const cambios = diffProjects({ ...vivienda, radiacion: MEDELLIN }, { ...vivienda, radiacion: await cargarCiudad('bogota') }).changes.flatMap((c) => c.fields);
    expect(cambios).toContainEqual(expect.objectContaining({ from: 'Medellín, Antioquia', to: 'Bogotá D. C.' }));
    expect(Math.max(...cambios.map((f) => f.to.length))).toBeLessThan(100);
  });
});
