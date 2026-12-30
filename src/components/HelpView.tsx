import { tr } from '../idioma';
import { useState } from 'react';
import type { Project } from '../types';
import type { CalcRun, StudyKey } from '../calc/runs';
import type { MainView } from '../views';
import { PHASE_LABEL, quickPathsOf, startChecklist, workflowOf, type ChecklistItem } from '../help/guide';
import { Page } from './ui';
import { SHORTCUTS } from './CommandPalette';
import { errorLogText, readErrorLog } from '../util/errorLog';

type Go = (v: MainView | 'settings') => void;

/** Start-here checklist, ticked from the project (also on the dashboard). */
export function Checklist({ items, onGo, compact }: { items: ChecklistItem[]; onGo: Go; compact?: boolean }) {
  const done = items.filter((x) => x.done).length;
  return (
    <div className="help-check">
      <div className="help-progress"><span style={{ width: `${(done / items.length) * 100}%` }} /></div>
      <p className="m">{tr`${done} of ${items.length} done${compact && done === items.length ? tr(' — ready to submit') : ''}`}</p>
      <ul>
        {items.map((x) => (
          <li key={x.id} className={x.done ? 'done' : ''}>
            <span className="help-tick">{x.done ? '✓' : '○'}</span>
            <button className="linkish" onClick={() => onGo(x.go)}>{x.label}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Errors recorded on this computer, to pass on when reporting a problem. Nothing shows until there is one. */
function ErrorLogNote() {
  const [copied, setCopied] = useState(false);
  const count = readErrorLog().length;
  if (!count) return null;
  return (
    <p className="m u-mb-3">
      {tr`${count} error${count === 1 ? '' : 's'} recorded on this computer. `}
      <button className="chip sm" onClick={() => void navigator.clipboard?.writeText(errorLogText()).then(() => setCopied(true), () => setCopied(false))}>{copied ? tr('Copied') : tr('Copy error log')}</button>
    </p>
  );
}

/** Help: the workflow from start to finish, quick paths for one job, and the checklist. */
export default function HelpView({ project, run, stale, saved, onGo, onWhatsNew }: { project: Project; run?: CalcRun; stale: StudyKey[]; saved: boolean; onGo: Go; onWhatsNew?: () => void }) {
  const phases = ['Setup', 'Design', 'Check', 'Deliver'] as const; // son claves, no textos: traducidas no coinciden con s.phase y el recorrido sale vacío
  return (
    <Page title={tr('Help — how to use ElectrIA')} actions={onWhatsNew && <button className="chip" onClick={onWhatsNew}>{tr('What\'s new')}</button>} intro={tr('The whole job from start to finish, or just the one calculation you need. Click any step or task to open it.')}>
      <div className="help-grid">
        <section className="card">
          <h4>{tr('Project workflow — start to finish')}</h4>
          <div className="help-flow">
            {phases.map((ph) => (
              <div key={ph} className={`help-phase p-${ph.toLowerCase()}`}>
                <span className="help-phase-name">{PHASE_LABEL[ph]}</span>
                {workflowOf(project).filter((s) => s.phase === ph).map((s) => (
                  <button key={s.n} className="help-step" onClick={() => onGo(s.go)}>
                    <span className="help-n">{s.n}</span>
                    <span><b>{s.title}</b><span className="m"> · {s.where}</span><br /><span className="help-what">{s.what}</span></span>
                  </button>
                ))}
              </div>
            ))}
            <p className="m">{tr('Each stage adds detail to the one before; issuing a stage records a revision. Step 6 loops back to 5 until the Overview’s to-do list is empty.')}</p>
          </div>
        </section>
        <section className="card">
          <h4>{tr('Start here — this project')}</h4>
          <Checklist items={startChecklist(project, run, stale, saved)} onGo={onGo} />
          <h4 style={{ marginTop: 16 }}>{tr('Tips')}</h4>
          <ul className="help-tips">
            <li><b>{tr('Ctrl+S / ⌘S')}</b>{tr(' saves; a recovery copy is kept automatically.')}</li>
            <li><b>F5</b>{tr(' runs the calculations; pages show when results are out of date.')}</li>
            <li>{tr('Click a board in the ')}<b>{tr('panel tree')}</b>{tr(' — each page opens or filters to it; double-click opens it on the SLD.')}</li>
            <li>{tr('Issue a ')}<b>{tr('revision')}</b>{tr(' before sending anything, so every sheet carries Rev A, B…')}</li>
            <li>{tr('Set your name, company, logo and defaults once in ')}<b>{tr('Profile')}</b>.</li>
          </ul>
          <ErrorLogNote />
        </section>
      </div>
      <section className="card" style={{ marginTop: 12 }}>
        <h4>{tr('Quick paths — just one job')}</h4>
        <table className="help-quick">
          <thead><tr><th>{tr('I only want…')}</th><th>{tr('Go to')}</th><th>{tr('Steps')}</th><th /></tr></thead>
          <tbody>
            {quickPathsOf(project).map((q) => (
              <tr key={q.task}>
                <td>{q.task}</td><td className="m">{q.where}</td><td>{q.steps}</td>
                <td><button className="chip" onClick={() => onGo(q.go)}>{tr('Open')}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card u-mb-3" style={{ marginTop: 12 }}>
        <h4>{tr('Keyboard shortcuts ')}<span className="m">{tr('— also with ? anywhere')}</span></h4>
        <div className="kbd-cols">
          {SHORTCUTS.map(([group, rows]) => (
            <section key={group}>
              <h4>{group}</h4>
              <dl>{rows.map(([k, what]) => <div key={k + what}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}</dl>
            </section>
          ))}
        </div>
      </section>
    </Page>
  );
}
