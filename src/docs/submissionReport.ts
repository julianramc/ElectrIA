import { tr } from '../idioma';
import ExcelJS from 'exceljs';
import type { Project } from '../types';
import { dueOf, isOpen, isOverdue, submissionCounts, submissionsOf, SUB_STATUS, timeText, type Submission } from '../model/submissions';
import { DATE_NUMFMT, excelDate, fmtDate as day } from '../util/format';
import { printDoc } from './printDoc';
import { esc } from './report';

/** Submissions as print documents: the register (landscape) with the comments and actions log,
 * and the document transmittal that goes with one submission (portrait). */

const docNumbers = (s: Submission) => (s.docs.length > 3 ? `${s.docs[0].number} … ${s.docs[s.docs.length - 1].number} (${s.docs.length})` : s.docs.map((d) => d.number).join(', '));
const revs = (s: Submission) => [...new Set(s.docs.map((d) => d.rev).filter(Boolean))].join(', ') || '—';

export function buildSubmissionRegisterHtml(project: Project, today = new Date().toISOString().slice(0, 10)): string {
  const all = submissionsOf(project);
  const c = submissionCounts(project, today);
  const strip: [string, number][] = [[tr('Submissions'), c.total], [tr('Awaiting response'), c.open], [tr('Overdue'), c.overdue], [tr('Approved'), c.approved], [tr('Approved with comments'), c.withComments], [tr('Revise and resubmit'), c.resubmit], [tr('Rejected'), c.rejected]];
  const note = (s: Submission) => [s.resubmissionOf ? tr`Resubmission of ${s.resubmissionOf}` : '', s.resubmittedAs ? tr`Resubmitted as ${s.resubmittedAs}` : '', s.transmittal && s.transmittal !== s.id ? tr`Transmittal ${s.transmittal}` : ''].filter(Boolean).join(' · ');
  const register = `<section>
    <h2>${tr('Submission register')}</h2>
    <p class="small sub">${esc(tr`${project.name} · All submitted documents · As at ${day(today)}`)}</p>
    <table class="strip"><tr>${strip.map(([k, v]) => `<td><b>${v}</b><span>${k}</span></td>`).join('')}</tr></table>
    ${all.length ? `<table class="b reg"><colgroup><col style="width:15mm"><col style="width:16mm"><col style="width:30mm"><col><col style="width:9mm"><col style="width:22mm"><col style="width:21mm"><col style="width:19mm"><col style="width:19mm"><col style="width:26mm"><col style="width:30mm"><col style="width:19mm"></colgroup>
      <thead><tr><th>${tr('Ref.')}</th><th>${tr('Type')}</th><th>${tr('Document no.')}</th><th>${tr('Title')}</th><th>${tr('Rev')}</th><th>${tr('Submitted to')}</th><th>${tr('Purpose')}</th><th>${tr('Submitted')}</th><th>${tr('Response due')}</th><th>${tr('Status')}</th><th>${tr('Response')}</th><th>${tr('Time')}</th></tr></thead>
      <tbody>${all.map((s) => {
        const late = isOverdue(project, s, today);
        const time = timeText(project, s, today);
        const n = note(s);
        return `<tr${late ? ' class="chg"' : ''}><td>${esc(s.id)}</td><td>${esc(s.kind)}</td><td>${esc(docNumbers(s))}</td><td>${esc(s.title)}${n ? `<div class="ref">${esc(n)}</div>` : ''}</td><td class="c">${esc(revs(s))}</td><td>${esc(s.to)}</td><td>${esc(s.purpose)}</td><td class="nw">${esc(day(s.date))}</td><td class="nw">${esc(day(dueOf(project, s)) || '—')}</td><td>${isOpen(s) ? SUB_STATUS[s.status] : `<b>${SUB_STATUS[s.status]}</b>`}</td><td>${s.responseDate ? `${esc(day(s.responseDate))}${s.responseRef ? `<div class="ref">${esc(s.responseRef)}</div>` : ''}` : '—'}</td><td class="nw">${late ? `<b>${esc(time)}</b>` : esc(time)}</td></tr>`;
      }).join('')}</tbody>
    </table>` : '<p>No submissions recorded.</p>'}
    <p class="small">${tr('Time: days from submission to response, or days open so far. Overdue rows (response due date passed, no response) are shaded. A due date not entered is the recipient’s default response time. Drawing submissions come from the drawing set transmittals.')}</p>
  </section>`;
  const comments = all.flatMap((s) => s.comments.map((cm, i) => ({ s, cm, n: i + 1 })));
  const log = comments.length ? `<section style="margin-top:6mm">
    <h2>${tr('Comments and actions')}</h2>
    <p class="small sub">${tr('Comments received with each response, the action taken and whether it is closed.')}</p>
    <table class="b"><colgroup><col style="width:18mm"><col style="width:9mm"><col style="width:26mm"><col><col><col style="width:16mm"><col style="width:22mm"></colgroup>
      <thead><tr><th>${tr('Ref.')}</th><th>${tr('No.')}</th><th>${tr('From')}</th><th>${tr('Comment')}</th><th>${tr('Action / response')}</th><th>${tr('Status')}</th><th>${tr('Closed')}</th></tr></thead>
      <tbody>${comments.map(({ s, cm, n }) => `<tr${cm.closed ? '' : ' class="chg"'}><td>${esc(s.id)}</td><td class="c">${n}</td><td>${esc(cm.from ?? s.to)}</td><td>${esc(cm.text)}</td><td>${esc(cm.action ?? '')}</td><td>${cm.closed ? tr('Closed') : '<b>Open</b>'}</td><td class="nw">${esc(day(cm.closed))}</td></tr>`).join('')}</tbody>
    </table>
    <p class="small">Open comments: ${c.openComments}. A submission is closed when it is approved, rejected, superseded by a resubmission, or for information only.</p>
  </section>` : '';
  return printDoc(project, { title: tr`${project.name} — Submission register`, headRight: tr('SUBMISSION REGISTER'), footer: tr`Submission register · ${day(today)}`, body: register + log, landscape: true })
    .replace('</style>', `.strip { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 1mm 0 4mm; } .strip td { border: 0.4pt solid #000; padding: 1.5mm 2mm; } .strip b { font-size: 12pt; display: block; } .strip span { font-size: 7.4pt; color: #444; }
  table.b { font-size: 7.6pt; table-layout: fixed; } table.b td { overflow-wrap: anywhere; } .nw { white-space: nowrap; }</style>`);
}

