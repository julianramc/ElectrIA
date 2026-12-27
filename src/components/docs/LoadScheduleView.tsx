import { PHASE_UNBALANCE_CHECK_PCT } from '../../calc/phaseBalance';
import { circuitosPorDiferencial } from '../../calc/perfilActivo';
import { Fragment } from 'react';
import { letraFase, nombreCircuito } from '../../calc/co/tablero';
import { fasesDe } from '../../calc/sistema';
import { EtiquetaFase } from '../FaseRed';
import { MarcaCriterio } from '../PerfilNormas';
import { marcaParte } from '../../model/criterio';
import { tr } from '../../idioma';
import { ask } from '../ConfirmDialog';
import { panelCategoryOf } from '../../docs/sheetLink';
import { projectFormat } from '../../model/scheduleFormats';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supplyChain } from '../../model/transformers';
import { Keyboard, ListPlus, Scale, ShieldCheck, Square, SquareDashed, Trash2, X } from 'lucide-react';
import { RCD_TYPES, type Board, type Feeder, type Phase, type PointType, type Project, type RcdType, type SpareWay } from '../../types';
import { sizesWith, sizeCell } from '../../calc/cableTable';
import { cpcAuto } from '../../calc/cableTable';
import { breakerRatings } from '../../calc/sizing';
import { RCBO_KIND_TEXT, type RcboKind, elcbGroups, itemizedTypes, loadItemsText, missingWatts, oddElcbCircuits, pointColumns, pointLabel, pointWattsFor, isScheduleCircuit, rcbosOf, circuitCategory, type ElcbGroup } from '../../calc/loadSchedule';
import { settingsOf } from '../../types';
import { loadsForColumn, type Database } from '../../database/database';
import { buildLoadScheduleHtml, elcbColumn, loadScheduleCsv, loadScheduleRows } from '../../docs/loadScheduleDoc';
import { addCircuit, balanceInsideElcbs, circuitRef, deleteCircuit, duplicateCircuit, fixCircuit, refreshBoard, updateCircuit, type CircuitPatch } from '../../model/schedule';
import { isFail, isProblem, nextProblemBoard, problemRows, rowFixes, rowReasons, type ScheduleRow, type ScheduleFix } from '../../docs/scheduleCheck';
import { saveBinary, saveCsv, savePdf, safeFileName } from '../../util/files';
import { buildFormWorkbook, workbookBytes, type WorkbookScope } from '../../docs/formWorkbook';
import { workbookHtml } from '../../docs/sheetPdf';
import { formatSheetOf, formatSheetsOf, sheetsHtml } from '../../docs/sheetPrint';
import { Page, STATUS_LABEL } from '../ui';
import { applySheetEdits, buildDbSheet } from '../../docs/dbSheet';
import { cellKey, type Pos } from '../grid/excelGrid';
import { useExcelGrid } from '../grid/useExcelGrid';
import GridSelect from '../grid/GridSelect';
import MdSheetView, { type MdTools } from './MdSheetView';
import { hasMdSheet } from '../../docs/mdSheet';
import { dbChecks } from '../../calc/building';
import TxSummaryView, { type TxTools } from './TxSummaryView';
import RiserFormView from './RiserFormView';
import { SCHEDULE_GROUPS, scheduleGroupOf, scheduleGroups, type ScheduleGroup, incompleteSchedules } from '../../model/scheduleGroups';
import MenuButton from '../MenuButton';
import LsPanelRow from './LsPanelRow';
import { screenBoardOrder, screenOrder } from '../../model/scheduleBoardFilter';
import CircuitEditDialog from './CircuitEditDialog';
import ElcbDialog, { type ElcbTarget, type ElcbValues } from './ElcbDialog';
import { addBoardElcb, editElcbAt, ELCB_SIZES, newElcbsChoice, regroupElcbs, setNewRcbos, removeElcbAt, resizeElcb, setNewElcbSize, setNoRcd, setRcbo, type ElcbSize } from '../../model/elcbs';
import DemandaTablero from '../DemandaTablero';
import TuberiasCompartidas from '../TuberiasCompartidas';
import ElcbCellMenu, { ElcbSizes, elcbWaysText } from './ElcbCellMenu';
import RegroupDialog from './RegroupDialog';
import TemplateExportDialog from './TemplateExportDialog';
import { addSpareWay, deleteSpareWay, spareLabel, updateSpareWay } from '../../model/spareWays';
import { convertSpareWay } from '../../model/wayConversion';
import { fmtFixed, txt } from '../../util/format';
import type { RibbonActions } from '../Ribbon';

const num = (v: string) => (v === '' ? 0 : Math.max(0, Math.round(+v) || 0));
/** Final-circuit MCB ratings up to 125 A, plus the current one if it is outside that list. */
const mcbOptions = (current: number) => [...new Set([...breakerRatings().filter((a) => a <= 125), current])].sort((a, b) => a - b);

/** DEWA-style load distribution schedule for a 3-phase DB, editable in
 * place. It edits the same project data as the SLD, so changes show on
 * the diagram and in every study immediately (and vice versa). */
