import { tr } from '../idioma';
import { useState } from 'react';
import { FolderOpen, Zap, Copy, Trash2, Plus, Search, ArrowRight, Sparkles, Archive, ArchiveRestore, Wrench, MessageCircleQuestion, Pencil, ChevronUp, ChevronDown, Undo2, ChevronRight, HardHat, DatabaseBackup } from 'lucide-react';
import { PROJECT_STATUSES, type ProjectStatus } from '../types';
import { whenText, type ProjectMeta, type TrashedProject } from '../model/projectStore';
import { facets, filterProjects, NO_FILTERS, sortProjects, type ArchiveFilter, type ListFilters, type SortBy, type SortKey } from '../model/projectList';
import { Page } from './ui';
import QuickStudyDialog from './QuickStudyDialog';
import type { QuickStudySpec } from '../model/quickStudy';
import { fmtDateTime } from '../util/format';

const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const statusLabel = (s?: ProjectStatus) => PROJECT_STATUSES.find((x) => x.value === (s ?? 'design'))!.label;

/** All saved projects: recent ones first as cards, then a searchable table
 * with where each job is (status), client, plot, revision and who saved it
 * last. Open, duplicate, delete, change status. */
export default function ProjectsDashboard({ compilacion = __COMPILACION__, list, recent, currentFile, currentName, dirty, folder, desktop, onOpen, onNew, onQuickStudy, onGuias, onConsulta, onJunior, onDuplicate, onDelete, onStatus, onChooseFolder, onPick, onRespaldo, onContinue, onSample, onCompare, onDetails, onArchive, trash, onRestore, onEmptyTrash, soloLista }: {
  list: ProjectMeta[];
  recent: string[];
  currentFile?: string;
  currentName: string;
  dirty: boolean;
  folder: string;
  desktop: boolean;
  onOpen: (file: string) => void;
  onNew: () => void;
  /** Quick study: create the project from the dialog's choices and open it on the SLD. */
  onQuickStudy: (spec: QuickStudySpec) => void;
  /** Guías de instalación paso a paso; no abren ningún proyecto. */
  onGuias: () => void;
  /** Cuándo y de qué commit se armó esta copia, para saber cuál está instalada. Solo la trae el APK. */
  compilacion?: string;
  /** Preguntas al RETIE; tampoco abren un proyecto. */
  onConsulta: () => void;
  /** El ingeniero junior, donde el equipo puede correr un modelo. */
  onJunior?: () => void;
  onDuplicate: (file: string) => void;
  onDelete: (file: string) => void;
  onStatus: (file: string, s: ProjectStatus) => void;
  onChooseFolder: () => void;
  /** Open project… (desktop file picker; browser: jump to the list). */
  onPick: () => void;
  /** Guardar o importar todo en un archivo. */
  onRespaldo: () => void;
  /** Back to the project open now (its Overview). */
  onContinue: () => void;
  /** Open the sample villa project to look around. */
  onSample: () => void;
  /** Compare a project file with another (a sync tool's conflicted copy and its original). */
  onCompare: (file: string, other: string) => void;
  /** Edit name, status, client, tags and notes without opening the project. */
  onDetails: (file: string) => void;
  /** Hide a project from the active list (or bring it back); nothing is deleted. */
  onArchive: (file: string, archived: boolean) => void;
  /** Deleted projects, kept 30 days. */
  trash: TrashedProject[];
  onRestore: (trashFile: string) => void;
  onEmptyTrash: () => void;
  /** Solo los proyectos, sin los botones de arriba ni los recientes: en los cinco pasos ya están en el inicio. */
  soloLista?: boolean;
}) {
  const [f, setF] = useState<ListFilters>(NO_FILTERS);
  const [sort, setSort] = useState<SortBy>({ key: 'updatedAt', dir: 'desc' });
  const [showTrash, setShowTrash] = useState(false);
  const [quick, setQuick] = useState(false);
  const set = (p: Partial<ListFilters>) => setF((cur) => ({ ...cur, ...p }));
  const byFile = new Map(list.map((m) => [m.file, m]));
  const active = list.filter((m) => !m.archivedAt);
  const recentCards = recent.map((x) => byFile.get(x)).filter((m): m is ProjectMeta => !!m && !m.archivedAt).slice(0, 6);
  const rows = sortProjects(filterProjects(list, f), sort);
  const archivedCount = list.length - active.length;
  const fx = facets(list);
  const counts = PROJECT_STATUSES.map((s) => ({ ...s, n: active.filter((m) => (m.status ?? 'design') === s.value).length })).filter((s) => s.n);
  const filtered = f.text.trim() || f.status || f.client || f.year || f.tag || f.archived !== 'active';
  const sortBy = (key: SortKey) => setSort((cur) => (cur.key === key ? { key, dir: cur.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'updatedAt' || key === 'boards' ? 'desc' : 'asc' }));
  const Th = ({ k, children }: { k: SortKey; children: React.ReactNode }) => (
    <th><button className="linkish th-sort" style={{ marginLeft: 0 }} onClick={() => sortBy(k)} title={tr('Sort by this column')}>{children}{sort.key === k && (sort.dir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}</button></th>
  );

  // Continue: the project open now, else the most recent one.
  const last = currentFile ? byFile.get(currentFile) : recentCards[0];
  const continueName = currentFile || dirty ? currentName : last?.name;
  const continueAct = currentFile || dirty ? onContinue : last ? () => onOpen(last.file) : undefined;

  return (
    <Page
      title={tr('Projects')}
      intro={<>
        {desktop
          ? <>{tr('Saved in ')}<button className="linkish" style={{ marginLeft: 0 }} onClick={onChooseFolder} title={tr('Choose another folder, e.g. a Google Drive or OneDrive folder')}>{folder || tr('the projects folder')}</button>.</>
          : tr('Web version: projects are saved in this browser. Use the desktop app to save them as files in a folder.')}
      </>}
    >
      {soloLista ? <div className="ed-acciones"><button className="chip" onClick={() => setQuick(true)}>{tr('Quick study')}</button><button className="chip" onClick={onRespaldo}>Respaldo de todo</button></div> : <div className="home-actions">
        <button className="home-act primary" onClick={onNew}><Plus size={22} /><b>{tr('New project')}</b><span>{tr('Start from your profile\'s defaults')}</span></button>
        <button className="home-act" onClick={() => setQuick(true)}><Zap size={22} /><b>{tr('Quick study')}</b><span>{tr('One study, no project setup — draw')}</span></button>
        <button className="home-act" onClick={onGuias}><Wrench size={22} /><b>{tr('Installation guides')}</b><span>{tr('Diagram, materials and steps')}</span></button>
        <button className="home-act" onClick={onConsulta}><MessageCircleQuestion size={22} /><b>{tr('Ask the RETIE')}</b><span>{tr('In your own words, with the article')}</span></button>
        {onJunior && <button className="home-act" onClick={onJunior}><HardHat size={22} /><b>{tr('Junior engineer')}</b><span>{tr('Asks, calculates and draws up with you')}</span></button>}
        <button className="home-act" onClick={onPick}><FolderOpen size={22} /><b>{tr('Open project…')}</b><span>{desktop ? tr('Choose a project file') : tr('A project file from this computer')}</span></button>
        <button className="home-act" onClick={onRespaldo}><DatabaseBackup size={22} /><b>Respaldo de todo</b><span>Guarda o importa todos tus proyectos</span></button>
        <button className="home-act" onClick={onSample}><Sparkles size={22} /><b>{tr('Explore sample')}</b><span>{tr('A villa with an MDB, SMDBs and studies')}</span></button>
        <button className="home-act" onClick={continueAct} disabled={!continueAct}>
          <ArrowRight size={22} /><b>{tr`Continue${continueName ? ` ${continueName}` : ''}`}</b>
          <span>{!continueAct ? tr('No recent project yet') : currentFile || dirty ? tr`Open now${dirty ? tr(' · unsaved changes') : ''}${!currentFile ? tr(' · not saved yet') : ''}` : tr`Last opened ${whenText(last!.updatedAt)}`}</span>
        </button>
      </div>}
      {compilacion && !soloLista && <p className="m">Versión {__APP_VERSION__}, armada el {compilacion}</p>}

      {recentCards.length > 0 && !soloLista && (
        <>
          <h4 className="projects-h">{tr('Recent')}</h4>
          <div className="project-cards">
            {recentCards.map((m) => (
              <button key={m.file} className={`project-card${m.file === currentFile ? ' on' : ''}`} onClick={() => onOpen(m.file)} title={tr`Open ${m.name}`}>
                <b>{m.name}</b>
                {m.purpose ? <span className="pstat">{m.purpose === 'voltageDrop' ? tr('Voltage drop study') : m.purpose === 'motorStarting' ? tr('Motor starting study') : tr('Short circuit study')}</span> : <span className={`pstat s-${m.status ?? 'design'}`}>{statusLabel(m.status)}</span>}
                <span className="m">{[m.owner, m.plotNo && tr`Plot ${m.plotNo}`].filter(Boolean).join(' · ') || '—'}</span>
                <span className="m">{m.revision ? tr`Rev ${m.revision} · ` : ''}{whenText(m.updatedAt)}{m.updatedBy ? ` · ${m.updatedBy}` : ''}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <h4 className="projects-h" id="all-projects">{tr('All projects')}</h4>
      <div className="projects-tools">
        <label className="search"><Search size={14} /><input type="search" placeholder={tr('Search name, client, consultant, plot, tag, engineer…')} value={f.text} onChange={(e) => set({ text: e.target.value })} /></label>
        <select value={f.status} onChange={(e) => set({ status: e.target.value as ListFilters['status'] })} title={tr('Status')}>
          <option value="">{tr`All statuses (${active.length})`}</option>
          {counts.map((s) => <option key={s.value} value={s.value}>{s.label} ({s.n})</option>)}
        </select>
        {fx.clients.length > 0 && <select value={f.client} onChange={(e) => set({ client: e.target.value })} title={tr('Client / owner')}><option value="">{tr('All clients')}</option>{fx.clients.map((c) => <option key={c}>{c}</option>)}</select>}
        {fx.years.length > 1 && <select value={f.year} onChange={(e) => set({ year: e.target.value })} title={tr('Year of the last save')}><option value="">{tr('All years')}</option>{fx.years.map((y) => <option key={y}>{y}</option>)}</select>}
        {fx.tags.length > 0 && <select value={f.tag} onChange={(e) => set({ tag: e.target.value })} title={tr('Tag')}><option value="">{tr('All tags')}</option>{fx.tags.map((t) => <option key={t}>{t}</option>)}</select>}
        <select value={f.archived} onChange={(e) => set({ archived: e.target.value as ArchiveFilter })} title={tr('Archived projects are hidden from the active list; nothing is deleted')}>
          <option value="active">{tr('Active')}</option>
          <option value="archived">{tr`Archived (${archivedCount})`}</option>
          <option value="all">{tr('Active and archived')}</option>
        </select>
        {filtered && <button className="linkish" onClick={() => setF(NO_FILTERS)}>{tr('Clear filters')}</button>}
      </div>

      {list.length === 0 ? (
        <p className="m">{tr('No projects saved yet — press Save (Ctrl+S / ⌘S) to save the open one.')}</p>
      ) : (
        <table className="projects-table">
          <thead>
            <tr><Th k="name">{tr('Project')}</Th><Th k="status">{tr('Status')}</Th><Th k="owner">{tr('Owner / client')}</Th><Th k="plot">{tr('Plot · area')}</Th><Th k="revision">{tr('Rev')}</Th><Th k="boards">{tr('Boards')}</Th><Th k="updatedAt">{tr('Last saved')}</Th><th /></tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.file} className={`${m.file === currentFile ? 'on' : ''}${m.archivedAt ? ' archived' : ''}`} onDoubleClick={() => onOpen(m.file)}>
                <td>
                  <button className="linkish" onClick={() => onOpen(m.file)} title={m.file}>{m.name}</button>{m.file === currentFile && <span className="m">{tr` · open${dirty ? tr(', unsaved changes') : ''}`}</span>}{m.archivedAt && <span className="m">{tr(' · archived')}</span>}
                  {m.tags && <div className="ptags">{m.tags.map((t) => <button key={t} className="chip-lite" onClick={() => set({ tag: t })} title={tr`Show projects tagged ${t}`}>{t}</button>)}</div>}
                  {!m.file.toLowerCase().startsWith(slugOf(m.name)) && <div className="m" title={tr('The file name does not change when a project is renamed')}>{tr`File: ${m.file}`}</div>}
                  {m.conflictOf && <div className="m" style={{ color: 'var(--warn, #e2a03f)' }}>{tr`⚠ Looks like a sync conflict copy of ${m.conflictOf} `}<button className="linkish" onClick={() => onCompare(m.conflictOf!, m.file)}>{tr('Compare')}</button></div>}
                </td>
                <td>
                  <select aria-label={tr`Status of ${m.name}`} className={`pstat-sel s-${m.status ?? 'design'}`} value={m.status ?? 'design'} onChange={(e) => onStatus(m.file, e.target.value as ProjectStatus)}>
                    {PROJECT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </td>
                <td>{m.owner ?? ''}</td>
                <td>{[m.plotNo, m.area].filter(Boolean).join(' · ')}</td>
                <td>{m.revision ?? '—'}</td>
                <td>{m.boards ?? ''}</td>
                <td title={fmtDateTime(m.updatedAt)}>{whenText(m.updatedAt)}{m.updatedBy ? <span className="m"> · {m.updatedBy}</span> : null}</td>
                <td className="acts">
                  <button className="icon-btn" title={tr('Open')} onClick={() => onOpen(m.file)}><FolderOpen size={14} /></button>
                  <button className="icon-btn" title={tr('Details — name, status, client, tags, notes')} onClick={() => onDetails(m.file)}><Pencil size={14} /></button>
                  <button className="icon-btn" title={tr('Duplicate — a copy to start a similar job')} onClick={() => onDuplicate(m.file)}><Copy size={14} /></button>
                  <button className="icon-btn" title={m.archivedAt ? tr('Bring back to the active list') : tr('Archive — hide from the active list, nothing is deleted')} onClick={() => onArchive(m.file, !m.archivedAt)}>{m.archivedAt ? <ArchiveRestore size={14} /> : <Archive size={14} />}</button>
                  <button className="icon-btn" title={tr('Delete — moves to the trash for 30 days')} onClick={() => onDelete(m.file)}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="m">{f.archived === 'active' && archivedCount && !filtered ? tr('No active projects.') : tr('Nothing matches.')}{filtered && <> <button className="linkish" onClick={() => setF(NO_FILTERS)}>{tr('Clear filters')}</button></>}</td></tr>}
          </tbody>
        </table>
      )}

      {trash.length > 0 && (
        <>
          <h4 className="projects-h"><button className="linkish trash-toggle" aria-expanded={showTrash} onClick={() => setShowTrash(!showTrash)}>{showTrash ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}{tr` Trash (${trash.length})`}</button></h4>
          {showTrash && (
            <>
              <p className="m">{tr('Deleted projects are kept for 30 days, then removed for good.')}</p>
              <table className="projects-table">
                <tbody>
                  {trash.map((t) => (
                    <tr key={t.trashFile}>
                      <td>{t.name}<div className="m">{t.file}</div></td>
                      <td className="m">{tr`Deleted ${whenText(t.deletedAt)} · ${t.daysLeft} day${t.daysLeft === 1 ? '' : 's'} left`}</td>
                      <td className="acts"><button className="chip" onClick={() => onRestore(t.trashFile)}><Undo2 size={12} />{tr(' Restore')}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="chip" onClick={onEmptyTrash}>{tr('Empty trash now…')}</button>
            </>
          )}
        </>
      )}
      {quick && <QuickStudyDialog projects={active} openName={dirty || !currentFile ? currentName : undefined} folder={folder} desktop={desktop} onCancel={() => setQuick(false)} onCreate={(spec) => { setQuick(false); onQuickStudy(spec); }} />}
    </Page>
  );
}
