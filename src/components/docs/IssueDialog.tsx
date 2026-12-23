import { tr } from '../../idioma';
import { useState } from 'react';
import { nextRev, SHEET_STATUSES, sheetRev, type DrawingSheet, type IssueInput } from '../../model/drawingSet';
import { Modal } from '../ui';

/** Issue sheets: date, purpose, what changed and the revision each sheet goes out at.
 * Its own file so the SLD workspace can open it without loading the Drawings view. */
export function IssueDialog({ sheets, projectRev, onClose, onIssue }: { sheets: DrawingSheet[]; projectRev?: string; onClose: () => void; onIssue: (o: IssueInput, pdf: boolean) => void }) {
  const [o, setO] = useState<IssueInput>({ date: new Date().toISOString().slice(0, 10), purpose: tr('FOR APPROVAL'), description: '', to: '', bump: sheets.some((s) => s.history?.length || s.rev) });
  const [pdf, setPdf] = useState(true);
  const after = (s: DrawingSheet) => { const cur = sheetRev(s, projectRev); return o.bump && (s.history?.length || s.rev) ? nextRev(cur) : (cur || 'A'); };
  return (
    <Modal onClose={onClose} onSubmit={(e) => { e.preventDefault(); onIssue(o, pdf); }}>
      <h3>{tr`Issue ${sheets.length} sheet${sheets.length === 1 ? '' : 's'}`}</h3>
      <div className="grid2">
        <label>{tr('Date')}<input type="date" required value={o.date} onChange={(e) => setO({ ...o, date: e.target.value })} /></label>
        <label>{tr('Purpose of issue')}<select value={o.purpose} onChange={(e) => setO({ ...o, purpose: e.target.value })}>{SHEET_STATUSES.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label style={{ gridColumn: '1 / -1' }}>{tr('What changed (revision table and transmittal)')}<input value={o.description} placeholder={tr('e.g. Updated MDB feeder sizes per authority comments')} onChange={(e) => setO({ ...o, description: e.target.value })} /></label>
        <label>{tr('To')}<input value={o.to ?? ''} placeholder={tr('e.g. authority, client, contractor')} onChange={(e) => setO({ ...o, to: e.target.value })} /></label>
        <label className="row"><input type="checkbox" checked={o.bump} onChange={(e) => setO({ ...o, bump: e.target.checked })} />{tr(' Move to the next revision')}</label>
      </div>
      <div className="tw dr-issue-list">
        <table className="ds-table"><thead><tr><th>{tr('Drawing no.')}</th><th>{tr('Title')}</th><th>{tr('Rev now')}</th><th>{tr('Issued as')}</th></tr></thead>
          <tbody>{sheets.map((s) => <tr key={s.id}><td>{s.number}</td><td>{s.title}</td><td>{sheetRev(s, projectRev) || '—'}</td><td><b>{after(s)}</b></td></tr>)}</tbody>
        </table>
      </div>
      <label className="row"><input type="checkbox" checked={pdf} onChange={(e) => setPdf(e.target.checked)} />{tr(' Save the transmittal and the issued sheets as PDF now')}</label>
      <div className="modal-actions"><span className="sp" /><button type="button" className="chip" onClick={onClose}>{tr('Cancel')}</button><button type="submit" className="chip primary" disabled={!sheets.length}>{tr('Issue')}</button></div>
    </Modal>
  );
}
