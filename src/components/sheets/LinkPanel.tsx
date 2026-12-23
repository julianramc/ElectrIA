import { tr } from '../../idioma';
import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { cellAt, cellName, colName } from '../../calc/sheetFormula';
import { asTemplate, linkBoards, linkFields, linkFromPlaceholders, linkLabel, linkMode, linkNeeds, linkToBoard, ownRows, pushTarget, removeLink, setFirstRow, setLinkCell, setLinkColumn, setLinkMode, sheetsForBoards, startLink, suggestLink, templateIssues, templateOf } from '../../docs/sheetLink';
import { pushRows } from '../../docs/sheetPush';
import { formatNameError, loadFormats, saveFormats, withFormat } from '../../model/scheduleFormats';
import { mergeAt, SHEET_PAPERS, withPaper, type Sheet, type SheetLink, type SheetLinkMode, type SheetPaper } from '../../model/sheets';
import type { Project } from '../../types';
import { ask } from '../ConfirmDialog';
import { PANEL_CSS } from './panelCss';

/** The Link columns panel of the Sheets page: which cells and columns of a sheet are linked to a DB of the project. */

/** The heading of a column: the text above the first circuit row, or that of the merged area holding it, or the nearest text above (three rows). */
function headingOf(sheet: Sheet, col: number, first: number): string {
  for (let r = first - 1; r >= Math.max(1, first - 3); r--) {
    const m = mergeAt(sheet, r, col), t = (m ? sheet.cells[cellName(m.c0, m.r0)] : sheet.cells[cellName(col, r)]) ?? '';
    if (t.trim()) return t.trim();
  }
  return '';
}

