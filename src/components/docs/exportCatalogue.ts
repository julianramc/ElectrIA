import { tr } from '../../idioma';
import type { Project } from '../../types';
import type { CalcRun, StudyKey } from '../../calc/runs';
import type { PdfPage } from '../../util/files';
import { safeFileName } from '../../util/files';
import { buildDashboard } from '../../calc/dashboard';
import { calcPfc } from '../../calc/pfcCalc';
import { calcContainment } from '../../calc/containment';
import { disenoFv } from '../../calc/fv/proyecto';
import { sizeAll, trayPlanOf } from '../../calc/cableTray';
import { buildBom } from '../../calc/bom';
import { buildingInfoOf } from '../../calc/building';
import { riserVd } from '../../calc/busbar';
import { vdCandidates, vdRows, worstFinalCircuits } from '../../calc/voltageDrop';
import { isScheduleCircuit } from '../../calc/loadSchedule';
import { priceBom } from '../../model/priceList';
import { numberBom } from '../../model/boqRevisions';
import { currentRevision } from '../../model/revisions';
import { buildReportHtml } from '../../docs/calcReport';
import { buildSection, buildStudyReportHtml, defaultTitle, scopeOf, setupOf, type CalcData } from '../../docs/studyReport';
import { matchingType } from '../../docs/reportTypes';
import { pageFrame, reportDoc, type ReportMeta } from '../../docs/reportFrame';
import { buildVdReportHtml } from '../../docs/voltageDropReport';
import { pfcReportHtml } from '../../docs/pfcReport';
import { buildPvReportHtml, buildUpsReportHtml } from '../../docs/upsSolarReport';
import { containmentReportHtml } from '../../docs/containmentReport';
import { buildLightningReportHtml } from '../../docs/lightningReport';
import { buildSpecHtml, specPdfPage } from '../../docs/specReport';
import { lightningProtection } from '../../calc/lightningProtection';
import { buildTrayReportHtml } from '../../docs/trayReport';
import { buildLoadScheduleHtml } from '../../docs/loadScheduleDoc';
import { scheduleHtml, workbookHtml } from '../../docs/sheetPdf';
import { buildFormWorkbook } from '../../docs/formWorkbook';
import { cableSchedule, equipmentSchedule } from '../../docs/schedules';
import { buildDmFormHtml } from '../../docs/dmForm';
import { registerHtml, registerRows } from '../../docs/drawingRegister';
import { boqBookmarks, buildBoqHtml } from '../../docs/boqWorkbook';
import { buildVariationHtml } from '../../docs/variationReport';
import { buildSubmissionRegisterHtml } from '../../docs/submissionReport';
import { buildDashboardHtml } from '../../docs/dashboardPdf';
import { buildingSummaryHtml } from '../../docs/buildingSummary';
import { memoria } from '../../docs/memoria';
import { memoriaHtml } from '../../docs/memoriaHtml';
import { marcaDe, marcaParte, type Referencia } from '../../model/criterio';
import { projectNumber } from '../../model/projectNumber';

/** The export centre's catalogue: every PDF document the app makes from the saved project and the
 * last calculation run, in the seven groups of the PDF plan. Each entry is built by the same
 * functions as its own page, with the settings saved in the project. Drawings (SLD and circuit
 * sheets) and the issue package stay on their own pages: they need the drawing canvas. */

