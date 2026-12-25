import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { torreColombia } from '../../tests/fixtures/torreColombia';
import { buildDashboard } from '../calc/dashboard';
import { setPerfil } from '../calc/perfilActivo';
import { projectReadiness, stageChecklist } from '../calc/projectReadiness';
import { runCalculations } from '../calc/runs';
import { sampleProject } from '../data/sampleProject';
import { quickPathsOf, QUICK_PATHS, workflowOf, WORKFLOW } from '../help/guide';
import { APP } from '../ia/app';
import type { Sesion } from '../ia/herramienta';
import { COMO, LUGARES } from '../ia/mapa';
import type { MainView } from '../views';
import { CRITERIO_ESTUDIO, CRITERIO_PARTE, CRITERIO_VISTA, marcaDe, marcaEstudio, marcaParte, marcaTexto, ocultaEn } from './criterio';
import { circuitIssues } from './projectQueries';

/** El criterio de cada página sale de revisar con qué norma calcula. El recorrido por la app real está en src/AppCriterio.test.tsx. */

const VISTAS = Object.keys(CRITERIO_VISTA) as MainView[], CO = { perfil: 'co' as const }, IEC = {};
beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));

describe('la lista de páginas con su criterio', () => {
  it('lo oculto son los dos formularios de otros países, y nada más', () => {
    expect(VISTAS.filter((v) => ocultaEn(CO, v))).toEqual(['substation-area', 'design-references']);
  });
  it('cada etiqueta dice qué norma usa y qué pasa en Colombia, en una nota corta', () => {
    const marcas = [...VISTAS.map((v) => marcaDe(CO, v)), ...Object.values(CRITERIO_PARTE), ...Object.values(CRITERIO_ESTUDIO)].filter((m) => !!m);
    expect(marcas.length).toBeGreaterThanOrEqual(20);
    for (const m of marcas) {
      expect(m.etiqueta.length, m.nota).toBeLessThanOrEqual(18);
      expect(m.corta.length, m.nota).toBeLessThanOrEqual(8);
      expect(m.nota.length, m.nota).toBeLessThanOrEqual(260);
      expect(m.nota, m.nota).toMatch(/\.$/);
    }
  });
  it('en perfil IEC no hay marcas ni páginas ocultas', () => {
    expect(VISTAS.filter((v) => marcaDe(IEC, v) || ocultaEn(IEC, v))).toEqual([]);
    expect(marcaParte(IEC, 'falla-tierra')).toBeUndefined();
    expect(marcaEstudio(IEC, 'pfc')).toBeUndefined();
    expect(marcaTexto(undefined)).toBe('');
  });
  it('la marca en una línea lleva la etiqueta y su nota', () => {
    expect(marcaTexto(marcaDe(CO, 'ups'))).toMatch(/^Criterio IEEE\. La batería .*700\.12\(A\)/);
    expect(marcaTexto(marcaParte(CO, 'falla-tierra'))).toMatch(/^Criterio IEC\. Los tiempos de 0,4 s y 5 s/);
    expect(marcaTexto(marcaEstudio(CO, 'sc'))).toMatch(/^Criterio IEC\. .*IEC 60909.*3\.3\.1\.1/);
  });
});

