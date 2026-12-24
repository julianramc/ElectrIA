import { tr } from '../idioma';
import type { FeederResult } from '../calc/electrical';
import { settingsOf, STUDY_DEFAULTS, type Project } from '../types';
import { buildResults } from './compliance';
import { missingFields, reportDoc, type ReportMeta } from './reportFrame';
import type { CalcData, Scope, Section } from './studyReport';

/** Pre-export validation of the design report. Nothing here changes the
 * report or the project: it lists what is missing, failed or inconsistent so
 * the user sees it before issuing. Errors are not hidden — the export asks
 * for confirmation while any remain. */

export type IssueLevel = 'error' | 'warning' | 'info';
export interface ReportIssue { level: IssueLevel; area: string; message: string }

export interface ValidationInput {
  project: Project;
  meta: ReportMeta;
  scope: Scope;
  sections: Section[];
  data?: CalcData;
  /** What changed since the last calculation run (empty = up to date). */
  stale: string[];
  designBasis: boolean;
  resultsSummary: boolean;
}

const SETTING_LABEL: Partial<Record<keyof typeof STUDY_DEFAULTS, string>> = { pfTarget: tr('power factor target'), futureGrowthPct: tr('future growth'), transformerMaxLoadingPct: tr('transformer design loading'), generatorMaxLoadingPct: tr('generator design loading') };

export function validateReport(v: ValidationInput): ReportIssue[] {
  const out: ReportIssue[] = [];
  const add = (level: IssueLevel, area: string, message: string) => out.push({ level, area, message });
  const p = v.project;

  // Calculations
  if (!v.data) add('error', tr('Calculations'), tr('The calculations have not been run (F5). The report has no results.'));
  else if (v.stale.length) add('error', tr('Calculations'), tr`The results are out of date: ${v.stale.slice(0, 5).join(', ')}${v.stale.length > 5 ? ' …' : ''}. Run (F5) before issuing.`);

  // Project and document data
  const gaps = missingFields(reportDoc(p, v.meta));
  if (gaps.length) add('warning', tr('Project data'), tr`Shown as "Not defined": ${gaps.join(', ')}.`);
  if (!v.scope.boards.length) add('error', tr('Scope'), tr('No board is in the report scope.'));
  if (!v.sections.length) add('error', tr('Sections'), tr('No study is selected.'));

  // Design criteria
  const own = p.studySettings ?? {};
  const defaults = (Object.keys(STUDY_DEFAULTS) as (keyof typeof STUDY_DEFAULTS)[]).filter((k) => own[k] === undefined && ['pfTarget', 'futureGrowthPct', 'transformerMaxLoadingPct', 'generatorMaxLoadingPct'].includes(k));
  if (defaults.length) add('warning', tr('Design criteria'), tr`App defaults used (not set for the project): ${defaults.map((k) => SETTING_LABEL[k] ?? k).join(', ')}.`);
  if (v.designBasis && !(p.standards ?? []).length) add('warning', tr('Design criteria'), tr('No project standards or specifications are listed (Output tab).'));
  if (v.designBasis && !p.brief?.scope.length) add('info', tr('Design criteria'), tr('The project scope (brief) is not defined; the scope section says so.'));
  if (!(p.voltageV > 0) || !(p.frequencyHz > 0) || !(p.vdLimitPct > 0)) add('error', tr('Design criteria'), tr('System voltage, frequency or voltage drop limit is missing or zero.'));

  // Results: failures, warnings, invalid numbers
  for (const s of v.sections) {
    const bad = s.statuses.filter((x) => x === 'bad').length, warn = s.statuses.filter((x) => x === 'warn').length;
    if (bad) add('error', tr('Failed calculations'), tr`${s.title}: ${bad} check(s) FAIL.`);
    if (warn) add('warning', tr('Warnings'), tr`${s.title}: ${warn} check(s) WARNING.`);
    // Empty / broken tables
    const shown = s.tables.filter((t) => t.rows.length);
    if (!shown.length && !s.verification?.rows.length) add('warning', tr('Empty sections'), tr`${s.title}: nothing in scope — the section has no results.`);
    for (const t of [...s.tables, ...(s.verification ? [s.verification] : [])]) {
      if (t.rows.some((r) => r.length !== t.headers.length)) add('error', tr('Broken tables'), tr`${s.title} — ${t.title ?? tr('table')}: a row has a different number of cells from the headings.`);
      if (t.rows.some((r) => r.some((c) => (typeof c === 'number' && !Number.isFinite(c)) || (typeof c === 'string' && /\b(NaN|Infinity|undefined)\b/.test(c))))) add('error', tr('Invalid results'), tr`${s.title} — ${t.title ?? tr('table')}: a value is not a number (NaN / Infinity).`);
    }
  }
  if (v.data) {
    const noRating = v.data.results.filter((r: FeederResult) => r.rating?.missing);
    if (noRating.length) add('error', tr('Cable data required'), tr`No current rating for the installation method of ${noRating.length} circuit(s): ${noRating.slice(0, 6).map((r) => `${r.feeder.id} (${r.feeder.cableCsaMm2} mm² ${r.rating.method})`).join(', ')}${noRating.length > 6 ? ' …' : ''} — add the rating in Cables.xlsx.`);
    const invalid = v.data.results.filter((r: FeederResult) => !r.rating?.missing && ![r.ib, r.ampacity, r.vdTotalPct, r.breakerFaultKA].every(Number.isFinite));
    if (invalid.length) add('error', tr('Invalid results'), tr`No valid result for ${invalid.length} circuit(s): ${invalid.slice(0, 6).map((r) => r.feeder.id).join(', ')}${invalid.length > 6 ? ' …' : ''}.`);
    if (v.resultsSummary) for (const c of buildResults(v.data, v.scope).compliance.filter((x) => x.status === 'data')) add('warning', tr('Undefined equipment'), `${c.check} — ${c.item}: ${c.requirement}.`);
  }

  // Units and references
  const ids = new Set(p.boards.map((b) => b.id));
  const orphan = p.feeders.filter((f) => !ids.has(f.boardId) || (f.feedsBoardId && !ids.has(f.feedsBoardId)));
  if (orphan.length) add('error', tr('Missing references'), tr`Circuits on or to a board that does not exist: ${orphan.slice(0, 6).map((f) => f.id).join(', ')}.`);
  const parent = p.boards.filter((b) => b.upstreamId && !ids.has(b.upstreamId));
  if (parent.length) add('error', tr('Missing references'), tr`Boards fed from a board that does not exist: ${parent.map((b) => b.id).join(', ')}.`);
  const units = p.feeders.filter((f) => !(f.lengthM >= 0) || !(f.breakerRatingA > 0) || !(f.powerFactor > 0 && f.powerFactor <= 1) || !(f.demandFactor >= 0 && f.demandFactor <= 1.5));
  if (units.length) add('warning', tr('Inconsistent units'), tr`Implausible length, rating, power factor or demand factor on: ${units.slice(0, 6).map((f) => f.id).join(', ')}${units.length > 6 ? ' …' : ''}.`);
  const set = settingsOf(p);
  if (set.pfTarget > 1 || set.pfTarget < 0.5) add('warning', tr('Inconsistent units'), tr`Power factor target ${set.pfTarget} is outside 0.5–1.`);

  return out;
}

export const issueCounts = (xs: ReportIssue[]) => ({ error: xs.filter((x) => x.level === 'error').length, warning: xs.filter((x) => x.level === 'warning').length, info: xs.filter((x) => x.level === 'info').length });