export const CATEGORIES = [
  tr('Engineering design reports'), tr('Electrical calculations'), tr('Electrical schedules'), tr('Authority submission forms'),
  tr('Electrical drawings'), tr('Commercial reports'), tr('Project and document management')
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface ExportContext {
  /** The project as edited now. */
  project: Project;
  /** The last calculation run (results), if any. */
  run?: CalcRun;
  /** Studies whose inputs changed since the run. */
  stale: StudyKey[];
}

/** El reporte solar con el mismo diseño y la misma energía que muestra la página. */
const informeFv = ({ project }: ExportContext) => { const { pv, r, anio, flujos, liquidacion, finanzas } = disenoFv(project); return buildPvReportHtml(project, pv, r, anio, flujos, liquidacion, finanzas); };

/** One PDF of a document (a document can be several, e.g. one load schedule per board). */
export interface ExportPart { title: string; file: string; html: string; page: PdfPage }

export interface CatalogueEntry {
  key: string;
  category: Category;
  title: string;
  description: string;
  /** Uses the calculation results: unavailable until the calculations are run and current. */
  needsRun?: boolean;
  /** Why the document cannot be made from this project (nothing to export), else undefined. */
  missing?: (c: ExportContext) => string | undefined;
  build: (c: ExportContext) => ExportPart[];
}

const A4 = (landscape = false, extra: PdfPage = {}): PdfPage => ({ pageSize: 'A4', landscape, ...extra });
const SELF = { cssPages: true, selfNumbered: true } as const;
const one = (title: string, file: string, html: string, page: PdfPage): ExportPart[] => [{ title, file, html, page }];
const name = (c: ExportContext, what: string) => safeFileName(`${c.project.name} - ${what}`);
/** The calculated project when the results are current, else the project as edited. */
const calc = (c: ExportContext) => (c.run && !c.stale.length ? c.run.project : c.project);

export const CATALOGUE: CatalogueEntry[] = [
  // 1. Engineering design reports
  { key: 'calc-report', category: tr('Engineering design reports'), title: tr('Calculation report'), needsRun: true,
    description: tr('Results summary, design basis and every calculation section — the same as Reports → Calc report.'),
    build: (c) => one(tr('Calculation report'), name(c, 'calculation report'), buildReportHtml({ ...calc(c), calcReportDocNo: c.project.calcReportDocNo }), A4(true, SELF)) },
  { key: 'study-report', category: tr('Engineering design reports'), title: tr('Study report (as set up)'), needsRun: true,
    description: tr('The study report with the studies, scope and document details chosen on Reports → Study reports. Single line diagrams are left out here — export from that page to include them.'),
    build: (c) => {
      const p = calc(c), run = c.run!;
      const setup = setupOf(c.project);
      const scope = scopeOf(p, setup);
      const data: CalcData = { project: run.project, results: run.results, earthing: run.earthing, selectivity: run.selectivity };
      const sections = setup.studies.map((k) => buildSection(k, data, scope));
      const title = setup.title || defaultTitle(setup.studies, matchingType(setup));
      const meta: ReportMeta = { title, docNo: setup.docNo, projectNo: setup.projectNo || projectNumber(c.project) || undefined, preparedBy: setup.preparedBy, checkedBy: setup.checkedBy, approvedBy: setup.approvedBy, issueStatus: setup.issueStatus };
      const opts = { designBasis: setup.designBasis !== false, results: setup.resultsSummary !== false, data, calculatedAt: run.at, current: true };
      const single = sections.length === 1;
      const make = (pages: Record<string, number>) => buildStudyReportHtml(p, scope, sections, meta, {}, { ...opts, pages });
      return one(title, name(c, title), make({}), single ? { cssPages: true, selfNumbered: true } : { cssPages: true, frame: pageFrame(reportDoc(p, meta)), paginate: make });
    } },

  // 2. Electrical calculations
  { key: 'voltage-drop', category: tr('Electrical calculations'), title: tr('Voltage drop calculation (whole system)'), needsRun: true,
    description: tr('Every panel-to-panel and equipment cable, with busbar risers and, if chosen, each DB’s worst final circuit.'),
    build: (c) => {
      const p = calc(c);
      const rows = [...vdRows(p, vdCandidates(p).map((f) => f.id)), ...(c.project.vdFinalCircuits ? worstFinalCircuits(p) : [])];
      const risers = (p.busRisers ?? []).map((r) => riserVd(p, r));
      return one(tr('Voltage drop calculation'), name(c, tr('voltage drop system')), buildVdReportHtml({ ...p, vdReportDocNo: c.project.vdReportDocNo }, rows, tr('Entire system'), risers), A4(true, SELF));
    } },
  { key: 'pfc-calc', category: tr('Electrical calculations'), title: tr('Power factor correction calculation'),
    description: tr('The standalone PFC calculator (Calculate → PFC calculator) as last entered.'),
    missing: (c) => (c.project.pfcCalc ? undefined : tr('No PFC calculation entered')),
    build: (c) => one(tr('Power factor correction'), name(c, tr('power factor correction')), pfcReportHtml(c.project, c.project.pfcCalc!, calcPfc(c.project.pfcCalc!)), A4(false, SELF)) },
  { key: 'ups', category: tr('Electrical calculations'), title: tr('UPS and battery sizing'),
    description: tr('Every UPS system on the UPS & battery page.'),
    missing: (c) => (c.project.upsSystems?.length ? undefined : tr('No UPS system entered')),
    build: (c) => one(tr('UPS and battery sizing'), name(c, tr('UPS and battery sizing')), buildUpsReportHtml(c.project, c.project.upsSystems!), A4(false, SELF)) },
  { key: 'specification', category: tr('Engineering design reports'), title: tr('Specification'),
    description: tr('The project specification as written on the Specification page: the included sections with their numbered clauses, values from the project filled in.'),
    missing: (c) => (c.project.spec?.sections.some((s) => s.included) ? undefined : tr('No specification written yet (Specification page)')),
    build: (c) => one(tr('Specification'), name(c, c.project.spec!.title), buildSpecHtml(c.project, c.project.spec!), specPdfPage(c.project, c.project.spec!)) },
  { key: 'lightning', category: tr('Electrical calculations'), title: tr('Lightning protection calculation'),
    description: tr('The Lightning protection page: inputs as entered, the four air termination methods, roof layout, down conductors, quantities and checks.'),
    missing: (c) => (!c.project.lightning || lightningProtection(c.project.lightning).invalid ? tr('No lightning protection study entered') : undefined),
    build: (c) => one(tr('Lightning protection'), name(c, tr('Lightning protection')), buildLightningReportHtml(c.project), A4(false, SELF)) },
  { key: 'solar', category: tr('Electrical calculations'), title: tr('Solar PV sizing'),
    description: tr('The PV array and inverters on the Solar PV page.'),
    missing: (c) => (c.project.pv ? undefined : tr('No PV system entered')),
    build: (c) => one(tr('Solar PV sizing'), name(c, tr('Solar PV sizing')), informeFv(c), A4(false, SELF)) },
  { key: 'containment', category: tr('Electrical calculations'), title: tr('Containment calculation'),
    description: tr('The tray / trunking / conduit / buried calculation as last entered.'),
    missing: (c) => (c.project.containmentCalc ? undefined : tr('No containment calculation entered')),
    build: (c) => one(tr('Containment calculation'), name(c, 'containment'), containmentReportHtml(c.project, c.project.containmentCalc!, calcContainment(c.project.containmentCalc!)), A4(false, SELF)) },

  // 3. Electrical schedules
  { key: 'load-schedules', category: tr('Electrical schedules'), title: tr('DB load distribution schedules'),
    description: tr('The DEWA load distribution schedule of every board with schedule circuits, one PDF each.'),
    missing: (c) => (c.project.feeders.some(isScheduleCircuit) ? undefined : tr('No board has schedule circuits')),
    build: (c) => c.project.boards.filter((b) => c.project.feeders.some((f) => f.boardId === b.id && isScheduleCircuit(f)))
      .map((b) => ({ title: tr`Load schedule — ${b.id}`, file: safeFileName(`${b.id}-load-schedule`), html: buildLoadScheduleHtml(c.project, b.id), page: A4(true, { cssPages: true }) })) },
  { key: 'cable-schedule', category: tr('Electrical schedules'), title: tr('Cable schedule'), needsRun: true,
    description: tr('Every cable in the installation.'),
    build: (c) => one(tr('Cable schedule'), name(c, 'cable schedule'), scheduleHtml(calc(c), cableSchedule(calc(c)), tr('Cable schedule')), A4(true, SELF)) },
  { key: 'equipment-schedule', category: tr('Electrical schedules'), title: tr('Equipment schedule'), needsRun: true,
    description: tr('Transformers and boards.'),
    build: (c) => one(tr('Equipment schedule'), name(c, 'equipment schedule'), scheduleHtml(calc(c), equipmentSchedule(calc(c)), tr('Equipment schedule')), A4(true, SELF)) },
  { key: 'tray-schedule', category: tr('Electrical schedules'), title: tr('Cable tray schedule'),
    description: tr('Every tray route with its cables, cross-section, summary and tray BOQ.'),
    missing: (c) => (c.project.trays?.routes.length ? undefined : tr('No tray routes entered')),
    build: (c) => one(tr('Cable tray schedule'), name(c, tr('cable tray schedule')), buildTrayReportHtml(c.project, trayPlanOf(c.project), sizeAll(c.project, trayPlanOf(c.project))), A4(true, SELF)) },

  // 4. Authority submission forms
  { key: 'md-forms', category: tr('Authority submission forms'), title: tr('Connected load, maximum demand and TCL forms'),
    description: tr('The DEWA forms of the whole project in one workbook PDF (layout as prescribed).'),
    build: (c) => one(tr('DEWA load forms'), name(c, tr('DEWA load forms')), workbookHtml(c.project, buildFormWorkbook(c.project), tr('DEWA load forms')), A4(true, { cssPages: true })) },
  { key: 'dm-form', category: tr('Authority submission forms'), title: tr('DM-D-013 substation areas'),
    description: tr('Minimum substation and LV room areas, one page per substation.'),
    missing: (c) => (c.project.substations?.length ? undefined : tr('No substation entered')),
    build: (c) => one(tr('DM-D-013 substation areas'), name(c, tr('DM-D-013 substation areas')), buildDmFormHtml(c.project, c.project.substations!), A4(false, { cssPages: true })) },

  // 5. Electrical drawings
  { key: 'drawing-register', category: tr('Electrical drawings'), title: tr('Drawing register'),
    description: tr('Every sheet with revision, date and status, and the issue history. The sheets themselves are exported from Reports → Drawings.'),
    missing: (c) => (c.project.drawingSet?.sheets.length ? undefined : tr('No drawing sheets set up')),
    build: (c) => {
      const set = c.project.drawingSet!, rev = currentRevision(c.project);
      return one(tr('Drawing register'), name(c, 'drawing register'), registerHtml(c.project, registerRows(set, [], rev?.id, c.project), rev?.id ?? '—', rev?.date ?? new Date().toISOString().slice(0, 10), set.issues, c.project.drawing?.company ?? c.project.info?.consultant ?? ''), A4(false, SELF));
    } },

  // 6. Commercial reports
  { key: 'boq', category: tr('Commercial reports'), title: tr('Bill of quantities'),
    description: tr('The full BOQ by tender section, priced from the project price list.'),
    build: (c) => {
      const bom = numberBom(priceBom(buildBom(c.project), c.project.priceList, c.project.boq), c.project.boqRevisions);
      const make = (pages: Record<string, number>) => buildBoqHtml(c.project, bom, c.project.priceList, false, pages);
      return one(tr('Bill of quantities'), name(c, 'BOQ'), make({}), A4(false, { ...SELF, paginate: make, bookmarks: boqBookmarks(bom) }));
    } },
  { key: 'boq-summary', category: tr('Commercial reports'), title: tr('BOQ summary'),
    description: tr('The BOQ grand summary only.'),
    build: (c) => {
      const bom = numberBom(priceBom(buildBom(c.project), c.project.priceList, c.project.boq), c.project.boqRevisions);
      return one(tr('BOQ summary'), name(c, tr('BOQ summary')), buildBoqHtml(c.project, bom, c.project.priceList, true), A4(false, SELF));
    } },
  { key: 'variations', category: tr('Commercial reports'), title: tr('Variation register'),
    description: tr('Every variation with its value and status.'),
    missing: (c) => (c.project.variations?.length ? undefined : tr('No variations recorded')),
    build: (c) => one(tr('Variation register'), name(c, tr('Variation register')), buildVariationHtml(c.project), A4(false, SELF)) },

  // 7. Project and document management
  { key: 'project-summary', category: tr('Project and document management'), title: tr('Project summary'), needsRun: true,
    description: tr('The one-page project dashboard: loads, transformers, studies and what is left to do.'),
    build: (c) => one(tr('Project summary'), name(c, 'project summary'), buildDashboardHtml(calc(c), buildDashboard(calc(c), c.run, c.stale)), A4(true, SELF)) },
  { key: 'building-summary', category: tr('Project and document management'), title: tr('Building summary'),
    description: tr('The load summary of every building.'),
    missing: (c) => (buildingInfoOf(c.project).buildings.length ? undefined : tr('No buildings set up')),
    build: (c) => one(tr('Building summary'), name(c, 'building summary'), buildingSummaryHtml(c.project, buildingInfoOf(c.project).buildings.map((b) => b.id)), A4(false, SELF)) },
  { key: 'submissions', category: tr('Project and document management'), title: tr('Submission register'),
    description: tr('Every document submitted, with responses and the comments log.'),
    missing: (c) => ((c.project.submissions?.length || c.project.drawingSet?.issues?.length) ? undefined : tr('Nothing submitted yet')),
    build: (c) => one(tr('Submission register'), name(c, tr('Submission register')), buildSubmissionRegisterHtml(c.project), A4(false, SELF)) }
];

/** Los formularios de Dubái: en perfil Colombia no se ofrecen. */
const DE_DUBAI: readonly string[] = ['md-forms', 'dm-form'];
/** Lo que cambia de cada documento en un proyecto de Colombia. */
const EN_COLOMBIA: Record<string, Partial<CatalogueEntry>> = {
  'calc-report': {
    title: 'Memoria de cálculo', description: 'Los cálculos del proyecto con sus pasos y sus normas, igual que en Documentos, Memoria de cálculo.', needsRun: undefined,
    build: (c) => one('Memoria de cálculo', name(c, 'memoria de calculo'), memoriaHtml(c.project, memoria(c.project, {}), c.project.calcReportDocNo), A4(false, SELF))
  },
  lightning: { description: 'La página de protección contra rayos: datos, métodos de captación, planta de la cubierta, bajantes, cantidades y revisiones.' },
  'load-schedules': { title: 'Cuadros de cargas', description: 'El cuadro de cargas de cada tablero con circuitos, un PDF por tablero.' }
};
/** Con qué otra norma trabaja un documento en perfil Colombia; undefined si ninguna. */
const MARCAS: Record<string, (p: Project) => Referencia | undefined> = {
  'study-report': (p) => marcaDe(p, 'study-reports'), 'pfc-calc': (p) => marcaDe(p, 'pfc'), ups: (p) => marcaDe(p, 'ups'), lightning: (p) => marcaDe(p, 'lightning'),
  solar: (p) => marcaParte(p, 'cadenas'), containment: (p) => marcaParte(p, 'canalizacion'), 'tray-schedule': (p) => marcaDe(p, 'cable-tray'), 'building-summary': (p) => marcaDe(p, 'building')
};
export const marcaDocumento = (e: Pick<CatalogueEntry, 'key'>, p: Project): Referencia | undefined => MARCAS[e.key]?.(p);

/** Los documentos que se ofrecen en este proyecto: en perfil IEC, todos y como siempre. */
export const catalogueOf = (p: Pick<Project, 'perfil'>): CatalogueEntry[] =>
  p.perfil === 'co' ? CATALOGUE.filter((e) => !DE_DUBAI.includes(e.key)).map((e) => ({ ...e, ...EN_COLOMBIA[e.key] })) : CATALOGUE;

/** Why an entry cannot be exported now, or undefined when it can. */
export function unavailable(e: CatalogueEntry, c: ExportContext): string | undefined {
  if (e.needsRun && !c.run) return tr('Run the calculations first (F5)');
  if (e.needsRun && c.stale.length) return tr('Results out of date — run the calculations (F5)');
  return e.missing?.(c);
}