describe('nada lleva a una página oculta', () => {
  it('ni la ayuda ni la lista de cada etapa', () => {
    const p = torreColombia(), run = runCalculations(p), d = buildDashboard(p, run, []);
    const idas = [...workflowOf(p).map((s) => s.go), ...quickPathsOf(p).map((q) => q.go), ...stageChecklist(p, d, run, []).flatMap((s) => s.checks.map((c) => c.go))];
    expect(idas.filter((v) => v && VISTAS.includes(v as MainView) && ocultaEn(p, v as MainView))).toEqual([]);
    expect(projectReadiness(p, d, run).length).toBeGreaterThan(0);
    expect(JSON.stringify([workflowOf(p), quickPathsOf(p)])).not.toMatch(/DEWA|ADDC|Substation area|\(DM\)/);
  });
  it('en perfil IEC la ayuda es la de siempre', () => {
    expect(workflowOf(IEC)).toBe(WORKFLOW);
    expect(quickPathsOf(IEC)).toBe(QUICK_PATHS);
    const p = sampleProject, d = buildDashboard(p, undefined, []);
    expect(stageChecklist(p, d).flatMap((s) => s.checks.map((c) => c.go))).toContain('substation-area');
  });
  it('el ingeniero junior no ofrece ninguna, y si preguntan por Dubái dice dónde quedó', async () => {
    expect(LUGARES.filter((l) => l.vista !== 'settings' && ocultaEn(CO, l.vista))).toEqual([]);
    const r = await APP[0].usar({ tema: 'los formularios de DEWA' }, { pregunta: '¿dónde están los formularios de DEWA?' } as Sesion, []);
    expect(r.lista).toContain('perfil IEC');
    expect(COMO.find((c) => c.tema.includes('dewa'))?.pasos).toBe(r.lista);
  });
});

describe('el ingeniero junior avisa cuando una pantalla sigue otra norma', () => {
  const pedir = async (tema: string, proyecto?: Sesion['proyecto']) => APP[0].usar({ tema }, { pregunta: tema, proyecto } as Sesion, []);
  it('al decir dónde está el pararrayos, dice también que es criterio IEC', async () => {
    const r = await pedir('protección contra rayos', torreColombia());
    expect(r.lista).toContain('«Protección contra rayos»');
    expect(r.lista).toContain('Criterio IEC. El método sale de la IEC 62305-3');
    expect(r.paraModelo).toContain('Ojo: Criterio IEC');
  });
  it('lo que ya sigue el RETIE sale sin aviso', async () => {
    expect((await pedir('acometida', torreColombia())).lista).not.toMatch(/Criterio|Valores típicos/);
  });
  it('en un proyecto IEC no avisa nada', async () => {
    expect((await pedir('protección contra rayos', sampleProject)).lista).not.toContain('Criterio IEC');
  });
});

describe('la falla a tierra de la IEC 60364-4-41 en Colombia', () => {
  // La torre tiene circuitos que no despejan en 0,4 s: la IEC los reprueba, y el RETIE y la NTC 2050 no piden ese tiempo.
  it('avisa en el resumen y en los circuitos, y no cuenta como incumplimiento', () => {
    const p = torreColombia(), run = runCalculations(p), lentos = run.earthing.filter((r) => r.disconnection === 'bad' && !r.lengthMissing);
    expect(lentos.length).toBeGreaterThan(0);
    expect(run.earthing.filter((r) => r.status === 'bad' && !r.lengthMissing)).toEqual([]);
    const todo = buildDashboard(p, run, []).todo.filter((t) => t.go?.view === 'earthing');
    expect(todo.map((t) => t.status)).toEqual(['warn']);
    expect(todo[0].text).toContain('criterio IEC');
    const suyos = circuitIssues(run, 'all').filter((c) => c.issues.some((i) => i.startsWith('criterio IEC')));
    expect(suyos.length).toBeGreaterThan(0);
  });
  it('sin la longitud del circuito sigue en rojo: falta un dato, no un tiempo', () => {
    const p = torreColombia(), q = { ...p, feeders: p.feeders.map((f, i) => (i === 0 ? { ...f, lengthM: NaN } : f)) };
    expect(runCalculations(q).earthing.filter((r) => r.lengthMissing).map((r) => r.status)).toEqual(['bad']);
  });
  it('en perfil IEC sigue reprobando', () => {
    setPerfil(undefined);
    const p = { ...sampleProject, feeders: sampleProject.feeders.map((f) => ({ ...f, lengthM: f.lengthM * 8 })) }, run = runCalculations(p);
    const lentos = run.earthing.filter((r) => r.disconnection === 'bad');
    expect(lentos.length).toBeGreaterThan(0);
    expect(lentos.every((r) => r.status === 'bad')).toBe(true);
  });
});
