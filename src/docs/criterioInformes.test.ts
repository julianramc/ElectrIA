import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { torreColombia } from '../../tests/fixtures/torreColombia';
import { runCalculations } from '../calc/runs';
import { setPerfil } from '../calc/perfilActivo';
import { CATALOGUE, catalogueOf, marcaDocumento, unavailable, type ExportContext } from '../components/docs/exportCatalogue';
import { sampleProject } from '../data/sampleProject';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project, StudyReportKind } from '../types';
import { conceptReport, conceptReportHtml } from './conceptReport';
import { buildDesignBasis } from './designBasis';
import { buildFormWorkbook } from './formWorkbook';
import { buildLightningWorkbook } from './lightningWorkbook';
import { buildMdSheet } from './mdSheet';
import { panelScheduleDocs } from './panelScheduleDocs';
import { buildSection, METODO_NTC, scopeOf, sectionBasisHtml, setupOf } from './studyReport';

/** Los documentos de un proyecto de Colombia: sin formularios de Dubái, y con la marca donde el cálculo sigue otra norma. */

beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));
const contexto = (project: Project): ExportContext => ({ project, run: runCalculations(project), stale: [] });
const texto = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const sacar = (c: ExportContext) => catalogueOf(c.project).filter((e) => !unavailable(e, c)).map((e) => ({ e, t: e.build(c).map((p) => texto(p.html)).join(' ') }));

describe('el centro de exportación', () => {
  it('en Colombia saca todos los documentos sin nombrar a Dubái, y cada uno que lleva marca la imprime', () => {
    const docs = sacar(contexto(torreColombia()));
    expect(docs.length).toBeGreaterThanOrEqual(16);
    for (const { e, t } of docs) {
      expect(t, e.key).not.toMatch(/DEWA|Dubai|DM-D-013|ADDC/);
      const m = marcaDocumento(e, torreColombia());
      if (m && e.key !== 'study-report') expect(t, e.key).toContain(m.nota);
    }
    expect(docs.filter(({ e }) => marcaDocumento(e, torreColombia())).map(({ e }) => e.key).sort()).toEqual(['building-summary', 'containment', 'lightning', 'pfc-calc', 'solar', 'study-report', 'tray-schedule', 'ups']);
  });
  it('en Colombia la memoria es la de siempre en español, con RETIE y NTC 2050, y faltan los dos formularios', () => {
    const c = contexto(torreColombia()), lista = catalogueOf(c.project), memoria = lista.find((e) => e.key === 'calc-report')!;
    expect(memoria.title).toBe('Memoria de cálculo');
    expect(texto(memoria.build(c)[0].html)).toMatch(/Memoria de cálculo[\s\S]*NTC 2050/);
    expect(CATALOGUE.filter((e) => !lista.some((x) => x.key === e.key)).map((e) => e.key)).toEqual(['md-forms', 'dm-form']);
    expect(unavailable(memoria, { ...c, run: undefined })).toBeUndefined();
  });
  it('en perfil IEC es el catálogo de siempre, sin ninguna marca', () => {
    setPerfil(undefined);
    expect(catalogueOf(sampleProject)).toBe(CATALOGUE);
    for (const { e, t } of sacar(contexto({ ...sampleProject, lightning: torreColombia().lightning }))) expect(t, e.key).not.toMatch(/Criterio I(EC|EEE)|Valores típicos/);
  });
});

describe('las secciones de los informes', () => {
  const seccion = (p: Project, k: StudyReportKind) => { const run = runCalculations(p); return buildSection(k, { project: run.project, results: run.results, earthing: run.earthing, selectivity: run.selectivity }, scopeOf(p, setupOf(p))); };
  it('cortocircuito, falla a tierra, selectividad y transformadores llevan su marca; los cables no', () => {
    const p = torreColombia();
    for (const k of ['sc', 'earth', 'disc', 'sizing', 'pfc'] as const) {
      const s = seccion(p, k);
      expect(s.marca, k).toMatch(/^Criterio IEC\. /);
      expect(sectionBasisHtml(s), k).toContain('Criterio IEC. ');
    }
    expect(seccion(p, 'cable').marca).toBeUndefined();
    expect(seccion(sampleProject, 'sc').marca).toBeUndefined();
  });
  it('los cables dicen que salen de la Tabla 310.15(B)(16), y ya no de la IEC 60364-5-52', () => {
    expect(seccion(torreColombia(), 'cable').method).toEqual([METODO_NTC]);
    setPerfil(undefined);
    expect(seccion(sampleProject, 'cable').method[0]).toContain('IEC 60364-5-52');
  });
  it('las bases del diseño nombran la NTC 2050 y dejan la IEC como criterio', () => {
    const bases = (p: Project) => buildDesignBasis(p, (['cable', 'sc', 'earth'] as const).map((key) => ({ key, title: key, statuses: [] }))).standards.methods.map((m) => m.standard);
    expect(bases(torreColombia())).toEqual(['NTC 2050, Tabla 310.15(B)(16)', 'NTC 2050, 240.4 y 240.6(A)', 'NTC 2050, 110.9', 'NTC 2050, Tabla 250.122', 'IEC 60909-0 (criterio IEC)', 'IEC 60364-4-41 (criterio IEC)', 'IEC 60898-1 / IEC 60947-2 (criterio IEC)']);
    expect(bases(sampleProject)).toContain('IEC 60364-5-52');
  });
});

