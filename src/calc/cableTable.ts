import { tr } from '../idioma';
import { supplyIncomerFeeder, type Feeder, type Project } from '../types';
import { forgetNetworks } from './network';
import { enColombia } from './perfilActivo';
import { cablesCo, calibreDe } from './co/cables';
import { aislamientoCircuito_C } from './co/aislamientoCircuito';
import { AISLAMIENTO_C, ampacidadConductor, factorAmbiente, tierraEquipos, type AislamientoC } from './co/ampacidad';
import { calibreMinimo } from './co/calibre';
import { portadoresCompartidos } from './co/tuberiaCompartida';
import type { Material } from './co/conductores';
import { AL_R20_OHM_PER_KM, familyRatingA, DEFAULT_FAMILY, familyKey, familyLabel, feederFamily, familyOfType, isDefaultFamily, maxTempOf, singleCoreXOhmPerKm, type CableFamily } from './cableFamily';

// Reference data for copper, XLPE-insulated, steel-wire-armoured (SWA) cable,
// 4-core, laid in free air at 30°C ambient — a common LV distribution cable
// construction. R values (ohm/km at 20°C DC) are IEC 60228 standard values.
// X and ampacity are typical published figures for this cable type and are
// approximations: for a real project, replace with the manufacturer's
// datasheet or the exact IEC 60364-5-52 table for your installation method.
export interface CableSpec {
  csaMm2: number;
  rOhmPerKm20C: number; // DC resistance at 20°C, ohm/km (IEC 60228)
  xOhmPerKm: number; // reactance, ohm/km (typical, multicore)
  ampacityA: number; // current rating in free air, 30°C ambient, XLPE 90°C
  ratePerM?: number; // supply + install rate for the BOQ (from Cables.xlsx)
  /** Where the row's values come from (Cables.xlsx; blank on the built-in reference rows). */
  manufacturer?: string;
  cableType?: string; // e.g. "Cu/XLPE/SWA/PVC 0.6/1 kV, 4-core"
  /** The row's cable family (src/calc/cableFamily.ts); absent = copper / XLPE / multicore. */
  family?: CableFamily;
  installMethod?: string; // e.g. "IEC 60364-5-52 method E, free air"
  referenceDoc?: string; // datasheet or table the values were taken from
  /** Current rating (A, 30 °C air / 20 °C ground, before derating) for other installation methods. */
  methodRatings?: Partial<Record<InstallMethod, number>>;
}

/** IEC 60364-5-52 reference installation methods. `ampacityA` is method E. */
export type InstallMethod = 'E' | 'C' | 'B1' | 'B2' | 'A1' | 'A2' | 'D1' | 'D2';
export const INSTALL_METHODS: { id: InstallMethod; label: string; ground: boolean }[] = [
  { id: 'E', label: tr('E — in free air / on a tray'), ground: false },
  { id: 'C', label: tr('C — clipped direct to a wall'), ground: false },
  { id: 'B1', label: tr('B1 — single cores in conduit / trunking on a wall'), ground: false },
  { id: 'B2', label: tr('B2 — multicore in conduit / trunking on a wall'), ground: false },
  { id: 'A1', label: tr('A1 — single cores in conduit in an insulated wall'), ground: false },
  { id: 'A2', label: tr('A2 — multicore in conduit in an insulated wall'), ground: false },
  { id: 'D1', label: tr('D1 — in ducts in the ground'), ground: true },
  { id: 'D2', label: tr('D2 — direct in the ground'), ground: true }
];
export const methodOf = (f: Pick<Feeder, 'installMethod'>): InstallMethod => f.installMethod ?? 'E';
export const isBuried = (m: InstallMethod) => m === 'D1' || m === 'D2';

/** Built-in reference ratings for the methods other than E, by size (A). Empty until the IEC 60364-5-52
 * Annex B tables are added from a verified copy of the standard; without a value (here or in Cables.xlsx) a
 * circuit on that method has no rating and shows DATA REQUIRED — nothing is substituted. */
export const REFERENCE_METHOD_RATINGS: Partial<Record<Exclude<InstallMethod, 'E'>, Record<number, number>>> = {};

/** Where a cable size's values come from:
 * - reference: the app's built-in approximate values (or a Cables.xlsx row still holding them unchanged)
 * - user: a Cables.xlsx row edited without naming a manufacturer and reference document
 * - manufacturer: a Cables.xlsx row naming its manufacturer and reference document
 * - fallback: the size is missing from Cables.xlsx, so the built-in reference value was used.
 * - norma: calibre AWG o kcmil de la NTC 2050 (proyectos con perfil Colombia). */
