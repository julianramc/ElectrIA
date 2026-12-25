import { tr } from '../idioma';
import { esTrifilar, faseNeutro_V, fasesTexto } from '../calc/sistema';
import { groupByPanel, motorStartVdLimit, type VdRow } from '../calc/voltageDrop';
import { REPORT_STATUS_TEXT, STATUS_TEXT, type ReportStatus } from '../calc/statusText';
import { cableLengthM, conductorText, resistanceFactor } from '../calc/electrical';
import { familyOfType } from '../calc/cableFamily';
import { systemVoltagesV, systemVoltageText } from '../calc/boardVoltage';
import { signedPct, vdCases } from '../calc/voltageRise';
import { ATTENTION_MAX, esc, fig, PLAIN_CSS, reportHead, tally } from './report';
import { statusSpan } from './printStyles';
import { destMarker } from './outline';
import { docFooter, printDoc } from './printDoc';
import type { Project } from '../types';
import type { RiserVd } from '../calc/busbar';
import { fmtFixed, fmtUpTo } from '../util/format';
import { peoresCasos } from '../calc/co/regulacionProyecto';

export const VD_HEADERS = [
  tr('Ref'), tr('From panel'), tr('To'), tr('Type'), tr('Load (kW)'), 'PF', tr('Ib (A)'), tr('Phase'), tr('Cable / busduct'), tr('Length (m)'),
  'mV/A/m', tr('Vd (V)'), tr('Vd (%)'), tr('Upstream (%)'), tr('Total Vd (%)'), tr('Limit (%)'), tr('Motor start (%)'), tr('Result'), tr('Remarks')
];

const n = (v: number, d: number) => fmtFixed(v, d);
const isPureInlineTx = (f: VdRow['feeder']) => !!f.inlineTx && f.lengthM === 0;

export const cableText = (r: VdRow) => {
  const s = conductorText(r.feeder);
  if (r.feeder.busduct || isPureInlineTx(r.feeder)) return s;
  return familyOfType(r.feeder.cableType).conductor === 'al' ? tr`${s} (Al)` : s;
};

/** Motors: drop while starting against its own limit, e.g. "11.6 / 10 — exceeds". */
export const startText = (r: VdRow) => (r.startPct === undefined ? '' : !Number.isFinite(r.startPct) ? '—' : `${fig.pct(r.startPct)} / ${motorStartVdLimit()}${r.startPct > motorStartVdLimit() ? tr(' — exceeds') : ''}`);

/** One row of the table as text, in VD_HEADERS order. */
export function vdCells(r: VdRow): string[] {
  const pureTx = isPureInlineTx(r.feeder);
  return [
    r.feeder.id, r.from.id, r.toName, r.toType, String(fig.power(r.loadKw)), String(fig.ratio(r.pf)), String(fig.current(r.ib)), r.threePhase ? '3-ph' : '1-ph',
    cableText(r), pureTx ? '—' : fmtUpTo(cableLengthM(r.feeder.lengthM), 1), pureTx ? '—' : String(fig.mvAm(r.mvPerAm)), String(fig.fixed(r.vdV, 2)), String(fig.pct(r.vdPct)), String(fig.pct(r.upstreamPct)),
    String(fig.pct(r.totalPct)), n(r.limitPct, 1), startText(r), !Number.isFinite(r.totalPct) ? REPORT_STATUS_TEXT.data : STATUS_TEXT[r.status],
    [r.vdBasis && r.vdBasis.phase !== r.vdBasis.currentPhase ? tr`Vd on phase ${r.vdBasis.phase}: ${fig.current(r.vdBasis.a)} A at PF ${n(r.vdBasis.pf, 3)}${r.vdBasis.leading ? tr(' leading') : ''} (Ib on ${r.vdBasis.currentPhase})` : '', r.feeder.remarks ?? ''].filter(Boolean).join('; ')
  ];
}