describe('los formularios heredados', () => {
  it('el cuadro de alimentadores dice el conductor de cada circuito, no cable armado', () => {
    const p = torreColombia(), s = buildMdSheet(p, p.boards[0].id), tipo = s.keys.indexOf('type'), dichos = new Set(s.data.map((r) => r[tipo]).filter((x) => typeof x === 'string' && x));
    expect([...dichos]).toContain('THHN/THWN-2');
    expect([...dichos].filter((x) => /SWA/.test(String(x)))).toEqual([]);
  });
  it('el paquete de Excel en Colombia trae solo cuadros de cargas; en IEC, los cuatro formularios', () => {
    const co = buildFormWorkbook(viviendaEjemplo()).worksheets.map((w) => w.name);
    expect(co.length).toBeGreaterThan(0);
    expect(co.every((n) => n.startsWith('Cuadro '))).toBe(true);
    setPerfil(undefined);
    expect(buildFormWorkbook(sampleProject).worksheets.length).toBeGreaterThan(buildFormWorkbook(sampleProject, { forms: ['db'] }).worksheets.length);
  });
  it('un formulario de Dubái pedido a propósito sale con su marca, y el paquete de emisión no lo trae', () => {
    const p = torreColombia(), hoja = buildFormWorkbook(p, { forms: ['md'], boardIds: [p.boards[0].id] }).worksheets[0], dicho: string[] = [];
    hoja.eachRow((r) => r.eachCell((c) => { if (typeof c.value === 'string') dicho.push(c.value); }));
    expect(dicho.some((x) => x.startsWith('Formato de Dubái. '))).toBe(true);
    expect(panelScheduleDocs(p, p.boards).filter((d) => d.kind === 'md')).toEqual([]);
    expect(panelScheduleDocs(sampleProject, sampleProject.boards).some((d) => d.kind === 'md')).toBe(true);
  });
  it('el informe de concepto no pone las áreas de la Municipalidad de Dubái', () => {
    const co = conceptReportHtml(conceptReport(torreColombia())), iec = conceptReportHtml(conceptReport({ ...sampleProject, substations: torreColombia().substations }));
    expect(co).not.toMatch(/Dubai|min\. /);
    expect(co).toContain('Libro 3, Título 4');
    expect(iec).toMatch(/Dubai Municipality DM-D-013/);
  });
  it('el Excel del pararrayos lleva la marca solo en Colombia', () => {
    const hojas = (p: Project) => { const v: string[] = []; buildLightningWorkbook(p).worksheets[0].eachRow((r) => { const c = r.getCell(1).value; if (typeof c === 'string') v.push(c); }); return v.join('\n'); };
    expect(hojas(torreColombia())).toContain('Criterio IEC. ');
    // El cebado no se ofrece en Colombia: su tabla no sale, y las bajantes salen de la separación, 100 m ÷ 10 m.
    const calculo = buildLightningWorkbook(torreColombia()).worksheets[1], filas = new Map<string, unknown>();
    calculo.eachRow((r) => filas.set(String(r.getCell(1).value), r.getCell(2).value));
    expect([...filas.keys()].filter((k) => /ESE/.test(k))).toEqual([]);
    expect(filas.get('Down conductors')).toMatchObject({ result: 10 });
    setPerfil(undefined);
    expect(hojas({ ...sampleProject, lightning: torreColombia().lightning })).not.toContain('Criterio IEC');
  });
});