export type CableSource = 'reference' | 'user' | 'manufacturer' | 'fallback' | 'norma';
export const CABLE_SOURCE_TEXT: Record<CableSource, string> = {
  reference: tr('app reference value (approximate, not manufacturer-verified)'),
  user: tr('user-entered in Cables.xlsx (no manufacturer / reference document given)'),
  manufacturer: tr('manufacturer data (Cables.xlsx)'),
  fallback: tr('not in Cables.xlsx; app reference value used instead (approximate)'),
  norma: tr('valor de la NTC 2050 (tablas 8, 9 y 310.15(B)(16))')
};

/** Built-in reference data; replaced by Cables.xlsx when that has rows. */
export const REFERENCE_CABLE_TABLE: CableSpec[] = [
  { csaMm2: 1.5, rOhmPerKm20C: 12.1, xOhmPerKm: 0.1, ampacityA: 26 },
  { csaMm2: 2.5, rOhmPerKm20C: 7.41, xOhmPerKm: 0.1, ampacityA: 36 },
  { csaMm2: 4, rOhmPerKm20C: 4.61, xOhmPerKm: 0.09, ampacityA: 47 },
  { csaMm2: 6, rOhmPerKm20C: 3.08, xOhmPerKm: 0.09, ampacityA: 60 },
  { csaMm2: 10, rOhmPerKm20C: 1.83, xOhmPerKm: 0.09, ampacityA: 80 },
  { csaMm2: 16, rOhmPerKm20C: 1.15, xOhmPerKm: 0.085, ampacityA: 105 },
  { csaMm2: 25, rOhmPerKm20C: 0.727, xOhmPerKm: 0.085, ampacityA: 138 },
  { csaMm2: 35, rOhmPerKm20C: 0.524, xOhmPerKm: 0.08, ampacityA: 168 },
  { csaMm2: 50, rOhmPerKm20C: 0.387, xOhmPerKm: 0.08, ampacityA: 200 },
  { csaMm2: 70, rOhmPerKm20C: 0.268, xOhmPerKm: 0.08, ampacityA: 253 },
  { csaMm2: 95, rOhmPerKm20C: 0.193, xOhmPerKm: 0.075, ampacityA: 306 },
  { csaMm2: 120, rOhmPerKm20C: 0.153, xOhmPerKm: 0.075, ampacityA: 354 },
  { csaMm2: 150, rOhmPerKm20C: 0.124, xOhmPerKm: 0.075, ampacityA: 393 },
  { csaMm2: 185, rOhmPerKm20C: 0.0991, xOhmPerKm: 0.07, ampacityA: 448 },
  { csaMm2: 240, rOhmPerKm20C: 0.0754, xOhmPerKm: 0.07, ampacityA: 528 },
  { csaMm2: 300, rOhmPerKm20C: 0.0601, xOhmPerKm: 0.07, ampacityA: 603 }
];

// Ambient temperature correction factors for 90°C (XLPE) cable, relative to
// 30°C ambient. Calculated, not taken from a table: the conductor's permitted
// temperature rise at that ambient over its rise at 30°C, √((90 − θ) / (90 − 30)),
// at 5 K steps, rounded to two places. IEC 60364-5-52 Table B.52.14 is the
// table to check them against.
// PVC (70 °C) cable: the same formula with 70 in place of 90, to 60 °C as the table does.
const XLPE_MAX_C = 90;
const AMBIENT_REF_C = 30;
const ambientPoints = (maxC: number, count: number): [number, number][] => Array.from({ length: count }, (_, i): [number, number] => {
  const t = 25 + 5 * i;
  return [t, Math.round(Math.sqrt((maxC - t) / (maxC - AMBIENT_REF_C)) * 100) / 100];
});
const AMBIENT_POINTS = ambientPoints(XLPE_MAX_C, 10);
const AMBIENT_POINTS_PVC = ambientPoints(70, 8);

/** Range the correction table covers. Outside it the factor is held at the
 * end value (no extrapolation): conservative below 25 °C, NOT conservative
 * above 70 °C — see ambientCheck. */
export const AMBIENT_RANGE_C = { min: AMBIENT_POINTS[0][0], max: AMBIENT_POINTS[AMBIENT_POINTS.length - 1][0] } as const;

/** Ambient correction factor of the open project's profile. Colombia: la tabla de la NTC 2050, sin pasar de 1 porque
 * la ampacidad de esa tabla ya es la de los terminales. */
export const ambientCorrectionFactor = (ambientC: number, family?: CableFamily): number =>
  enColombia() ? Math.min(1, factorAmbiente(ambientC)) : iecAmbientFactor(ambientC, family);

/** Ambient correction factor, interpolated in the table. Not a number in →
 * NaN out (never a made-up 1.0), so a missing ambient fails every rating check. */
