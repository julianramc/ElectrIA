import { tr } from '../idioma';
import { esTrifilar, SIN_ADAPTAR } from '../calc/sistema';
import { cables, projectCableIssues } from '../calc/cableTable';
import { abrirDatosSolares } from '../calc/fv/datosSolares';
import { POINT_TYPES, SOURCE_KINDS, type Project } from '../types';
import type { MainView } from '../views';
import { unsafeReason } from './projectSafety';

/** Checks on project data at the loading boundary and on the engineering inputs.
 *
 * Two levels, so that a file with a bad value still opens and can be fixed:
 * - checkProjectShape: what the app needs to open the file at all (boards and circuits with ids), and what makes it
 *   safe to draw from (projectSafety: value types, pit IDs, logo, size limits). A file that fails is not opened, and
 *   the message says what is wrong.
 * - projectInputIssues: numbers the calculations divide by or derate with (voltage, power factor, breaker rating…)
 *   that are missing, not finite or physically impossible. They are listed in the To do list as failures, naming
 *   the panel or circuit and the input. */

export class ProjectFileError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown) => typeof v === 'string' && v.trim() !== '';

/** The project, when the data has the structure the app needs; otherwise a ProjectFileError naming the problem. */
export function checkProjectShape(raw: unknown, name = tr('The file')): Project {
  const fail = (why: string): never => { throw new ProjectFileError(tr`${name} is not a valid ElectrIA project: ${why}.`); };
  if (!isObj(raw)) return fail(tr('it does not contain a project'));
  if (!Array.isArray(raw.boards)) return fail(tr('the list of panels (boards) is missing'));
  if (!Array.isArray(raw.feeders)) return fail(tr('the list of circuits (feeders) is missing'));
  raw.boards.forEach((b, i) => { if (!isObj(b) || !isId(b.id)) fail(tr`panel ${i + 1} has no name (id)`); });
  raw.feeders.forEach((f, i) => {
    if (!isObj(f) || !isId(f.id)) fail(tr`circuit ${i + 1} has no id`);
    else if (!isId(f.boardId)) fail(tr`circuit ${String(f.id)} does not say which panel it is on`);
  });
  // Values that reach the drawings must have the right types; refuse a file built to inject markup or strain the app.
  const unsafe = unsafeReason(raw);
  if (unsafe) fail(unsafe);
  return raw as unknown as Project;
}

export interface InputIssue { status: 'bad' | 'warn'; text: string; go?: { view: MainView; boardId?: string; feederId?: string }; clase?: 'red' }

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const show = (v: unknown) => (v === undefined ? 'missing' : v === null ? 'blank' : String(v));

