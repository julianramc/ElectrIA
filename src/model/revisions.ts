import { tr } from '../idioma';
import { boardDemandKw } from '../calc/electrical';
import { circuitRef, isScheduleCircuit, loadItemsText } from '../calc/loadSchedule';
import type { Board, CircuitLoadItem, Feeder, Project, ProjectInfo, Revision, SpareWay } from '../types';
import { fmtDate } from '../util/format';
import { BOARD_CLASS, CLASS_LABEL, DESIGN_CLASSES, FEEDER_CLASS, INFO_ENGINEERING, PROJECT_CLASS, type ChangeClass } from './changeClass';
import { leafChanges, pairText, same, type FieldChange } from './datasetDiff';
import { withEarthPitIds } from './earthingPlan';

/** Revisions: an issued copy of the project (Rev A, B, C…) kept inside the
 * project file, to compare with the current design or go back to. */

/** The project as frozen in a revision: everything except the revision
 * histories themselves (design and BOQ), the variation account and the submissions. */
export type Snapshot = Omit<Project, 'revisions' | 'boqRevisions' | 'variations' | 'submissions' | 'submissionDays'>;

const jsonClone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export const snapshotOf = (p: Project): Snapshot => {
  const { revisions: _omit, boqRevisions: _boq, variations: _vo, submissions: _sub, submissionDays: _days, ...rest } = p;
  return jsonClone(rest);
};

