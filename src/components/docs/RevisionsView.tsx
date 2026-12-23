import { tr } from '../../idioma';
import { ask } from '../ConfirmDialog';
import { useMemo, useState } from 'react';
import type { Project } from '../../types';
import { boardDemandKw } from '../../calc/electrical';
import { isScheduleCircuit } from '../../calc/loadSchedule';
import { autoCheckpoint } from '../../model/checkpoints';
import { countByClass, currentRevision, diffProjects, issueRevision, nextRevisionId, restoreRevision, snapshotOf, type Change, type Snapshot } from '../../model/revisions';
import { CLASS_LABEL, type ChangeClass } from '../../model/changeClass';
import { baselineOf, clearBaseline, setBaseline } from '../../model/designBaseline';
import { saveCsv } from '../../util/files';
import { Page } from '../ui';
import { fmtDate, txt } from '../../util/format';

const CURRENT = 'current';
const KIND: Record<Change['kind'], string> = { added: tr('Added'), removed: tr('Removed'), changed: tr('Changed') };
/** Where a change without a panel is listed. */
const GROUP: Record<Change['what'], string> = { project: tr('Project settings'), board: tr('Project'), feeder: tr('Project'), circuit: tr('Project'), ups: tr('UPS and batteries'), earthing: tr('Earthing'), sheet: tr('Drawing sheets'), drawing: tr('Drawings and documents'), commercial: tr('Commercial (BOQ, rates)'), details: tr('Project details') };
const SHOWN: ChangeClass[] = ['engineering', 'drawing', 'commercial', 'admin'];

const demandOf = (s: Snapshot) => s.boards.filter((b) => !b.upstreamId).reduce((sum, b) => sum + boardDemandKw(s as Project, b.id), 0);

/** Issue revisions (A, B, C…), see what changed since any of them, and go
 * back to one. Revisions are saved inside the project file. */