/** The transmittal sheet of one submission. */
export function buildTransmittalHtml(project: Project, s: Submission): string {
  const company = project.drawing?.company?.trim() || project.info?.consultant?.trim() || '';
  const due = dueOf(project, s);
  const drawings = s.kind === 'Drawings';
  const rows: [string, string][] = [
    ['To', `<b>${esc(s.to)}</b>${s.address ? `<br>${esc(s.address)}` : ''}`], [tr('Attention'), esc(s.attention ?? '')], [tr('From'), esc(company)],
    [tr('Project'), esc([project.name, [project.info?.plotNo ? tr`Plot ${project.info.plotNo}` : '', project.info?.area ?? ''].filter(Boolean).join(', ')].filter(Boolean).join(' · '))],
    [tr('Subject'), esc(s.title)],
    [tr('Date'), esc(day(s.date))], [tr('Your reference'), esc(s.yourRef ?? '')],
    [tr('Purpose'), `<b>${esc(s.purpose)}</b>${due ? esc(tr` — response requested by ${day(due)}`) : ''}`]
  ];
  const body = `<section>
    <h2>${drawings ? tr('Drawing') : tr('Document')} transmittal ${esc(s.id)}</h2>
    <table class="kv" style="margin-bottom:5mm"><tbody>${rows.filter(([, v]) => v).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</tbody></table>
    <table class="b"><colgroup><col style="width:10mm"><col style="width:36mm"><col><col style="width:12mm"><col style="width:20mm"><col style="width:14mm"></colgroup>
      <thead><tr><th>${tr('No.')}</th><th>${drawings ? tr('Drawing') : tr('Document')} no.</th><th>${tr('Title')}</th><th>${tr('Rev')}</th><th>${tr('Format')}</th><th>${tr('Copies')}</th></tr></thead>
      <tbody>${s.docs.length ? s.docs.map((d, i) => `<tr><td class="c">${i + 1}</td><td>${esc(d.number)}</td><td>${esc(d.title)}</td><td class="c">${esc(d.rev)}</td><td>${esc(d.format ?? 'PDF')}</td><td class="c">${d.copies ?? 1}</td></tr>`).join('') : '<tr><td></td><td colspan="5"><i>No documents listed</i></td></tr>'}</tbody>
    </table>
    ${s.remarks || s.resubmissionOf ? `<h3>${tr('Remarks')}</h3><p class="pre">${esc([s.resubmissionOf ? tr`Resubmission of ${s.resubmissionOf}.` : '', s.remarks ?? ''].filter(Boolean).join(' '))}</p>` : ''}
    <table class="grid sign" style="margin-top:12mm"><thead><tr><th style="width:30mm"></th><th>${tr('Name')}</th><th style="width:28mm">${tr('Date')}</th><th style="width:45mm">${tr('Signature')}</th></tr></thead>
      <tbody><tr><td>${tr('Sent by')}</td><td>${esc(s.sentBy ?? '')}</td><td>${esc(day(s.date))}</td><td class="sig"></td></tr>
      <tr><td>${tr('Received by')}</td><td></td><td></td><td class="sig"></td></tr></tbody></table>
  </section>`;
  return printDoc(project, { title: tr`${project.name} — Transmittal ${s.id}`, headRight: drawings ? tr('DRAWING TRANSMITTAL') : tr('DOCUMENT TRANSMITTAL'), footer: tr`Transmittal ${s.id} · ${day(s.date)}`, body });
}

