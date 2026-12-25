import { tr } from '../idioma';
import { fasesTexto } from '../calc/sistema';
import { calculatedSourceText, type Status } from '../calc/electrical';
import { systemSummary } from '../calc/summary';
import { boardVoltageV } from '../calc/boardVoltage';
import { sizeGeneratorByBoards, sizeTransformers, txGenPlanOf } from '../calc/txGen';
import { summarize } from '../calc/loadGroups';
import { assess, COOL_SYSTEMS, DHW_SYSTEMS, isCooled, LA_LOCATIONS, rowArea, rowPct, type LoadAssessment } from '../calc/loadAssessment';
import { OPTIONAL_SCOPE, SCOPE_ITEMS } from '../model/brief';
import { referenceSourceOf, type RefKey } from '../model/designReference';
import { STUDY_DEFAULTS, settingsOf, type Project, type StudyReportKind } from '../types';
import { fmtDate } from '../util/format';
import { esc, fig } from './report';
import { NOT_DEFINED } from './reportFrame';
import { mvNetworkText } from '../calc/hvSupply';

/** Executive summary and design basis of the design report (sections 1–5):
 * report data built only from the project and the existing calculation
 * outputs (systemSummary, transformer / generator sizing, the study
 * sections' statuses). Nothing is calculated here that the calculation pages
 * don't already calculate, and nothing missing is filled in — an undefined
 * value is `undefined` and prints as "Not defined". */

// ---- Report data -------------------------------------------------------------

export interface Finding { status: Status | 'info'; text: string }
/** 'nc' = nothing installed to check against (NOT CHECKED). */
type CheckStatus = Status | 'nc';

export interface ExecutiveSummary {
  connectedKw: number;
  demandKw: number;
  demandKva: number;
  /** Maximum demand ÷ connected load (undefined with no connected load). */
  demandRatio?: number;
  powerFactor: number;
  currentA: number;
  transformers: { board: string; requiredKva: number; recommended?: string; installedKva?: number; loadingPct?: number; status: CheckStatus }[];
  generator?: { demandKva: number; requiredKva: number; governing: string; recommended?: string; installedKva?: number; status: CheckStatus };
  arrangement: string[];
  findings: Finding[];
}

export interface CriteriaRow { parameter: string; value?: string; source: string; flag?: string }

export interface DesignBasis {
  summary: ExecutiveSummary;
  scope: { included: string[]; excluded: string[]; boundaries: string[]; defined: boolean };
  system: { supply: string[]; transformers: string[]; distribution: string[]; emergency: string[]; ups: string[]; other: string[] };
  standards: { project: string[]; authority?: string; reference?: string; methods: { standard: string; used: string }[] };
  criteria: CriteriaRow[];
  /** Design → Load assessment, when added to the report. */
  loadAssessment?: LoadAssessmentBasis;
}

export interface LoadAssessmentBasis {
  typeLabel: string;
  gfaM2: number;
  floors: number;
  parkingM2: number;
  vaBand: [number, number];
  essentialPct: number;
  rows: { label: string; pct: number; areaM2: number; ltg: number; pwr: number; clg: number; dwelling: boolean }[];
  pctTotal: number;
  areaM2: number;
  /** Outdoor spaces: outside the GFA, not in the total. */
  outdoorM2: number;
  /** The rows' Cooling W/m² are the A/C's electrical load, not a cooling load. */
  acElectrical: boolean;
  services: { service: string; selection: string; kw: number }[];
  notSelected: string[];
  categories: { label: string; connectedKw: number; diversity?: number; demandKw?: number; generatorPct?: number }[];
  /** On group sheets: the groups (the area schedule and services above are then empty). */
  groups?: { letter: string; name: string; units: number; connectedKw: number; diversifiedKva: number; essentialKva: number }[];
  connectedKw: number;
  sumDemandKw: number;
  coincidence: number;
  sparePct: number;
  mdKw: number;
  pf: number;
  mdKva: number;
  vaPerM2: number;
  inBand: boolean;
  tx?: { count: number; kva: number; duty: number; redundancy: 'N' | 'N+1'; maxLoadingPct: number; maxTxKva: number; voltage: number; incomerA: number };
  generatorKw: number;
  generatorKvaRequired: number;
  genMargin: number;
  generator?: { count: number; kva: number };
}

const n = (v: number, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/** Up to one decimal, no trailing zero (densities and factors as entered). */
const n1 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });

/** Standards the app's calculation methods follow, per study (shown as the calculation basis, not as project requirements). */
const METHOD_STANDARDS: { standard: string; studies: StudyReportKind[]; used: string }[] = [
  { standard: 'IEC 60909-0', studies: ['sc'], used: tr('Short-circuit currents (simplified: c factor; MV network from the grid fault level, else infinite)') },
  { standard: 'IEC 60364-5-52', studies: ['lf', 'cable'], used: tr('Cable current-carrying capacity, derating and voltage drop') },
  { standard: 'IEC 60364-4-43', studies: ['cable'], used: tr('Overload protection: Ib ≤ In ≤ Iz') },
  { standard: 'IEC 60364-4-41', studies: ['earth'], used: tr('Automatic disconnection: earth fault loop impedance and disconnection times') },
  { standard: 'IEC 60364-5-54', studies: ['earth'], used: tr('Protective conductor size (Table 54.2 / adiabatic)') },
  { standard: 'IEC 60898-1 / IEC 60947-2', studies: ['sc', 'cable', 'earth', 'disc'], used: tr('Circuit-breaker characteristics and breaking capacity') },
  { standard: 'IEC 60831', studies: ['pfc'], used: tr('Capacitor bank rating and switching device') },
  { standard: 'IEC 61439-6', studies: ['busbar'], used: tr('Busbar trunking ratings') }
];

/** Las de un proyecto en perfil Colombia: lo que ya sale de la NTC 2050 lo dice, y lo que sigue la IEC también. */
const METODOS_COLOMBIA: typeof METHOD_STANDARDS = [
  { standard: 'NTC 2050, Tabla 310.15(B)(16)', studies: ['lf', 'cable'], used: 'Ampacidad de los conductores, con sus correcciones por temperatura y por agrupamiento' },
  { standard: 'NTC 2050, 240.4 y 240.6(A)', studies: ['cable'], used: 'Protección de los conductores contra sobrecorriente y valores normalizados' },
  { standard: 'NTC 2050, 110.9', studies: ['sc', 'cable'], used: 'Capacidad de interrupción de las protecciones' },
  { standard: 'NTC 2050, Tabla 250.122', studies: ['earth'], used: 'Conductor de puesta a tierra de los equipos' },
  ...METHOD_STANDARDS.filter((m) => !['IEC 60364-5-52', 'IEC 60364-4-43', 'IEC 60364-5-54'].includes(m.standard)).map((m) => ({ ...m, standard: `${m.standard} (criterio IEC)` }))
];