export function iecAmbientFactor(ambientC: number, family?: CableFamily): number {
  if (!Number.isFinite(ambientC)) return NaN;
  const pvc = maxTempOf(family) === 70;
  const pts = pvc ? AMBIENT_POINTS_PVC : AMBIENT_POINTS;
  // PVC above its table: no factor (the 60 °C value would overstate the rating).
  if (pvc && ambientC > pts[pts.length - 1][0]) return NaN;
  if (ambientC <= pts[0][0]) return pts[0][1];
  if (ambientC >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [t1, f1] = pts[i];
    const [t2, f2] = pts[i + 1];
    if (ambientC >= t1 && ambientC <= t2) {
      const frac = (ambientC - t1) / (t2 - t1);
      return f1 + frac * (f2 - f1);
    }
  }
  return NaN;
}

/** Whether an ambient temperature is inside the correction table, and what
 * using it means: 'bad' when the factor would be optimistic or there is no
 * number, 'warn' when it is held at the (conservative) 25 °C value. */
export function ambientCheck(ambientC: number): { status: 'ok' | 'warn' | 'bad'; problem?: string } {
  if (enColombia()) return Number.isNaN(factorAmbiente(ambientC)) ? { status: 'bad', problem: tr('La temperatura ambiente de diseño debe ser un número de hasta 70 °C: la NTC 2050 no da factor para más') } : { status: 'ok' };
  const { min, max } = AMBIENT_RANGE_C;
  if (!Number.isFinite(ambientC)) return { status: 'bad', problem: tr('Design ambient temperature is not a number — cable ratings cannot be derated') };
  if (ambientC > max) return { status: 'bad', problem: tr`Design ambient ${ambientC} °C is above the ${max} °C the derating table covers — the ${max} °C factor would overstate the cable rating` };
  if (ambientC < min) return { status: 'warn', problem: tr`Design ambient ${ambientC} °C is below the ${min} °C the derating table covers — the ${min} °C factor is used (conservative)` };
  return { status: 'ok' };
}

let active: CableSpec[] = REFERENCE_CABLE_TABLE;
/** Cables.xlsx rows of the other cable families, by family key. */
let familyRows = new Map<string, CableSpec[]>();
const builtInFamily = new Map<string, CableSpec | null>();

/** Cable data in use: the database's Cables.xlsx when it has valid rows,
 * otherwise the built-in reference table. Sorted by size. */
export function cables(): CableSpec[] {
  if (enColombia()) return withOwn(cablesCo('cobre'));
  return merged;
}

/** The project's own cable rows (Project.cableRows), used before the database rows; valid rows only. */
let projectRows: CableSpec[] = [];
let projectSource: CableSpec[] | undefined;
let merged: CableSpec[] = REFERENCE_CABLE_TABLE;
const projectOwnRows = () => projectRows.filter((r) => isDefaultFamily(r.family));
const withOwn = (base: CableSpec[]): CableSpec[] => {
  const own = projectOwnRows();
  return own.length ? [...base.filter((c) => !own.some((o) => o.csaMm2 === c.csaMm2)), ...own].sort((a, b) => a.csaMm2 - b.csaMm2) : base;
};
/** Las secciones para una lista, con la que ya tiene el circuito aunque no sea de la tabla: así nunca se muestra otra. */
export const sizesWith = (...actuales: (number | undefined)[]): number[] =>
  [...new Set([...cables().map((c) => c.csaMm2), ...actuales.filter((v): v is number => !!v)])].sort((a, b) => a - b);
/** Como sizeText, sin espacio antes de mm²: así se escribe en los planos. */
export const sizeTight = (csaMm2: number): string => sizeText(csaMm2).replace(' mm²', 'mm²');
/** Como sizeText, para columnas que ya dicen mm²: "12 AWG" o "4". */
export const sizeCell = (csaMm2: number): string => sizeText(csaMm2).replace(' mm²', '');
/** La sección en una celda de hoja: el número de siempre en IEC, el calibre en Colombia. */
export const sizeValue = (csaMm2: number): string | number => (enColombia() ? sizeCell(csaMm2) : csaMm2);
/** Lo que se escribe en esa celda: "12 AWG", "12" o "250 kcmil" en Colombia; mm² en IEC. null si no es de la tabla. */
export function parseSize(texto: string): number | null {
  const t = texto.trim();
  const calibre = enColombia() ? t.replace(/\s*(awg|kcmil|mcm)$/i, '') : undefined;
  const n = Number(t.replace(',', '.'));
  return (cables().find((c) => calibre !== undefined && calibreDe(c.csaMm2)?.calibre === calibre) ?? cables().find((c) => c.csaMm2 === n))?.csaMm2 ?? null;
}
const mergeRows = () => { merged = withOwn(active); };

/** Una sección como se nombra en el perfil abierto: "12 AWG" en Colombia; "4 mm²" en IEC o si no es un calibre. */
export function sizeText(csaMm2: number): string {
  const c = enColombia() ? calibreDe(csaMm2) : undefined;
  return c ? `${c.calibre} ${c.unidad}` : tr`${csaMm2} mm²`;
}