/** The same row for a CSV: numbers without thousands separators, so a spreadsheet reads them as numbers. */
export const vdCsvCells = (r: VdRow) => vdCells(r).map((c, i) => (NUMERIC.has(VD_HEADERS[i]) ? c.replace(/,/g, '') : c));

export const scopeLabel = (project: Project, boardId: string) => {
  const b = project.boards.find((x) => x.id === boardId);
  return b ? `${b.id} – ${b.name}` : tr('Entire system');
};

/** Columns the printed report leaves out: From panel (the section heading says it), Limit when
 * every cable has the same one (stated in the summary), Motor start and Remarks when empty. */
function printedColumns(rows: VdRow[], sameLimit = new Set(rows.map((r) => r.limitPct)).size <= 1): number[] {
  const cells = rows.map(vdCells);
  const col = (h: string) => VD_HEADERS.indexOf(h);
  const empty = (h: string) => cells.every((c) => !c[col(h)]);
  const drop = new Set([col(tr('From panel')), ...(sameLimit ? [col(tr('Limit (%)'))] : []), ...(empty(tr('Motor start (%)')) ? [col(tr('Motor start (%)'))] : []), ...(empty(tr('Remarks')) ? [col(tr('Remarks'))] : [])]);
  return VD_HEADERS.map((_, i) => i).filter((i) => !drop.has(i));
}

const NUMERIC = new Set([tr('Load (kW)'), 'PF', tr('Ib (A)'), tr('Length (m)'), 'mV/A/m', tr('Vd (V)'), tr('Vd (%)'), tr('Upstream (%)'), tr('Total Vd (%)'), tr('Limit (%)')]);

const cmpTotal = (a: number, b: number) => {
  const fa = Number.isFinite(a), fb = Number.isFinite(b);
  if (fa !== fb) return fa ? 1 : -1; // uncalculated / missing input first among failures
  return b - a;
};

/** Perfil Colombia: el circuito más exigido frente a cada límite del RETIE y de la NTC 2050. La acometida va aparte. */
function regulacionHtml(project: Project): string {
  const casos = project.perfil === 'co' ? peoresCasos(project) : [];
  if (!casos.length) return '';
  const ESTADO = { cumple: 'ok', revisar: 'warn', 'no-cumple': 'bad' } as const;
  return `<h2>${tr('Regulación por tramos')}</h2>
<table class="grid"><thead><tr><th>${tr('Límite de caída de tensión')}</th><th>${tr('Circuito más exigido')}</th><th class="n">${tr('Caída (%)')}</th><th class="n">${tr('Límite (%)')}</th><th>${tr('Fuente')}</th><th>${tr('Result')}</th></tr></thead><tbody>
${casos.map((c) => `<tr><td>${esc(c.nombre)}</td><td>${esc([c.f.id, c.f.room || c.f.name].filter(Boolean).join(' · '))}</td><td class="n">${fmtFixed(c.caida_pct, 2)}</td><td class="n">${c.limite_pct}</td><td>${esc(`${c.ref.norma}, ${c.ref.numeral}. ${c.obligatorio ? tr('Obligatorio') : tr('Recomendado')}`)}</td><td class="${ESTADO[c.estado]}">${statusSpan(STATUS_TEXT[ESTADO[c.estado]])}</td></tr>`).join('')}
</tbody></table>`;
}

/** Print-ready voltage drop report in the plain black-and-white style: document block,
 * results summary with the cables needing attention, design basis, then one table per
 * panel (cables fed from it) with source-to-end totals against the limit, and the risers. */