/** Builds the report data. `studies` are the studies in this report; `statuses` their results (from the sections). */
export function buildDesignBasis(project: Project, studies: { key: StudyReportKind; title: string; statuses: Status[] }[]): DesignBasis {
  const sys = systemSummary(project);
  const plan = txGenPlanOf(project);
  const tx = sizeTransformers(project, plan);
  const gen = sizeGeneratorByBoards(project, plan);
  const mains = project.boards.filter((b) => !b.upstreamId);
  const kinds = (k: string) => project.boards.filter((b) => b.kind === k);

  // Executive summary
  const transformers = tx.map((r) => ({
    board: r.board.id, requiredKva: r.designKva,
    recommended: r.recommendedKva ? `${r.split > 1 ? `${r.split} × ` : r.n1 ? '2 × ' : ''}${r.recommendedKva} kVA${r.n1 ? ' (duty / standby)' : ''}` : undefined,
    installedKva: r.installedKva, loadingPct: r.loadingPct,
    status: (r.adequate === false || !r.recommendedKva ? 'bad' : r.installedKva ? 'ok' : 'nc') as CheckStatus
  }));
  const hasGen = gen.demandKw > 0 || !!gen.recommendedKva || !!gen.installedKva;
  const generator = hasGen ? {
    demandKva: gen.demandKva, requiredKva: Math.max(gen.runningDesignKva, gen.startDesignKva), governing: String(gen.governing),
    recommended: gen.recommendedKva ? `${gen.recommendedKva} kVA / ${fig.plain(gen.recommendedKw!)} kW` : undefined, installedKva: gen.installedKva,
    status: (gen.installedOk === false || !gen.recommendedKva ? 'bad' : gen.installedKva ? 'ok' : 'nc') as CheckStatus
  } : undefined;
  const arrangement = mains.map((m) => {
    const below = (id: string): string[] => project.boards.filter((b) => b.upstreamId === id).flatMap((b) => [b.id, ...below(b.id)]);
    const tree = below(m.id).map((id) => project.boards.find((b) => b.id === id)!);
    const count = (['LV-ACB', 'LV-MDB', 'SMDB', 'ESMDB', 'DB', 'EDB', 'MCC', 'EMCC', 'LV-EMDB', 'EMDB', 'FP', 'UPS'] as const).map((k) => [k, tree.filter((b) => b.kind === k).length] as const).filter(([, c]) => c);
    return `${m.id}${m.kind ? ` (${m.kind})` : ''} feeding ${tree.length ? `${tree.length} board(s)${count.length ? `: ${count.map(([k, c]) => `${c} ${k}`).join(', ')}` : ''}` : tr('final circuits only')}`;
  });
  const findings: Finding[] = [];
  for (const s of studies) {
    const bad = s.statuses.filter((x) => x === 'bad').length, warn = s.statuses.filter((x) => x === 'warn').length;
    if (bad) findings.push({ status: 'bad', text: tr`${s.title}: ${bad} check(s) fail.` });
    else if (warn) findings.push({ status: 'warn', text: tr`${s.title}: ${warn} check(s) need review.` });
    else if (s.statuses.length) findings.push({ status: 'ok', text: tr`${s.title}: all ${s.statuses.length} checks pass.` });
  }
  for (const t of transformers) if (t.status === 'bad') findings.push({ status: 'bad', text: tr`Transformer for ${t.board}: ${t.recommended ? tr`installed ${t.installedKva ?? '—'} kVA is below the ${t.recommended} required` : tr('demand is above the largest standard size')}.` });
  if (generator?.status === 'bad') findings.push({ status: 'bad', text: generator.recommended ? tr`Standby generator: installed ${generator.installedKva} kVA is below the ${generator.recommended} required.` : tr('Standby generator: requirement is above the largest standard set.') });
  if (!mains.some((m) => m.sourceKva || m.supply)) findings.push({ status: 'warn', text: tr('No incoming supply is defined (no transformer rating or authority supply on a main board).') });

  // Scope
  const brief = project.brief;
  const scope = brief?.scope.length
    ? {
      defined: true,
      included: SCOPE_ITEMS.filter((s) => brief.scope.includes(s.id)).map((s) => `${s.label} — ${s.hint}`),
      excluded: SCOPE_ITEMS.filter((s) => !brief.scope.includes(s.id) && !OPTIONAL_SCOPE.includes(s.id)).map((s) => s.label),
      boundaries: boundaries(project)
    }
    : { defined: false, included: [], excluded: [], boundaries: boundaries(project) };

  // System description
  const supply = mains.map((m) => m.supply && calculatedSourceText(project, m)
    ? `${m.id}: ${calculatedSourceText(project, m)}`
    : m.supply
    ? tr`${m.id}: supplied by ${m.supply.fedFrom ?? NOT_DEFINED}${m.supply.ratingA ? `, ${m.supply.ratingA} A ${m.supply.device ?? 'incomer'}` : ''}${m.supply.faultKa ? tr`, ${m.supply.faultKa} kA fault level` : ''}${m.supply.meter ? tr`, ${m.supply.meter} metering` : ''}`
    : m.sourceKva ? tr`${m.id}: from a dedicated transformer${m.rmu ? tr` fed by RMU ${m.rmu}` : ''}${m.substation ? tr` in substation ${m.substation}` : ''}` : tr`${m.id}: incoming supply ${NOT_DEFINED}`);
  const transformersText = mains.filter((m) => m.sourceKva).map((m) =>
    `${m.txRef ?? m.id}: ${m.sourceKva} kVA, ${m.sourceImpedancePct ?? NOT_DEFINED} % Z, ${m.vectorGroup ?? tr('Dyn11 (app default)')}, ${boardVoltageV(project, m.id)} V secondary`);
  const distribution = [
    tr`${project.voltageV} V, ${fasesTexto(project)}, ${project.frequencyHz} Hz, TN-S (the earthing arrangement the calculations assume).`,
    ...arrangement,
    ...(project.ties ?? []).map((t) => tr`Bus coupler ${t.id}: ${t.a} ↔ ${t.b}, ${t.ratingA} A, ${t.closed ? tr('normally closed — transformers in parallel') : tr('normally open')}.`)
  ];
  const emergency = [
    ...project.boards.filter((b) => b.standby).map((b) => tr`${b.id}: standby generator ${b.standby!.kva} kVA through ${b.standby!.changeover ?? 'ATS'}; everything on and below ${b.id} is essential load.`),
    ...kinds('EMDB').filter((b) => !b.standby).map((b) => tr`${b.id}: emergency board${b.upstreamId ? tr` fed from ${b.upstreamId}` : ''}.`)
  ];
  const ups = [
    ...(project.upsSystems ?? []).map((u) => tr`${u.name}${u.boardId ? tr` (board ${u.boardId})` : ''}: ${u.autonomyMin} min autonomy, ${u.dcVoltage} V DC.`),
    ...kinds('UPS').filter((b) => !(project.upsSystems ?? []).some((u) => u.boardId === b.id)).map((b) => tr`${b.id}: UPS output board${b.upsKva ? tr`, ${b.upsKva} kVA` : ''}.`)
  ];
  const other = project.pv ? [tr('Solar PV system (see the Solar PV page for the array and inverter).')] : [];

  // Codes and standards
  const keys = new Set(studies.map((s) => s.key));
  const standards = {
    project: (project.standards ?? []).map((s) => s.trim()).filter(Boolean),
    authority: brief?.authority?.trim() || undefined,
    reference: project.designReference ? `${project.designReference.name} (version ${project.designReference.version}, applied ${fmtDate(project.designReference.appliedAt)})` : undefined,
    methods: (project.perfil === 'co' ? METODOS_COLOMBIA : METHOD_STANDARDS).filter((m) => m.studies.some((k) => keys.has(k))).map(({ standard, used }) => ({ standard, used }))
  };

  // Design criteria
  const set = settingsOf(project), own = project.studySettings ?? {};
  const src = (k: RefKey, fallback: string) => referenceSourceOf(project, k) ?? fallback;
  const fromSettings = (k: keyof typeof STUDY_DEFAULTS, value: string, parameter: string): CriteriaRow =>
    own[k] === undefined ? { parameter, value, source: tr('App default'), flag: tr('Not set for the project — app default used') } : { parameter, value, source: src(k, tr('Study settings')) };
  const criteria: CriteriaRow[] = [
    { parameter: tr('System voltage (line-line)'), value: `${project.voltageV} V`, source: src('voltageV', tr('Project settings')) },
    { parameter: tr('Frequency'), value: `${project.frequencyHz} Hz`, source: src('frequencyHz', tr('Project settings')) },
    { parameter: tr('Earthing arrangement'), value: 'TN-S', source: tr('Calculation basis (fixed)') },
    { parameter: tr('Design ambient temperature'), value: `${project.ambientC} °C`, source: src('ambientC', tr('Project settings')) },
    { parameter: tr('Voltage drop limit (source to load)'), value: `${project.vdLimitPct} %`, source: src('vdLimitPct', tr('Project settings')) },
    project.vdTempC === undefined
      ? { parameter: tr('Conductor temperature for voltage drop'), value: '1.2 × R20', source: tr('Calculation basis'), flag: tr('Not set for the project') }
      : { parameter: tr('Conductor temperature for voltage drop'), value: `${project.vdTempC} °C`, source: tr('Project settings') },
    { parameter: tr('Final circuit disconnection'), value: project.strictFinalDisconnection ? tr('0.4 s for every final circuit ≤ 63 A (project rule)') : 'IEC 60364-4-41 Table 41.1', source: tr('Project settings') },
    fromSettings('pfTarget', String(set.pfTarget), tr('Power factor target')),
    fromSettings('futureGrowthPct', `${set.futureGrowthPct} %`, tr('Future growth allowance (transformer)')),
    fromSettings('transformerMaxLoadingPct', `${set.transformerMaxLoadingPct} %`, tr('Transformer maximum design loading')),
    fromSettings('generatorMaxLoadingPct', `${set.generatorMaxLoadingPct} %`, tr('Generator maximum design loading')),
    project.info?.mdDemandFactor === undefined
      ? { parameter: tr('Maximum demand factor (authority forms)'), source: tr('Project information'), flag: NOT_DEFINED }
      : { parameter: tr('Maximum demand factor (authority forms)'), value: String(project.info.mdDemandFactor), source: src('mdDemandFactor', tr('Project information')) },
    sys.connectedKw > 0
      ? { parameter: tr('Overall demand ÷ connected load'), value: `${fig.ratio(sys.demandKw / sys.connectedKw)} (${fig.power(sys.demandKw)} ÷ ${fig.power(sys.connectedKw)} kW)`, source: tr('Load assessment (calculated)') }
      : { parameter: tr('Overall demand ÷ connected load'), source: tr('Load assessment (calculated)'), flag: tr('No connected load') }
  ];

  return {
    loadAssessment: project.loadAssessment?.inReport ? loadAssessmentBasis(project.loadAssessment) : undefined,
    summary: {
      connectedKw: sys.connectedKw, demandKw: sys.demandKw, demandKva: sys.demandKva, demandRatio: sys.connectedKw > 0 ? sys.demandKw / sys.connectedKw : undefined,
      powerFactor: sys.powerFactor, currentA: sys.currentA, transformers, generator, arrangement, findings
    },
    scope, system: { supply, transformers: transformersText, distribution, emergency, ups, other }, standards, criteria
  };
}

