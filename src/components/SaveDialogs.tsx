import { tr } from '../idioma';
import { diffSections, type SectionChange } from '../model/saveSafety';
import type { Project } from '../types';
import { Modal } from './ui';

function ChangeList({ changes }: { changes: SectionChange[] }) {
  if (!changes.length) return <p className="m">{tr('No differences in the design — only when or by whom it was saved.')}</p>;
  return (
    <table className="projects-table" style={{ marginTop: 8 }}>
      <thead><tr><th>{tr('Part of the project')}</th><th>{tr('Difference')}</th></tr></thead>
      <tbody>{changes.map((c) => <tr key={c.key}><td>{c.label}</td><td>{c.detail}</td></tr>)}</tbody>
    </table>
  );
}

/** The project's file was changed by someone else (another computer, a sync tool, another program) since
 * this one was opened or last saved: nothing was overwritten. */
export function ConflictDialog({ name, mine, disk, onOverwrite, onSaveCopy, onLoadDisk, onCancel }: {
  name: string; mine: Project; disk: Project | null;
  onOverwrite: () => void; onSaveCopy: () => void; onLoadDisk: () => void; onCancel: () => void;
}) {
  return (
    <Modal onClose={onCancel} style={{ maxWidth: 560 }}>
      <h3>{tr`“${name}” changed on disk`}</h3>
      <p>{tr('The file was changed by another computer, a sync tool or another program since you opened it, so it was ')}<b>{tr('not')}</b>{tr(' overwritten. Nothing is lost yet — choose what to keep.')}</p>
      {disk ? <ChangeList changes={diffSections(mine, disk)} /> : <p className="m">{tr('The file on disk could not be read to compare.')}</p>}
      <p className="m" style={{ marginTop: 8 }}>{tr('“Yours” is what you have open now; “the other” is the file on disk.')}</p>
      <div className="modal-actions" style={{ flexWrap: 'wrap', gap: 6 }}>
        <button className="chip" onClick={onCancel}>{tr('Cancel')}</button>
        <span className="sp" />
        <button className="chip" disabled={!disk} onClick={onLoadDisk} title={tr('Open the version on disk. Your unsaved version is kept as recoverable work.')}>{tr('Use the version on disk')}</button>
        <button className="chip" onClick={onSaveCopy} title={tr('Keep both: your version as a new project, the file on disk untouched')}>{tr('Save mine as a copy…')}</button>
        <button className="chip primary" onClick={onOverwrite} title={tr('Replace the file on disk with yours. The other version is kept beside it as a .bak file.')}>{tr('Overwrite with mine')}</button>
      </div>
    </Modal>
  );
}

/** Compare two project files (for example a sync tool's conflicted copy and the original). */
export function CompareDialog({ aName, bName, a, b, onClose }: { aName: string; bName: string; a: Project; b: Project; onClose: () => void }) {
  return (
    <Modal onClose={onClose} style={{ maxWidth: 560 }}>
      <h3>{tr('Compare two files')}</h3>
      <p className="m"><b>{aName}</b>{tr(' (shown as “yours”) with ')}<b>{bName}</b>{tr(' (“the other”).')}</p>
      <ChangeList changes={diffSections(a, b)} />
      <div className="modal-actions"><span className="sp" /><button className="chip primary" onClick={onClose}>{tr('Close')}</button></div>
    </Modal>
  );
}

/** Shown above the project when its file changed on disk while it is open. */
export function ExternalChangeBar({ kind, dirty, onReload, onReview, onDismiss }: {
  kind: 'changed' | 'missing'; dirty: boolean; onReload: () => void; onReview: () => void; onDismiss: () => void;
}) {
  return (
    <div className="recover-bar" role="alert">
      {kind === 'missing'
        ? <span>{tr('This project\'s file is no longer in the projects folder. Saving will create it again.')}</span>
        : <span>{tr`This project's file changed on disk (another computer, a sync or another program).${dirty ? tr(' You also have unsaved changes here.') : ''}`}</span>}
      {kind === 'changed' && (dirty
        ? <button className="chip primary" onClick={onReview}>{tr('Review differences')}</button>
        : <button className="chip primary" onClick={onReload}>{tr('Reload from disk')}</button>)}
      <button className="chip" onClick={onDismiss} title={kind === 'changed' ? tr('Keep working; saving will ask what to do') : undefined}>{tr('Keep working')}</button>
    </div>
  );
}
