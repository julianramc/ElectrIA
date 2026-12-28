import { marcaDe, marcaTexto } from '../model/criterio';
import { tr } from '../idioma';
import { STATUS_TEXT } from '../calc/statusText';
import ExcelJS from 'exceljs';
import { BASE_NTC, CONSTRUCCION, routeSettings, SPACING_LABEL, textoAncho, textoCorriente, trayQuantities, type TrayResult, odsSource } from '../calc/cableTray';
import { revisionStamp } from '../model/revisions';
import type { Project, TrayPlan } from '../types';
import { fig, Figure } from '../util/format';
import { lineNumbers } from './traySection';

/** Cable tray schedule workbook: one sheet with every route and its
 * cables (from → to), and a summary sheet with the tray sizes and the
 * tray quantities. */

const FONT = 'Arial';
const thin: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF000000' } };
const BORDER: Partial<ExcelJS.Borders> = { top: thin, left: thin, bottom: thin, right: thin };
const GREY = 'FFE9EDF3';
const r1 = (v: number) => Math.round(v * 10) / 10;

function row(ws: ExcelJS.Worksheet, values: (string | number | Figure | '—' | null)[], o: { bold?: boolean; fill?: string; border?: boolean } = {}) {
  const r = ws.addRow(values.map((v) => (v instanceof Figure ? v.value : v)));
  r.eachCell({ includeEmpty: true }, (c, i) => {
    if (i > values.length) return;
    c.style = {
      font: { name: FONT, size: 9, bold: !!o.bold },
      alignment: { vertical: 'middle', horizontal: typeof c.value === 'number' ? 'center' : 'left', wrapText: true },
      ...(o.border === false ? {} : { border: { ...BORDER } }),
      ...(o.fill ? { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fill } } } : {})
    };
    const v = values[i - 1];
    if (v instanceof Figure) c.numFmt = v.numFmt;
  });
  return r;
}

