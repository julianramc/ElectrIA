import { tr } from '../idioma';
import type { Project, StudyReportKind } from '../types';
import type { CalcRecord } from './calcRecord';
import type { DesignBasis } from './designBasis';
import type { Section, Table } from './studyReport';

/** The design and calculation reports' appendices: one titled appendix per study
 * that has full per-circuit / per-board detail listings (in report order), followed
 * by Equipment data, Single line diagrams, Reference documents and Calculation record.
 * Only populated appendices are included; they are lettered A, B, C… without gaps. */

export type AppendixKind = StudyReportKind | 'equipment' | 'sld' | 'refs' | 'record';

export const STUDY_APPENDIX_TITLE: Partial<Record<StudyReportKind, string>> = {
  load: tr('Load assessment — detailed schedules'),
  sizing: tr('Transformer and standby generator sizing — detailed schedules'),
  cable: tr('Cable and breaker sizing — full circuit listing'),
  lf: tr('Load flow and voltage drop — full feeder listing'),
  sc: tr('Short circuit study — detailed fault tables'),
  earth: tr('Earth fault loop — full circuit listing'),
  disc: tr('Protection discrimination — full breaker pairs'),
  phase: tr('Phase balance — full circuit listing'),
  busbar: tr('Busbar trunking risers — tap-off schedules'),
  schedules: tr('Cable schedule')
};

export const APPENDIX_TITLE: Record<string, string> = {
  ...STUDY_APPENDIX_TITLE,
  equipment: tr('Equipment data'),
  sld: tr('Single line diagrams'),
  refs: tr('Reference documents'),
  record: tr('Calculation record')
};

/** Where a section's detail tables go when marked `appendix`. */
export const appendixKindOf = (s: Section, t: Table): AppendixKind | undefined =>
  !t.appendix ? undefined : t.appendix === true ? s.key : t.appendix;

export interface Appendix {
  kind: AppendixKind;
  letter: string;
  title: string;
  /** Detail tables, with the section they come from. */
  tables: { section?: Section; table: Table }[];
  /** Single line diagram pages (study keys, in report order). */
  slds: StudyReportKind[];
  /** Reference documents: project standards and documents received. */
  refs: { title: string; headers: string[]; rows: string[][] }[];
  /** Calculation record (when included as the last appendix). */
  record?: CalcRecord;
}

export function planAppendices(project: Project, sections: Section[], sldKeys: StudyReportKind[], equipment: Table[], basis?: DesignBasis, record?: CalcRecord, basisInBody = false): Appendix[] {
  const hasCableStudy = sections.some((s) => s.key === 'cable');
  const out: Appendix[] = [];
  const push = (a: Omit<Appendix, 'letter'>) => out.push({ ...a, letter: String.fromCharCode(65 + out.length) });

  // One titled appendix per study that has appendix tables, in report order.
  for (const s of sections) {
    if (s.key === 'schedules' && hasCableStudy) continue;
    const rows = s.tables.filter((t) => t.appendix && t.rows.length > 0).map((table) => ({ section: s, table }));
    if (!rows.length) continue;
    push({ kind: s.key, title: STUDY_APPENDIX_TITLE[s.key] ?? tr`${s.title} — full listing`, tables: rows, slds: [], refs: [] });
  }

  const nonEmptyEquipment = equipment.filter((t) => t.rows.length > 0);
  if (nonEmptyEquipment.length) {
    push({ kind: 'equipment', title: APPENDIX_TITLE.equipment, tables: nonEmptyEquipment.map((table) => ({ table })), slds: [], refs: [] });
  }

  if (sldKeys.length) {
    push({ kind: 'sld', title: APPENDIX_TITLE.sld, tables: [], slds: sldKeys, refs: [] });
  }

  const refs: Appendix['refs'] = [];
  const std = (project.standards ?? []).filter((x) => x.trim());
  if (std.length) refs.push({ title: tr('Project standards and specifications'), headers: [tr('Document')], rows: std.map((x) => [x]) });
  // Avoid duplicating the Calculation basis standards table when Design basis already prints it in the body.
  if (!basisInBody && basis?.standards.methods.length) refs.push({ title: tr('Calculation basis'), headers: [tr('Standard'), tr('Used for')], rows: basis.standards.methods.map((m) => [m.standard, m.used]) });
  const docs = (project.receivedDocs ?? []).filter((d) => !d.supersededBy);
  if (docs.length) refs.push({ title: tr('Documents received'), headers: ['Ref.', tr('Title'), tr('Number'), 'Rev.', tr('Received'), tr('From')], rows: docs.map((d) => [d.id, d.title, d.number, d.revision, d.dateReceived ?? '—', d.originator ?? '—']) });
  if (refs.length) {
    push({ kind: 'refs', title: APPENDIX_TITLE.refs, tables: [], slds: [], refs });
  }

  if (record) {
    push({ kind: 'record', title: APPENDIX_TITLE.record, tables: [], slds: [], refs: [], record });
  }

  return out;
}

/** Equipment data from the project (what is drawn, not calculated): boards and their transformers. */
export function equipmentData(project: Project, ids: Set<string>): Table[] {
  const boards = project.boards.filter((b) => ids.has(b.id));
  const nd = tr('Not defined');
  const anyMfg = boards.some((b) => b.manufacturer?.trim());
  const anyModel = boards.some((b) => b.model?.trim());
  const out: Table[] = [{ title: tr('Boards'), headers: [tr('Board'), tr('Type'), tr('Rating (A)'), tr('Busbar'), 'IP', ...(anyMfg ? [tr('Manufacturer')] : []), ...(anyModel ? [tr('Model')] : []), tr('Location')],
    rows: boards.map((b) => [b.id, b.kind ?? (b.upstreamId ? 'DB' : 'MDB'), b.ratedCurrentA ?? nd, b.busbarMaterial ?? nd, b.ipRating ?? nd, ...(anyMfg ? [b.manufacturer ?? nd] : []), ...(anyModel ? [b.model ?? nd] : []), b.location ?? nd]) }];
  const tx = boards.filter((b) => b.sourceKva);
  const anySub = tx.some((b) => b.substation?.trim());
  if (tx.length) out.push({ title: tr('Transformers'), headers: [tr('Reference'), tr('Main board'), tr('Rating (kVA)'), '%Z', 'X/R', tr('Vector group'), ...(anySub ? [tr('Substation')] : [])],
    rows: tx.map((b) => [b.txRef ?? b.id, b.id, b.sourceKva!, b.sourceImpedancePct ?? nd, b.sourceXr ?? 5, b.vectorGroup ?? 'Dyn11', ...(anySub ? [b.substation ?? nd] : [])]) });
  return out;
}
