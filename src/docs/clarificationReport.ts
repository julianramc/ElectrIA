import { tr } from '../idioma';
import type { Project } from '../types';
import { baselineDoc, DISCIPLINE_LABEL, docIssues, docsOf, isSuperseded } from '../model/receivedDocs';
import { describeOp, STATUS_LABEL as MOD_STATUS } from '../model/designChanges';
import { CATEGORY_LABEL, STATUS_LABEL, SEVERITY_LABEL } from '../model/reviewComments';
import { fmtDate, fmtDateLong } from '../util/format';
import { docFooter } from './printDoc';
import type { Block, ReviewDoc, ReviewReportSetup } from './reviewReport';

/** A contractor's technical-clarification report: the received design it is about, the discrepancies found in it, the changes
 * proposed, and the questions put to the design's author. Built from one frozen copy of the project and rendered by the same
 * PDF and Word code as the design review report. Pricing is not here: the BOQ basis and rates are a separate document. */
const MISSING = tr('Not recorded');
const v = (x?: string) => (x?.trim() ? x : MISSING);

export function buildClarificationDoc(source: Project, setup: Pick<ReviewReportSetup, 'title' | 'docNo' | 'preparedBy' | 'purpose'>, now = new Date()): ReviewDoc {
  const p: Project = JSON.parse(JSON.stringify(source));
  const info = p.info ?? {}, base = baselineDoc(p), docs = docsOf(p).filter((d) => !isSuperseded(d));
  const all = p.reviewComments ?? [], mods = p.modifications ?? [];
  const live = all.filter((c) => c.status !== 'withdrawn');
  const findings = live.filter((c) => !c.kind || c.kind === 'finding'), questions = live.filter((c) => c.kind === 'question');
  const title = setup.title?.trim() || tr('Technical clarification report');
  const sec = (id: string, t: string, blocks: Block[]) => ({ id, title: t, blocks });
  const ref = (c: (typeof all)[number]) => (c.ref ? c.ref.id : c.sheet ?? '—');

  return {
    title, project: p.name,
    sections: [
      sec('control', tr('Document control'), [{ kind: 'table', headers: [tr('Item'), tr('Value')], rows: [
        [tr('Project'), p.name], [tr('Report'), title], [tr('Document no.'), v(setup.docNo)], [tr('Purpose'), v(setup.purpose)], [tr('Date'), fmtDateLong(now)],
        [tr('Contractor'), v(info.contractor)], [tr('Consultant'), v(info.consultant)], [tr('Prepared by'), v(setup.preparedBy)]
      ] }]),
      sec('reference', tr('Design reference'), [
        base ? { kind: 'para', text: tr`The design this report is about: ${base.title}, ${base.number} revision ${base.revision}${base.dateReceived ? tr`, received ${base.dateReceived}` : ''}${base.originator ? tr` from ${base.originator}` : ''}.` }
          : { kind: 'para', text: tr('No received document is marked as the design this report is about. Mark one in Received documents.') },
        ...docIssues(p).map((t): Block => ({ kind: 'para', text: t, muted: true })),
        docs.length ? { kind: 'table', headers: [tr('Title'), tr('Number'), tr('Rev'), tr('Received'), tr('Originator'), tr('Discipline'), tr('Use')], rows: docs.map((d) => [d.title, d.number, d.revision, v(d.dateReceived), v(d.originator), DISCIPLINE_LABEL[d.discipline], d.use === 'baseline' ? tr('Reference design') : tr('Reference only')]) } : { kind: 'para', text: tr('No documents registered.') }
      ]),
      sec('discrepancies', tr('Discrepancies found'), [findings.length
        ? { kind: 'table', headers: ['ID', tr('Category'), tr('Severity'), tr('About'), tr('Discrepancy'), tr('Reference'), tr('Status'), tr('Response')], rows: findings.map((c) => [c.id, CATEGORY_LABEL[c.category], SEVERITY_LABEL[c.severity], ref(c), c.finding, v(c.criterion), STATUS_LABEL[c.status], c.response ?? MISSING]) }
        : { kind: 'para', text: tr('No discrepancies recorded.') }]),
      sec('changes', tr('Proposed changes'), [mods.length
        ? { kind: 'table', headers: [tr('Record'), tr('Title'), tr('Reason'), tr('Status'), tr('Item'), tr('Current'), tr('Proposed')], rows: mods.flatMap((m) => (m.ops.length ? m.ops : [undefined]).map((op) => { const d = op && describeOp(op); return [m.id, m.title, v(m.reason), MOD_STATUS[m.status], d?.item ?? '—', d?.from ?? '—', d?.to ?? '—']; })) }
        : { kind: 'para', text: tr('No changes proposed.') }]),
      sec('questions', tr('Questions'), [questions.length
        ? { kind: 'table', headers: ['ID', tr('About'), tr('Question'), tr('Needed from'), tr('Status'), tr('Answer')], rows: questions.map((c) => [c.id, ref(c), c.finding, v(c.assignedTo), STATUS_LABEL[c.status], c.response ?? MISSING]) }
        : { kind: 'para', text: tr('No open questions.') }]),
      sec('conclusion', tr('Notes'), [{ kind: 'para', text: tr('This report asks for clarification and records discrepancies in the received design. It is not an approval, and it does not price the work: the BOQ basis and rates are issued separately. Names are typed text; the application does not verify identity.'), muted: true }])
    ],
    footer: tr`Prepared from a frozen copy of the project on ${fmtDate(now)}.`,
    company: p.drawing?.company?.trim() || info.consultant?.trim() || undefined,
    logo: p.drawing?.logo,
    frameFooter: docFooter(p, { docNo: setup.docNo, date: now })
  };
}