function title(ws: ExcelJS.Worksheet, project: Project, text: string, cols: number) {
  const t = ws.addRow([`${project.name} — ${text}`]);
  t.getCell(1).font = { name: FONT, size: 12, bold: true };
  ws.mergeCells(t.number, 1, t.number, cols);
  ws.headerFooter = {
    oddHeader: `&R&"Arial"&9${revisionStamp(project)}`,
    oddFooter: `&L&"Arial"&8${project.name.replace(/&/g, '&&')}&R&"Arial"&8Page &P of &N`
  };
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

/** Excel no ajusta solo el alto de una celda combinada. */
const altoDe = (texto: unknown, letrasPorRenglon: number) => 13 * Math.ceil(String(texto).length / letrasPorRenglon) + 2;

const trayText = (r: TrayResult) => `${r.tiers > 1 ? `${r.tiers} × ` : ''}${r.widthMm} × ${r.depthMm}`;

export function buildTrayWorkbook(project: Project, plan: TrayPlan, results: TrayResult[]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ElectrIA';
  const s = { ...plan.settings };

  // Schedule: each route, its cables, its tray.
  const ws = wb.addWorksheet(tr('Tray schedule'));
  ws.columns = [{ width: 6 }, { width: 16 }, { width: 24 }, { width: 26 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }];
  title(ws, project, tr`Cable tray schedule (${s.trayType})`, 9);
  for (const r of results) {
    const e = routeSettings(plan, r.route);
    ws.addRow([]);
    const h = row(ws, [tr`ROUTE ${r.route.name}`, tr`From: ${r.route.from ?? '—'}`, tr`To: ${r.route.to ?? '—'}`, tr`Length: ${r.route.lengthM ?? '—'} m`, '', '', '', '', ''], { bold: true, fill: GREY });
    ws.mergeCells(h.number, 4, h.number, 9);
    row(ws, [tr('No.'), tr('From (panel)'), tr('To'), tr('Cable'), tr('Path'), tr('No. of cables'), 'OD (mm)', 'kg/m', 'Σ D (mm)'], { bold: true, fill: GREY });
    const nums = lineNumbers(r.lines);
    for (const l of r.lines) {
      row(ws, [nums.get(l.id) ?? '', l.from, l.to, `${l.description}${l.feederId && !l.ecc ? ` (${l.feederId})` : ''}${l.missing ? ` — ${l.missing}` : ''}`, l.ecc ? '' : l.path ?? tr`${r.route.name} only`, l.qty, r1(l.odMm), fig.weight(l.kgPerM), r1(l.qty * l.odMm)]);
    }
    const basis = r.ntc ? textoAncho(r, e.sparePct) : e.method === 'spacing'
      ? tr`Single layer, spacing ${SPACING_LABEL[e.spacing]}${e.spacing === 'mm' ? ` ${e.spacingMm} mm` : ''}: Σ D ${r1(r.sumOdMm)} + spacing ${r1(r.clearanceMm)} = ${r1(r.occupiedMm)} mm`
      : tr`Fill ${e.fillPct} % of ${e.depthMm} mm depth: cable area ${Math.round(r.cableAreaMm2)} mm² → ${r1(r.occupiedMm)} mm`;
    const b = row(ws, ['', r.ntc ? `${basis} ${textoCorriente(r, !!s.covers, !!s.applyGrouping)}` : tr`${basis}; + ${e.sparePct} % spare → required ${r1(r.requiredMm)} mm`, '', '', '', '', '', '', ''], { border: false });
    ws.mergeCells(b.number, 2, b.number, 9);
    if (r.ntc) b.height = altoDe(b.getCell(2).value, 120);
    const t = row(ws, ['', r.ntc ? `BANDEJA: ${trayText(r)} mm${r.manual ? ' (elegida)' : ''}; reserva de ${Math.round(r.sparePctActual)} %, ${fig.weight(r.kgPerM)} kg/m de cable, radio de curvatura de ${r.bendMm} mm o más${r.notes.length ? `. ${r.notes.join(' ')}` : ''}` : tr`SELECTED TRAY: ${trayText(r)} mm${r.manual ? ' (chosen)' : ''} — spare ${Math.round(r.sparePctActual)} %, cable weight ${fig.weight(r.kgPerM)} kg/m, grouping factor ${r.groupFactor.toFixed(2)}, bend radius ≥ ${r.bendMm} mm${r.notes.length ? ` — ${r.notes.join('; ')}` : ''}`, '', '', '', '', '', '', ''], { bold: true, border: false });
    ws.mergeCells(t.number, 2, t.number, 9);
    if (r.ntc) t.height = altoDe(t.getCell(2).value, 110);
  }

  // Summary and quantities.
  const sum = wb.addWorksheet(tr('Summary'));
  sum.columns = [{ width: 8 }, { width: 20 }, { width: 20 }, { width: 22 }, { width: 8 }, { width: 12 }, { width: 16 }, { width: 9 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }];
  title(sum, project, tr('Cable tray summary'), 12);
  sum.addRow([]);
  row(sum, [tr('Route'), tr('From'), tr('To'), tr('Panels (cables from)'), tr('Cables'), tr('Required width (mm)'), tr('Tray W × D (mm)'), tr('Spare %'), tr('Grouping'), tr('Weight (kg/m)'), tr('Length (m)'), tr('Status')], { bold: true, fill: GREY });
  for (const r of results) {
    row(sum, [r.route.name, r.route.from ?? '', r.route.to ?? '', r.panels.join(', '), r.cableCount, Math.round(r.requiredMm), r.cableCount ? trayText(r) : '—', Math.round(r.sparePctActual), fig.ratio(r.groupFactor), fig.weight(r.kgPerM), r.route.lengthM ?? null, STATUS_TEXT[r.status]]);
  }
  sum.addRow([]);
  row(sum, ['', tr`Tray BOQ — ${s.trayType}`], { bold: true, border: false });
  row(sum, ['', tr('Size W × D (mm)'), tr('Tray (m, all tiers)'), tr('Bends'), tr('Tees'), tr('Reducers'), tr('Risers'), tr('Supports'), tr('Coupler sets'), ...(s.covers ? [tr('Cover (m)')] : []), tr('Bend radius ≥ (mm)'), tr('Routes')], { bold: true, fill: GREY });
  for (const q of trayQuantities(results, s)) row(sum, ['', q.size, Math.round(q.lengthM), q.bends, q.tees, q.reducers, q.risers, q.supports, q.couplers, ...(s.covers ? [Math.round(q.coverM)] : []), q.bendRadiusMm || '—', q.routes.join(', ')]);
  sum.addRow([]);
  const note = sum.addRow(['', s.norma === 'ntc' ? `${CONSTRUCCION[s.kind ?? 'perforated']}, reserva de ${s.sparePct} %, ancho de hasta ${s.maxWidthMm} mm y alto de ${s.depthMm} mm. ${BASE_NTC} ${tr('Cable diameters:')} ${odsSource(plan)}.` : tr`Basis: default spare ${s.sparePct} %, ${s.method === 'spacing' ? tr`single layer, spacing ${SPACING_LABEL[s.spacing]}` : `fill ${s.fillPct} %`}, depth ${s.depthMm} mm, max width ${s.maxWidthMm} mm${s.includeEcc ? tr(', separate 1C ECC with each feeder') : ''}. Cable diameters: ${odsSource(plan)}.`]);
  note.getCell(2).font = { name: FONT, size: 8, italic: true };
  sum.mergeCells(note.number, 2, note.number, 12);
  if (s.norma === 'ntc') { note.height = altoDe(note.getCell(2).value, 170); note.getCell(2).alignment = { wrapText: true, vertical: 'middle' }; }
  const marca = marcaTexto(marcaDe(project, 'cable-tray'));
  if (marca) {
    const m = sum.addRow(['', marca]);
    m.getCell(2).font = { name: FONT, size: 8, italic: true };
    sum.mergeCells(m.number, 2, m.number, 12);
  }
  return wb;
}