const finPos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const METHOD_IDS = ['E', 'C', 'B1', 'B2', 'A1', 'A2', 'D1', 'D2'];

/** Why a saved project cable row cannot be used; '' when it can. */
export function projectCableRowIssue(r: unknown): string {
  if (typeof r !== 'object' || r === null || Array.isArray(r)) return tr('not a row');
  const x = r as Record<string, unknown>;
  if (!finPos(x.csaMm2)) return tr`size ${String(x.csaMm2)} mm² (must be above 0)`;
  if (!finPos(x.rOhmPerKm20C)) return tr`${x.csaMm2} mm²: R at 20 °C ${String(x.rOhmPerKm20C)} (must be above 0)`;
  if (typeof x.xOhmPerKm !== 'number' || !Number.isFinite(x.xOhmPerKm) || x.xOhmPerKm < 0) return tr`${x.csaMm2} mm²: X ${String(x.xOhmPerKm)} (must be 0 or more)`;
  if (!finPos(x.ampacityA)) return tr`${x.csaMm2} mm²: current rating ${String(x.ampacityA)} A (must be above 0)`;
  if (x.family !== undefined) {
    const f = x.family as Record<string, unknown> | null;
    if (!f || !['cu', 'al'].includes(String(f.conductor)) || !['xlpe', 'pvc'].includes(String(f.insulation)) || !['multi', 'trefoil', 'flat'].includes(String(f.form))) return tr`${x.csaMm2} mm²: unknown cable family`;
  }
  if (x.methodRatings !== undefined) {
    const m = x.methodRatings as Record<string, unknown> | null;
    if (!m || typeof m !== 'object' || Object.entries(m).some(([k, v]) => !METHOD_IDS.includes(k) || !finPos(v))) return tr`${x.csaMm2} mm²: installation-method ratings must be amps above 0`;
  }
  return '';
}

/** Problems with the project's saved cable rows (bad rows and repeated size / family), one text each. */
export function projectCableIssues(rows: unknown): string[] {
  if (rows === undefined) return [];
  if (!Array.isArray(rows)) return [tr('project cable rows are not a list')];
  const out: string[] = [], seen = new Set<string>();
  for (const r of rows) {
    const why = projectCableRowIssue(r);
    if (why) { out.push(why); continue; }
    const row = r as CableSpec, key = `${isDefaultFamily(row.family) ? '' : familyKey(row.family!)}|${row.csaMm2}`;
    if (seen.has(key)) out.push(tr`${row.csaMm2} mm²: listed twice`); else seen.add(key);
  }
  return out;
}

/** Sets the project's own cable rows (undefined or empty = none). Unusable rows are ignored, and the first
 * row of a repeated size / family wins. The same list again changes nothing. */