/** The load assessment as report data: its inputs and the existing calculation (assess), nothing new. */
export function loadAssessmentBasis(a: LoadAssessment): LoadAssessmentBasis {
  const r = assess(a), s = a.services, f = a.factors, sup = a.supply;
  const grouped = !!a.groups?.length;
  // On group sheets every item has its own power factor: the one printed is the overall kW ÷ kVA.
  const pf = grouped && r.mdKva > 0 ? r.mdKw / r.mdKva : sup.pf > 0 && sup.pf <= 1 ? sup.pf : 0.9;
  const services: LoadAssessmentBasis['services'] = [];
  const notSelected: string[] = [];
  const add = (on: boolean, service: string, selection: string, kw: number) => (on ? services.push({ service, selection, kw }) : notSelected.push(service));
  if (!grouped) {
    add(s.cool !== 'none', tr('Cooling'), `${COOL_SYSTEMS.find((c) => c.value === s.cool)?.label ?? s.cool}, ${a.acBasis === 'electrical' ? tr('A/C densities are the electrical load') : tr`${n(f.cool[s.cool] ?? 0, 2)} kW electrical per kW thermal`}`, r.services.cool);
    add(s.dhw !== 'none', tr('Domestic hot water'), `${DHW_SYSTEMS.find((c) => c.value === s.dhw)?.label ?? s.dhw}, ${n1(f.dhw[s.dhw] ?? 0)} W/m² of ${s.dhw === 'local' ? 'GFA' : 'dwelling areas'}`, r.services.dhw);
    add(s.cook === 'elec', tr('Cooking'), tr`Electric, ${n1(f.cook)} W/m² of dwelling areas`, r.services.cook);
    add(r.liftCount > 0, tr('Lifts'), tr`${r.liftCount} lift${r.liftCount === 1 ? '' : 's'}, ${s.lifts === 'auto' ? tr('automatic from floors') : tr('set count')}, ${n1(a.floors > 12 ? f.liftKwHigh : f.liftKw)} kW each`, r.services.lifts);
    add(s.evPct > 0 && r.services.ev > 0, tr('EV charging'), tr`${n1(s.evPct)} % of ${n(a.parkingM2 / Math.max(1, f.m2PerBay))} bays, ${n1(f.evKw)} kW per charger`, r.services.ev);
    add((s.itKw || 0) > 0, tr('IT / server room'), 'UPS-backed', r.services.it);
    add(s.pool, tr('Swimming pool plant'), tr('Included'), r.services.pool);
    add(s.kitchen, tr('Commercial kitchen'), tr`${n1(f.kitchen)} W/m² of GFA`, r.services.kitchen);
    add(s.laundry, tr('Laundry'), tr`${n1(f.laundry)} W/m² of GFA`, r.services.laundry);
    add(s.medical, tr('Medical equipment'), tr`${n1(f.medical)} W/m² of GFA`, r.services.medical);
    add(s.facade, tr('Façade / feature lighting'), tr`${n1(f.facadeKwPerFloor)} kW per floor`, r.services.facade);
    add(s.fire, tr('Fire and life safety'), tr`Fire pump, jockey pump${a.floors > 4 ? tr(', stair pressurisation') : ''} (generator only)`, r.services.fire);
  }
  if (!grouped) for (const c of a.custom) if (c.qty * c.kw > 0) services.push({ service: `${c.label || tr('Custom load')} (custom)`, selection: tr`${n(c.qty)} × ${n1(c.kw)} kW, diversity ${n(c.diversity, 2)}, ${c.onGenerator ? tr('on') : tr('not on')} the generator`, kw: c.qty * c.kw });
  return {
    typeLabel: a.typeLabel, gfaM2: a.gfaM2, floors: a.floors, parkingM2: a.parkingM2, vaBand: a.vaBand, essentialPct: a.essentialPct,
    rows: grouped ? [] : a.rows.map((x) => ({ label: isCooled(x) ? x.label : `${x.label} (${LA_LOCATIONS.find((l) => l.value === x.location)!.label.toLowerCase()})`, pct: rowPct(a, x), areaM2: rowArea(a, x), ltg: x.ltg, pwr: x.pwr, clg: isCooled(x) ? x.clg : 0, dwelling: !!x.dwelling })),
    pctTotal: r.pctTotal, areaM2: r.areaM2, outdoorM2: r.outdoorM2, acElectrical: a.acBasis === 'electrical', services, notSelected,
    categories: r.categories.map((c) => ({
      label: c.key.startsWith('custom:') && !grouped ? tr`${c.label} (custom)` : c.label, connectedKw: c.connectedKw,
      diversity: c.diversity || undefined, demandKw: c.diversity ? c.demandKw : undefined, generatorPct: c.generatorShare > 0 ? c.generatorShare * 100 : undefined
    })),
    groups: grouped ? summarize(a.groups!).rows.map((g) => ({ letter: g.letter, name: g.group.name, units: g.units, connectedKw: g.totals.connectedKw, diversifiedKva: g.totals.diversifiedKva, essentialKva: g.totals.essentialKva })) : undefined,
    connectedKw: r.connectedKw, sumDemandKw: r.sumDemandKw, coincidence: sup.coincidence || 1, sparePct: sup.sparePct || 0, mdKw: r.mdKw, pf, mdKva: r.mdKva,
    vaPerM2: r.vaPerM2, inBand: r.inBand,
    tx: r.tx ? { ...r.tx, redundancy: sup.redundancy, maxLoadingPct: sup.maxLoadingPct, maxTxKva: sup.maxTxKva, voltage: sup.voltage || 400, incomerA: r.incomerA ?? 0 } : undefined,
    generatorKw: r.generatorKw, generatorKvaRequired: r.generatorKvaRequired, genMargin: sup.genMargin || 1,
    generator: r.generatorKva ? { count: r.generatorCount, kva: r.generatorKva } : undefined
  };
}

