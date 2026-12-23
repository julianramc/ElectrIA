import { tr } from '../idioma';
import { useState } from 'react';
import { PROJECT_STATUSES, type Project, type ProjectStatus } from '../types';
import { detailsOf, parseTags, type ProjectDetails } from '../model/projectList';
import { Modal } from './ui';
import { fmtDate } from '../util/format';

/** Name, status, client, parties, plot, tags and notes of one project, edited from the Projects list. */
export default function ProjectDetailsDialog({ file, project, onSave, onCancel }: { file: string; project: Project; onSave: (details: ProjectDetails) => void; onCancel: () => void }) {
  const d0 = detailsOf(project);
  const [d, setD] = useState({ ...d0, tags: d0.tags.join(', ') });
  const up = (k: keyof typeof d, v: string) => setD((cur) => ({ ...cur, [k]: v }));
  const created = project.createdAt ? fmtDate(project.createdAt) : '—';
  return (
    <Modal onClose={onCancel} style={{ maxWidth: 560 }} onSubmit={(e) => { e.preventDefault(); if (d.name.trim()) onSave({ ...d, status: d.status as ProjectStatus, tags: parseTags(d.tags) }); }}>
      <h3>{tr('Project details')}</h3>
      <label>{tr('Project name')}<input autoFocus value={d.name} onChange={(e) => up('name', e.target.value)} /></label>
      <div className="grid2">
        <label>{tr('Status')}<select value={d.status} onChange={(e) => up('status', e.target.value)}>{PROJECT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
        <label>{tr('Owner / client')}<input value={d.owner} onChange={(e) => up('owner', e.target.value)} /></label>
        <label>{tr('Consultant')}<input value={d.consultant} onChange={(e) => up('consultant', e.target.value)} /></label>
        <label>{tr('Contractor')}<input value={d.contractor} onChange={(e) => up('contractor', e.target.value)} /></label>
        <label>{tr('Plot no.')}<input value={d.plotNo} onChange={(e) => up('plotNo', e.target.value)} /></label>
        <label>{tr('Area')}<input value={d.area} onChange={(e) => up('area', e.target.value)} placeholder={tr('e.g. VILLA, UAE')} /></label>
      </div>
      <label>{tr('Tags ')}<span className="m">{tr('(comma separated, for finding projects)')}</span><input value={d.tags} onChange={(e) => up('tags', e.target.value)} placeholder={tr('villa, 2026')} /></label>
      <label>{tr('Notes')}<textarea rows={3} value={d.notes} onChange={(e) => up('notes', e.target.value)} /></label>
      <p className="m">{tr`File: ${file} · created ${created}${project.origin?.copiedFromName ? tr` · copied from ${project.origin.copiedFromName}` : ''}. The file name stays the same when a project is renamed.`}</p>
      <div className="modal-actions"><span className="sp" /><button type="button" className="chip" onClick={onCancel}>{tr('Cancel')}</button><button type="submit" className="chip primary" disabled={!d.name.trim()}>{tr('Save details')}</button></div>
    </Modal>
  );
}