/** A, B, … Z, then AA, AB… */
export function nextRevisionId(project: Project): string {
  const n = project.revisions?.length ?? 0;
  let s = '';
  for (let i = n + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

export function issueRevision(project: Project, r: { description: string; by?: string; date?: string }): Project {
  const rev: Revision = {
    id: nextRevisionId(project),
    date: r.date ?? new Date().toISOString().slice(0, 10),
    description: r.description.trim(),
    by: r.by?.trim() || undefined,
    snapshot: snapshotOf(project)
  };
  return { ...project, revisions: [...(project.revisions ?? []), rev] };
}

/** The latest issued revision, or undefined before the first issue. */
export const currentRevision = (p: Project): Revision | undefined => p.revisions?.[p.revisions.length - 1];

/** Whether the design (engineering values or drawings and documents) changed since the latest revision was
 * issued. Pricing, project details and numbers the app assigns by itself do not count. */
export function changedSinceRevision(p: Project): boolean {
  const rev = currentRevision(p);
  if (!rev) return false;
  return diffProjects(rev.snapshot, p).changes.some((c) => DESIGN_CLASSES.includes(c.class));
}

/** How many changes of each kind there are since the latest revision (for "what changed" summaries). */
export function changeCountsSinceRevision(p: Project): Record<ChangeClass, number> | undefined {
  const rev = currentRevision(p);
  return rev ? countByClass(diffProjects(rev.snapshot, p)) : undefined;
}

/** Replaces the design with a revision's copy; the revision history is kept (restoring is itself undoable by
 * restoring a later revision). What belongs to the project rather than to the design is kept as it is now: its
 * name, status, tags, notes, scope, baseline, identity, dates and the app's own bookkeeping — restoring Rev A must
 * not turn an approved job back into "design" or change which project it is. Engineering inputs held in the form
 * details (demand factor, built-up area) are restored. */
export function restoreRevision(project: Project, id: string): Project {
  const rev = project.revisions?.find((r) => r.id === id);
  if (!rev) return project;
  const snap = jsonClone(rev.snapshot);
  const kept: Partial<Record<keyof Project, unknown>> = {};
  for (const k of Object.keys(PROJECT_CLASS) as (keyof Project)[]) {
    if (PROJECT_CLASS[k] === 'admin' || PROJECT_CLASS[k] === 'bookkeeping') kept[k] = project[k];
  }
  const info: ProjectInfo = { ...(project.info ?? {}) };
  const was: ProjectInfo = snap.info ?? {};
  const infoUpdates: Partial<Record<keyof ProjectInfo, unknown>> = {};
  for (const k of INFO_ENGINEERING) {
    if (was[k] === undefined) delete info[k];
    else infoUpdates[k] = was[k];
  }
  Object.assign(info, infoUpdates);
  const out: Project = { ...snap, revisions: project.revisions };
  Object.assign(out, kept);
  out.info = Object.keys(info).length ? info : undefined;
  out.revisions = project.revisions;
  return out;
}

/** Text for the form headers, e.g. "REV B · 2026-09-27". */
/** The current revision, or — before the first issue — the letter that issue will get, marked draft. */
export function revisionStamp(p: Project): string {
  const rev = currentRevision(p);
  return rev ? `REV ${rev.id} · ${fmtDate(rev.date)}` : tr`REV ${nextRevisionId(p)} (draft)`;
}

// ---- Comparison ----

export interface Change {
  kind: 'added' | 'removed' | 'changed';
  what: 'project' | 'board' | 'feeder' | 'circuit' | 'ups' | 'earthing' | 'sheet' | 'drawing' | 'commercial' | 'details';
  id: string;
  /** e.g. "DB-GF1 R3 (Cooker)" */
  label: string;
  /** Board it belongs to, for grouping. */
  boardId?: string;
  fields: FieldChange[];
  /** What kind of change it is (engineering, drawings, commercial, project details). */
  class: ChangeClass;
}

export interface Diff {
  changes: Change[];
  /** Connected demand (kW) per board that exists in either, before → after. */
  boardKw: { boardId: string; from: number; to: number }[];
}

export const countByClass = (d: Diff): Record<ChangeClass, number> => {
  const out: Record<ChangeClass, number> = { engineering: 0, drawing: 0, commercial: 0, admin: 0, bookkeeping: 0 };
  for (const c of d.changes) out[c.class]++;
  return out;
};

type Fields<T> = [keyof T & string, string][];

/** Circuit fields compared, with the name shown. Every field of the model that is not an identifier or app bookkeeping
 * has a line here (a test checks this against the classification in changeClass.ts). */
export const FEEDER_FIELDS: Fields<Feeder> = [
  ['name', tr('Name')], ['room', tr('Room')], ['points', tr('Points')], ['loadItems', tr('Load items')], ['loadKw', tr('Load (kW)')], ['demandFactor', tr('Demand factor')], ['claseDemanda', tr('Tipo de carga para la demanda')],
  ['powerFactor', 'PF'], ['breakerRatingA', tr('Breaker (A)')], ['breakerType', tr('Breaker type')], ['breakerIcuKa', tr('Breaking capacity (kA)')],
  ['device', tr('Device')], ['cableCsaMm2', tr('Cable (mm²)')], ['cores', tr('Cores')], ['cableType', tr('Cable type')], ['cpcMm2', tr('ECC (mm²)')], ['installMethod', tr('Installation method')], ['tuberia', tr('Tubería')], ['tramo', tr('Tramo')], ['tierra', tr('Protección contra falla a tierra')],
  ['lengthM', tr('Length (m)')], ['parallel', tr('Parallel runs')], ['busduct', tr('Busduct')], ['trayRoute', tr('Tray route')], ['cadVerticalM', tr('CAD vertical allowance (m)')], ['breakerImMultiple', tr('Instantaneous (× In)')], ['breakerIcmKa', tr('Making capacity Icm (kA)')], ['breakerClearingS', tr('Clearing time (s)')], ['breakerI2tA2s', tr('Let-through I²t (A²s)')],
  ['rcdMa', tr('RCD (mA)')], ['essential', tr('Essential (generator)')], ['standbyUnit', tr('Standby unit')], ['kvar', tr('Capacitor (kvar)')], ['starter', tr('Starter')], ['startMultiple', tr('Start current (× Ir)')], ['startPf', tr('Start power factor')],
  ['loadType', tr('Load type')], ['phase', tr('Phase')], ['way', tr('Way')], ['kwhMeter', tr('kWh meter')], ['feedsBoardId', tr('Feeds')], ['inlineTx', tr('In-line transformer')], ['remarks', tr('Remarks')],
  ['boardId', tr('On board')], ['generation', tr('Generation (PV / generator)')], ['genKind', tr('Generation kind')], ['inverterKva', tr('Inverter rating (kVA)')], ['faultMultiple', tr('Fault current (× rated)')], ['surgeMultiple', tr('Surge (× rated)')], ['surgeS', tr('Surge time (s)')], ['gridForming', tr('Grid-forming')], ['xdPct', tr('Wind turbine X″d (%)')], ['existing', tr('Existing (already installed)')], ['componentId', tr('Component')], ['componentValues', tr('Component values')], ['fromRoom', tr('Standby unit from')],
  ['manualSize', tr('Sizes set by hand')], ['circuitPurpose', tr('Circuit purpose')], ['localIsolator', tr('Local isolator')], ['rcbo', 'RCBO'], ['rcboKind', tr('AFDD + RCBO or RCD add-on')], ['rcdType', tr('RCD type')], ['noRcd', tr('No RCD (reason)')], ['capSteps', tr('Capacitor steps')], ['detunedPct', tr('Detuning (%)')]
];

export const BOARD_FIELDS: Fields<Board> = [
  ['name', tr('Name')], ['kind', tr('Type')], ['upstreamId', tr('Fed from')], ['ratedCurrentA', tr('Rating (A)')], ['barraje', tr('Barraje')], ['gestionVehiculos_A', tr('Gestión de carga de vehículos (A)')], ['sourceKva', tr('Transformer (kVA)')],
  ['sourceImpedancePct', tr('Transformer Z (%)')], ['location', tr('Location')], ['planPoint', tr('Position on the floor plan')], ['pointWatts', tr('WATT / UNIT')], ['elcbGroupSize', tr('New ELCBs (circuits each)')], ['elcbKeepApart', tr('New ELCBs keep lighting and power apart')], ['rcboEveryCircuit', tr('RCBO on every circuit')],
  ['elcbSensitivityMa', tr('ELCB sensitivity')], ['rcdType', tr('RCD type')], ['supply', tr('Incoming supply')], ['riseLimitPct', tr('Voltage rise limit (%)')], ['standby', tr('Standby generator')], ['level', tr('Level')], ['earthRiser', tr('Earth riser')],
  ['voltageV', tr('Board voltage (V)')], ['sourceXr', tr('Transformer X/R')], ['sourcePkKw', tr('Transformer load loss Pk (kW)')], ['vectorGroup', tr('Vector group')], ['sourcePrimaryKv', tr('Transformer primary voltage (kV)')], ['sourceTapPct', tr('Transformer tap (%)')], ['protection', tr('Incomer protection')], ['upsKva', tr('UPS (kVA)')],
  ['busbarMaterial', tr('Busbar material')], ['busbarIcwKa', tr('Busbar Icw (kA, 1 s)')], ['sections', tr('Panel sections')], ['ipRating', tr('IP rating')], ['manufacturer', tr('Manufacturer')], ['model', tr('Model')], ['instruments', tr('Instruments on the SLD')], ['incomerDevice', tr('Incomer device on the SLD')], ['incomerBreaker', tr('Incomer breaker data')],
  ['earthing', tr('Earth pit detail on the SLD')], ['rmu', 'RMU'], ['spd', tr('Surge protection')], ['pmu', tr('Power meter (PMU) to BMS')], ['existing', tr('Existing (recorded maximum demand)')], ['enclosure', tr('Enclosure')], ['form4', tr('Form-4 enclosure')], ['substation', tr('Substation')],
  ['mdDemandFactor', tr('MD demand factor')], ['demanda', tr('Método de la demanda')], ['tuberias', tr('Tuberías compartidas')], ['txRef', tr('Transformer reference')], ['summaryLoad', tr('Summary load')], ['summaryMeters', tr('Summary meters')],
  ['pointItems', tr('Library item per column')], ['spareNames', tr('Spare names')], ['spareWays', tr('Spares and spaces')], ['elcbs', tr('ELCBs (ways, poles, rating, mA)')], ['elcbRatingA', tr('ELCB rating (A)')]
];

/** Single project settings. */
export const PROJECT_FIELDS: Fields<Snapshot> = [
  ['name', tr('Project name')], ['voltageV', tr('Voltage (V)')], ['perfil', tr('Perfil de normas')], ['usoInstalacion', tr('Uso de la instalación')], ['puestaTierra', tr('Puesta a tierra')], ['acometidaEpm', tr('Acometida')], ['transformadorCo', tr('Transformador')], ['redAerea', tr('Red aérea')], ['operadorRed', tr('Operador de red')], ['preinspeccion', tr('Pre-inspección RETIE')], ['supplySystem', tr('Sistema de la red')], ['frequencyHz', tr('Frequency (Hz)')], ['ambientC', tr('Ambient (°C)')], ['vdLimitPct', tr('VD limit (%)')],
  ['purpose', tr('Project purpose')], ['pointTemplate', tr('Schedule columns')], ['studySettings', tr('Design settings')], ['designReference', tr('Design reference')], ['designRules', tr('Design rules')], ['standards', tr('Project standards')], ['vdTempC', tr('Cable temperature for voltage drop (°C)')],
  ['strictFinalDisconnection', tr('Strict final-circuit disconnection')], ['panelDiversityInIb', tr('Panel diversity in the incomer current')], ['sensitivityMargin', tr('Earth fault trip margin')], ['strictCableData', tr('Require manufacturer cable data')], ['cableDataByType', tr('Cable data by type')], ['cableRows', tr('Project cable rows')], ['baseMva', tr('Per-unit base power (MVA)')], ['vdRiseLightLoadPct', tr('PV rise case: light load (% of full)')], ['tapOffCableWarnM', tr('Tap-off cable warning length (m)')], ['earthRiserAllowanceM', tr('Earth riser cable allowance per bar (m)')], ['motorStartTerminalLimitPct', tr('Motor start dip limit, terminals (%)')], ['motorStartBusbarLimitPct', tr('Motor start dip limit, busbar (%)')], ['groundTempC', tr('Ground temperature (°C)')], ['soilResistivityKmW', tr('Soil thermal resistivity (K·m/W)')], ['vdFinalCircuits', tr('Voltage drop: include final circuits')], ['status', tr('Status')], ['stage', tr('Design stage')], ['archivedAt', tr('Archived')]
];

/** Larger data sets: a summary line (with a count where it helps) and then the individual differences. */
export const DATA_SETS: Fields<Snapshot> = [
  ['building', tr('Building information (levels, rooms)')], ['loadAssessment', tr('Load assessment')], ['trays', tr('Cable trays')], ['busRisers', tr('Busbar risers')], ['busbarData', tr('Busbar data')],
  ['ties', tr('Bus couplers')], ['gridSources', tr('MV supply (grid sources)')], ['mvSources', tr('MV sources')], ['mvLoops', tr('MV loops (rings)')], ['rmus', tr('Ring main units (RMU)')], ['faultPoints', tr('Fault points')], ['runningCases', tr('Running cases (short circuit)')], ['motorContribution', tr('Motor contribution to fault levels')], ['pv', tr('Solar PV')], ['radiacion', tr('Radiación del sitio')], ['lightning', tr('Lightning protection')], ['sheets', tr('Sheets')], ['scheduleFormats', tr('Schedule formats')], ['spec', tr('Specification')], ['substations', tr('Substation rooms')], ['txGen', tr('Transformer & generator plan')], ['pfc', tr('Power factor correction plan')],
  ['spacePlan', tr('Space plan')], ['pfcCalc', tr('Power factor calculator')], ['containmentCalc', tr('Containment calculator')], ['components', tr('Own components')],
  ['drawing', tr('SLD title block and drawing settings')], ['titleTemplates', tr('Title block templates')], ['plot', tr('Pen tables and page setup')], ['cadLayerStyle', tr('CAD layer styles')], ['cadLayerFile', tr('CAD layer states')], ['cadAnno', tr('CAD annotation')], ['cadTextStyles', tr('CAD text styles')], ['cadDimStyles', tr('CAD dimension styles')], ['cadMleaderStyles', tr('CAD multileader styles')], ['cadPointStyle', tr('CAD point style')], ['cadBlockDefs', tr('CAD blocks')], ['cadPatterns', tr('CAD hatch patterns')], ['params', tr('Parameters')], ['studyReport', tr('Study report setup')], ['calcReportDocNo', tr('Calculation report document no.')], ['vdReportDocNo', tr('Voltage drop report document no.')], ['panelPrefixes', tr('Panel naming')],
  ['tags', tr('Tags')], ['notes', tr('Notes')], ['brief', tr('Scope and deliverables')], ['modifications', tr('Modification records')], ['exchange', tr('Exchange packages (imports)')], ['elv', tr('ELV estimate rules')], ['elvDevices', tr('ELV devices placed on floor plans')], ['elvRoutes', tr('ELV cable routes on floor plans')], ['elvRemarks', tr('ELV schedule remarks')], ['elvBoq', tr('ELV in the project BOQ')], ['reviewComments', tr('Review comments')], ['reviewReport', tr('Review report setup')], ['receivedDocs', tr('Received documents')], ['folder', tr('Project folder template')], ['vdSelection', tr('Circuits chosen for voltage drop')], ['feederPresets', tr('Feeder presets')], ['cadBlocks', tr('CAD block mapping')], ['cadLength', tr('CAD cable length allowances')], ['cadPlanUnits', tr('CAD plan units')], ['cadRoomLayer', tr('CAD room outline layer')], ['cadLayers', tr('CAD layer mapping')], ['cadRoomTypes', tr('CAD room types')], ['cadPlanLinks', tr('Floor plan links')], ['cadSketch', tr('Drawn in the CAD view')], ['cadPlans', tr('Plans of each level')], ['cadRefs', tr('CAD references (Xref)')], ['cadLayouts', tr('CAD drawing layouts')], ['cadErased', tr('Drawing objects erased in the CAD view (Crop)')], ['lvPoints', tr('LV points placed in the CAD view')], ['cadAccessories', tr('Switches and boxes placed in the CAD view')], ['lvPointSeq', tr('LV point numbering')], ['cadAccessorySeq', tr('Accessory numbering')], ['cadWiring', tr('Circuit wiring on the CAD plans')],
  ['studyReportPresets', tr('Study report presets')], ['calc', tr('Calculation options')]
];
const sizeOf = (v: unknown) => (Array.isArray(v) ? `${v.length} item(s)` : v === undefined || v === null ? '—' : 'set');

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
// The same tests as before the typing: the fields are there, whatever their values.
const isLoadItem = (x: unknown): x is CircuitLoadItem => isObj(x) && 'quantity' in x && 'unitWatts' in x;
const isSpareWay = (x: unknown): x is SpareWay => isObj(x) && (x.kind === 'spare' || x.kind === 'space') && 'phase' in x;

/** Plain text for a field value; objects list their non-empty entries. */
function show(v: unknown, digits = 3): string {
  if (v === undefined || v === null || v === '') return '—';
  if (typeof v === 'number') return String(+v.toFixed(digits));
  if (Array.isArray(v)) {
    if (!v.length) return '—';
    // Circuit load items read as on the schedule: "6×L1 10 W + 4×L2 20 W".
    if (v.every(isLoadItem)) return loadItemsText({ loadItems: v });
    // Spares and spaces of a board: "SPARE R3 20 A, SPACE TP".
    if (v.every(isSpareWay)) {
      return v.map((x) => `${x.kind === 'spare' ? 'SPARE' : 'SPACE'} ${x.way ? `${x.phase}${x.way}` : x.phase === 'RYB' ? 'TP' : 'SP'}${x.kind === 'spare' ? ` ${x.ratingA} A` : ''}`).join(', ');
    }
  }
  if (typeof v === 'object') {
    const parts = Object.entries(v).filter(([, x]) => x !== undefined && x !== '' && x !== 0).map(([k, x]) => `${k} ${show(x, digits)}`);
    return parts.length ? parts.join(', ') : '—';
  }
  return String(v);
}

/** The listed fields that differ. Compared on the exact values — not on how they print — so a change in the fourth
 * decimal is found; zero entries inside an object (points counts) and empty values count as not set. */
export function fieldChanges<T>(a: T, b: T, fields: [keyof T, string][]): FieldChange[] {
  const out: FieldChange[] = [];
  for (const [k, label] of fields) {
    if (same(a[k], b[k], true)) continue;
    const [from, to] = pairText(a[k], b[k], show);
    out.push({ field: label, from, to });
  }
  return out;
}

const feederLabel = (f: Feeder) => {
  const ref = circuitRef(f);
  const name = f.room || f.name;
  return ref ? `${f.boardId} ${ref}${name ? ` (${name})` : ''}` : `${f.id}${name && name !== f.id ? ` (${name})` : ''}`;
};

/** An item's class: engineering when any changed field is engineering, else drawing (names, rooms, remarks). */
function classOfFields<T extends string>(fields: FieldChange[], table: [T, string][], classes: Record<T, ChangeClass>): ChangeClass {
  const byLabel = new Map(table.map(([k, label]) => [label, classes[k]]));
  return fields.some((f) => (byLabel.get(f.field) ?? 'engineering') === 'engineering') ? 'engineering' : 'drawing';
}

const without = <T extends object, K extends keyof T>(o: T | undefined, keys: readonly K[]): Partial<T> | undefined => {
  if (!o) return o;
  const r: Partial<T> = { ...o };
  for (const k of keys) delete r[k];
  return r;
};

/** Everything that differs between two versions of a project, each difference classed as engineering, drawings and
 * documents, commercial or project details. Identifiers, dates and numbers the app assigns by itself are not changes. */
export function diffProjects(before: Snapshot, after: Snapshot): Diff {
  const changes: Change[] = [];
  const group: Record<'engineering' | 'drawing' | 'commercial' | 'admin', FieldChange[]> = { engineering: [], drawing: [], commercial: [], admin: [] };
  const cls = (k: keyof Snapshot): 'engineering' | 'drawing' | 'commercial' | 'admin' => {
    const c = PROJECT_CLASS[k];
    return c === 'bookkeeping' ? 'admin' : c;
  };

  for (const [k, label] of PROJECT_FIELDS) group[cls(k)].push(...fieldChanges(before, after, [[k, label]]));
  // Form details are administrative, except the demand factor and built-up area, which are inputs.
  const infoA = before.info ?? {}, infoB = after.info ?? {};
  group.admin.push(...fieldChanges({ info: without(infoA, INFO_ENGINEERING) }, { info: without(infoB, INFO_ENGINEERING) }, [['info', tr('Form details')]]));
  for (const k of INFO_ENGINEERING) group.engineering.push(...fieldChanges(infoA, infoB, [[k, k === 'mdDemandFactor' ? tr('MD demand factor (project)') : tr('Built-up area (m²)')]]));
  for (const [k, label] of DATA_SETS) {
    const a = before[k], b = after[k];
    if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
    group[cls(k)].push({ field: label, from: sizeOf(a), to: a === undefined ? sizeOf(b) : `changed${Array.isArray(b) ? ` (${b.length} item(s))` : ''}` });
    if (typeof a === 'object' || typeof b === 'object') for (const f of leafChanges(a, b, k === 'radiacion' ? { skip: ['series'] } : undefined)) group[cls(k)].push({ ...f, field: `${label} › ${f.field}` });
  }
  // Pricing: the BOQ and the rates. These never make the electrical design "changed".
  for (const [k, label] of [['boq', 'BOQ'], ['priceList', tr('Price list')]] as const)
    for (const f of leafChanges(before[k], after[k])) group.commercial.push({ ...f, field: `${label} › ${f.field}` });
  // The drawing set: set-level options here, each sheet below as an item of its own.
  const setA = without(before.drawingSet, ['sheets', 'issues']), setB = without(after.drawingSet, ['sheets', 'issues']);
  for (const f of leafChanges(setA, setB)) group.drawing.push({ ...f, field: tr`Drawing set › ${f.field}` });

  const order: [keyof typeof group, Change['what'], string, string][] = [['engineering', 'project', 'project', tr('Project')], ['drawing', 'drawing', 'drawing-docs', CLASS_LABEL.drawing], ['commercial', 'commercial', 'commercial', CLASS_LABEL.commercial], ['admin', 'details', 'details', CLASS_LABEL.admin]];
  const projectChange = (c: (typeof order)[number]) => group[c[0]].length ? [{ kind: 'changed' as const, what: c[1], id: c[2], label: c[3], fields: group[c[0]], class: c[0] }] : [];
  changes.push(...projectChange(order[0]));

  const bBefore = new Map(before.boards.map((b) => [b.id, b]));
  const bAfter = new Map(after.boards.map((b) => [b.id, b]));
  for (const b of after.boards) {
    const old = bBefore.get(b.id);
    if (!old) changes.push({ kind: 'added', what: 'board', id: b.id, label: `${b.id} (${b.name})`, boardId: b.id, fields: [], class: 'engineering' });
    else {
      const f = fieldChanges(old, b, BOARD_FIELDS);
      if (f.length) changes.push({ kind: 'changed', what: 'board', id: b.id, label: `${b.id} (${b.name})`, boardId: b.id, fields: f, class: classOfFields(f, BOARD_FIELDS, BOARD_CLASS) });
    }
  }
  for (const b of before.boards) if (!bAfter.has(b.id)) changes.push({ kind: 'removed', what: 'board', id: b.id, label: `${b.id} (${b.name})`, boardId: b.id, fields: [], class: 'engineering' });

  const fBefore = new Map(before.feeders.map((f) => [f.id, f]));
  const fAfter = new Map(after.feeders.map((f) => [f.id, f]));
  const what = (f: Feeder): Change['what'] => (isScheduleCircuit(f) ? 'circuit' : 'feeder');
  for (const f of after.feeders) {
    const old = fBefore.get(f.id);
    if (!old) changes.push({ kind: 'added', what: what(f), id: f.id, label: feederLabel(f), boardId: f.boardId, fields: [], class: 'engineering' });
    else {
      const fc = fieldChanges(old, f, FEEDER_FIELDS);
      if (fc.length) changes.push({ kind: 'changed', what: what(f), id: f.id, label: feederLabel(f), boardId: f.boardId, fields: fc, class: classOfFields(fc, FEEDER_FIELDS, FEEDER_CLASS) });
    }
  }
  for (const f of before.feeders) if (!fAfter.has(f.id)) changes.push({ kind: 'removed', what: what(f), id: f.id, label: feederLabel(f), boardId: f.boardId, fields: [], class: 'engineering' });

  // UPS and battery systems, one item each.
  const upsA = new Map((before.upsSystems ?? []).map((u) => [u.id, u])), upsB = new Map((after.upsSystems ?? []).map((u) => [u.id, u]));
  for (const id of [...new Set([...upsA.keys(), ...upsB.keys()])]) {
    const x = upsA.get(id), y = upsB.get(id), label = tr`UPS ${(y ?? x)!.name || id}`;
    if (!x) changes.push({ kind: 'added', what: 'ups', id, label, boardId: y!.boardId, fields: [], class: 'engineering' });
    else if (!y) changes.push({ kind: 'removed', what: 'ups', id, label, boardId: x.boardId, fields: [], class: 'engineering' });
    else { const f = leafChanges(x, y, { skip: ['id'] }); if (f.length) changes.push({ kind: 'changed', what: 'ups', id, label, boardId: y.boardId, fields: f, class: 'engineering' }); }
  }

  // The earthing plan, compared after the same normalisation the app applies on opening (so a file from before the
  // pit IDs existed does not look edited), without the pit ID bookkeeping itself.
  const earth = (s: Snapshot) => withEarthPitIds(s).earthingPlan;
  const earthFields = leafChanges(earth(before), earth(after));
  if (earthFields.length) changes.push({ kind: 'changed', what: 'earthing', id: 'earthing', label: tr('Earthing plan'), fields: earthFields, class: 'engineering' });

  // Drawing sheets, one item each (the sheet's own issue history and "drawn when issued" fingerprint are not edits).
  const shA = new Map((before.drawingSet?.sheets ?? []).map((x) => [x.id, x])), shB = new Map((after.drawingSet?.sheets ?? []).map((x) => [x.id, x]));
  for (const id of [...new Set([...shA.keys(), ...shB.keys()])]) {
    const x = shA.get(id), y = shB.get(id), label = `${(y ?? x)!.number} ${(y ?? x)!.title}`.trim();
    if (!x) changes.push({ kind: 'added', what: 'sheet', id, label, fields: [], class: 'drawing' });
    else if (!y) changes.push({ kind: 'removed', what: 'sheet', id, label, fields: [], class: 'drawing' });
    else { const f = leafChanges(x, y, { skip: ['id', 'issuedHash', 'history'] }); if (f.length) changes.push({ kind: 'changed', what: 'sheet', id, label, fields: f, class: 'drawing' }); }
  }

  for (const c of order.slice(1)) changes.push(...projectChange(c));

  const ids = [...new Set([...before.boards.map((b) => b.id), ...after.boards.map((b) => b.id)])];
  const kw = (s: Snapshot, id: string) => (s.boards.some((b) => b.id === id) ? boardDemandKw(s, id) : 0);
  const boardKw = ids.map((id) => ({ boardId: id, from: kw(before, id), to: kw(after, id) }));
  return { changes, boardKw };
}
