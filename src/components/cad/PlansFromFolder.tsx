import { tr } from '../../idioma';
import { useState } from 'react';
import { Modal } from '../ui';
import { floorLabel, type Floor } from '../../model/levels';
import { planFloors } from '../../model/cadPlans';
import { kindFor, matchPlanFolder } from '../../model/planFolder';
import type { Project } from '../../types';

/** Design CAD → Plans from a folder…: the drawings of a folder matched to the levels by their names. Each row has its
 * level (changeable) and what applying does; a tick says whether it is applied. Applying is one undo step. */
export default function PlansFromFolder({ project, folder, files, onApply, onClose }: {
  project: Project;
  folder: string;
  files: { file: string; path: string }[];
  onApply: (rows: { file: string; path: string; floor: Floor }[]) => void;
  onClose: () => void;
}) {
  const floors = planFloors(project);
  const [rows, setRows] = useState(() => matchPlanFolder(project, files).map((r) => ({ file: r.file, path: r.path, key: r.floor?.key ?? '', on: r.kind === 'new' || r.kind === 'replaces' })));
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const floorOf = (key: string) => floors.find((f) => f.key === key);
  const what = (file: string, key: string) => {
    const k = kindFor(project, file, floorOf(key));
    return k.kind === 'new' ? tr('New plan') : k.kind === 'same' ? tr('Already its plan') : k.kind === 'replaces' ? tr`Replaces ${k.replaces} — drawn work moves` : tr('Not used');
  };
  const chosen = rows.filter((r) => r.on && floorOf(r.key) && ['new', 'replaces'].includes(kindFor(project, r.file, floorOf(r.key)).kind));
  const where = folder.split(/[\\/]/).filter(Boolean).pop() ?? folder;
  return (
    <Modal onClose={onClose} className="modal" style={{ maxWidth: 820 }} label={tr('Plans from a folder')}>
      <h3>{tr('Plans from a folder ')}<span className="m">{tr`${where} · ${files.length} drawing${files.length === 1 ? '' : 's'}`}</span></h3>
      {files.length === 0 ? <p className="m">{tr('No DWG or DXF files in this folder.')}</p> : (
        <table className="sched" aria-label={tr('Drawings of the folder')}>
          <thead><tr><th>{tr('Use')}</th><th>{tr('File')}</th><th>{tr('Level')}</th><th>{tr('What happens')}</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.path}>
                <td><input type="checkbox" aria-label={tr`Use ${r.file}`} checked={r.on} disabled={!floorOf(r.key) || kindFor(project, r.file, floorOf(r.key)).kind === 'same'} onChange={(e) => set(i, { on: e.target.checked })} /></td>
                <td>{r.file}</td>
                <td>
                  <select aria-label={tr`Level of ${r.file}`} value={r.key} onChange={(e) => { const k = kindFor(project, r.file, floorOf(e.target.value)).kind; set(i, { key: e.target.value, on: k === 'new' || k === 'replaces' }); }}>
                    <option value="">—</option>
                    {floors.map((f) => <option key={f.key} value={f.key}>{floorLabel(project.building, f)}</option>)}
                  </select>
                </td>
                <td>{what(r.file, r.key)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="cad-actions">
        <button className="chip primary" disabled={!chosen.length} onClick={() => onApply(chosen.map((r) => ({ file: r.file, path: r.path, floor: floorOf(r.key)! })))}>{tr`Apply${chosen.length ? ` (${chosen.length})` : ''}`}</button>
        <button className="chip" onClick={onClose}>{tr('Cancel')}</button>
      </div>
    </Modal>
  );
}