/** The register and the comments log in Excel. */
export function buildSubmissionWorkbook(project: Project, today = new Date().toISOString().slice(0, 10)): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ElectrIA';
  const thin = { style: 'thin' as const, color: { argb: 'FF808080' } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  const head = (r: ExcelJS.Row) => { r.font = { bold: true }; r.eachCell((x) => { x.border = box; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } }; }); };
  const grey = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFE8E8E8' } };
  const all = submissionsOf(project);
  const ws = wb.addWorksheet(tr('Submission register'), { views: [{ state: 'frozen', ySplit: 1 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.columns = [{ header: tr('Ref.'), width: 10 }, { header: tr('Type'), width: 11 }, { header: tr('Document no.'), width: 26 }, { header: tr('Title'), width: 44 }, { header: tr('Rev'), width: 6 }, { header: tr('Submitted to'), width: 18 }, { header: tr('Purpose'), width: 15 },
    { header: tr('Submitted'), width: 12 }, { header: tr('Response due'), width: 12 }, { header: tr('Status'), width: 22 }, { header: tr('Response date'), width: 12 }, { header: tr('Response ref.'), width: 22 }, { header: tr('Time'), width: 13 }, { header: tr('Linked'), width: 22 }];
  head(ws.getRow(1));
  for (const s of all) {
    const due = dueOf(project, s);
    const row = ws.addRow([s.id, s.kind, docNumbers(s), s.title, revs(s), s.to, s.purpose, excelDate(s.date), due ? excelDate(due) : '', SUB_STATUS[s.status], s.responseDate ? excelDate(s.responseDate) : '', s.responseRef ?? '', timeText(project, s, today),
      [s.resubmissionOf ? tr`Resubmission of ${s.resubmissionOf}` : '', s.resubmittedAs ? tr`Resubmitted as ${s.resubmittedAs}` : ''].filter(Boolean).join('; ')]);
    row.eachCell({ includeEmpty: true }, (x, n) => { if (n <= 14) { x.border = box; if (isOverdue(project, s, today)) x.fill = grey; } if (n === 8 || n === 9 || n === 11) x.numFmt = DATE_NUMFMT; });
  }
  const cs = wb.addWorksheet(tr('Comments'), { views: [{ state: 'frozen', ySplit: 1 }] });
  cs.columns = [{ header: tr('Ref.'), width: 10 }, { header: tr('No.'), width: 5 }, { header: tr('From'), width: 18 }, { header: tr('Comment'), width: 60 }, { header: tr('Action / response'), width: 50 }, { header: tr('Status'), width: 9 }, { header: tr('Closed'), width: 12 }];
  head(cs.getRow(1));
  for (const s of all) s.comments.forEach((c, i) => { cs.addRow([s.id, i + 1, c.from ?? s.to, c.text, c.action ?? '', c.closed ? tr('Closed') : tr('Open'), c.closed ? excelDate(c.closed) : '']).getCell(7).numFmt = DATE_NUMFMT; });
  for (const w of [ws, cs]) w.getColumn(4).alignment = { wrapText: true, vertical: 'top' };
  return wb;
}