export function setProjectCables(rows: CableSpec[] | undefined): void {
  if (rows === projectSource) return;
  projectSource = rows;
  const seen = new Set<string>();
  projectRows = (Array.isArray(rows) ? rows : []).filter((r) => {
    if (projectCableRowIssue(r)) return false;
    const key = `${isDefaultFamily(r.family) ? '' : familyKey(r.family!)}|${r.csaMm2}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  mergeRows();
  forgetNetworks();
}

/** Sets the cable data (null = back to the built-in reference). */
export function setCables(rows: CableSpec[] | null): void {
  const own = (rows ?? []).filter((r) => isDefaultFamily(r.family));
  active = own.length ? [...own].sort((a, b) => a.csaMm2 - b.csaMm2) : REFERENCE_CABLE_TABLE;
  familyRows = new Map();
  for (const r of rows ?? []) if (!isDefaultFamily(r.family)) familyRows.set(familyKey(r.family!), [...(familyRows.get(familyKey(r.family!)) ?? []), r]);
  mergeRows();
  forgetNetworks();
}
/** True when the calculations use the app's built-in reference cable values
 * (approximations — replace with manufacturer data via Cables.xlsx). */
export const usingReferenceCables = () => active === REFERENCE_CABLE_TABLE;
export const cablesSource = () => (usingReferenceCables() ? tr('app reference values (approximate, not manufacturer data)') : tr('Cables.xlsx (LV Database)'));
/** Notice printed on outputs made with the reference values. */
export const REFERENCE_DATA_NOTICE = tr('Cable data: app reference values (approximate, not manufacturer-verified). Replace them in Cables.xlsx before relying on these results.');

const sameValues = (a: CableSpec, b: CableSpec) => a.rOhmPerKm20C === b.rOhmPerKm20C && a.xOhmPerKm === b.xOhmPerKm && a.ampacityA === b.ampacityA;

/** The app's own values for a size of another cable family: R at 20 °C from the aluminium table or the
 * reference table (copper); X of the reference table for a multicore cable (the same geometry) or calculated for
 * single cores; the family's built-in current rating for the default installation method (familyRatingA). A size
 * with no built-in rating has none (NaN): it must come from Cables.xlsx, nothing is substituted. */
function builtInFamilySpec(csaMm2: number, family: CableFamily): CableSpec | null {
  const key = `${familyKey(family)}|${csaMm2}`;
  if (!builtInFamily.has(key)) {
    const ref = REFERENCE_CABLE_TABLE.find((c) => c.csaMm2 === csaMm2);
    const r = family.conductor === 'al' ? AL_R20_OHM_PER_KM[csaMm2] : ref?.rOhmPerKm20C;
    const x = family.form === 'multi' ? ref?.xOhmPerKm : singleCoreXOhmPerKm(csaMm2, family.form);
    builtInFamily.set(key, r && x ? { csaMm2, rOhmPerKm20C: r, xOhmPerKm: x, ampacityA: familyRatingA(family, csaMm2) ?? NaN, family } : null);
  }
  return builtInFamily.get(key)!;
}

/** A cable size's data and where it comes from; null when no data has the size. `family`: the cable family
 * (default copper / XLPE / multicore). */
export function resolveCable(csaMm2: number, family: CableFamily = DEFAULT_FAMILY): { spec: CableSpec; source: CableSource } | null {
  const own = projectRowOf(csaMm2, family);
  return own ? { spec: own, source: rowSource(own) } : databaseCable(csaMm2, family);
}

const rowSource = (r: CableSpec): CableSource => (r.manufacturer?.trim() && r.referenceDoc?.trim() ? 'manufacturer' : 'user');
const projectRowOf = (csaMm2: number, family?: CableFamily) =>
  projectRows.find((c) => c.csaMm2 === csaMm2 && (isDefaultFamily(family) ? isDefaultFamily(c.family) : !isDefaultFamily(c.family) && familyKey(c.family!) === familyKey(family!)));

/** The database's data for a size (Cables.xlsx, else the built-in values), without the project's own rows. */
function databaseCable(csaMm2: number, family: CableFamily = DEFAULT_FAMILY): { spec: CableSpec; source: CableSource } | null {
  const ntc = enColombia() ? cablesCo(family.conductor === 'al' ? 'aluminio' : 'cobre').find((c) => c.csaMm2 === csaMm2) : undefined;
  if (ntc) return { spec: ntc, source: 'norma' };
  if (!isDefaultFamily(family)) {
    const own = familyRows.get(familyKey(family))?.find((c) => c.csaMm2 === csaMm2);
    if (own) return { spec: own, source: own.manufacturer?.trim() && own.referenceDoc?.trim() ? 'manufacturer' : 'user' };
    const built = builtInFamilySpec(csaMm2, family);
    return built ? { spec: built, source: 'reference' } : null;
  }
  const ref = REFERENCE_CABLE_TABLE.find((c) => c.csaMm2 === csaMm2);
  if (usingReferenceCables()) return ref ? { spec: ref, source: 'reference' } : null;
  const db = active.find((c) => c.csaMm2 === csaMm2);
  if (!db) return ref ? { spec: ref, source: 'fallback' } : null;
  if (db.manufacturer?.trim() && db.referenceDoc?.trim()) return { spec: db, source: 'manufacturer' };
  return { spec: db, source: ref && sameValues(db, ref) ? 'reference' : 'user' };
}

export function getCable(csaMm2: number, family?: CableFamily): CableSpec {
  // A project may use a size the database doesn't list; the reference value
  // is used for it rather than failing the whole calculation — resolveCable /
  // cableDataStatus report that it happened.
  const c = resolveCable(csaMm2, family);
  if (!c) throw new Error(tr`No cable data for ${csaMm2} mm²${isDefaultFamily(family) ? '' : ` ${familyLabel(family!)}`}`);
  return c.spec;
}

/** The current rating of a size for an installation method (before derating), and where it comes from;
 * null when neither Cables.xlsx nor the built-in reference has one. Method E is the cable data's own rating. */
export function methodRating(csaMm2: number, method: InstallMethod, family?: CableFamily): { a: number; source: CableSource } | null {
  const r = resolveCable(csaMm2, family);
  if (!r) return null;
  // The project's own row first; a method it does not give is looked up in the database rows below.
  const mine = projectRowOf(csaMm2, family);
  if (mine) {
    const a = method === 'E' ? mine.ampacityA : mine.methodRatings?.[method];
    if (a !== undefined && Number.isFinite(a) && a > 0) return { a, source: rowSource(mine) };
  }
  if (!isDefaultFamily(family)) {
    const d = databaseCable(csaMm2, family);
    const a = d ? (method === 'E' ? d.spec.ampacityA : d.spec.methodRatings?.[method]) : undefined;
    return d && a !== undefined && Number.isFinite(a) && a > 0 ? { a, source: d.source } : null;
  }
  const d = databaseCable(csaMm2, family) ?? r;
  if (d.source === 'norma') return { a: d.spec.ampacityA, source: 'norma' }; // la tabla cubre canalización, cable y tierra
  if (method === 'E') return { a: d.spec.ampacityA, source: d.source };
  const own = d.source === 'fallback' ? undefined : d.spec.methodRatings?.[method];
  if (own !== undefined && Number.isFinite(own) && own > 0) return { a: own, source: d.source === 'manufacturer' ? 'manufacturer' : usingReferenceCables() ? 'reference' : 'user' };
  const ref = REFERENCE_METHOD_RATINGS[method]?.[csaMm2];
  return ref ? { a: ref, source: usingReferenceCables() ? 'reference' : 'fallback' } : null;
}

/** The cables the project uses: its feeders and the incoming cable of each first board on an LV supply. */
type CableUse = Pick<Project, 'feeders'> & Partial<Pick<Project, 'boards' | 'cableDataByType'>>;
export const cablesInUse = (project: CableUse): Feeder[] => [...project.feeders, ...(project.boards ?? []).flatMap((b) => supplyIncomerFeeder(b) ?? [])];

/** Where the data for each cable size the project uses comes from (phase and
 * protective conductors), smallest size first. `missing`: sizes no data has. */
export function cableDataStatus(project: CableUse): { sizes: { csaMm2: number; source: CableSource }[]; missing: number[]; methods: { csaMm2: number; method: InstallMethod; source?: CableSource }[]; families: FamilyUse[] } {
  const used = new Set<number>(), byMethod = new Map<string, { csaMm2: number; method: InstallMethod }>();
  const byFamily = new Map<string, { csaMm2: number; method: InstallMethod; family: CableFamily }>();
  for (const f of cablesInUse(project)) {
    const m = methodOf(f), family = feederFamily(project, f);
    if (!isDefaultFamily(family)) {
      // Another family: the cable's own data and rating; its protective conductor is the same family.
      byFamily.set(`${familyKey(family)}|${f.cableCsaMm2}|${m}`, { csaMm2: f.cableCsaMm2, method: m, family });
      continue;
    }
    used.add(f.cableCsaMm2); if (f.cpcMm2 !== undefined) used.add(f.cpcMm2);
    if (m !== 'E') byMethod.set(`${f.cableCsaMm2}|${m}`, { csaMm2: f.cableCsaMm2, method: m });
  }
  const sizes: { csaMm2: number; source: CableSource }[] = [], missing: number[] = [];
  for (const csa of [...used].sort((a, b) => a - b)) {
    const r = resolveCable(csa);
    if (r) sizes.push({ csaMm2: csa, source: r.source }); else missing.push(csa);
  }
  /** Ratings for the installation methods other than E, by size and method; no source = no rating. */
  const methods = [...byMethod.values()].sort((a, b) => a.csaMm2 - b.csaMm2 || a.method.localeCompare(b.method))
    .map((x) => ({ ...x, source: methodRating(x.csaMm2, x.method)?.source }));
  const families = [...byFamily.values()].sort((a, b) => familyKey(a.family).localeCompare(familyKey(b.family)) || a.csaMm2 - b.csaMm2 || a.method.localeCompare(b.method))
    .map((x) => ({ ...x, label: familyLabel(x.family), source: resolveCable(x.csaMm2, x.family)?.source, rating: methodRating(x.csaMm2, x.method, x.family)?.source }));
  return { sizes, missing, methods, families };
}

/** A size of another cable family the project uses, on one installation method: where its R and X come from
 * (`source`; absent = no data for the size) and its current rating (`rating`; absent = none, DATA REQUIRED). */
export interface FamilyUse { csaMm2: number; method: InstallMethod; family: CableFamily; label: string; source?: CableSource; rating?: CableSource }
const familyText = (x: FamilyUse) => tr`${x.csaMm2} mm² ${x.label}${x.method === 'E' ? '' : ` (${x.method})`}`;

/** Cables whose type has its own family data while the project still calculates every cable as copper / XLPE /
 * multicore ("Cable data by type" off): the type labels, for a to-do line. */
export function typesOnDefaultData(project: CableUse): string[] {
  if (project.cableDataByType) return [];
  return [...new Set(cablesInUse(project).filter((f) => !isDefaultFamily(familyOfType(f.cableType))).map((f) => familyLabel(familyOfType(f.cableType))))].sort();
}

/** One line for reports: which sizes (and installation-method ratings) are not manufacturer data, by source; '' when all are. */
export function cableDataNotice(project: CableUse): string {
  const { sizes, missing, methods, families } = cableDataStatus(project);
  const by = (s: CableSource) => [...sizes.filter((x) => x.source === s).map((x) => `${x.csaMm2}`), ...methods.filter((x) => x.source === s).map((x) => `${x.csaMm2} (${x.method})`)];
  const list = (xs: string[]) => `${xs.join(', ')} mm²`;
  const parts = (['reference', 'fallback', 'user'] as const).filter((s) => by(s).length).map((s) => `${list(by(s))}: ${CABLE_SOURCE_TEXT[s]}`);
  if (missing.length) parts.push(tr`${list(missing.map(String))}: no cable data`);
  const noRating = methods.filter((x) => !x.source);
  if (noRating.length) parts.push(tr`${list(noRating.map((x) => `${x.csaMm2} (${x.method})`))}: no rating for the installation method`);
  const famRef = families.filter((x) => x.source && x.source !== 'manufacturer');
  if (famRef.length) parts.push(tr`${[...new Set(famRef.map((x) => `${x.csaMm2} mm² ${x.label}`))].join(', ')}: R and X not manufacturer data (app values or user-entered)`);
  const famNone = families.filter((x) => !x.source || !x.rating);
  if (famNone.length) parts.push(tr`${famNone.map(familyText).join(', ')}: no ${famNone.some((x) => !x.source) ? tr('cable data or ') : ''}current rating`);
  return parts.length ? tr`Cable data — ${parts.join('; ')}. Verify against the manufacturer's datasheet before relying on these results.` : '';
}

/** To-do findings about the cable data: a size taken from the reference table
 * because Cables.xlsx lacks it is always flagged; a circuit whose installation
 * method has no rating fails (DATA REQUIRED); with `strictCableData` (final
 * design) every size or method rating without manufacturer data must be fixed. */
export function cableDataFindings(project: CableUse & Pick<Project, 'strictCableData'>): { status: 'warn' | 'bad'; text: string }[] {
  const { sizes, missing, methods, families } = cableDataStatus(project);
  const strict = !!project.strictCableData;
  const out: { status: 'warn' | 'bad'; text: string }[] = [];
  const of = (s: CableSource) => [...sizes.filter((x) => x.source === s).map((x) => `${x.csaMm2}`), ...methods.filter((x) => x.source === s).map((x) => `${x.csaMm2} (${x.method})`)];
  if (missing.length) out.push({ status: 'bad', text: tr`Cable data: ${missing.join(', ')} mm² not in Cables.xlsx or the reference table` });
  const noRating = methods.filter((x) => !x.source).map((x) => `${x.csaMm2} mm² ${x.method}`);
  if (noRating.length) out.push({ status: 'bad', text: tr`Cable data required: no current rating for ${noRating.join(', ')} — add the installation-method rating in Cables.xlsx` });
  if (of('fallback').length) out.push({ status: strict ? 'bad' : 'warn', text: tr`Cable data: ${of('fallback').join(', ')} mm² missing from Cables.xlsx — approximate app reference values used` });
  const famNoData = families.filter((x) => !x.source);
  if (famNoData.length) out.push({ status: 'bad', text: tr`Cable data: no data for ${[...new Set(famNoData.map((x) => `${x.csaMm2} mm² ${x.label}`))].join(', ')} — add the rows in Cables.xlsx` });
  const famNoRating = families.filter((x) => x.source && !x.rating);
  if (famNoRating.length) out.push({ status: 'bad', text: tr`Cable data required: no current rating for ${famNoRating.map(familyText).join(', ')} — add the rows (Conductor, Insulation, Form) in Cables.xlsx` });
  const onDefault = typesOnDefaultData(project);
  if (onDefault.length) out.push({ status: 'warn', text: tr`Cable data by type is off: ${onDefault.join(', ')} cables are calculated with copper / XLPE / multicore data — turn it on in Project settings` });
  const noAwg = enColombia() ? sizes.filter((x) => x.source !== 'norma' && !calibreDe(x.csaMm2)).map((x) => `${x.csaMm2}`) : [];
  if (noAwg.length) out.push({ status: 'warn', text: tr`Conductores: ${noAwg.join(', ')} mm² no son calibres AWG ni kcmil. Se conservan y se calculan con datos IEC; elige el calibre equivalente` });
  if (strict) {
    const famUnverified = [...new Set(families.filter((x) => x.source && x.source !== 'manufacturer').map((x) => `${x.csaMm2} mm² ${x.label}`))];
    if (famUnverified.length) out.push({ status: 'bad', text: tr`Cable data: ${famUnverified.join(', ')} without manufacturer data (manufacturer and reference document in Cables.xlsx) — required for final design` });
    const unverified = [...of('reference'), ...of('user')];
    if (unverified.length) out.push({ status: 'bad', text: tr`Cable data: ${unverified.join(', ')} mm² without manufacturer data (manufacturer and reference document in Cables.xlsx) — required for final design` });
  }
  return out;
}

/** Protective conductor size from IEC 60364-5-54 Table 54.2 (same material
 * as the line conductor): S ≤ 16 → S; 16 < S ≤ 35 → 16; S > 35 → S/2,
 * rounded up to the next standard size. */
export function defaultCpcMm2(phaseMm2: number, breakerA?: number, family?: CableFamily, tendido?: Tendido): number {
  // Colombia: por la protección del circuito (NTC 2050, Tabla 250.122), y crece si las fases son mayores que lo que pide su
  // ampacidad, 250.122(B). Sin protección, igual a la fase.
  if (enColombia()) return tierraCo(phaseMm2, breakerA, family?.conductor === 'al' ? 'aluminio' : 'cobre', tendido);
  if (phaseMm2 <= 16) return phaseMm2;
  if (phaseMm2 <= 35) return 16;
  return cables().find((c) => c.csaMm2 >= phaseMm2 / 2)?.csaMm2 ?? phaseMm2;
}

/** Lo que cambia la ampacidad de un circuito además de su calibre. En Colombia decide desde cuándo una fase está engrosada. */
export interface Tendido { ambiente_C: number; corridas: number; portadores: number; faseAluminio?: boolean; /** Ausente: 75 °C. */ aislamiento_C?: AislamientoC }
type ProyectoTendido = Pick<Project, 'ambientC'> & Partial<Pick<Project, 'groundTempC' | 'cableDataByType' | 'perfil' | 'boards' | 'feeders'>>;
/** Lo que hay que saber del circuito. Sin `id` ni tablero no se sabe con quién va, y se cuenta solo. */
export type CircuitoTendido = Pick<Feeder, 'installMethod' | 'parallel' | 'tuberia' | 'cableType'> & Partial<Pick<Feeder, 'id' | 'boardId'>> & { /** En una ruta de bandeja del proyecto. */ enBandeja?: boolean };

/** NTC 2050: una sola tabla para canalización, cable y tierra. Las corridas en paralelo se cuentan en la misma tubería, salvo
 * que cada una vaya en la suya. Si el circuito comparte la tubería, cuentan los de todos. */
export const tendidoDe = (f: CircuitoTendido, project?: ProyectoTendido, corridas = Math.max(1, Math.round(f.parallel ?? 1))): Tendido => ({
  ambiente_C: (isBuried(methodOf(f)) ? project?.groundTempC : undefined) ?? project?.ambientC ?? 30, corridas,
  // En una bandeja no se juntan: cada corrida es otro cable, y 392.80(A) no cuenta los demás.
  portadores: portadoresCompartidos(project, f, corridas) ?? 3 * (f.tuberia?.separadas || f.enBandeja ? 1 : corridas),
  ...(project && feederFamily(project, f).conductor === 'al' ? { faseAluminio: true } : {}),
  aislamiento_C: esProyectoCo(project) && esCircuito(f) ? aislamientoCircuito_C(project, f) : AISLAMIENTO_C
});
/** Sin el proyecto o el circuito completos no se sabe si va suelto en tubería, y se queda en 75 °C. */
const esProyectoCo = (p?: ProyectoTendido): p is Project => p?.perfil === 'co' && !!p.boards && !!p.feeders;
const esCircuito = (f: CircuitoTendido): f is Feeder => !!f.id && !!f.boardId;

const tierras = new Map<string, number>(); // se pide muchas veces por circuito y solo depende de estos datos
function tierraCo(phaseMm2: number, breakerA: number | undefined, material: Material, t: Tendido = { ambiente_C: 30, corridas: 1, portadores: 3 }): number {
  if (!breakerA) return phaseMm2;
  const clave = [phaseMm2, breakerA, material, t.ambiente_C, t.corridas, t.portadores, t.faseAluminio, t.aislamiento_C].join('|');
  let v = tierras.get(clave);
  if (v === undefined) {
    const minima = calibreMinimo((c) => (ampacidadConductor({ calibre: c.calibre, material: t.faseAluminio ? 'aluminio' : material, ambiente_C: t.ambiente_C, portadores: t.portadores, aislamiento_C: t.aislamiento_C }).valor.ampacidad_A ?? 0) * t.corridas >= breakerA, t.corridas);
    v = tierraEquipos({ proteccion_A: breakerA, seccionFase_mm2: phaseMm2, material, corridas: t.corridas, seccionMinima_mm2: minima?.seccion_mm2 }).valor.seccion_mm2 || phaseMm2;
    tierras.set(clave, v);
  }
  return v;
}

/** El conductor de protección que la app propone para un circuito. */
export const cpcAuto = (f: Feeder, project?: ProyectoTendido) => defaultCpcMm2(f.cableCsaMm2, f.breakerRatingA, undefined, tendidoDe(f, project));
export const cpcOf = (f: Feeder, project?: ProyectoTendido) => f.cpcMm2 ?? cpcAuto(f, project);
