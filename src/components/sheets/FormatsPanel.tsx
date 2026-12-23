import { tr } from '../../idioma';
import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { loadReferences, startChoices } from '../../model/designReference';
import { linkBoards, linkLabel, linkMode, sheetFromFormat, templateIssues } from '../../docs/sheetLink';
import { formatNameError, formatVersion, loadFormats, MAX_SCHEDULE_FORMAT_FILE_BYTES, PANEL_CATEGORIES, projectFormat, projectFormatStale, removeFormat, renameFormat, saveFormats, scheduleFormatFileText, scheduleFormatFromFileText, SCHEDULE_FORMAT_FILE_EXT, withFormatCompatibility, withFormatDefault, withImportedFormat, withProjectFormat, type ScheduleFormat } from '../../model/scheduleFormats';
import type { Sheet } from '../../model/sheets';
import type { Project } from '../../types';
import { fmtDate } from '../../util/format';
import { safeFileName, saveText } from '../../util/files';
import { ask } from '../ConfirmDialog';
import { PANEL_CSS } from './panelCss';

/** The My formats panel of the Sheets page: the layouts saved from Link columns, added as a sheet for a board or for every DB without one. */
export default function FormatsPanel({ project, sheets, onAddSheets, onProject, onStatus, onClose }: { project: Project; sheets: Sheet[]; onAddSheets: (made: Sheet[]) => void; onProject: (next: Project) => void; onStatus?: (m: string) => void; onClose: () => void }) {
  const [list, setList] = useState<ScheduleFormat[]>(() => loadFormats());
  const [boardOf, setBoardOf] = useState<Record<string, string>>({});
  const [renaming, setRenaming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const choices = startChoices(loadReferences());
  const store = (next: ScheduleFormat[]) => { saveFormats(next); setList(next); };
  const scopeValue = (f: ScheduleFormat) => f.authorityId ? `authority:${f.authorityId}` : f.country ? `country:${f.country}` : '';
  const scopeLabel = (f: ScheduleFormat) => {
    if (f.authorityId) return choices.flatMap((c) => c.authorities).find((a) => a.authority.id === f.authorityId)?.label ?? f.authorityId;
    return f.country ?? tr('General');
  };
  const setCompatibility = (f: ScheduleFormat, value: string) => {
    const context = value.startsWith('authority:') ? { authorityId: value.slice(10) } : value.startsWith('country:') ? { country: value.slice(8) } : {};
    const next = withFormatCompatibility(list, f.id, context);
    store(next);
    onStatus?.(tr`Format "${f.name}" is now for ${scopeLabel(next.find((x) => x.id === f.id)!)}. Choose its office defaults again if needed.`);
  };
  const boardsOf = (f: ScheduleFormat) => linkBoards(project, f.category), withoutOf = (f: ScheduleFormat) => boardsOf(f).filter((b) => !sheets.some((s) => s.link?.boardId === b.id));
  const general = (c: (typeof PANEL_CATEGORIES)[number]) => { onProject(withProjectFormat(project, c.key, undefined)); onStatus?.(tr`${c.plural} of this project use the app's own table.`); };
  const addFor = (f: ScheduleFormat) => {
    const made = sheetFromFormat(f.sheet, sheets, boardOf[f.id]);
    onAddSheets([made]);
    onStatus?.(tr`Sheet ${made.name} added from "${f.name}".`);
  };
  const addAll = (f: ScheduleFormat) => {
    const all = [...sheets], made: Sheet[] = [];
    for (const b of withoutOf(f)) { const s = sheetFromFormat(f.sheet, all, b.id); all.push(s); made.push(s); }
    onAddSheets(made);
    onStatus?.(tr`${made.length} ${made.length === 1 ? tr('sheet') : tr('sheets')} added from "${f.name}".`);
  };
  const rename = (f: ScheduleFormat, text: string) => {
    const bad = formatNameError(text, list, f.id);
    if (bad) { onStatus?.(bad); return; }
    store(renameFormat(list, f.id, text));
    setRenaming(null);
  };
  const remove = async (f: ScheduleFormat) => { if (await ask(tr`Delete the format "${f.name}"? Sheets already made from it stay.`)) store(removeFormat(list, f.id)); };
  const exportFormat = async (format: ScheduleFormat) => {
    setBusy(true);
    try {
      const message = await saveText(`${safeFileName(format.name)}.${SCHEDULE_FORMAT_FILE_EXT}`, scheduleFormatFileText(format), tr('ElectrIA schedule format'), SCHEDULE_FORMAT_FILE_EXT, { output: 'scheduleFormatPackage' });
      if (message) onStatus?.(message);
    } catch (error) { onStatus?.(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };
  const importFormat = async (file: File) => {
    setBusy(true);
    try {
      if (file.size > MAX_SCHEDULE_FORMAT_FILE_BYTES) throw new Error(tr('The schedule-format file is larger than 2 MB.'));
      const incoming = scheduleFormatFromFileText(await file.text());
      const invalid = templateIssues(incoming.sheet).find((issue) => issue.level === 'error');
      if (invalid) throw new Error(tr`The schedule format is not usable: ${invalid.message}`);
      const same = list.find((format) => format.id === incoming.id);
      const copy = same ? !(await ask(tr`A format with the same identity is already saved as "${same.name}".\n\nPress OK to update it, or Cancel to import a separate copy.`)) : false;
      const result = withImportedFormat(list, incoming, copy);
      store(result.list);
      onStatus?.(tr`Format "${result.format.name}" ${result.action === 'updated' ? tr('updated from the package') : result.action === 'copied' ? tr('imported as a separate copy') : tr('imported')}. It is Output only.`);
    } catch (error) { onStatus?.(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };
  return (
    <aside className="shl" aria-label={tr('My formats')}>
      <style>{PANEL_CSS}</style>
      <div className="shl-head"><h4>{tr('My formats')}</h4><button type="button" className="shl-btn shl-x" aria-label={tr('Close')} onClick={onClose}><X size={16} aria-hidden /></button></div>
      <div className="shl-row">
        <button type="button" className="shl-btn" disabled={busy} onClick={() => fileInput.current?.click()}>{tr('Import format…')}</button>
        <input ref={fileInput} type="file" accept={`.${SCHEDULE_FORMAT_FILE_EXT},application/json`} hidden aria-label={tr('Schedule format file')} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void importFormat(file); }} />
      </div>
      <div className="shl-needs">
        <span>{tr('This project\'s schedules use')}</span>
        {PANEL_CATEGORIES.map((c) => {
          const used = projectFormat(project, c.key), fresh = used && projectFormatStale(project, c.key, list) ? list.find((f) => f.id === used.id) : undefined;
          return (
            <div key={c.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div className="shl-row">
                <span>{c.plural}</span>
                {used ? <span style={{ fontWeight: 500, flex: 1 }}>{used.name}</span> : <span className="shl-mut" style={{ flex: 1 }}>{tr('General')}</span>}
                {used && <button type="button" className="shl-btn shl-x" aria-label={tr`Use General for ${c.plural}`} onClick={() => general(c)}><X size={14} aria-hidden /></button>}
              </div>
              {fresh && <span className="shl-mut">{tr('Changed in My formats since this project took its copy.')}</span>}
              {fresh && <button type="button" className="shl-btn" aria-label={tr`Update the project's copy for ${c.plural}`} onClick={() => { onProject(withProjectFormat(project, c.key, fresh)); onStatus?.(tr`This project's copy of "${fresh.name}" is updated.`); }}>{tr('Update')}</button>}
            </div>
          );
        })}
      </div>
      {!list.length && <p>{tr('No formats yet. Link a sheet to a board, then press Save as my format in Link columns.')}</p>}
      {list.map((f) => (
        <div className="shl-needs" key={f.id}>
          {renaming === f.id
            ? <div className="shl-row">
                <input aria-label={tr`New name for ${f.name}`} autoFocus defaultValue={f.name} style={{ flex: 1 }} onKeyDown={(e) => { if (e.key === 'Enter') rename(f, e.currentTarget.value); else if (e.key === 'Escape') setRenaming(null); }} />
                <button type="button" className="shl-btn" onClick={(e) => rename(f, (e.currentTarget.parentElement!.querySelector('input') as HTMLInputElement).value)}>{tr('Save')}</button>
                <button type="button" className="shl-btn" onClick={() => setRenaming(null)}>{tr('Cancel')}</button>
              </div>
            : <span style={{ fontWeight: 500 }}>{f.name}</span>}
          <span className="shl-mut">{tr`${linkLabel(f.category)} · saved ${fmtDate(f.updatedAt)} · v${formatVersion(f)} · ${linkMode(f.sheet.link) === 'output' ? tr('Output only') : tr('Linked editing')}`}</span>
          <label>{tr('Recommended for')}
            <select aria-label={tr`Compatibility for ${f.name}`} value={scopeValue(f)} onChange={(e) => setCompatibility(f, e.target.value)}>
              <option value="">{tr('General — any country or authority')}</option>
              {f.country && !choices.some((c) => c.country === f.country) && <option value={`country:${f.country}`}>{tr`${f.country} — all authorities`}</option>}
              {f.authorityId && !choices.some((c) => c.authorities.some((a) => a.authority.id === f.authorityId)) && <option value={`authority:${f.authorityId}`}>{f.authorityId}</option>}
              {choices.map((c) => (
                <optgroup key={c.country} label={c.country}>
                  <option value={`country:${c.country}`}>{tr`${c.country} — all authorities`}</option>
                  {c.authorities.map((a) => <option key={a.authority.id} value={`authority:${a.authority.id}`}>{a.label}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="shl-row" style={{ flexWrap: 'wrap' }}>
            <span className="shl-mut" style={{ width: 'auto' }}>{tr('Office default for')}</span>
            {PANEL_CATEGORIES.filter((c) => c.kind === f.category).map((c) => {
              const on = f.defaultFor?.includes(c.key) ?? false;
              return <button type="button" key={c.key} className="shl-btn" aria-pressed={on} onClick={() => { store(withFormatDefault(list, f.id, c.key, !on)); onStatus?.(on ? tr`"${f.name}" is no longer the ${scopeLabel(f)} default for ${c.plural}.` : tr`"${f.name}" is the ${scopeLabel(f)} default for ${c.plural}.`); }}>{tr`Default: ${c.plural}`}</button>;
            })}
          </div>
          <div className="shl-row">
            <select aria-label={tr`Board for ${f.name}`} value={boardOf[f.id] ?? ''} onChange={(e) => setBoardOf({ ...boardOf, [f.id]: e.target.value })}>
              <option value="">{tr('Choose a board')}</option>
              {boardsOf(f).map((b) => <option key={b.id} value={b.id}>{b.id} — {b.name}</option>)}
            </select>
            <button type="button" className="shl-btn" disabled={!boardOf[f.id]} onClick={() => addFor(f)}>{tr('Add sheet')}</button>
          </div>
          <button type="button" className="shl-btn shl-go" disabled={!withoutOf(f).length} onClick={() => addAll(f)}>{tr`Add a sheet for every ${f.category === 'md' ? tr('panel') : tr('DB')} without one (${withoutOf(f).length})`}</button>
          <div className="shl-row" style={{ flexWrap: 'wrap' }}>
            <span className="shl-mut" style={{ width: 'auto' }}>{tr('Use for this project\'s')}</span>
            {PANEL_CATEGORIES.filter((c) => c.kind === f.category).map((c) => {
              const on = projectFormat(project, c.key)?.id === f.id;
              return <button type="button" key={c.key} className="shl-btn" aria-pressed={on} style={on ? { background: 'var(--acc)', color: 'var(--on-acc)', borderColor: 'var(--acc)' } : undefined}
                onClick={() => { if (on) general(c); else { onProject(withProjectFormat(project, c.key, f)); onStatus?.(tr`${c.plural} of this project use "${f.name}".`); } }}>{c.plural}</button>;
            })}
          </div>
          <div className="shl-row">
            <button type="button" className="shl-btn" disabled={busy} onClick={() => void exportFormat(f)}>{tr('Export…')}</button>
            <button type="button" className="shl-btn" onClick={() => setRenaming(f.id)}>{tr('Rename')}</button>
            <button type="button" className="shl-btn" onClick={() => void remove(f)}>{tr('Delete')}</button>
          </div>
        </div>
      ))}
      <p className="shl-note">{tr('Formats are kept with your office library. Recommended for only guides new-project choices; it never changes design rules. A format package contains one layout and no project or panel data.')}</p>
    </aside>
  );
}