export default function RevisionsView({ project, me = '', onChange, onStatus }: { project: Project; /** The user's initials (profile), the default "by". */ me?: string; onChange: (p: Project) => void; onStatus: (m: string) => void }) {
  const revisions = project.revisions ?? [];
  const latest = currentRevision(project);
  const [description, setDescription] = useState('');
  const [by, setBy] = useState(me);
  const baseline = baselineOf(project);
  const [from, setFrom] = useState<string>(baseline?.revision.id ?? latest?.id ?? '');
  const [to, setTo] = useState<string>(CURRENT);
  const [hide, setHide] = useState<ChangeClass[]>([]);
  const fromId = revisions.some((r) => r.id === from) ? from : baseline?.revision.id ?? latest?.id ?? '';

  const diff = useMemo(() => {
    const snap = (id: string): Snapshot | undefined => (id === CURRENT ? snapshotOf(project) : (project.revisions ?? []).find((r) => r.id === id)?.snapshot);
    const a = snap(fromId);
    const b = snap(to);
    return a && b ? diffProjects(a, b) : undefined;
  }, [project, fromId, to]);
  const sinceDiff = useMemo(() => (latest ? diffProjects(latest.snapshot, project) : undefined), [project, latest]);
  const sinceCounts = sinceDiff ? countByClass(sinceDiff) : undefined;
  const sinceLatest = sinceDiff?.changes.length ?? 0;
  const counts = diff ? countByClass(diff) : undefined;
  const shown = useMemo(() => (diff?.changes ?? []).filter((c) => !hide.includes(c.class)), [diff, hide]);

  const groups = useMemo(() => {
    const out = new Map<string, Change[]>();
    for (const c of shown) {
      const k = c.boardId ?? GROUP[c.what];
      out.set(k, [...(out.get(k) ?? []), c]);
    }
    return [...out.entries()];
  }, [shown]);
  const count = (k: Change['kind']) => shown.filter((c) => c.kind === k).length;
  const label = (id: string) => (id === CURRENT ? tr('current design') : tr`Rev ${id}`);

  function issue() {
    if (!description.trim()) {
      onStatus(tr('Enter a description for the revision (e.g. "Issued for authority approval")'));
      return;
    }
    const next = issueRevision(project, { description, by });
    void autoCheckpoint(project, tr`Before issuing Rev ${currentRevision(next)!.id}`, undefined, onStatus);
    onChange(next);
    setDescription('');
    setFrom(currentRevision(next)!.id);
    setTo(CURRENT);
    onStatus(tr`Issued Rev ${currentRevision(next)!.id} — save the project to keep it`);
  }

  async function exportChanges() {
    if (!diff) return;
    const rows = shown.flatMap((c) =>
      c.fields.length ? c.fields.map((f) => [c.boardId ?? '', CLASS_LABEL[c.class], KIND[c.kind], c.label, f.field, f.from, f.to]) : [[c.boardId ?? '', CLASS_LABEL[c.class], KIND[c.kind], c.label, '', '', '']]
    );
    const m = await saveCsv(tr`${project.name} changes ${label(fromId)} to ${label(to)}`, [tr('Board'), tr('Kind of change'), tr('Change'), tr('Item'), tr('Field'), tr('From'), 'To'], rows, { output: 'changesList', project });
    if (m) onStatus(m);
  }

  return (
    <Page
      title={tr('Revisions')}
      intro={tr('Issue a revision each time the design is submitted (Rev A, B, C…). The app keeps a copy of the design as it was, so you can see exactly what changed since — for authority resubmissions and transmittals — or go back to it. Revisions are saved inside the project file.')}
    >
      <div className="rev-issue">
        <b>{tr`Issue Rev ${nextRevisionId(project)}`}</b>
        <input value={description} placeholder={tr('Description, e.g. Issued for authority approval')} onChange={(e) => setDescription(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && issue()} />
        <input value={by} placeholder={tr('By (initials)')} className="rev-by" onChange={(e) => setBy(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && issue()} />
        <button className="chip primary" onClick={issue}>{tr('Issue revision')}</button>
        <span className="m">
          {latest ? (sinceLatest
            ? tr`${sinceLatest} change${sinceLatest === 1 ? '' : 's'} since Rev ${latest.id}${sinceCounts && !sinceCounts.engineering && !sinceCounts.drawing ? tr(' — the design itself is unchanged (only pricing or project details)') : ''}`
            : tr`No changes since Rev ${latest.id}`) : tr('No revision issued yet')}
        </span>
      </div>

      {baseline && (
        <p className="rev-baseline">
          <b>{tr`Design baseline: Rev ${baseline.revision.id}`}</b> <span className="m">{tr`${baseline.chosen ? tr`chosen${project.baseline?.selectedBy ? tr` by ${project.baseline.selectedBy}` : ''}` : tr('the latest issued revision (none chosen)')}. The working draft is measured against it; changing the baseline never changes the draft.`}</span>
          {baseline.chosen && <button className="linkish" onClick={() => { onChange(clearBaseline(project)); onStatus(tr('Baseline cleared — the latest revision is used')); }}>{tr('Use the latest instead')}</button>}
        </p>
      )}

      {revisions.length > 0 && (
        <table className="schedule rev-table">
          <thead>
            <tr><th>{tr('Rev')}</th><th>{tr('Date')}</th><th>{tr('Description')}</th><th>{tr('By')}</th><th>{tr('Circuits')}</th><th>{tr('Max. demand (kW)')}</th><th /></tr>
          </thead>
          <tbody>
            {[...revisions].reverse().map((r) => (
              <tr key={r.id}>
                <td><b>{r.id}</b>{baseline?.revision.id === r.id && <span className="chip-lite" title={tr('The working draft is measured against this revision')}>{tr(' Baseline')}</span>}</td>
                <td>{fmtDate(r.date)}</td>
                <td>{r.description}</td>
                <td>{r.by ?? ''}</td>
                <td>{r.snapshot.feeders.filter(isScheduleCircuit).length}</td>
                <td>{txt.power(demandOf(r.snapshot))}</td>
                <td className="rev-actions">
                  <button className="chip" onClick={() => { setFrom(r.id); setTo(CURRENT); }}>{tr('Compare with current')}</button>
                  <button className="chip" disabled={baseline?.revision.id === r.id && baseline.chosen} title={tr('Measure the working draft against this revision. Only the baseline changes — your draft and BOQ stay as they are.')}
                    onClick={() => { onChange(setBaseline(project, r.id, me)); setFrom(r.id); setTo(CURRENT); onStatus(tr`Rev ${r.id} is now the baseline — your working draft is unchanged. Save the project to keep it.`); }}>{tr('Use as baseline')}</button>
                  <button className="chip" onClick={async () => {
                    if (!(await ask(tr`Replace the current design with Rev ${r.id}? Changes since the latest revision are lost unless you issue a revision first.`))) return;
                    void autoCheckpoint(project, tr`Before restoring Rev ${r.id}`, undefined, onStatus);
                    onChange(restoreRevision(project, r.id));
                    onStatus(tr`Restored Rev ${r.id} — save the project to keep it`);
                  }}>{tr('Restore')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {revisions.length > 0 && diff && (
        <section className="rev-diff">
          <div className="rev-diff-head">
            <span>{tr('Compare')}</span>
            <select className="chip" value={fromId} onChange={(e) => setFrom(e.target.value)} aria-label={tr('From')}>
              {revisions.map((r) => <option key={r.id} value={r.id}>{tr`Rev ${r.id}`}</option>)}
            </select>
            <span>→</span>
            <select className="chip" value={to} onChange={(e) => setTo(e.target.value)} aria-label={tr('To')}>
              <option value={CURRENT}>{tr('Current design')}</option>
              {revisions.map((r) => <option key={r.id} value={r.id}>{tr`Rev ${r.id}`}</option>)}
            </select>
            <span className="m">
              <b className="ok">{tr`${count('added')} added`}</b> · <b className="bad">{tr`${count('removed')} removed`}</b> · <b className="warn">{tr`${count('changed')} changed`}</b>
            </span>
            <button className="chip" disabled={!shown.length} onClick={exportChanges}>{tr('Export changes (CSV)')}</button>
          </div>
          {counts && (
            <div className="rev-classes">
              {SHOWN.filter((c) => counts[c] > 0).map((c) => (
                <label key={c} className="row"><input type="checkbox" checked={!hide.includes(c)} onChange={() => setHide((h) => (h.includes(c) ? h.filter((x) => x !== c) : [...h, c]))} /> {CLASS_LABEL[c]} ({counts[c]})</label>
              ))}
              {counts.commercial > 0 && counts.engineering + counts.drawing === 0 && <span className="m">{tr('Only pricing changed — the electrical design is the same.')}</span>}
            </div>
          )}

          {shown.length === 0 ? (
            <p className="m">{tr`No differences between ${label(fromId)} and ${label(to)}.`}</p>
          ) : (
            <>
              <table className="schedule rev-kw">
                <thead><tr><th>{tr('Board')}</th><th>{tr`Demand ${label(fromId)} (kW)`}</th><th>{tr`Demand ${label(to)} (kW)`}</th><th>{tr('Change')}</th></tr></thead>
                <tbody>
                  {diff.boardKw.filter((b) => Math.abs(b.to - b.from) > 1e-6).map((b) => (
                    <tr key={b.boardId}>
                      <td>{b.boardId}</td><td>{txt.power(b.from)}</td><td>{txt.power(b.to)}</td>
                      <td className={b.to > b.from ? 'warn' : 'ok'}>{b.to > b.from ? '+' : ''}{txt.power(b.to - b.from)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {groups.map(([board, cs]) => (
                <div key={board} className="rev-group">
                  <h4>{board}</h4>
                  <ul>
                    {cs.map((c) => (
                      <li key={`${c.kind}-${c.id}`}>
                        <span className={`rev-kind ${c.kind}`}>{KIND[c.kind]}</span>{c.class !== 'engineering' && <span className="chip-lite" title={tr('Kind of change')}>{CLASS_LABEL[c.class]}</span>} <b>{c.label}</b>
                        {c.fields.length > 0 && (
                          <span className="rev-fields">
                            {c.fields.map((f) => <span key={f.field}>{f.field}: <s>{f.from}</s> → {f.to}</span>)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </section>
      )}
    </Page>
  );
}