/** Engineering inputs that cannot give a valid result. Empty for a sound project. */
export function projectInputIssues(p: Project): InputIssue[] {
  const out: InputIssue[] = [];
  const proj: string[] = [];
  if (!fin(p.voltageV) || p.voltageV <= 0) proj.push(tr`system voltage ${show(p.voltageV)} V (must be above 0)`);
  if (!fin(p.frequencyHz) || p.frequencyHz <= 0) proj.push(tr`frequency ${show(p.frequencyHz)} Hz (must be above 0)`);
  if (!fin(p.vdLimitPct) || p.vdLimitPct <= 0) proj.push(tr`voltage drop limit ${show(p.vdLimitPct)} % (must be above 0)`);
  if (p.vdTempC !== undefined && !fin(p.vdTempC)) proj.push(tr`conductor temperature ${show(p.vdTempC)} °C (not a number)`);
  if (proj.length) out.push({ status: 'bad', text: tr`Project settings: ${proj.join('; ')}` });
  if (esTrifilar(p)) {
    out.push({ status: 'warn', text: tr`Red 120/240 V trifilar: se calculan corrientes, conductores, caída de tensión, cortocircuito, lazo de tierra y balance de fases. Aún no están adaptados: ${SIN_ADAPTAR}.`, clase: 'red' });
    const enB = p.feeders.filter((f) => f.phase === 'B').map((f) => f.id);
    if (enB.length) out.push({ status: 'bad', text: tr`La red 120/240 V trifilar solo tiene las fases R e Y. Cambia la fase de: ${enB.join(', ')}` });
  }
  const cableRows = projectCableIssues(p.cableRows);
  if (cableRows.length) out.push({ status: 'bad', text: tr`Project cable rows (not used): ${cableRows.join('; ')}` });

  const radiacion = p.radiacion === undefined ? undefined : abrirDatosSolares(p.radiacion).error;
  if (radiacion) out.push({ status: 'bad', text: radiacion, go: { view: 'solar' } });

  for (const b of p.boards) {
    const bad: string[] = [];
    const pos = (v: number | undefined, label: string, unit: string) => { if (v !== undefined && v !== null && (!fin(v) || v <= 0)) bad.push(tr`${label} ${show(v)}${unit} (must be above 0)`); };
    pos(b.voltageV, 'board voltage', ' V');
    pos(b.sourceKva, 'transformer rating', ' kVA');
    pos(b.sourceImpedancePct, 'transformer impedance', ' %');
    pos(b.sourceXr, tr('transformer X/R'), '');
    pos(b.sourcePkKw, tr('transformer load loss Pk'), ' kW');
    pos(b.sourcePrimaryKv, tr('transformer primary voltage'), ' kV');
    if (b.sourceTapPct !== undefined && b.sourceTapPct !== null && (!fin(b.sourceTapPct) || Math.abs(b.sourceTapPct) > 10)) bad.push(tr`transformer tap ${show(b.sourceTapPct)} % (must be between -10 and 10)`);
    const sb = b.standby;
    if (sb) {
      pos(sb.xdPct, tr('standby generator X″d'), ' %');
      if (fin(sb.xdPct) && sb.xdPct >= 100) bad.push(tr`standby generator X″d ${sb.xdPct} % (must be below 100 %)`);
      pos(sb.xdTransientPct, tr('standby generator X′d'), ' %');
      if (fin(sb.xdTransientPct) && sb.xdTransientPct >= 100) bad.push(tr`standby generator X′d ${sb.xdTransientPct} % (must be below 100 %)`);
    }
    const sup = b.supply;
    if (sup) {
      if (sup.kind !== undefined && !SOURCE_KINDS.some((k) => k.value === sup.kind)) bad.push(tr`supply kind ${show(sup.kind)} (must be one of ${SOURCE_KINDS.map((k) => k.value).join(', ')})`);
      pos(sup.xr, tr('supply X/R'), '');
      pos(sup.ratedKva, tr('supply source rating'), ' kVA');
      pos(sup.xdPct, tr('supply source X″d'), ' %');
      if (fin(sup.xdPct) && sup.xdPct >= 100) bad.push(tr`supply source X″d ${sup.xdPct} % (must be below 100 %)`);
      pos(sup.xdTransientPct, tr('supply source X′d'), ' %');
      if (fin(sup.xdTransientPct) && sup.xdTransientPct >= 100) bad.push(tr`supply source X′d ${sup.xdTransientPct} % (must be below 100 %)`);
      pos(sup.sustainedMultiple, tr('supply source sustained fault current multiple'), '');
      if (fin(sup.sustainedMultiple) && sup.sustainedMultiple > 10) bad.push(tr`supply source sustained fault current multiple ${sup.sustainedMultiple} (must be at most 10 × rated)`);
      pos(sup.faultMultiple, tr('supply source fault current multiple'), '');
      if (fin(sup.faultMultiple) && sup.faultMultiple > 10) bad.push(tr`supply source fault current multiple ${sup.faultMultiple} (must be between 1 and 10 × rated)`);
      else if (fin(sup.faultMultiple) && sup.faultMultiple > 0 && sup.faultMultiple < 1) bad.push(tr`supply source fault current multiple ${sup.faultMultiple} (must be between 1 and 10 × rated)`);
      pos(sup.faultKaMin, tr('supply minimum fault level'), ' kA');
      pos(sup.faultKaFn, 'falla de fase a neutro de la entrega', ' kA');
      pos(sup.trafoKva, 'potencia del transformador que alimenta', ' kVA');
      pos(sup.trafoZPct, 'impedancia del transformador que alimenta', ' %');
      if (fin(sup.trafoZPct) && sup.trafoZPct >= 100) bad.push(`impedancia del transformador que alimenta ${sup.trafoZPct} % (debe ser menor que 100 %)`);
      pos(sup.zeOhm, tr('supply Ze'), ' Ω');
      pos(sup.allowedA, tr('supply allowed load'), ' A');
      if (sup.vdUsedPct !== undefined && (!fin(sup.vdUsedPct) || sup.vdUsedPct < 0 || (fin(p.vdLimitPct) && sup.vdUsedPct >= p.vdLimitPct))) bad.push(tr`supply voltage drop used ${show(sup.vdUsedPct)} % (must be 0 or more and below the ${show(p.vdLimitPct)} % limit)`);
      if (fin(sup.faultKaMin) && fin(sup.faultKa) && sup.faultKaMin > sup.faultKa) bad.push(tr`supply minimum fault level ${sup.faultKaMin} kA (above the fault level ${sup.faultKa} kA)`);
      if (sup.incomer) {
        const c = sup.incomer;
        if (!fin(c.cableCsaMm2) || c.cableCsaMm2 <= 0) bad.push(tr`supply incoming cable size ${show(c.cableCsaMm2)} mm² (must be above 0)`);
        if (!fin(c.lengthM) || c.lengthM <= 0) bad.push(tr`supply incoming cable length ${show(c.lengthM)} m (must be above 0)`);
        if (c.cpcMm2 !== undefined && (!fin(c.cpcMm2) || c.cpcMm2 <= 0)) bad.push(tr`supply incoming cable earth conductor ${show(c.cpcMm2)} mm² (must be above 0)`);
        // A size with no cable data cannot be put through the earth fault loop.
        else if (c.cpcMm2 !== undefined && !cables().some((x) => x.csaMm2 === c.cpcMm2)) bad.push(tr`supply incoming cable earth conductor ${c.cpcMm2} mm² (not a size in the cable data)`);
        if (c.parallel !== undefined && (!fin(c.parallel) || c.parallel < 1 || !Number.isInteger(c.parallel))) bad.push(tr`supply incoming cable parallel runs ${show(c.parallel)} (a whole number, 1 or more)`);
      }
    }
    if (bad.length) out.push({ status: 'bad', text: tr`Panel ${b.id}: ${bad.join('; ')}`, go: { view: 'sizing' } });
    else if (fin(b.sourceImpedancePct) && b.sourceImpedancePct > 20) out.push({ status: 'warn', text: tr`Panel ${b.id}: transformer impedance ${b.sourceImpedancePct} % is unusually high — check the value`, go: { view: 'sizing' } });
  }

  for (const f of p.feeders) {
    const bad: string[] = [];
    const need = (ok: boolean, label: string, v: unknown, rule: string) => { if (!ok) bad.push(`${label} ${show(v)} (${rule})`); };
    const isLoad = !f.feedsBoardId && !f.kvar;
    if (!f.feedsBoardId) {
      need(fin(f.loadKw) && f.loadKw >= 0, tr('load kW'), f.loadKw, tr('0 or more'));
      need(fin(f.demandFactor) && f.demandFactor >= 0 && f.demandFactor <= 1, 'demand factor', f.demandFactor, '0 to 1');
    }
    if (isLoad) need(fin(f.powerFactor) && f.powerFactor > 0 && f.powerFactor <= 1, 'power factor', f.powerFactor, tr('above 0, at most 1'));
    if (f.kvar !== undefined) need(fin(f.kvar) && f.kvar >= 0, 'capacitor kvar', f.kvar, tr('0 or more'));
    need(fin(f.lengthM) && f.lengthM >= 0, tr('cable length m'), f.lengthM, tr('0 or more'));
    need(fin(f.cableCsaMm2) && f.cableCsaMm2 > 0, tr('cable size mm²'), f.cableCsaMm2, 'above 0');
    if (f.cpcMm2 !== undefined) need(fin(f.cpcMm2) && f.cpcMm2 > 0, tr('earth conductor mm²'), f.cpcMm2, 'above 0');
    if (f.parallel !== undefined) need(fin(f.parallel) && f.parallel >= 1 && Number.isInteger(f.parallel), 'parallel runs', f.parallel, tr('a whole number, 1 or more'));
    need([2, 3, 4].includes(f.cores), 'cores', f.cores, '2, 3 or 4');
    need(fin(f.breakerRatingA) && f.breakerRatingA > 0, tr('breaker rating A'), f.breakerRatingA, 'above 0');
    need(fin(f.breakerIcuKa) && f.breakerIcuKa > 0, tr('breaker Icu kA'), f.breakerIcuKa, 'above 0');
    if (f.inlineTx) {
      need(fin(f.inlineTx.sourceKva) && f.inlineTx.sourceKva > 0, tr('in-line transformer kVA'), f.inlineTx.sourceKva, 'above 0');
      need(fin(f.inlineTx.sourceImpedancePct) && f.inlineTx.sourceImpedancePct > 0, tr('in-line transformer impedance %'), f.inlineTx.sourceImpedancePct, 'above 0');
      if (f.inlineTx.sourceXr !== undefined) need(fin(f.inlineTx.sourceXr) && f.inlineTx.sourceXr > 0, tr('in-line transformer X/R'), f.inlineTx.sourceXr, 'above 0');
      if (f.inlineTx.sourcePkKw !== undefined) need(fin(f.inlineTx.sourcePkKw) && f.inlineTx.sourcePkKw > 0, tr('in-line transformer load loss Pk kW'), f.inlineTx.sourcePkKw, 'above 0');
      if (f.inlineTx.sourcePrimaryKv !== undefined) need(fin(f.inlineTx.sourcePrimaryKv) && f.inlineTx.sourcePrimaryKv > 0, tr('in-line transformer primary kV'), f.inlineTx.sourcePrimaryKv, 'above 0');
    }
    if (f.loadItems !== undefined) {
      if (!Array.isArray(f.loadItems)) bad.push(tr('load items (not a list)'));
      else f.loadItems.forEach((it, i) => {
        const label = tr`load item ${i + 1}${it?.reference || it?.name ? ` (${it.reference || it.name})` : ''}`;
        need(fin(it?.quantity) && it.quantity >= 1 && Number.isInteger(it.quantity), `${label} quantity`, it?.quantity, tr('a whole number, 1 or more'));
        need(fin(it?.unitWatts) && it.unitWatts >= 0, `${label} watts`, it?.unitWatts, tr('0 or more'));
        need(POINT_TYPES.some((t) => t.value === it?.pointType), tr`${label} point type`, it?.pointType, tr('a schedule column'));
      });
    }
    if (bad.length) out.push({ status: 'bad', text: tr`Circuit ${f.id}: ${bad.join('; ')}`, go: { view: 'design', feederId: f.id } });
  }
  return out;
}