function boundaries(project: Project): string[] {
  const mains = project.boards.filter((b) => !b.upstreamId);
  return [
    tr`Starts at: ${mains.map((m) => (m.supply?.fedBy === 'board' ? tr`the incoming supply of ${m.id}, from a board outside this project` : m.supply ? tr`the incoming ${m.supply.fedFrom ?? tr('authority')} supply of ${m.id}` : m.sourceKva ? tr`the LV terminals of the transformer feeding ${m.id}` : `${m.id} (supply ${NOT_DEFINED.toLowerCase()})`)).join('; ') || NOT_DEFINED}.`,
    mvNetworkText(project) ? tr`MV network upstream of the transformers: only its fault level (${mvNetworkText(project)}).` : tr('MV network upstream of the transformers is outside the calculations (treated as an infinite source).'),
    tr('Ends at: the final circuits on the DB load schedules and the loads connected to them.')
  ];
}

// ---- HTML -----------------------------------------------------------------------

const list = (xs: string[]) => `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

/** Compact 1-page Design basis section (combining System overview, Codes & standards, and
 * Design criteria, omitting unset fields cleanly), plus optional concept Load assessment. */
export function designBasisSections(b: DesignBasis): { title: string; html: string }[] {
  const sys = b.system;
  const overviewItems: [string, string][] = [
    ...(sys.supply.length ? [[tr('Incoming supply'), sys.supply.join('; ')] as [string, string]] : []),
    ...(sys.transformers.length ? [[tr('Transformers'), sys.transformers.join('; ')] as [string, string]] : []),
    ...(sys.distribution.length ? [[tr('LV distribution'), sys.distribution.join(' ')] as [string, string]] : []),
    ...(sys.emergency.length ? [[tr('Emergency supply'), sys.emergency.join('; ')] as [string, string]] : []),
    ...(sys.ups.length ? [['UPS', sys.ups.join('; ')] as [string, string]] : []),
    ...(sys.other.length ? [[tr('Other systems'), sys.other.join('; ')] as [string, string]] : [])
  ];
  const scopeHtml = b.scope.defined
    ? `<h3>${tr('Scope')}</h3><p><b>${tr('Included:')}</b> ${esc(b.scope.included.join('; '))}.${b.scope.excluded.length ? ` <b>${tr('Excluded:')}</b> ${esc(b.scope.excluded.join('; '))}.` : ''}</p>`
    : '';
  const st = b.standards;
  const stdMeta: [string, string][] = [
    ...(st.authority ? [[tr('Approving authority'), st.authority] as [string, string]] : []),
    ...(st.reference ? [[tr('Design reference'), st.reference] as [string, string]] : [])
  ];
  const definedCriteria = b.criteria.filter((c) => c.value);
  const basisHtml = `
  ${overviewItems.length ? `<h3>${tr('System overview')}</h3><table class="meta"><tbody>${overviewItems.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>` : ''}
  ${scopeHtml}
  <h3>${tr('Codes and standards')}</h3>
  ${stdMeta.length ? `<table class="meta"><tbody>${stdMeta.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>` : ''}
  ${st.project.length ? list(st.project) : ''}
  ${st.methods.length ? `<table><thead><tr><th>${tr('Standard')}</th><th>${tr('Used for')}</th></tr></thead><tbody>${st.methods.map((m) => `<tr><td>${esc(m.standard)}</td><td>${esc(m.used)}</td></tr>`).join('')}</tbody></table>` : ''}
  <h3>${tr('Design criteria')}</h3>
  <table><thead><tr><th>${tr('Parameter')}</th><th>${tr('Design value')}</th><th>${tr('Source')}</th></tr></thead><tbody>${definedCriteria.map((c) =>
    `<tr><td>${esc(c.parameter)}</td><td>${esc(c.value!)}</td><td>${esc(c.source)}</td></tr>`).join('')}</tbody></table>`;

  const la = b.loadAssessment ? [{ title: tr('Load assessment'), html: loadAssessmentHtml(b.loadAssessment) }] : [];
  return [{ title: tr('Design basis'), html: basisHtml }, ...la];
}

/** Load assessment section: plain black and white like the rest of the report — the band check is told by its words and weight. */
export const laBandText = (l: LoadAssessmentBasis) => tr`${n(l.vaPerM2)} VA/m², ${l.inBand ? tr('within the typical band') : tr('OUTSIDE the typical band, check the area mix and services')}`;
export const laTxText = (t: NonNullable<LoadAssessmentBasis['tx']>) => tr`${t.count} × ${fig.plain(t.kva)} kVA (${t.duty} duty${t.count > t.duty ? tr(' + 1 standby') : ''}, ${t.redundancy})`;
export const laGenText = (l: LoadAssessmentBasis) => (l.generator ? tr`${l.generator.count} × ${fig.plain(l.generator.kva)} kVA` : l.generatorKvaRequired > 0 ? tr('Above the largest standard set') : tr('Not required'));

function legacyInputsHtml(l: LoadAssessmentBasis): string {
  return `
  <h3>${tr('Area schedule')}</h3>
  <table><thead><tr><th>${tr('Space')}</th><th class="n">${tr('% of GFA')}</th><th class="n">${tr('Area (m²)')}</th><th class="n">${tr('Lighting (W/m²)')}</th><th class="n">${tr('Small power (W/m²)')}</th><th class="n">${l.acElectrical ? tr('A/C, electrical (W/m²)') : tr('Cooling, thermal (W/m²)')}</th><th>${tr('Dwelling')}</th></tr></thead><tbody>${l.rows.map((x) =>
    `<tr><td>${esc(x.label)}</td><td class="n">${n(x.pct, 1)}</td><td class="n">${fig.size(x.areaM2)}</td><td class="n">${n1(x.ltg)}</td><td class="n">${n1(x.pwr)}</td><td class="n">${n(x.clg)}</td><td>${x.dwelling ? tr('Yes') : ''}</td></tr>`).join('')}
    <tr class="total"><td>${l.outdoorM2 ? tr('Total without outdoor spaces') : tr('Total')}</td><td class="n">${n(l.pctTotal, 1)}</td><td class="n">${fig.size(l.areaM2)}</td><td colspan="4"></td></tr></tbody></table>
  ${Math.abs(l.pctTotal - 100) > 0.5 ? `<p class="warning">The area schedule adds up to ${n(l.pctTotal, 1)} % of the GFA (${fig.size(l.areaM2)} of ${fig.size(l.gfaM2)} m²).</p>` : ''}
  <h3>${tr('Service requirements')}</h3>
  ${l.services.length ? `<table><thead><tr><th>${tr('Service')}</th><th>${tr('Selection')}</th><th class="n">${tr('Connected (kW)')}</th></tr></thead><tbody>${l.services.map((x) =>
    `<tr><td>${esc(x.service)}</td><td>${esc(x.selection)}</td><td class="n">${fig.power(x.kw)}</td></tr>`).join('')}</tbody></table>` : '<p class="note">No services selected.</p>'}
  ${l.notSelected.length ? `<p class="note">Not selected: ${esc(l.notSelected.join(', '))}.</p>` : ''}
  <p class="note">${tr('Booster and transfer pumps and the car park ventilation are always included, under pumps / ventilation below.')}</p>
  `;
}

/** On group sheets: one line per group, then the load categories below carry the items. */
function groupsHtml(gs: NonNullable<LoadAssessmentBasis['groups']>): string {
  return `<h3>${tr('Load groups')}</h3>
  <table><thead><tr><th></th><th>${tr('Group')}</th><th class="n">${tr('Units')}</th><th class="n">${tr('Connected (kW)')}</th><th class="n">${tr('Diversified (kVA)')}</th><th class="n">${tr('Essential (kVA)')}</th></tr></thead><tbody>${gs.map((g) =>
    `<tr><td>${esc(g.letter)}</td><td>${esc(g.name)}</td><td class="n">${n(g.units)}</td><td class="n">${fig.power(g.connectedKw)}</td><td class="n">${fig.power(g.diversifiedKva)}</td><td class="n">${fig.power(g.essentialKva)}</td></tr>`).join('')}</tbody></table>`;
}

function loadAssessmentHtml(l: LoadAssessmentBasis): string {
  const spare = l.sparePct ? tr` × ${n(1 + l.sparePct / 100, 2)} future spare` : '';
  return `
  <p class="note">${tr('Early-stage maximum demand from the building type, its area schedule and the services it needs, before load schedules exist. It is not the designed load; the designed load is in the executive summary.')}</p>
  <h3>${tr('Building')}</h3>
  <table class="meta"><tbody>
    <tr><th>${tr('Building type')}</th><td>${esc(l.typeLabel)}</td></tr>
    <tr><th>${tr('Gross floor area above ground')}</th><td>${n(l.gfaM2)} m²</td></tr>
    <tr><th>${tr('Floors above ground')}</th><td>${n(l.floors)}</td></tr>
    <tr><th>${tr('Basement car park')}</th><td>${l.parkingM2 ? `${n(l.parkingM2)} m²` : tr('None')}</td></tr>
    <tr><th>${tr('Typical maximum demand for this type')}</th><td>${n(l.vaBand[0])}–${n(l.vaBand[1])} VA/m² of GFA</td></tr>
    <tr><th>${tr('Share of HVAC and special services on the generator')}</th><td>${n(l.essentialPct)} %</td></tr>
  </tbody></table>
  ${l.groups ? groupsHtml(l.groups) : legacyInputsHtml(l)}
  <h3>${tr('Load categories and maximum demand')}</h3>
  <table><thead><tr><th>${tr('Category')}</th><th class="n">${tr('Connected (kW)')}</th><th class="n">${tr('Diversity')}</th><th class="n">${tr('Demand (kW)')}</th><th class="n">${tr('On generator (%)')}</th></tr></thead><tbody>${l.categories.map((c) =>
    `<tr><td>${esc(c.label)}</td><td class="n">${fig.power(c.connectedKw)}</td><td class="n">${fig.ratio(c.diversity)}</td><td class="n">${fig.power(c.demandKw)}</td><td class="n">${c.generatorPct === undefined ? '—' : fig.loading(c.generatorPct)}</td></tr>`).join('')}
    <tr class="total"><td>${tr('Sum of demands')}</td><td class="n">${fig.power(l.connectedKw)}</td><td></td><td class="n">${fig.power(l.sumDemandKw)}</td><td></td></tr>
    <tr><td colspan="3">× coincidence ${fig.ratio(l.coincidence)}${spare} = maximum demand</td><td class="n"><b>${fig.power(l.mdKw)} kW</b></td><td></td></tr>
    <tr><td colspan="3">÷ power factor ${fig.ratio(l.pf)}</td><td class="n"><b>${fig.power(l.mdKva)} kVA</b></td><td></td></tr></tbody></table>
  <h3>${tr('Supply')}</h3>
  ${(() => {
    const kpis: [string, string][] = [
      [tr('Maximum demand'), `${fig.power(l.mdKw)} kW · ${fig.power(l.mdKva)} kVA`],
      [tr('VA/m² of GFA'), `${n(l.vaPerM2)} VA/m²`],
      ...(l.tx ? [[tr('Transformers'), `${l.tx.count} × ${fig.plain(l.tx.kva)} kVA`] as [string, string]] : []),
      [tr('Standby generator'), esc(laGenText(l))]
    ];
    return `<div class="grid grid${kpis.length}">${kpis.map(([k, v]) => `<div class="kpi"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
  })()}
  <table><thead><tr><th>${tr('Item')}</th><th>${tr('Value')}</th><th>${tr('Basis')}</th></tr></thead><tbody>
    <tr><td>${tr('Load density')}</td><td${l.inBand ? '' : ' class="warn"'}>${esc(laBandText(l))}</td><td>${n(l.vaBand[0])}–${n(l.vaBand[1])} VA/m² for "${esc(l.typeLabel)}"</td></tr>
    ${l.tx ? `<tr><td>${tr('Transformers')}</td><td>${esc(laTxText(l.tx))}</td><td>Each loaded to ${n(l.tx.maxLoadingPct)} % or less, largest size ${fig.plain(l.tx.maxTxKva)} kVA, ${fig.plain(l.tx.voltage)} V</td></tr>
    <tr><td>${tr('LV incomer per transformer')}</td><td>${fig.current(l.tx.incomerA)} A</td><td>${fig.plain(l.tx.kva)} kVA at ${fig.plain(l.tx.voltage)} V</td></tr>`
    : `<tr><td>${tr('Transformers')}</td><td class="warn">${l.mdKva > 0 ? tr('No size fits') : tr('No demand')}</td><td>${tr('Check the transformer sizes, largest size and maximum loading')}</td></tr>`}
    <tr><td>${tr('Essential demand')}</td><td>${fig.power(l.generatorKw)} kW</td><td>Each category's demand × its share on the generator. Fire and life safety at full load.</td></tr>
    <tr><td>${tr('Standby generator')}</td><td${l.generator || !l.generatorKvaRequired ? '' : ' class="warn"'}>${esc(laGenText(l))}</td><td>${fig.power(l.generatorKvaRequired)} kVA required = ${fig.power(l.generatorKw)} kW ÷ ${fig.ratio(l.pf)} pf × ${fig.ratio(l.genMargin)} margin</td></tr>
  </tbody></table>
  <p class="warning">${tr('The built-in densities and factors are placeholders until you replace them with your own library. This assessment is a planning estimate. Check it against the load schedules as the design develops.')}</p>`;
}