export default function LoadScheduleView({
  project,
  boardId,
  db,
  onBoard,
  onOpenRiser,
  onChange,
  onStatus,
  onSettings,
  onSchedule,
  onOpenSheet
}: {
  project: Project;
  boardId: string;
  db: Database;
  onBoard: (id: string) => void;
  onOpenRiser?: () => void;
  onChange: (p: Project, opts?: { step?: boolean }) => void;
  onStatus: (m: string) => void;
  onSettings: () => void;
  /** Tells the ribbon what the Load schedule tab's tools can do now (undefined when this page goes away). */
  onSchedule?: (s: RibbonActions['schedule']) => void;
  /** Shows a board as a sheet in the project's format for its panel category (Sheets); the ribbon's Open in my format. */
  onOpenSheet?: (boardId: string) => void;
}) {
  const board = project.boards.find((b) => b.id === boardId) ?? project.boards[0];
  const data = useMemo(() => loadScheduleRows(project, board.id), [project, board.id]);
  const watts = pointWattsFor(board);
  const fases = fasesDe(project), co = project.perfil === 'co';
  const refVia = (w: SpareWay) => nombreCircuito(project, w.phase, w.way) ?? '';
  const otherFeeders = project.feeders.filter((f) => f.boardId === board.id && !isScheduleCircuit(f));
  const missing = missingWatts(project, board);
  const settings = settingsOf(project);
  const columns = pointColumns(project, board);
  // Excel-style keys, paste, selection, copy and fill down on the table:
  // cells are addressed like the DB sheet model (row 0 = WATT / UNIT), and
  // multi-cell changes go through its checks.
  const dbs = useMemo(() => buildDbSheet(project, board.id), [project, board.id]);
  const rowOf = useMemo(() => new Map(dbs.rows.map((r, y) => [r.type === 'circuit' ? r.feeder.id : r.type === 'watts' ? '__watts' : '', y])), [dbs]);
  const colOf = (key: string) => dbs.sheetCols.findIndex((c) => c.key === key);
  const cell = (feederId: string, key: string) => cellKey(rowOf.get(feederId) ?? -1, colOf(key));
  const grid = useRef<HTMLDivElement>(null);
  // The cell the selection ends on: its row is the one the ribbon's Edit and Delete act on.
  const [active, setActive] = useState<Pos | null>(null);
  const cmds = useExcelGrid(grid, (edits) => {
    const { project: next, rejected } = applySheetEdits(project, dbs, edits);
    if (next !== project) onChange(next);
    if (rejected.length) onStatus(tr`Not applied — ${rejected.slice(0, 3).join('; ')}${rejected.length > 3 ? tr` (+${rejected.length - 3} more)` : ''}`);
  }, (p) => setActive((q) => (q?.y === p?.y && q?.x === p?.x ? q : p)));
  const activeRow = (() => {
    const r = active ? dbs.rows[active.y] : undefined;
    return r?.type === 'circuit' ? data.rows.find((x) => x.f.id === r.feeder.id) : undefined;
  })();
  // Which form: the DB load distribution schedule, or the connected load &
  // maximum demand form (boards with outgoing feeders). A board with no
  // circuits opens on the MD form; so does an empty MDB / SMDB / MCC (not a
  // DB or EDB), so its first feeder can be added there.
  const mdAvailable = hasMdSheet(project, board.id) || (board.kind ?? (board.upstreamId ? 'DB' : 'MDB')) !== 'DB';
  const [pick, setPick] = useState<{ board: string; form: 'db' | 'md' } | null>(null);
  const [txForm, setTxForm] = useState<false | 'tx' | 'riser'>(false);
  // Tabs by panel type (submission order); the open tab follows the selected panel.
  const groups = useMemo(() => scheduleGroups(project), [project]);
  const group: ScheduleGroup = scheduleGroupOf(project, board);
  const openGroup = (g: ScheduleGroup) => { setTxForm(false); const first = screenOrder(groups[g], project, g)[0]; if (first && first.id !== board.id) onBoard(first.id); };
  const form: 'db' | 'md' | 'tx' | 'riser' = txForm ? txForm : pick?.board === board.id ? pick.form : data.rows.length || !mdAvailable ? 'db' : 'md';
  const [exporting, setExporting] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  // Circuit open in the double-click edit dialog, and the field to focus.
  const [editing, setEditing] = useState<{ id: string; focus?: string } | null>(null);
  const editRow = editing && data.rows.find((r) => r.f.id === editing.id);
  /** Double-click on a row opens its edit dialog, focused on the clicked field. */
  const openEdit = (e: React.MouseEvent, id: string) => {
    const t = e.target as HTMLElement;
    if (t.closest('button')) return;
    const key = t.closest<HTMLElement>('[data-cell]')?.dataset.cell;
    const col = key ? dbs.sheetCols[+key.split(':')[1]]?.key : undefined;
    setEditing({ id, focus: col });
  };
  async function exportExcel(scope: WorkbookScope, name: string) {
    setExporting(true);
    try {
      const bytes = await workbookBytes(buildFormWorkbook(project, scope));
      const m = await saveBinary(`${safeFileName(name)}.xlsx`, bytes, tr('Excel workbook'), 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { output: 'loadSchedule', project });
      if (m) onStatus(m);
    } catch (e) {
      onStatus(tr`Excel export failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExporting(false);
    }
  }

  /** The same form as PDF, printed from the Excel layout (MD, TCL summary, risers). */
  async function exportFormPdf(scope: WorkbookScope, name: string) {
    setExporting(true);
    try {
      const m = await savePdf(`${safeFileName(name)}.pdf`, workbookHtml(project, buildFormWorkbook(project, scope), name), { pageSize: 'A4', landscape: true, cssPages: true }, { output: 'loadSchedule', project });
      if (m) onStatus(m);
    } catch (e) {
      onStatus(tr`PDF export failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExporting(false);
    }
  }

  /** The form on screen as a workbook scope and file name. */
  const formScope = (): [WorkbookScope, string] => form === 'riser' ? [{ forms: ['riser'] }, tr`${project.name} bus bar risers`]
    : form === 'tx' ? [{ forms: ['tx'] }, tr`${project.name} TCL summary at transformer level`]
    : [{ boardIds: [board.id], forms: [form] }, `${project.name} ${board.id} ${form === 'md' ? tr('connected load MD') : 'load schedule'}`];

  // Check: the circuit shown in the bar above the grid, and a jump to another board waiting for it to be on screen.
  const [bar, setBar] = useState<{ board: string; id: string } | null>(null);
  const jump = useRef<string | null>(null);
  // Screen order (by number) for the buttons, the list and the ribbon's previous / next; exports keep the supply order.
  const order = useMemo(() => screenBoardOrder(groups, project), [groups, project]);
  const problems = useMemo(() => problemRows(data.rows), [data]);
  const current = bar && bar.board === board.id && form === 'db' ? problems.find((r) => r.f.id === bar.id) : undefined;
  const why = useMemo(() => (current ? { reasons: rowReasons(project, current), fixes: rowFixes(project, current) } : undefined), [project, current]);
  // The bar goes when the board changes, its circuit is deleted or no longer a problem.
  useEffect(() => { if (bar && !current) setBar(null); }, [bar, current]);
  const showProblem = (r: ScheduleRow) => {
    setBar({ board: board.id, id: r.f.id });
    const y = rowOf.get(r.f.id);
    if (y !== undefined) cmds.select({ y, x: Math.max(colOf('room'), 0) });
  };
  const check = () => {
    if (problems.length) { showProblem(problems[((current ? problems.indexOf(current) : -1) + 1) % problems.length]); return; }
    const to = nextProblemBoard(project, board.id, order);
    if (!to) { onStatus(tr('Every circuit in every schedule is within limits')); return; }
    jump.current = to;
    setTxForm(false);
    setPick({ board: to, form: 'db' });
    onBoard(to);
  };
  // The jump: once the other board's DB form is on screen, its first problem.
  useEffect(() => {
    if (jump.current !== board.id || form !== 'db') return;
    jump.current = null;
    if (problems[0]) showProblem(problems[0]);
  });
  const applyFix = (r: ScheduleRow, fix: ScheduleFix) => {
    const next = fixCircuit(project, r.f.id, fix.patch);
    onChange(next, { step: true });
    const row = loadScheduleRows(next, board.id).rows.find((x) => x.f.id === r.f.id);
    if (row && !isProblem(row)) { setBar(null); onStatus(`${r.ref}: ${fix.label} applied`); }
  };
  const duplicate = () => {
    if (!activeRow) return;
    try {
      const r = duplicateCircuit(project, activeRow.f.id);
      onChange(r.project, { step: true });
      onStatus(tr`Circuit ${circuitRef(r.project.feeders.find((f) => f.id === r.id)!)} added as a copy of ${activeRow.ref}`);
    } catch (e) {
      onStatus(e instanceof Error ? e.message : String(e));
    }
  };
  // The panels either side of this one in the schedule's own order (on a panel's own forms).
  const at = order.findIndex((b) => b.id === board.id);
  const onBoardForm = form === 'db' || form === 'md';
  const prevBoard = onBoardForm && at > 0 ? order[at - 1].id : undefined;
  const nextBoard = onBoardForm && at >= 0 ? order[at + 1]?.id : undefined;

  const setBoard = (patch: Partial<Board>, resize = false) => {
    const p = { ...project, boards: project.boards.map((b) => (b.id === board.id ? { ...b, ...patch } : b)) };
    onChange(resize ? refreshBoard(p, board.id) : p);
  };
  const patch = (id: string, pt: CircuitPatch) => onChange(updateCircuit(project, id, pt));
  // The MD form's and the TCL summary's own tools, as they publish them: the ribbon's buttons work through these.
  const mdTools = useRef<MdTools>();
  const txTools = useRef<TxTools>();
  const [mdShown, setMdShown] = useState<Pick<MdTools, 'row' | 'rowBlock' | 'dupBlock'>>({});
  const [txShown, setTxShown] = useState<Pick<TxTools, 'row' | 'substation'>>({ substation: '' });
  const addSpare = (kind: 'spare' | 'space', phase?: 'one' | 'three') => {
    if (form === 'md') { mdTools.current?.addWay(kind, phase ?? 'three'); return; }
    try {
      const r = addSpareWay(project, board.id, kind, phase === 'three' ? 'RYB' : undefined);
      onChange(r.project);
      onStatus(r.message);
    } catch (e) {
      onStatus(e instanceof Error ? e.message : String(e));
    }
  };
  const add = (phase?: Phase) => {
    if (form === 'md') { mdTools.current?.addFeeder(); return; }
    try {
      onChange(addCircuit(project, board.id, phase).project);
    } catch (e) {
      onStatus(e instanceof Error ? e.message : String(e));
    }
  };
  const convertWay = async (sp: NonNullable<Board['spareWays']>[number]) => {
    const label = `${spareLabel(sp).toLowerCase()} ${refVia(sp)}`;
    const kept = sp.kind === 'spare' ? tr('keep its fitted breaker') : tr('add the breaker planned for this space');
    if (!(await ask(tr`Convert ${label} to a circuit? It will ${kept} and start with no load until you enter its points.`))) return;
    const r = convertSpareWay(project, board.id, sp.id);
    if (r.project !== project) onChange(r.project, { step: true });
    onStatus(r.message);
    if (r.id) setEditing({ id: r.id });
  };
  // ELCBs and RCBOs (Add → ELCB / RCD, or a click on an ELCB cell): the dialogs, and what the menus do. Every ELCB is a
  // device of its own: changing one moves no other; Re-group all ELCBs cuts the whole DB again.
  const [elcbDlg, setElcbDlg] = useState<ElcbTarget | null>(null);
  const [regroupOpen, setRegroupOpen] = useState(false);
  const [cellMenu, setCellMenu] = useState<{ index: number; at: DOMRect } | null>(null);
  const elcbCells = useMemo(() => elcbColumn(data.entries), [data]);
  const activeGroup = activeRow?.rcbo ? undefined : activeRow?.group;
  // The one circuit that makes its ELCB mix lighting and power: the Check column offers an RCBO in its place.
  const odd = useMemo(() => oddElcbCircuits(data.groups), [data]);
  const oddTitle = (f: Feeder, g: ElcbGroup) => {
    const mine = circuitCategory(f), other = mine === 'power' ? 'lighting' : 'power';
    return tr`Only ${mine} circuit on ELCB-${g.index}: an RCBO in place of its MCB leaves ELCB-${g.index} with ${other} circuits only`;
  };
  const makeOddRcbo = (f: Feeder, ref: string, g: ElcbGroup) => {
    try {
      const next = setRcbo(project, f.id, true);
      onChange(next, { step: true });
      const b = next.boards.find((x) => x.id === board.id)!;
      const rc = rcbosOf(next, b).find((x) => x.circuit.id === f.id)!;
      const ng = elcbGroups(next, b).find((x) => x.ways[0] === g.ways[0]);
      onStatus(tr`${ref}: RCBO ${rc.ratingA} A ${rc.sensitivityMa} mA in place of the MCB${ng ? tr`; ELCB-${ng.index} is now ${ng.label} (${ng.category})` : ''}`);
    } catch (e) {
      onStatus(e instanceof Error ? e.message : String(e));
    }
  };
  const menuGroup = cellMenu ? elcbCells.find((c) => c?.group?.index === cellMenu.index)?.group : undefined;
  const editElcb = (g: ElcbGroup) => setElcbDlg({ kind: 'elcb', at: g.ways[0], from: g.ways[0], to: g.ways[g.ways.length - 1] });
  const resize = (g: ElcbGroup, circuits: number) => {
    try {
      const r = resizeElcb(project, board.id, g.ways[0], circuits);
      if (r.project !== project) onChange(r.project, { step: true });
      onStatus(r.message);
    } catch (e) {
      onStatus(e instanceof Error ? e.message : String(e));
    }
  };
  const newSize = board.elcbGroupSize ?? circuitosPorDiferencial();
  const newChoice = newElcbsChoice(board);
  const hasIncomerElcb = !!board.elcbs?.some((e) => e.incomer);
  const removeElcb = (g: ElcbGroup) => {
    onChange(removeElcbAt(project, board.id, g.ways[0]), { step: true });
    onStatus(tr`ELCB-${g.index} removed: ${elcbWaysText(g.ways)} take the New ELCBs size (${newSize ? tr`${newSize} circuits` : tr('no ELCB')})`);
  };
  const placeRcbo = (kind: RcboKind = 'rcbo') => {
    if (!activeRow) return;
    try {
      const next = setRcbo(project, activeRow.f.id, true, undefined, kind);
      onChange(next, { step: true });
      const r = rcbosOf(next, next.boards.find((b) => b.id === board.id)!).find((x) => x.circuit.id === activeRow.f.id)!;
      const what = kind === 'addon' ? tr`RCD add-on block ${r.label} on its MCB (${r.name})` : tr`${RCBO_KIND_TEXT[kind]} ${r.label} in place of the MCB (${r.name})`;
      onStatus(`${activeRow.ref}: ${what}${activeRow.group ? tr`; it leaves ELCB-${activeRow.group.index}` : ''}`);
    } catch (e) {
      onStatus(e instanceof Error ? e.message : String(e));
    }
  };
  const saveElcb = (target: ElcbTarget, v: ElcbValues): string | undefined => {
    try {
      if (target.kind === 'rcbo') {
        onChange(setRcbo(project, target.feederId, true, v.sensitivityMa, undefined, v.rcdType ?? null), { step: true });
        const f = project.feeders.find((x) => x.id === target.feederId);
        onStatus(tr`${f ? circuitRef(f) : ''}: RCBO earth leakage ${v.sensitivityMa ? tr`${v.sensitivityMa} mA` : tr('Auto')}`);
        return undefined;
      }
      if (target.kind === 'none') {
        const f = project.feeders.find((x) => x.id === target.feederId);
        const was = f && data.rows.find((x) => x.f.id === f.id)?.group;
        onChange(setNoRcd(project, target.feederId, v.reason), { step: true });
        onStatus(tr`${f ? circuitRef(f) : ''}: no RCD (${v.reason})${was ? tr`; it leaves ELCB-${was.index}` : ''}. Its earth fault check rests on the MCB alone`);
        return undefined;
      }
      const body = { fromWay: v.fromWay, toWay: v.toWay, poles: v.poles === 3 ? 3 as const : undefined, ratingA: v.ratingA, sensitivityMa: v.sensitivityMa, rcdType: v.rcdType, sType: v.sType };
      const r = target.at !== undefined ? editElcbAt(project, board.id, target.at, body) : addBoardElcb(project, board.id, body);
      onChange(r.project, { step: true });
      onStatus(r.message);
      return undefined;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  };
  const removeRcbo = () => {
    if (!activeRow?.rcbo) return;
    onChange(setRcbo(project, activeRow.f.id, false), { step: true });
    onStatus(tr`${activeRow.rcbo.name} removed: ${activeRow.ref} has its MCB again and is back on the ELCB`);
  };
  const backOnElcb = () => {
    if (!activeRow?.none) return;
    onChange(setNoRcd(project, activeRow.f.id), { step: true });
    onStatus(tr`${activeRow.ref} is back on its ELCB`);
  };
  const regroup = (o: Parameters<typeof regroupElcbs>[2]) => {
    onChange(regroupElcbs(project, board.id, o), { step: true });
    onStatus(tr`${board.id}: ELCBs re-grouped${o.scheme === 'incomer' ? tr(': one ELCB at the incomer') : o.scheme === 'rcbo' ? tr(': an RCBO on every circuit') : o.size ? tr` into ${o.size} circuits each` : tr(': no ELCB')}`);
  };
  const removeCircuit = async (r: { f: { id: string }; ref: string }) => {
    if (await ask(tr`Delete circuit ${r.ref}?`)) onChange(deleteCircuit(project, r.f.id));
  };
  /** Paste from the ribbon: the system clipboard through the grid's own paste. */
  const pasteClipboard = async () => {
    const told = tr('Paste: press Ctrl/⌘ V on the schedule');
    try {
      const text = await navigator.clipboard.readText();
      if (!(form === 'md' ? mdTools.current?.paste(text) : cmds.paste(text))) onStatus(tr('Paste: click a cell on the schedule first'));
    } catch {
      onStatus(told);
    }
  };
  const exportKind = async (kind: 'excel' | 'pdf' | 'csv' | 'pack' | 'template' | 'myPdf' | 'myPdfAll' | 'myXlsx' | 'myXlsxAll') => {
    if (kind === 'myPdf' || kind === 'myPdfAll' || kind === 'myXlsx' || kind === 'myXlsxAll') {
      const one = kind === 'myPdf' || kind === 'myXlsx', mine = one ? formatSheetOf(project, board.id) : undefined, sheets = one ? (mine ? [mine] : []) : formatSheetsOf(project);
      if (!sheets.length) { onStatus(one ? tr('Choose a format for this panel in Sheets → My formats first.') : tr('No panel of this project has a format yet: choose them in Sheets → My formats.')); return; }
      const excel = kind === 'myXlsx' || kind === 'myXlsxAll', file = one ? `${safeFileName(board.id)}-schedule-my-format` : `${safeFileName(project.name)}-schedules-my-format`;
      const m = excel ? await saveBinary(`${file}.xlsx`, new Uint8Array(await (await import('../../docs/sheetXlsx')).buildXlsx(sheets).xlsx.writeBuffer()), tr('Excel workbook'), 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { output: 'loadSchedule', project, values: one ? { Board: board.id } : undefined }) : await savePdf(`${file}.pdf`, sheetsHtml(sheets, one ? `${project.name} — ${board.id}` : project.name), { cssPages: true }, { output: 'loadSchedule', project, values: one ? { Board: board.id } : undefined }); // each sheet on its own paper
      if (m) onStatus(one ? m : tr`${m} — ${sheets.length} panels`);
      return;
    }
    if (kind === 'excel') await exportExcel(...formScope());
    else if (kind === 'pack') await exportExcel({}, tr`${project.name} submission forms`);
    else if (kind === 'template') setTemplateOpen(true);
    else if (kind === 'csv') { const c = loadScheduleCsv(project, board.id); const m = await saveCsv(tr`${project.name} ${board.id} load schedule`, c.headers, c.rows, { output: 'loadSchedule', project, values: { Board: board.id } }); if (m) onStatus(m); }
    else if (form === 'db') { const m = await savePdf(`${safeFileName(board.id)}-load-schedule.pdf`, buildLoadScheduleHtml(project, board.id), { pageSize: 'A4', landscape: true, cssPages: true }, { output: 'loadSchedule', project, values: { Board: board.id } }); if (m) onStatus(m); }
    else await exportFormPdf(...formScope());
  };

  // The ribbon's Load schedule tools. Published by value: the handlers go through a ref, so what is sent changes only
  // with what the ribbon shows (publishing an object built every render would loop).
  const now = { add, addSpare,
    fill: () => (form === 'md' ? mdTools.current?.fillDown() : cmds.fillDown()),
    edit: () => { if (form === 'md') mdTools.current?.edit(); else if (form === 'tx') txTools.current?.edit(); else if (form === 'riser') onOpenRiser?.(); else if (activeRow) setEditing({ id: activeRow.f.id }); },
    remove: () => { if (form === 'md') mdTools.current?.remove(); else if (form === 'tx') txTools.current?.remove(); else if (activeRow) void removeCircuit(activeRow); },
    balance: () => onChange(balanceInsideElcbs(project, board.id)), copy: () => { if (form === 'md') mdTools.current?.copy(); else cmds.copy(); }, paste: pasteClipboard, exportKind,
    step: (d: -1 | 1) => { const to = d < 0 ? prevBoard : nextBoard; if (to) onBoard(to); }, check,
    duplicate: () => { if (form === 'md') mdTools.current?.duplicate(); else duplicate(); },
    addTransformer: (newSubstation: boolean) => txTools.current?.addTransformer(newSubstation), formDetails: onSettings, openSheet: () => onOpenSheet?.(board.id) };
  const tools = useRef(now);
  tools.current = now;
  const publish = useRef(onSchedule);
  publish.current = onSchedule;
  const onGrid = form === 'db', rowRef = onGrid ? activeRow?.ref : form === 'md' ? mdShown.row : form === 'tx' ? txShown.row : undefined;
  const { rowBlock, dupBlock } = form === 'md' ? mdShown : { rowBlock: undefined, dupBlock: undefined };
  const substation = form === 'tx' ? txShown.substation : undefined;
  const imbalancePct = data.rows.length ? Math.round(data.imbalance) : undefined, canBalance = data.rows.length >= 2;
  const fails = onGrid ? problems.filter(isFail).length : 0, warns = onGrid ? problems.length - fails : 0;
  const category = panelCategoryOf(project, board), sheetFormat = !!(category && projectFormat(project, category)) || !!project.sheets?.sheets.some((s) => s.link?.boardId === board.id), sheetFormats = !!project.sheets?.sheets.some((s) => s.link?.boardId) || Object.keys(project.scheduleFormats ?? {}).length > 0;
  useEffect(() => {
    publish.current?.({
      form, grid: onGrid, row: rowRef, rowBlock, dupBlock, substation, canBalance, imbalancePct, exporting, board: onBoardForm, prevBoard, nextBoard, fails, warns,
      onBoardStep: (d) => tools.current.step(d), onDuplicate: () => tools.current.duplicate(), onCheck: () => tools.current.check(),
      onAddCircuit: (three) => tools.current.add(three ? 'RYB' : undefined), onAddSpare: (k, phase) => tools.current.addSpare(k, phase),
      onAddTransformer: (n) => tools.current.addTransformer(n), onFormDetails: () => tools.current.formDetails(),
      onFillDown: () => tools.current.fill(), onEditRow: () => tools.current.edit(), onDeleteRow: () => tools.current.remove(),
      onBalance: () => tools.current.balance(), onCopy: () => tools.current.copy(), onPaste: () => void tools.current.paste(),
      onExport: (k) => void tools.current.exportKind(k), sheetFormat, sheetFormats, onOpenSheet: () => tools.current.openSheet()
    });
  }, [sheetFormat, sheetFormats, form, onGrid, rowRef, rowBlock, dupBlock, substation, canBalance, imbalancePct, exporting, onBoardForm, prevBoard, nextBoard, fails, warns]);
  useEffect(() => () => publish.current?.(undefined), []);

  return (
    <Page
      docId="load-schedule-page"
      title={form === 'riser' ? tr('Bus bar riser — connected load / max. demand') : form === 'tx' ? tr('Summary of the TCL at transformer level') : form === 'md' ? tr('Connected load, maximum demand & kWh metering') : tr('Load distribution schedule')}
      info={form === 'riser' ? <p>{tr('For high-rise buildings: the busbar riser from the MDB and each floor’s tap-off to its SMDB / DB, with connected load per phase, TCL, D.F, MD and kWh meters.')}</p> : form === 'tx' ? <p>{tr('Authority summary of every transformer: main breaker and setting, fault duty, connected load per phase, TCL, demand factor, MDL and the kWh meters it feeds. Loads and meters come from the MD forms and load schedules below each transformer.')}</p> : form === 'md'
        ? <p>{tr('Authority form for a meter cabinet, MDB, SMDB or MCC: its incomer and every outgoing feeder. Connected load per phase, TCL and MDL come from everything below each feeder, down to the DB load schedules. Type ratings, cable type, meters and remarks in the white cells.')}</p>
        : <>
        <p>{co ? tr('Escribe los circuitos aquí o en el unifilar: son los mismos datos. Cada circuito lleva su posición en el tablero (1, 3, 5 a la izquierda; 2, 4, 6 a la derecha); los de varios polos, todas las suyas (1-3). Carga por circuito = puntos × vatios por unidad.') : tr('Enter circuits here or on the SLD — both edit the same data. Circuit references are phase + way (R1, Y1, B1, R2…; RYB = 3-phase). Load per circuit = points × WATT/UNIT (your input).')}</p>
        <p>{tr`Lighting circuits (LTG / fans only): min ${settings.minWireLightingMm2} mm², ${settings.elcbLightingMa} mA ELCB; power circuits: min ${settings.minWirePowerMm2} mm², ${settings.elcbPowerMa} mA ELCB — change these in Project settings.`}</p>
        <p>{tr('MCB and wire are sized from the load, voltage drop and earth fault; a size chosen by hand is kept.')}</p>
      </>}
      head={<span className="m ls-supply" title={tr('Where this board\'s supply comes from')}>{tr`Supply ${supplyChain(project, board.id).join(' → ')}`}</span>}
      actions={
        <>
          {form !== 'tx' && form !== 'riser' && <select className="chip" value={board.id} onChange={(e) => onBoard(e.target.value)} aria-label={tr('DB')}>
            {project.boards.map((b) => <option key={b.id} value={b.id}>{b.id} — {b.name}</option>)}
          </select>}
        </>
      }
    >
      <div className="ls-nav">
        <div className="seg form-tabs" role="tablist" aria-label={tr('Schedules')} data-doc-id="load-schedule-groups">
          <button role="tab" aria-selected={form === 'tx'} className={form === 'tx' ? 'on' : ''} title={tr('Summary of the TCL at transformer level — every transformer of the project')} onClick={() => setTxForm('tx')}>{tr('TCL summary')}</button>
          {SCHEDULE_GROUPS.flatMap(({ key, label }) => {
            const tab = groups[key].length ? [<button key={key} role="tab" aria-selected={!txForm && group === key} className={!txForm && group === key ? 'on' : ''} onClick={() => openGroup(key)}>{label} <span className="m">({groups[key].length})</span></button>] : [];
            // The busbar riser follows the main LV panels.
            return key === 'mdb' && project.busRisers?.length ? [...tab, <button key="riser" role="tab" aria-selected={form === 'riser'} className={form === 'riser' ? 'on' : ''} title={tr('Bus bar riser — connected load / max. demand of each tap-off (high-rise)')} onClick={() => setTxForm('riser')}>{tr('Busbar riser')}</button>] : tab;
          })}
        </div>
        {!txForm && (
          <>
            <span className="ls-nav-sep" aria-hidden />
            <LsPanelRow project={project} tab={group} boards={groups[group]} board={board} incomplete={incompleteSchedules(project)} onBoard={onBoard}>
              {data.rows.length > 0 && mdAvailable && (
                <span className="seg ls-form">
                  <button className={form === 'db' ? 'on' : ''} onClick={() => setPick({ board: board.id, form: 'db' })}>{tr('Load schedule')}</button>
                  <button className={form === 'md' ? 'on' : ''} onClick={() => setPick({ board: board.id, form: 'md' })}>{tr('Connected load & MD')}</button>
                </span>
              )}
            </LsPanelRow>
          </>
        )}
        {(() => {
          const c = dbChecks(project).find((x) => x.boardId === board.id);
          if (!c) return null;
          return (
            <span className={`ls-rooms ${c.status}`} title={tr`From Building information: the rooms this board serves and their room types' W/m². Serves ${c.rooms.length} room${c.rooms.length === 1 ? '' : 's'} (${c.rooms.map((x) => x.room.name).slice(0, 3).join(', ')}${c.rooms.length > 3 ? '…' : ''}), ${txt.size(c.areaM2)} m²: expected ${txt.power(c.expectedKw)} kW from the room types, designed ${txt.power(c.scheduledKw)} kW (${c.wPerM2.toFixed(1)} W/m²)${c.status === 'warn' ? tr(' — check') : tr(' — OK')}`}>
              {tr`Serves ${c.rooms.length} room${c.rooms.length === 1 ? '' : 's'}${c.status === 'warn' ? tr(' — check') : tr(' — OK')}`}
            </span>
          );
        })()}
      </div>
      {form !== 'db' && <MarcaCriterio marca={marcaParte(project, 'formularios')} />}
      {form === 'riser' ? (
        <RiserFormView project={project} onOpenRiser={() => onOpenRiser?.()} />
      ) : form === 'tx' ? (
        <TxSummaryView project={project} onChange={onChange} onSettings={onSettings}
          onTools={(t) => { txTools.current = t; setTxShown((q) => (q.row === t?.row && q.substation === (t?.substation ?? '') ? q : { row: t?.row, substation: t?.substation ?? '' })); }} />
      ) : form === 'md' ? (
        <MdSheetView project={project} boardId={board.id} onChange={onChange} onStatus={onStatus} onSettings={onSettings}
          onTools={(t) => { mdTools.current = t; setMdShown((q) => (q.row === t?.row && q.rowBlock === t?.rowBlock && q.dupBlock === t?.dupBlock ? q : { row: t?.row, rowBlock: t?.rowBlock, dupBlock: t?.dupBlock })); }} />
      ) : (
        <>
          <div className="ls-head">
            <span><span className="m">{tr('Project')}</span> <b>{project.name}</b></span>
            <span><span className="m">{tr('DB No.')}</span> <b>{board.id}</b></span>
            <span><span className="m">{tr('Fed from')}</span> <b>{board.upstreamId ?? tr('Transformer')}</b></span>
            <label><span className="m">{tr('Location')}</span> <input value={board.location ?? ''} onChange={(e) => setBoard({ location: e.target.value || undefined })} /></label>
            <span><span className="m">{tr('Incomer')}</span> <b>{data.incomer ? (co ? `${fases.length} × ${data.incomer.breakerRatingA} A` : tr`${data.incomer.breakerRatingA} A TP&N`) : board.ratedCurrentA ? `${board.ratedCurrentA} A` : '—'}</b></span>
            <label title={hasIncomerElcb
              ? tr('ELCB-1 at the incomer already covers every way, so the sizes are greyed. RCBO on every circuit gives circuits added from now on an RCBO below it. To cut ELCB-1 into ELCBs over ways, use Re-group all ELCBs…')
              : tr('What circuits added from now on get: an ELCB of this size for ways that have none yet, or an RCBO. The ELCBs and devices already on this DB stay as they are; to change them all, use Re-group all ELCBs…')}><span className="m">{tr('New ELCBs')}</span>
              <select value={String(newChoice)} onChange={(e) => {
                const v = e.target.value;
                // Back to the incomer ELCB alone: new circuits get no RCBO of their own again.
                if (v === 'incomer') onChange(setNewElcbSize(project, board.id, 0), { step: true });
                else onChange(v === 'rcbo' ? setNewRcbos(project, board.id) : setNewElcbSize(project, board.id, +v as ElcbSize), { step: true });
              }}>
                {hasIncomerElcb && <option value="incomer">{tr('ELCB-1 at the incomer')}</option>}
                {ELCB_SIZES.map((n) => <option key={n} value={n} disabled={hasIncomerElcb}>{tr`${n} circuits (${n / 3} way${n > 3 ? 's' : ''})`}</option>)}
                <option value="rcbo">{tr('RCBO on every circuit')}</option>
                <option value={0} disabled={hasIncomerElcb}>{tr('No ELCB')}</option>
              </select>
            </label>
            <button className="chip" title={tr('Cut the whole DB again into ELCBs of one size, after showing what changes')} onClick={() => setRegroupOpen(true)}>{tr('Re-group all ELCBs…')}</button>
            <label><span className="m">{tr('Sensitivity')}</span>
              <select value={board.elcbSensitivityMa ?? ''} onChange={(e) => setBoard({ elcbSensitivityMa: e.target.value === '' ? undefined : +e.target.value })}>
                <option value="">{tr`Auto (lighting ${settings.elcbLightingMa} / power ${settings.elcbPowerMa} mA)`}</option>
                {[30, 100, 300].map((m) => <option key={m} value={m}>{tr`All ${m} mA`}</option>)}
              </select>
            </label>
            <label title={tr('RCD type of the ELCBs and RCBOs that have none of their own. Auto: Type A, or B for an EV charger, 3-phase drive or PV named in the remarks, F for a 1-phase drive; printed only when it is not A')}><span className="m">{tr('RCD type')}</span>
              <select value={board.rcdType ?? ''} onChange={(e) => setBoard({ rcdType: (e.target.value || undefined) as RcdType | undefined })}>
                <option value="">{tr('Auto (A; B for EV, drives, PV)')}</option>
                {RCD_TYPES.map((t) => <option key={t.value} value={t.value}>{tr`All ${t.label}`}</option>)}
              </select>
            </label>
          </div>

          {missing.length > 0 && (
            <p className="ls-missing warn">
              {tr`Enter WATT / UNIT for: ${missing.map((t) => pointLabel(board, t, project)).join(', ')} — circuits using them count as 0 W until you do.`}
            </p>
          )}
          <div className="ls-actions">
            <span className="m ls-add-lbl">{tr('Add')}</span>
            <button className="chip primary" title={tr`Add a circuit in the next free way of ${board.id}`} onClick={() => add()}><ListPlus size={15} />{tr(' 1-phase circuit')}</button>
            <button className="chip" title={tr`Add a 3-phase circuit (RYB) to ${board.id}`} onClick={() => add('RYB')}><ListPlus size={15} />{tr(' 3-phase circuit')}</button>
            <span className="ls-sep" aria-hidden />
            <MenuButton label={<><ShieldCheck size={15} />{tr(' ELCB / RCD')}</>} title={tr('Earth leakage protection: the selected circuit\'s ELCB, an ELCB over ways, or a 1-phase RCBO in place of a circuit\'s MCB')}>
              {(close) => (
                <>
                  {activeGroup && (
                    <>
                      <div className="mp-h">{tr`ELCB-${activeGroup.index} · ${elcbWaysText(activeGroup.ways)} · size`}</div>
                      {!activeGroup.incomer && <ElcbSizes group={activeGroup} onPick={(n) => { close(); resize(activeGroup, n); }} />}
                      <button onClick={() => { close(); editElcb(activeGroup); }}>{tr`Edit ELCB-${activeGroup.index}…`}</button>
                      <button title={tr('Its ways take the New ELCBs size')} onClick={() => { close(); removeElcb(activeGroup); }}>{tr`Remove ELCB-${activeGroup.index}`}</button>
                      <hr />
                    </>
                  )}
                  <div className="mp-h">{tr('Earth leakage protection')}</div>
                  <button title={tr('An ELCB over whole ways (R, Y and B of each way); ELCBs already there give those ways up')} onClick={() => { close(); setElcbDlg({ kind: 'elcb', from: activeRow?.f.way ?? 1, to: activeRow?.f.way ?? 1 }); }}>{tr('3-phase ELCB (4P, TP&N) over ways…')}</button>
                  {activeRow && activeRow.f.phase === 'RYB' && !(activeGroup && activeGroup.ways.length === 1)
                    ? <button title={tr('An ELCB over the way of this 3-phase circuit; the ELCB it is under gives that way up')} onClick={() => { close(); setElcbDlg({ kind: 'elcb', from: activeRow.f.way!, to: activeRow.f.way! }); }}>{tr`3-phase ELCB for ${activeRow.ref} only`}</button>
                    : <button disabled title={tr('Select a 3-phase circuit that does not have an ELCB of its own yet')}>{tr('3-phase ELCB for the selected 3-phase circuit')}</button>}
                  {activeRow && activeRow.rcbo?.kind !== 'rcbo'
                    ? <button title={tr`The circuit's breaker becomes an RCBO (MCB and earth leakage in one, ${activeRow.f.phase === 'RYB' ? '4P' : '2P'}); it leaves the ELCB of its ways`} onClick={() => { close(); placeRcbo(); }}>{tr`RCBO for ${activeRow.ref} (${activeRow.f.phase === 'RYB' ? '4P' : '2P'})`}</button>
                    : <button disabled title={tr('Select a circuit that is not an RCBO yet first')}>{tr('RCBO for the selected circuit')}</button>}
                  {activeRow && activeRow.f.phase !== 'RYB' && activeRow.rcbo?.kind !== 'afdd'
                    ? <button title={tr('An RCBO with arc fault detection (IEC 62606) in place of the MCB; it leaves the ELCB of its ways')} onClick={() => { close(); placeRcbo('afdd'); }}>{tr`AFDD + RCBO for ${activeRow.ref}`}</button>
                    : <button disabled title={tr('Select a 1-phase circuit that has no AFDD + RCBO yet first')}>{tr('AFDD + RCBO for the selected 1-phase circuit')}</button>}
                  {activeRow && activeRow.rcbo?.kind !== 'addon'
                    ? <button title={tr('The MCB stays and an RCD add-on block is clipped to it, for ratings or curves where no RCBO is made; it leaves the ELCB of its ways')} onClick={() => { close(); placeRcbo('addon'); }}>{tr`MCB + RCD add-on block for ${activeRow.ref}`}</button>
                    : <button disabled title={tr('Select a circuit that has no RCD add-on block yet first')}>{tr('MCB + RCD add-on block for the selected circuit')}</button>}
                  {activeRow && !activeRow.none
                    ? <button title={tr('No earth leakage device on purpose (fire alarm panel, life safety); asks the reason')} onClick={() => { close(); setElcbDlg({ kind: 'none', feederId: activeRow.f.id }); }}>{tr`No RCD for ${activeRow.ref}…`}</button>
                    : !activeRow && <button disabled title={tr('Select a circuit first')}>{tr('No RCD for the selected circuit…')}</button>}
                  {activeRow?.rcbo && (
                    <>
                      <hr />
                      <button onClick={() => { close(); setElcbDlg({ kind: 'rcbo', feederId: activeRow.f.id }); }}>{tr`Edit ${activeRow.rcbo.name}…`}</button>
                      <button onClick={() => { close(); removeRcbo(); }}>{tr`Remove ${activeRow.rcbo.name}`}</button>
                    </>
                  )}
                  {activeRow?.none && (
                    <>
                      <hr />
                      <button onClick={() => { close(); setElcbDlg({ kind: 'none', feederId: activeRow.f.id }); }}>{tr('Edit the No RCD reason…')}</button>
                      <button onClick={() => { close(); backOnElcb(); }}>{tr`Put ${activeRow.ref} back on its ELCB`}</button>
                    </>
                  )}
                  <hr />
                  <button title={tr('Cut the whole DB again into ELCBs of one size, after showing what changes')} onClick={() => { close(); setRegroupOpen(true); }}>{tr('Re-group all ELCBs…')}</button>
                </>
              )}
            </MenuButton>
            <span className="ls-sep" aria-hidden />
            <button className="chip" title={tr('A 1-phase way with a breaker fitted and nothing connected')} onClick={() => addSpare('spare')}><SquareDashed size={15} />{tr(' Spare 1-phase')}</button>
            <button className="chip" title={tr('A 3-phase way with a breaker fitted and nothing connected')} onClick={() => addSpare('spare', 'three')}><SquareDashed size={15} />{tr(' Spare 3-phase')}</button>
            <MenuButton label={<><Square size={15} />{tr(' Space')}</>} title={tr('An empty way kept for a future breaker')}>
              {(close) => (
                <>
                  <button title={tr('A 1-phase empty way kept for a future breaker')} onClick={() => { close(); addSpare('space'); }}>{tr('1-phase space')}</button>
                  <button title={tr('A 3-phase empty way kept for a future breaker')} onClick={() => { close(); addSpare('space', 'three'); }}>{tr('3-phase space')}</button>
                </>
              )}
            </MenuButton>
            <span className="ls-sep" aria-hidden />
            <button className="chip" title={tr('Spread the 1-phase circuits over R / Y / B inside each ELCB, so every ELCB keeps its circuits; circuits that move are renumbered')} disabled={!canBalance} onClick={() => now.balance()}><Scale size={15} />{tr(' Balance phases')}</button>
            <span className="sp" />
            <span>
              {tr('Phase load (W): ')}{fases.map((p, i) => <Fragment key={p}>{i > 0 && ' · '}<EtiquetaFase project={project} fase={p}>{letraFase(project, p)} {fmtFixed(data.phaseW[p] * 1000, 0)}</EtiquetaFase></Fragment>)}{tr(' · imbalance ')}
              <b className={data.imbalance > (co ? PHASE_UNBALANCE_CHECK_PCT : 20) ? 'warn' : 'ok'}>{data.imbalance.toFixed(co ? 1 : 0)}{co ? ' %' : '%'}</b>
            </span>
            <span className="m gx-hint" aria-label={tr('Excel keys')} title={tr('Arrows / Enter move · Shift+arrows or drag select · Ctrl/⌘ C copy · Ctrl/⌘ V paste from Excel · Ctrl/⌘ D fill down · Delete clears the selection · New rows go in the next free way (R1 → Y1 → B1 → R2 …); a 3-phase circuit or spare takes a whole way.')}><Keyboard size={16} /></span>
          </div>

          {current && why && (
            <div className="ls-missing warn" role="status" aria-label={tr('Circuit to check')}>
              <span className="m">{tr`Problem ${problems.indexOf(current) + 1} of ${problems.length} · ${board.id}`}</span>{' '}
              <b>{current.ref}{current.f.room ? ` · ${current.f.room}` : ''}</b>{' '}
              <span className={current.status}>{STATUS_LABEL[current.status]}</span>
              {why.reasons.length > 0 && <> — {why.reasons.join('; ')}</>}{' '}
              {why.fixes.map((x) => <button key={x.label} className="chip" onClick={() => applyFix(current, x)}>{x.label}</button>)}{' '}
              <button className="chip" onClick={check}>{tr('Next problem')}</button>{' '}
              <button className="icon-btn" title={tr('Close')} aria-label={tr('Close')} onClick={() => setBar(null)}><X size={14} /></button>
            </div>
          )}
          {(
            <div className="ls-wrap" ref={grid} data-doc-id="load-schedule-grid">
              <table className="ls">
                <thead>
                  <tr>
                    <th rowSpan={2}>{tr('ELCB')}</th><th rowSpan={2}>{tr('Sl.')}</th><th rowSpan={2}>{tr('Cir No.')}</th><th rowSpan={2}>{tr('MCB (A)')}</th>
                    <th rowSpan={2}>{project.perfil === 'co' ? tr('CCT wire') : tr('CCT wire mm²')}</th><th rowSpan={2}>{project.perfil === 'co' ? tr('ECC') : tr('ECC mm²')}</th><th rowSpan={2}>{tr('Room / area')}</th>
                    <th colSpan={columns.length}>{tr('Connected loads / points')}</th>
                    <th colSpan={fases.length} className="shade">{tr('Load per circuit (W)')}</th>
                    <th rowSpan={2} title={tr('Not on the authority form — used only for voltage drop and earth-fault checks')}>{tr('Length (m)')}<br /><span className="m">{tr('calc only')}</span></th><th rowSpan={2}>{tr('Check')}</th><th rowSpan={2}>{tr('Remarks')}</th><th rowSpan={2}></th>
                  </tr>
                  <tr>
                    {columns.map((t) => (
                      <th key={t.value} title={t.title} className="pt">
                        {t.value.startsWith('spare') ? (
                          <input className="hdr-in" value={pointLabel(board, t.value, project)} onChange={(e) => setBoard({ spareNames: { ...board.spareNames, [t.value]: e.target.value } })} aria-label={tr`${t.title} heading`} />
                        ) : t.label}
                      </th>
                    ))}
                    {fases.map((p) => <th key={p} className="shade"><EtiquetaFase project={project} fase={p} /></th>)}
                  </tr>
                  <tr className="watt-row">
                    <td colSpan={7}><b>{tr('WATT / UNIT')}</b></td>
                    {columns.map((t) => (
                      <td key={t.value} className={missing.includes(t.value) ? 'missing' : ''} title={board.pointItems?.[t.value] ? tr`From library: ${board.pointItems[t.value]}` : undefined}>
                        {/* Typing a value unlinks the column from the library. */}
                        <input inputMode="numeric" data-cell={cellKey(rowOf.get('__watts') ?? 0, colOf(`pt:${t.value}`))} value={watts[t.value] || ''} placeholder="W" aria-label={tr`${t.title} watts per point`}
                          onChange={(e) => setBoard({ pointWatts: { ...board.pointWatts, [t.value]: num(e.target.value) }, pointItems: { ...board.pointItems, [t.value]: undefined } }, true)} />
                        {db.loads.length > 0 && (
                          <select className={`lib-pick ${board.pointItems?.[t.value] ? 'linked' : ''}`} value={board.pointItems?.[t.value] ?? ''} aria-label={tr`${t.title} from library`}
                            onChange={(e) => {
                              const item = db.loads.find((l) => l.name === e.target.value);
                              setBoard(item
                                ? { pointWatts: { ...board.pointWatts, [t.value]: item.watts }, pointItems: { ...board.pointItems, [t.value]: item.name } }
                                : { pointItems: { ...board.pointItems, [t.value]: undefined } }, true);
                            }}>
                            <option value="">{board.pointItems?.[t.value] ? 'unlink' : 'library…'}</option>
                            {loadsForColumn(db, t.value).map((l) => <option key={l.name} value={l.name}>{l.name} ({l.watts} W)</option>)}
                          </select>
                        )}
                      </td>
                    ))}
                    <td colSpan={fases.length} className="shade" /><td colSpan={4} />
                  </tr>
                </thead>
                <tbody>
                  {data.entries.length === 0 && (
                    <tr><td colSpan={7 + columns.length + fases.length + 4} className="m">{tr('No circuits yet — use 1-phase circuit or 3-phase circuit above to start this DB\'s schedule.')}</td></tr>
                  )}
                  {data.entries.map((e, i) => {
                    const g = e.group;
                    const c = elcbCells[i];
                    const cg = c?.group;
                    const mixed = !!cg && cg.category === 'mixed';
                    const covers = !cg ? '' : cg.ways.length === 1 && cg.circuits.length === 1 && cg.circuits[0].phase === 'RYB' ? tr('this circuit') : tr`${cg.ways.length * fases.length} circuits`;
                    const elcbTd = !c ? null : c.rcbo ? (
                      <td className="elcb">{c.rcbo.name}<br />{c.rcbo.label}<br /><span className="m">{tr('this circuit')}</span></td>
                    ) : c.none ? (
                      <td className="elcb" title={tr('No earth leakage device on purpose: the earth fault check rests on the MCB alone')}>{tr('No RCD')}<br /><span className="m">{c.none}</span></td>
                    ) : cg ? (
                      <td rowSpan={c.span} className={`elcb ${mixed ? 'warn' : ''}`} onClick={(ev) => setCellMenu({ index: cg.index, at: ev.currentTarget.getBoundingClientRect() })}
                        title={tr`${mixed ? tr('Lighting and power share this ELCB — Re-group all ELCBs… with “Keep lighting and power circuits apart” separates them. ') : ''}Click to change ELCB-${cg.index} (${elcbWaysText(cg.ways)})`}>
                        {tr`ELCB-${cg.index}`}<br />{cg.label}<br /><span className="m">{covers} · {mixed ? tr('mixed!') : tr(cg.category)}</span>
                      </td>
                    ) : <td />;
                    if (e.type === 'spare') {
                      const sp = e.spare;
                      return (
                        <tr key={`sp:${sp.id}`} className={`ls-spare${g && g.index % 2 === 0 ? ' alt' : ''}`}>
                          {elcbTd}
                          <td>{e.sl}</td>
                          <td><EtiquetaFase project={project} fase={sp.phase}>{refVia(sp)}</EtiquetaFase></td>
                          <td>{sp.kind === 'spare' ? (
                            <GridSelect value={sp.ratingA} aria-label={tr`${refVia(sp)} spare MCB`} options={mcbOptions(sp.ratingA)} onPick={(a) => onChange(updateSpareWay(project, board.id, sp.id, { ratingA: a }))} />
                          ) : <span className="m">—</span>}</td>
                          <td /><td />
                          <td><b>{spareLabel(sp)}</b></td>
                          {columns.map((t) => <td key={t.value} />)}
                          {fases.map((p) => <td key={p} className="shade" />)}
                          <td /><td />
                          <td><input className="room" value={sp.remarks ?? ''} onChange={(ev) => onChange(updateSpareWay(project, board.id, sp.id, { remarks: ev.target.value || undefined }))} aria-label={tr`${refVia(sp)} remarks`} /></td>
                          <td>
                            <button className="icon-btn" aria-label={tr`Convert ${spareLabel(sp).toLowerCase()} ${refVia(sp)} to circuit`} title={tr`Convert ${spareLabel(sp).toLowerCase()} ${refVia(sp)} to circuit`} onClick={() => void convertWay(sp)}>
                              <ListPlus size={14} />
                            </button>
                            <button className="icon-btn" title={tr`Delete ${spareLabel(sp).toLowerCase()} ${refVia(sp)}`} onClick={async () => (await ask(tr`Delete ${spareLabel(sp).toLowerCase()} ${refVia(sp)}?`)) && onChange(deleteSpareWay(project, board.id, sp.id).project)}>
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    }
                    const r = e.row;
                    const f = r.f;
                    return (
                      <tr key={f.id} className={g && g.index % 2 === 0 ? 'alt' : ''} title={tr('Double-click to edit this circuit')} onDoubleClick={(ev) => openEdit(ev, f.id)}>
                        {elcbTd}
                        <td data-cell={cell(f.id, 'sl')}>{r.sl}</td>
                        <td>
                          <EtiquetaFase project={project} fase={f.phase}>{r.ref}</EtiquetaFase>
                          <span className={`cat cat-${r.category}`} title={r.category === 'lighting' ? tr('Lighting circuit') : tr('Power circuit')}>{r.category === 'lighting' ? 'L' : 'P'}</span>
                        </td>
                        <td>
                          <GridSelect data-cell={cell(f.id, 'mcb')} aria-label={tr`${r.ref} MCB`} value={f.breakerRatingA} options={mcbOptions(f.breakerRatingA)} onPick={(a) => patch(f.id, { breakerRatingA: a })} />
                        </td>
                        <td>
                          <select data-cell={cell(f.id, 'wire')} value={f.cableCsaMm2} onChange={(e) => patch(f.id, { cableCsaMm2: +e.target.value })}>
                            {sizesWith(f.cableCsaMm2).map((c) => <option key={c} value={c}>{sizeCell(c)}</option>)}
                          </select>
                        </td>
                        <td>
                          <select data-cell={cell(f.id, 'ecc')} value={f.cpcMm2 ?? ''} onChange={(e) => patch(f.id, { cpcMm2: e.target.value === '' ? undefined : +e.target.value })} title={tr('Protective (earth) conductor')}>
                            <option value="">{sizeCell(cpcAuto(f, project))}</option>
                            {sizesWith(f.cpcMm2).filter((c) => c <= f.cableCsaMm2 || c === f.cpcMm2).map((c) => <option key={c} value={c}>{sizeCell(c)}*</option>)}
                          </select>
                        </td>
                        <td><input className="room" data-cell={cell(f.id, 'room')} value={f.room ?? ''} placeholder={tr('Room')} onChange={(e) => patch(f.id, { room: e.target.value })} /></td>
                        {columns.map((t) => itemizedTypes(f).has(t.value) ? (
                          // Mixed load items: the count is their sum, edited in the circuit dialog.
                          <td key={t.value} className="itemized" title={tr`${loadItemsText(f, t.value)} — double-click to edit the load items`}>
                            <input readOnly className="pt-in" data-cell={cell(f.id, `pt:${t.value}`)} value={f.points?.[t.value as PointType] || ''} aria-label={tr`${r.ref} ${t.title} (load items)`} />
                          </td>
                        ) : (
                          <td key={t.value}>
                            <input inputMode="numeric" className="pt-in" data-cell={cell(f.id, `pt:${t.value}`)} value={f.points?.[t.value as PointType] || ''} aria-label={`${r.ref} ${t.title}`}
                              onChange={(e) => patch(f.id, { points: { ...f.points, [t.value]: num(e.target.value) } })} />
                          </td>
                        ))}
                        {fases.map((p) => <td key={p} className="shade" data-cell={cell(f.id, p)}>{r.ph[p]}</td>)}
                        <td><input inputMode="decimal" className="pt-in" key={f.lengthM} data-cell={cell(f.id, 'length')} defaultValue={f.lengthM}
                          onBlur={(e) => { const v = Number(e.target.value.replace(',', '.')); if (v > 0 && v !== f.lengthM) patch(f.id, { lengthM: v }); else e.target.value = String(f.lengthM); }}
                          aria-label={tr`${r.ref} length`} /></td>
                        <td className={r.status} title={r.belowMin ? tr`Wire below the ${r.minWire} mm² minimum for ${r.category} circuits` : odd.has(f.id) ? oddTitle(f, odd.get(f.id)!) : undefined}>
                          {r.belowMin ? `< ${r.minWire} mm²` : STATUS_LABEL[r.status]}
                          {odd.has(f.id) && <>{' '}<button className="chip" title={oddTitle(f, odd.get(f.id)!)} onClick={() => makeOddRcbo(f, r.ref, odd.get(f.id)!)}>{tr('Make RCBO')}</button></>}
                        </td>
                        <td><input className="room" data-cell={cell(f.id, 'remarks')} value={f.remarks ?? ''} onChange={(e) => patch(f.id, { remarks: e.target.value || undefined })} aria-label={tr`${r.ref} remarks`} /></td>
                        <td>
                          <button className="icon-btn" title={tr`Delete ${r.ref}`} onClick={async () => (await ask(tr`Delete circuit ${r.ref}?`)) && onChange(deleteCircuit(project, f.id))}>
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="total">
                    <td colSpan={7 + columns.length} style={{ textAlign: 'right' }}>{tr('TOTAL (W)')}</td>
                    {fases.map((p) => <td key={p} className="shade">{fmtFixed(data.phaseW[p] * 1000, 0)}</td>)}
                    <td colSpan={4} />
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          {elcbDlg && <ElcbDialog project={project} board={board} target={elcbDlg} onSave={(v) => saveElcb(elcbDlg, v)} onClose={() => setElcbDlg(null)} />}
          {regroupOpen && <RegroupDialog project={project} board={board} onApply={regroup} onClose={() => setRegroupOpen(false)} />}
          {cellMenu && menuGroup && (
            <ElcbCellMenu group={menuGroup} at={cellMenu.at} onClose={() => setCellMenu(null)}
              onResize={(n) => resize(menuGroup, n)} onEdit={() => editElcb(menuGroup)} onRemove={() => removeElcb(menuGroup)} onRegroup={() => setRegroupOpen(true)} />
          )}
          {templateOpen && <TemplateExportDialog project={project} boardId={board.id} onStatus={onStatus} onClose={() => setTemplateOpen(false)} />}
          {editRow && (
            <CircuitEditDialog project={project} board={board} feeder={editRow.f} circuitRef={editRow.ref} columns={columns} library={db.loads} focus={editing!.focus}
              onSave={(pt) => { patch(editRow.f.id, pt); setEditing(null); }}
              onDelete={() => { onChange(deleteCircuit(project, editRow.f.id)); setEditing(null); }}
              onClose={() => setEditing(null)} />
          )}
          <p className="m note">
            {tr`ECC: the plain number is the IEC 60364-5-54 default; a starred size was chosen by hand (${data.rows.filter((r) => r.f.cpcMm2 !== undefined).length} set). Length isn't on the authority form or its PDF — it's only used for the voltage drop and earth-fault checks (default 20 m).`}
            {otherFeeders.length > 0 && tr` Also on this board (not schedule circuits): ${otherFeeders.map((f) => f.id).join(', ')}.`}
          </p>
        </>
      )}
      {co && (form === 'db' || form === 'md') && (
        <DemandaTablero key={board.id} project={project} board={board} onTablero={(p) => setBoard(p)}
          onClase={(id, claseDemanda) => onChange({ ...project, feeders: project.feeders.map((f) => (f.id === id ? { ...f, claseDemanda } : f)) })} />
      )}
      {co && (form === 'db' || form === 'md') && <TuberiasCompartidas key={`${board.id} tuberias`} project={project} board={board} onChange={onChange} />}
    </Page>
  );
}