export default function LinkPanel({ project, sheet, sheets, active, onSheet, onPush, onAddSheets, onStatus, onClose, onFormats }: {
  project: Project; sheet: Sheet; sheets: Sheet[]; active: { r: number; c: number }; onSheet: (next: Sheet) => void; onPush: (next: Project, sheet: Sheet) => void; onAddSheets: (made: Sheet[]) => void; onStatus?: (m: string) => void; onClose: () => void; onFormats: () => void;
}) {
  const [naming, setNaming] = useState<string | null>(null);
  const [kind, setKind] = useState<SheetLink['category']>('db');
  const [mode, setMode] = useState<SheetLinkMode>('output');
  const link = sheet.link, name = cellName(active.c, active.r);
  const head = (
    <div className="shl-head"><h4>{tr('Link columns')}</h4><button type="button" className="shl-btn shl-x" aria-label={tr('Close')} onClick={onClose}><X size={16} aria-hidden /></button></div>
  );
  const kindSelect = (value: SheetLink['category'], onChange: (to: SheetLink['category']) => void) => (
    <label className="shl-row"><span>{tr('This sheet is a')}</span>
      <select aria-label={tr('This sheet is a')} value={value} onChange={(e) => onChange(e.target.value as SheetLink['category'])}>
        <option value="db">{linkLabel('db')}</option><option value="md">{tr`${linkLabel('md')} (MDB, SMDB, MCC)`}</option>
      </select></label>
  );
  if (!link) {
    const holders = kind === 'db' ? linkFromPlaceholders(sheet, mode) : undefined;
    return (
      <aside className="shl" aria-label={tr('Link columns')}>
        <style>{PANEL_CSS}</style>
        {head}
        <p>{tr('This sheet is not linked to the project.')}</p>
        {kindSelect(kind, setKind)}
        <label className="shl-row"><span>{tr('Template use')}</span>
          <select aria-label={tr('Template use')} value={mode} onChange={(e) => setMode(e.target.value as SheetLinkMode)}>
            <option value="output">{tr('Output only')}</option><option value="linked">{tr('Linked editing')}</option>
          </select></label>
        <p className="shl-note">{tr('Output only fills Excel and PDF without allowing worksheet values to change the project.')}</p>
        <button type="button" className="shl-btn shl-go" onClick={() => { const s = suggestLink(sheet, kind, mode); if (s) onSheet(s); else onStatus?.(tr('No heading row found. Start with no links and pick the first circuit row.')); }}>{tr('Suggest links from the headings')}</button>
        {holders && <button type="button" className="shl-btn" onClick={() => { onSheet(holders.sheet); if (holders.unknown.length) onStatus?.(tr`Not linked: ${holders.unknown.join(', ')}`); }}>{tr('Use the placeholders in this sheet')}</button>}
        <button type="button" className="shl-btn" onClick={() => onSheet(startLink(sheet, active.r, kind, mode))}>{tr('Start with no links')}</button>
        {loadFormats().length > 0 && <button type="button" className="shl-btn" onClick={onFormats}>{tr('Use one of my formats…')}</button>}
      </aside>
    );
  }
  const saveFormat = (text: string) => {
    const bad = formatNameError(text, []);
    if (bad) { onStatus?.(bad); return; }
    const invalid = templateIssues(sheet).find((i) => i.level === 'error');
    if (invalid) { onStatus?.(tr`Format not saved: ${invalid.message}`); return; }
    const r = withFormat(loadFormats(), text, templateOf(sheet)!);
    saveFormats(r.list);
    setNaming(null);
    onStatus?.(r.updated ? tr`Format "${text.trim()}" updated.` : tr`Format "${text.trim()}" saved. It is in My formats for every project.`);
  };
  const panel = link.category === 'md';
  const changeKind = async (to: SheetLink['category']) => {
    if (to === link.category) return;
    if ((Object.keys(link.cells).length || Object.keys(link.columns).length) && !(await ask(tr`Change this sheet to a ${to === 'db' ? tr('DB schedule') : tr('panel schedule')}? Its links are removed: the two have different fields.`))) return;
    onSheet(startLink(removeLink(sheet), link.firstRow, to, linkMode(link)));
  };
  const own = ownRows(sheet), target = pushTarget(project, sheet), editable = linkMode(link) === 'linked';
  const push = () => {
    const r = pushRows(project, sheet), more = r.rejected.length > 1 ? tr` and ${r.rejected.length - 1} more` : '';
    if (!r.added && !r.updated) { onStatus?.(tr`Nothing pushed: ${r.rejected[0]}${more}`); return; }
    onPush(r.project, r.sheet);
    onStatus?.(tr`Pushed to ${r.sheet.link?.boardId}: ${r.added} added, ${r.updated} updated.${r.made.length ? tr` Made ${r.made.join(', ')}.` : ''}${r.rejected.length ? tr` Not pushed: ${r.rejected[0]}${more}` : ''}${r.notes.length ? ` ${r.notes.join(' ')}` : ''}`);
  };
  const boards = linkBoards(project, link.category), needs = linkNeeds(link), ready = needs.every((n) => n.ok);
  const issues = templateIssues(sheet), errors = issues.filter((i) => i.level === 'error');
  const cellFields = linkFields(link.category).filter((f) => f.kind === 'cell'), rowFields = linkFields(link.category).filter((f) => f.kind === 'row');
  const lastRow = link.firstRow + Math.max(1, link.rows.length) - 1;
  const free = cellFields[0];
  const cellList = Object.entries(link.cells).sort(([a], [b]) => { const p = cellAt(a)!, q = cellAt(b)!; return p.row - q.row || p.col - q.col; });
  const columns = Array.from({ length: sheet.cols }, (_, i) => i + 1).map((c) => ({ letters: colName(c), heading: headingOf(sheet, c, link.firstRow) })).filter((c) => c.heading || link.columns[c.letters]);
  const others = boards.filter((b) => !sheets.some((s) => s.link?.boardId === b.id));
  return (
    <aside className="shl" aria-label={tr('Link columns')}>
      <style>{PANEL_CSS}</style>
      {head}
      {kindSelect(link.category, (to) => void changeKind(to))}
      <label className="shl-row"><span>{tr('Template use')}</span>
        <select aria-label={tr('Template use')} value={linkMode(link)} onChange={(e) => onSheet(setLinkMode(sheet, e.target.value as SheetLinkMode))}>
          <option value="output">{tr('Output only')}</option><option value="linked">{tr('Linked editing')}</option>
        </select></label>
      <p className="shl-note">{editable ? tr('Linked editing keeps typed schedule values pending until Apply to project.') : tr('Output only fills this layout for Excel and PDF; mapped values cannot change the project.')}</p>
      {own > 0 && editable && (
        <div className="shl-needs" aria-label={tr('Rows of this sheet')}>
          <span style={{ fontWeight: 500 }}>{tr`This sheet has ${own} ${own === 1 ? tr('row') : tr('rows')} of its own`}</span>
          <span>{!target ? tr('Link the cell that holds the panel number to push them.') : target.exists ? tr`Panel ${target.id} is in the project.` : !target.fedFrom ? tr`Panel ${target.id} is new, with no board above it.` : target.parentExists ? tr`Panel ${target.id} is new, under ${target.fedFrom}.` : !target.parentIsPanel ? tr`Panel ${target.id} is new, a main panel. "${target.fedFrom}" is not read as a panel.` : tr`Panel ${target.id} is new. ${target.fedFrom} is not in the project and is made too.`}</span>
          <button type="button" className="shl-btn shl-go" disabled={!target} onClick={push}>{tr('Push to load schedule')}</button>
          <button type="button" className="shl-btn" onClick={() => onSheet(asTemplate(sheet))}>{tr('Use as a template only')}</button>
          <span className="shl-mut">{panel ? tr('Push makes the panel and one feeder for each row. A row that names a panel (SMDB-1, DB-GF) makes that panel under it; its load comes from its own schedule. A size left blank is sized by the rules.') : tr('Push makes the panel and one circuit for each row. A size left blank is sized by the rules.')}</span>
        </div>
      )}
      {own > 0 && !editable && (
        <div className="shl-needs" aria-label={tr('Rows of this sheet')}>
          <span style={{ fontWeight: 500 }}>{tr`This sheet has ${own} source ${own === 1 ? tr('row') : tr('rows')}`}</span>
          <span>{tr('Output-only templates do not push these values into the project.')}</span>
          <button type="button" className="shl-btn shl-go" onClick={() => onSheet(asTemplate(sheet))}>{tr('Use as a template only')}</button>
        </div>
      )}
      {own === 0 && <label className="shl-row"><span>{tr('Board')}</span>
        <select aria-label={tr('Board')} value={link.boardId ?? ''} onChange={(e) => { if (e.target.value) onSheet(linkToBoard(sheet, e.target.value)); }}>
          <option value="">{tr('Choose a board')}</option>
          {boards.map((b) => <option key={b.id} value={b.id}>{b.id} — {b.name}</option>)}
        </select></label>}
      <div className="shl-row"><span>{tr('First circuit row')}</span>
        <input type="number" min={1} aria-label={tr('First circuit row')} key={link.firstRow} defaultValue={link.firstRow} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          onBlur={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n >= 1 && n !== link.firstRow) onSheet(setFirstRow(sheet, n)); else e.target.value = String(link.firstRow); }} />
        <button type="button" className="shl-btn" onClick={() => onSheet(setFirstRow(sheet, active.r))} disabled={active.r === link.firstRow}>{tr`Use row ${active.r}`}</button></div>

      <h5>{tr('Cells of the sheet')}</h5>
      {cellList.map(([k, c]) => {
        const at = cellAt(k)!, caption = c.before?.replace(/\s*:\s*$/, '').trim() || (at.col > 1 ? sheet.cells[cellName(at.col - 1, at.row)] ?? '' : '');
        return (
          <div className="shl-line" key={k}>
            <span>{k}</span><span className="shl-cap" title={caption}>{caption}</span>
            <select aria-label={tr`Field of ${k}`} value={c.field} onChange={(e) => onSheet(setLinkCell(sheet, k, e.target.value))}>
              {!cellFields.some((f) => f.key === c.field) && <option value={c.field}>{c.field}</option>}
              {cellFields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
            </select>
            <button type="button" className="shl-btn shl-x" aria-label={tr`Unlink ${k}`} onClick={() => onSheet(setLinkCell(sheet, k, undefined))}><X size={14} aria-hidden /></button>
          </div>
        );
      })}
      <button type="button" className="shl-btn" disabled={!!link.cells[name] || (active.r >= link.firstRow && active.r <= lastRow) || !free} onClick={() => free && onSheet(setLinkCell(sheet, name, free.key))}>{tr`Link cell ${name}`}</button>

      <h5>{tr`Columns — row ${link.firstRow} repeats for every ${panel ? tr('feeder') : tr('circuit')}`}</h5>
      <div className="shl-cols" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {columns.map(({ letters, heading }) => {
          const f = link.columns[letters] ?? '';
          return (
            <div className="shl-line" key={letters}>
              <span>{letters}</span><span className="shl-cap" title={heading}>{heading}</span>
              <select aria-label={tr`Link of column ${letters}`} className={f === 'own' ? 'shl-own' : undefined} value={f} onChange={(e) => onSheet(setLinkColumn(sheet, letters, e.target.value || undefined))}>
                <option value="">{tr('Not linked')}</option>
                {rowFields.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
              </select>
            </div>
          );
        })}
      </div>

      <div className="shl-needs" aria-label={tr('Template check')}>
        <strong>{tr('Template check')}</strong>
        {!issues.length && <div className="shl-need"><Check size={14} color="var(--ok)" aria-label={tr('done')} /><span>{tr('Ready for Excel and PDF output.')}</span></div>}
        {issues.map((issue, i) => <div className="shl-need" key={`${issue.level}-${i}`}>{issue.level === 'error' ? <X size={14} color="var(--bad)" aria-label={tr('error')} /> : <span aria-label={tr('warning')}>!</span>}<span>{issue.message}</span></div>)}
      </div>
      {editable && <>
        <div className="shl-needs" aria-label={tr('Needed to build the board and the SLD')}>
          <strong>{tr('Needed to build the board and the SLD')}</strong>
          {needs.map((n) => <div className="shl-need" key={n.key}>{n.ok ? <Check size={14} color="var(--ok)" aria-label={tr('done')} /> : <X size={14} color="var(--bad)" aria-label={tr('missing')} />}<span>{n.label}</span></div>)}
          <span className="shl-mut">{tr`Optional: ${panel ? tr('device, rating') : tr('MCB')} and cable. Left blank, the app sizes them by the rules.`}</span>
        </div>
        <p style={{ color: ready ? 'var(--ok)' : 'var(--mut)' }}>{ready ? tr('Ready — this sheet can build boards, circuits and the SLD.') : tr('Not ready — link what is marked above.')}</p>
      </>}
      {link.boardId && own === 0 && <button type="button" className="shl-btn shl-go" disabled={!others.length} onClick={() => onAddSheets(sheetsForBoards(sheets, sheet, others.map((b) => b.id)))}>{tr`Add a sheet for every other ${panel ? tr('panel') : tr('DB')} (${others.length})`}</button>}
      <label className="shl-row" title={tr('The paper of this sheet\'s PDF: Load schedule → Export → PDF: my format. Saved with the format.')}><span>{tr('PDF paper')}</span>
        <select aria-label={tr('PDF paper')} value={sheet.paper ?? 'A4'} onChange={(e) => onSheet(withPaper(sheet, e.target.value as SheetPaper))}>
          {SHEET_PAPERS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </select></label>
      {naming === null
        ? <button type="button" className="shl-btn" disabled={errors.length > 0} title={errors[0]?.message} onClick={() => setNaming(loadFormats().find((f) => f.name === sheet.name)?.name ?? sheet.source?.replace(/\.[^.]*$/, '') ?? sheet.name)}>{tr('Save as my format…')}</button>
        : <div className="shl-row">
            <input aria-label={tr('Format name')} autoFocus defaultValue={naming} style={{ flex: 1 }} onKeyDown={(e) => { if (e.key === 'Enter') saveFormat(e.currentTarget.value); else if (e.key === 'Escape') setNaming(null); }} />
            <button type="button" className="shl-btn" onClick={(e) => saveFormat((e.currentTarget.parentElement!.querySelector('input') as HTMLInputElement).value)}>{tr('Save')}</button>
            <button type="button" className="shl-btn" onClick={() => setNaming(null)}>{tr('Cancel')}</button>
          </div>}
      <button type="button" className="shl-btn" onClick={() => onSheet(removeLink(sheet))}>{tr('Remove the link')}</button>
      <p className="shl-note">{tr('Linked cells are always filled from the project. Only Linked editing may send supported typed values back through Apply to project.')}</p>
    </aside>
  );
}