export function buildVdReportHtml(project: Project, rows: VdRow[], scope: string, risers: RiserVd[] = []): string {
  const loadRows = rows.filter((r) => !r.feeder.generation);
  const t = tally(loadRows.map((r) => r.status));
  const worst = loadRows.reduce<VdRow | undefined>((w, r) => (Number.isFinite(r.totalPct) && (!w || r.totalPct > w.totalPct) ? r : w), undefined);
  const limits = [...new Set(loadRows.map((r) => r.limitPct))].sort((a, b) => a - b);
  const limitText = limits.length > 1 ? tr`${n(limits[0], 1)}–${n(limits[limits.length - 1], 1)} % (per cable)` : tr`${n(limits[0] ?? project.vdLimitPct, 1)} % source to load`;
  const cls = (h: string) => (NUMERIC.has(h) ? ' class="n"' : '');
  const panelIds = new Set(loadRows.map((r) => r.from.id));
  const rawCases = vdCases(project);
  const cases = rawCases && loadRows.length > 0 && (scope === tr('Entire system') || rawCases.generation.some((id) => panelIds.has(project.feeders.find((f) => f.id === id)?.boardId ?? '')))
    ? rawCases
    : undefined;

  // Page 1: cables (and risers) that fail or need a look, uncalculated and worst first.
  type Attention = { st: 'warn' | 'bad'; cellSt: ReportStatus; ref: string; path: string; vd: string; up: string; total: number };
  const attention: Attention[] = [
    ...loadRows.filter((r) => r.status !== 'ok').map((r): Attention => ({
      st: r.status as 'warn' | 'bad',
      cellSt: !Number.isFinite(r.totalPct) ? 'data' : r.status,
      ref: r.feeder.id, path: `${r.from.id} → ${r.toName}`,
      vd: String(fig.pct(r.vdPct)), up: String(fig.pct(r.upstreamPct)), total: r.totalPct
    })),
    ...risers.filter((v) => v.status !== 'ok').map((v): Attention => ({
      st: v.status as 'warn' | 'bad',
      cellSt: v.status,
      ref: v.riser.name, path: tr`Busbar riser from ${v.riser.sourceBoardId ?? '—'}`,
      vd: '', up: String(fig.pct(v.upstreamPct)), total: v.noType ? NaN : v.exactTopPct
    })),
    ...(cases?.riseOk === false ? [{
      st: 'bad' as const, cellSt: 'bad' as const,
      ref: cases.rise.worstAt, path: tr('Voltage rise (generation)'),
      vd: '', up: '', total: cases.rise.worstPct
    }] : [])
  ].sort((a, b) => (a.st === b.st ? cmpTotal(a.total, b.total) : a.st === 'bad' ? -1 : 1));
  const shown = attention.slice(0, ATTENTION_MAX);
  const summary = `<div class="sum"><table class="grid">
    <tr><th>${tr('Cables')}</th><th class="n">${tr('Pass')}</th><th class="n">${tr('Warning')}</th><th class="n">${tr('Fail')}</th></tr>
    <tr><td>${loadRows.length}</td><td class="n">${t.ok}</td><td class="n">${t.warn}</td><td class="n bad">${t.bad}</td></tr>
    <tr><th colspan="2">${tr('Highest total')}</th><td colspan="2" class="n">${worst ? `${fig.pct(worst.totalPct)} % — ${esc(worst.from.id)} / ${esc(worst.feeder.id)}` : '—'}</td></tr>
    <tr><th colspan="2">${tr('Limit')}</th><td colspan="2" class="n">${esc(limitText)}</td></tr></table>
    <div class="box"><b>${attention.length ? tr`Needs attention (${attention.length})` : tr('Nothing needs attention — every cable is within the limit')}</b>${shown.length ? `<table class="grid">
      <tr><th>${tr('Cable')}</th><th>${tr('From → to')}</th><th class="n">${tr('This cable (%)')}</th><th class="n">${tr('Upstream (%)')}</th><th class="n">${tr('Total (%)')}</th><th>${tr('Result')}</th></tr>
      ${shown.map((a) => `<tr><td>${esc(a.ref)}</td><td>${esc(a.path)}</td><td class="n">${a.vd}</td><td class="n">${a.up}</td><td class="n">${Number.isFinite(a.total) ? String(fig.pct(a.total)) : tr('Not calculated')}</td><td class="${a.cellSt}">${statusSpan(REPORT_STATUS_TEXT[a.cellSt])}</td></tr>`).join('')}</table>` : ''}
    ${attention.length > ATTENTION_MAX ? `<p class="note">…and ${attention.length - ATTENTION_MAX} more — all ${attention.length} are listed under “Items needing attention” below.</p>` : ''}</div></div>`;
  // Every cable or riser that fails or needs a look, none left out.
  const allItems = attention.length > ATTENTION_MAX ? `<h2>Items needing attention (all ${attention.length})</h2><table class="grid"><thead>
      <tr><th>${tr('Cable')}</th><th>${tr('From → to')}</th><th class="n">${tr('This cable (%)')}</th><th class="n">${tr('Upstream (%)')}</th><th class="n">${tr('Total (%)')}</th><th>${tr('Result')}</th></tr></thead><tbody>
      ${attention.map((a) => `<tr><td>${esc(a.ref)}</td><td>${esc(a.path)}</td><td class="n">${a.vd}</td><td class="n">${a.up}</td><td class="n">${Number.isFinite(a.total) ? String(fig.pct(a.total)) : tr('Not calculated')}</td><td class="${a.cellSt}">${statusSpan(REPORT_STATUS_TEXT[a.cellSt])}</td></tr>`).join('')}</tbody></table>` : '';

  const sameLimit = new Set(loadRows.map((r) => r.limitPct)).size <= 1;
  const panels = groupByPanel(loadRows)
    .map(({ board, rows: rs }) => {
      const cols = printedColumns(rs, sameLimit);
      const head = `<tr>${cols.map((i) => `<th${cls(VD_HEADERS[i])}>${esc(VD_HEADERS[i])}</th>`).join('')}</tr>`;
      const lines = rs
        .map((r) => {
          const c = vdCells(r);
          const rowSt: ReportStatus = !Number.isFinite(r.totalPct) ? 'data' : r.status;
          return `<tr>${cols.map((i) => (VD_HEADERS[i] === tr('Result') ? `<td class="${rowSt}">${statusSpan(esc(c[i]))}</td>` : `<td${cls(VD_HEADERS[i])}>${esc(c[i])}</td>`)).join('')}</tr>`;
        })
        .join('');
      return `<h2 id="vd-${esc(board.id)}">${destMarker(`vd-${board.id}`, `${board.id} – ${board.name}`)}${esc(board.id)} – ${esc(board.name)}${board.kind ? ` (${esc(board.kind)})` : ''}</h2><table class="grid vd"><thead>${head}</thead><tbody>${lines}</tbody></table>`;
    })
    .join('');

  const multiV = systemVoltagesV(project).length > 1;
  const hasMotors = loadRows.some((r) => r.startPct !== undefined);
  const hasInlineTx = loadRows.some((r) => !!r.feeder.inlineTx);
  const hasBusduct = loadRows.some((r) => !!r.feeder.busduct);
  const hasAl = loadRows.some((r) => !r.feeder.busduct && !isPureInlineTx(r.feeder) && familyOfType(r.feeder.cableType).conductor === 'al');
  const riseHtml = cases ? (() => {
    const at = (id: string) => (id === cases.boardId ? '' : ` (${id})`);
    const dropSt: ReportStatus = cases.dropOk ? 'ok' : 'bad';
    const riseCell = cases.riseOk === undefined ? '<td>—</td>' : `<td class="${cases.riseOk ? 'ok' : 'bad'}">${STATUS_TEXT[cases.riseOk ? 'ok' : 'bad']}</td>`;
    const genRows = cases.generation
      .map((id) => project.feeders.find((f) => f.id === id))
      .filter((f): f is Project['feeders'][number] => !!f)
      .map((f) => `<tr><td>${esc(f.id)}</td><td>${esc(f.boardId)}</td><td>${esc(f.name || f.id)}</td><td class="n">${fig.power(f.loadKw)}</td><td>${esc(conductorText(f))}</td><td class="n">${fmtUpTo(cableLengthM(f.lengthM), 1)}</td><td class="n">${esc(signedPct(cases.terminalPct[f.id]))}</td></tr>`)
      .join('');
    return `<h2>${tr('Voltage rise (generation)')}</h2>
<p class="note">Generation circuits are excluded from load voltage-drop tables and checked for voltage rise at light load (${fmtUpTo(cases.rise.loadPct, 1)} % of full) with full export.</p>
<table class="grid"><thead><tr><th>${tr('Case')}</th><th>${tr('Loads')}</th><th>${tr('Generation')}</th><th class="n">${esc(cases.boardId)} (%)</th><th class="n">${tr('Worst (%)')}</th><th>${tr('Limit')}</th><th>${tr('Result')}</th></tr></thead><tbody>
  <tr><td>${tr('Drop')}</td><td>${tr('Full (demand factors)')}</td><td>${tr('Off')}</td><td class="n">${esc(signedPct(cases.drop.boardPct[cases.boardId] ?? 0))}</td><td class="n">${esc(signedPct(cases.drop.worstPct))}${esc(at(cases.drop.worstAt))}</td><td>${esc(fmtUpTo(cases.dropLimitPct, 1))} % drop</td><td class="${dropSt}">${REPORT_STATUS_TEXT[dropSt]}</td></tr>
  <tr><td>${tr('Rise')}</td><td>Light (${esc(fmtUpTo(cases.rise.loadPct, 1))} % of full)</td><td>${tr('Full export')}</td><td class="n">${esc(signedPct(cases.rise.boardPct[cases.boardId] ?? 0))}</td><td class="n">${esc(signedPct(cases.rise.worstPct))}${esc(at(cases.rise.worstAt))}</td><td>${cases.riseLimitPct !== undefined ? `${esc(fmtUpTo(cases.riseLimitPct, 1))} % rise` : tr('No limit set')}</td>${riseCell}</tr>
</tbody></table>${genRows ? `
<table class="grid"><thead><tr><th>${tr('Ref')}</th><th>${tr('From panel')}</th><th>${tr('Generation')}</th><th class="n">${tr('Export (kW)')}</th><th>${tr('Cable / busduct')}</th><th class="n">${tr('Length (m)')}</th><th class="n">${tr('Terminal rise (%)')}</th></tr></thead><tbody>${genRows}</tbody></table>` : ''}`;
  })() : '';

  const body = `${PLAIN_CSS}<style>table.vd th, table.vd td { white-space: nowrap; } table.vd td:nth-child(2), table.vd td:last-child { white-space: normal; } .n { text-align: right; }</style>
${reportHead(project, tr('Voltage drop calculation'), project.vdReportDocNo, tr`Scope: ${scope}`)}

<h2>${tr('Results summary')}</h2>
${summary}
${allItems}

<h2>${tr('Design basis')}</h2>
<table class="grid"><tbody>
  <tr><th>${tr('System')}</th><td>${esc(systemVoltageText(project))}, ${fasesTexto(project)}, ${project.frequencyHz} Hz · limit ${esc(limitText)}${hasMotors ? tr` · motor starting limit ${motorStartVdLimit()} % source to motor` : ''}</td></tr>
  <tr><th>${tr('Method')}</th><td>Vd = mV/A/m × Ib × L ÷ 1000, with mV/A/m = k × (R·cos φ + X·sin φ); ${multiV ? tr('k = √3 for 3-phase (% of each board\'s line voltage), 2 for single-phase (% of phase voltage)') : esTrifilar(project) ? `k = 2 en los circuitos (% de ${project.voltageV} V entre fases o de ${faseNeutro_V(project, project.voltageV)} V a neutro) y 1 en los alimentadores, que llevan la corriente de fase más la del neutro` : tr`k = √3 for 3-phase (% of ${project.voltageV} V), 2 for single-phase (% of ${(project.voltageV / Math.sqrt(3)).toFixed(0)} V)`}. R at ${project.vdTempC === undefined ? tr('operating temperature (1.2 × R20') : `${project.vdTempC} °C (R20 × ${resistanceFactor(project.vdTempC).toFixed(3)}`}, IEC 60228).${hasMotors ? tr` Motor starting: upstream drop + cable drop × starting-current multiple (limit ${motorStartVdLimit()} %).` : ''}${hasInlineTx ? tr(' In-line transformers: regulation ε = (S ÷ Sn) · (uR·cos φ + uX·sin φ) less tap boost.') : ''}${hasBusduct ? tr(' Busducts: manufacturer R (× 1.2) and X per metre.') : ''}${hasAl ? tr(' Aluminium cables use aluminium conductor resistance.') : ''}${risers.length ? tr(' Busbar risers: section-by-section drop from each section\'s diversified P and Q, plus upstream drop.') : ''}</td></tr>
  <tr><th>${tr('Scope')}</th><td>Panel-to-panel and equipment cables. ${project.vdFinalCircuits ? tr('Each DB\'s worst final circuit is included (marked).') : tr('Final circuits below each DB are not included;')} a DB's load is taken from its load schedule. Total Vd = drop from the source to the From panel + this cable.</td></tr>
</tbody></table>
${regulacionHtml(project)}
${panels || '<p class="note">No cables selected.</p>'}
${riseHtml}
${risers.map((v) => `<h2>Busbar riser ${esc(v.riser.name)} — from ${esc(v.riser.sourceBoardId ?? '—')}</h2>
<p>Design current ${fig.current(v.designA)} A${v.noType ? '' : ` · z = ${fmtFixed(v.zOhmPerM * 1000, 3)} mΩ/m`} · concentrated length ${fmtFixed(v.concentratedM, 1)} m (full current) · distributed length ${fmtFixed(v.distributedM, 1)} m · upstream ${fig.pct(v.upstreamPct)} %<br>
${v.noType ? `<b class="bad">Not calculated — no busbar size in the data carries ${fig.current(v.designA)} A. ${STATUS_TEXT.bad}.</b>` : `Top tap-off: floor by floor <b class="${v.status}">${fig.pct(v.exactTopPct)} %</b> · uniformly distributed load check ΔV = √3 · I · z · (Lc + Ld/2): ${fig.pct(v.uniformTopPct)} %`}</p>${v.noType ? '' : `
<table class="grid"><thead><tr><th>${tr('Section')}</th><th>${tr('Part')}</th><th class="n">${tr('Length (m)')}</th><th class="n">${tr('Current (A)')}</th><th class="n">${tr('Vd (%)')}</th><th class="n">${tr('Total at end (%)')}</th><th>${tr('Result')}</th></tr></thead><tbody>
${v.segments.map((g) => { const st = g.cumPct > v.limitPct ? 'bad' : g.cumPct > v.limitPct * 0.85 ? 'warn' : 'ok'; return `<tr><td>${esc(g.label)}</td><td>${g.kind}</td><td class="n">${fig.fixed(g.lengthM, 1)}</td><td class="n">${fig.current(g.currentA)}</td><td class="n">${fig.pct(g.vdPct)}</td><td class="n">${fig.pct(g.cumPct)}</td><td class="${st}">${statusSpan(STATUS_TEXT[st])}</td></tr>`; }).join('')}
</tbody></table>`}`).join('')}`;

  return printDoc(project, { title: tr`${project.name} — voltage drop calculation`, headRight: tr('Voltage drop calculation'),
    footer: docFooter(project, { docNo: project.vdReportDocNo }), body, landscape: true });
}
