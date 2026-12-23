import { tr } from '../../idioma';
import { ask, askText } from '../ConfirmDialog';
import { copyProject } from '../../model/projectMigrate';
import { BACKUP_EXT, buildBackup, checkpointsFor, readBackupFile } from '../../model/projectBackup';
import { safeFileName, saveBinary } from '../../util/files';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '../../types';
import { autoCheckpoint, CHECKPOINTS_CHANGED, idbStore, MAX_AUTO_CHECKPOINTS, newCheckpoint, restoredFrom, saveCheckpoint, type Checkpoint, type CheckpointStore } from '../../model/checkpoints';
import { fmtDateTime } from '../../util/format';

const when = (iso: string) => fmtDateTime(iso);

/** Named safety copies of the working design. Not revisions: nothing issued is changed by creating or restoring one. */
export default function CheckpointsPanel({ project, onRestore, onOpenCopy, onStatus, store: given }: {
  project: Project;
  onRestore: (p: Project) => void;
  /** Opens a project as a new, unsaved project (a backup opened as a copy). */
  onOpenCopy?: (p: Project, message: string) => void;
  onStatus: (m: string) => void;
  store?: CheckpointStore;
}) {
  const store = useMemo(() => given ?? idbStore(), [given]);
  const [list, setList] = useState<Checkpoint[]>([]);
  const projectId = project.id;
  const refresh = useCallback(async () => { if (store && projectId) setList((await store.list(projectId)).sort((a, b) => b.at.localeCompare(a.at))); }, [store, projectId]);
  // The parent's status callback may change every render; the list is read again only for another project or store.
  const status = useRef(onStatus);
  status.current = onStatus;
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => { refresh().catch((e) => status.current(tr`Could not read checkpoints: ${e instanceof Error ? e.message : String(e)}`)); }, [refresh]);
  useEffect(() => {
    const changed = (e: Event) => { if ((e as CustomEvent<string>).detail === projectId) void refresh(); };
    window.addEventListener(CHECKPOINTS_CHANGED, changed);
    return () => window.removeEventListener(CHECKPOINTS_CHANGED, changed);
  }, [refresh, projectId]);
  if (!store) return <p className="m">{tr('Checkpoints need browser storage, which is not available here.')}</p>;
  const fail = (what: string) => (e: unknown) => onStatus(`${what} failed: ${e instanceof Error ? e.message : String(e)}`);

  async function create() {
    const label = await askText(tr('Save a checkpoint'), { label: tr('Name'), placeholder: tr('e.g. Before client comments'), confirmLabel: tr('Save checkpoint') });
    if (label === null) return;
    try { setList(await saveCheckpoint(store!, newCheckpoint(project, label))); onStatus(tr('Checkpoint saved — checkpoints you name are kept until you delete them.')); } catch (e) { fail(tr('Checkpoint'))(e); }
  }
  async function restore(c: Checkpoint) {
    if (!(await ask(tr`Restore “${c.label}” (${when(c.at)})? The design goes back to that point as an edit you can undo. Issued revisions are not changed. A checkpoint of the current state is saved first.`))) return;
    try {
      setList(await saveCheckpoint(store!, newCheckpoint(project, tr`Before restoring “${c.label}”`, { auto: true })));
      onRestore(restoredFrom(project, c)); onStatus(tr`Restored “${c.label}”. Undo (Ctrl+Z) goes back; save the project to keep it.`);
    } catch (e) { fail(tr('Restore'))(e); }
  }
  async function exportBackup() {
    try {
      const all = store && projectId ? await store.list(projectId) : [];
      const bytes = await buildBackup(project, all, __APP_VERSION__);
      const where = await saveBinary(`${safeFileName(project.name)}.${BACKUP_EXT}`, bytes, tr('ElectrIA backup'), BACKUP_EXT, 'application/zip', { output: 'projectBackup' });
      if (where !== null) onStatus(tr`Backup exported with ${all.length} checkpoint${all.length === 1 ? '' : 's'} — the project as it is now (save it first if you want the file to match)`);
    } catch (e) { fail(tr('Export backup'))(e); }
  }
  async function importBackup(file: File | undefined) {
    if (!file) return;
    try {
      const b = await readBackupFile(file);
      const made = fmtDateTime(b.manifest.exportedAt);
      if (!(await ask({ title: tr`Import the backup of “${b.project.name}”?`, message: tr`Made ${made} with ElectrIA ${b.manifest.appVersion}, with ${b.checkpoints.length} checkpoint${b.checkpoints.length === 1 ? '' : 's'}. Every file in it passed its check.`, confirmLabel: tr('Import') }))) return;
      const same = !!project.id && b.project.id === project.id;
      // Two ways on: replace the open project, or (the other button, as Cancel was before) open the backup as a new project.
      const replace = same && await ask({ title: tr('This backup is of the open project. Replace the open project with it?'), message: tr('Replace: the open design is kept as a checkpoint first, and the backup’s checkpoints are added.\nOpen as a new project: the open project is not changed.'), confirmLabel: tr('Replace the open project'), cancelLabel: tr('Open as a new project') });
      if (replace) {
        await autoCheckpoint(project, tr('Before importing a backup'), store, onStatus);
        const known = new Set((await store!.list(project.id!)).map((c) => c.id));
        for (const c of b.checkpoints) if (!known.has(c.id)) await store!.put(c);
        onRestore({ ...b.project, id: project.id, createdAt: project.createdAt ?? b.project.createdAt });
        await refresh();
        onStatus(tr`Backup of ${b.project.name} imported into the open project — save it to keep it`);
      } else {
        if (!onOpenCopy) { onStatus(tr('Open the backup from the project it belongs to.')); return; }
        const copy = copyProject(b.project, 'save-as', b.project.name);
        for (const c of checkpointsFor(b.checkpoints, copy.id!)) await store?.put(c);
        onOpenCopy(copy, tr`Opened the backup of ${b.project.name} as a new project, with its ${b.checkpoints.length} checkpoint${b.checkpoints.length === 1 ? '' : 's'} — Save keeps it in the projects folder`);
      }
    } catch (e) { fail(tr('Import backup'))(e); }
  }

  async function del(c: Checkpoint) {
    if (!(await ask(tr`Delete checkpoint “${c.label}”?`))) return;
    try { await store!.remove(c.id); await refresh(); } catch (e) { fail(tr('Delete'))(e); }
  }

  return (
    <div className="card tool-panel" style={{ marginTop: 14 }}>
      <h4>{tr('Checkpoints')}</h4>
      <p className="m">
        {tr`Private safety copies of the working design on this computer, not issued revisions. The app also takes one by itself before a big change — issuing, restoring a revision, a CAD pull, overwriting after a save conflict, importing a backup — and keeps the latest ${MAX_AUTO_CHECKPOINTS} of those; checkpoints you name are kept until you delete them. To move a project with its checkpoints to another computer, or keep a copy elsewhere, export a backup.`}
      </p>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="primary" disabled={!project.id} onClick={create}>{tr('Create checkpoint…')}</button>
        <button disabled={!project.id} onClick={exportBackup} title={tr('One .lvds-backup file: the project, its checkpoints and a check of every file')}>{tr('Export backup…')}</button>
        <button onClick={() => picker.current?.click()} title={tr('Open a .lvds-backup file: it is checked before anything is opened')}>{tr('Import backup…')}</button>
        <input ref={picker} type="file" accept={`.${BACKUP_EXT},.zip`} style={{ display: 'none' }} onChange={(e) => { void importBackup(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {!list.length ? <p className="m">{tr('None yet.')}</p> : (
        <table className="tbl"><tbody>{list.map((c) => (
          <tr key={c.id}><td>{when(c.at)}</td><td>{c.label}{c.auto ? <span className="m">{tr(' · automatic')}</span> : ''}</td>
            <td style={{ whiteSpace: 'nowrap' }}><button onClick={() => restore(c)}>{tr('Restore…')}</button> <button onClick={() => del(c)}>{tr('Delete')}</button></td></tr>
        ))}</tbody></table>
      )}
    </div>
  );
}
