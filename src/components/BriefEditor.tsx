import { enEspanol, tr } from '../idioma';
import { X } from 'lucide-react';
import { ask } from './ConfirmDialog';
import { useMemo, useState } from 'react';
import { conColombia, withTemplate, type DefaultRow } from '../model/setupPreview';
import { briefFromTemplate, SYSTEM_LABEL, type SetupTemplate } from '../model/setupTemplate';
import { Modal } from './ui';
import { FolderChoiceForm } from './ProjectFolder';
import { choiceReady, firstChoice, folderDisk, useFolderTemplates, type FolderChoice, type FolderDisk } from './projectFolderActions';
import type { TemplatesClient } from '../model/folderTemplatesClient';
import { cleanFolderName, folderFlags, joinPath } from '../model/projectFolderPlan';
import { resolveReference, startChoices, type DesignReference } from '../model/designReference';
import { defaultFormatIds, formatMatchRank, loadFormats, PANEL_CATEGORIES, type PanelCategory, type ScheduleFormat } from '../model/scheduleFormats';
import { newProject, STUDY_DEFAULTS, type Project } from '../types';
import type { SistemaBtId } from '../calc/co/perfil';
import { ENTIDAD_COLOMBIA, inicioColombia, nuevoEnColombia, perfilDe, sistemaDe } from '../model/perfil';
import PerfilNormas from './PerfilNormas';
import { DEFAULT_START, startIsShortCircuit, startLevelText, type StartChoice } from '../model/startLevel';
import { StartLevelPicker } from './StartLevelPicker';
import {
  deliverableCatalog, newBrief, PARTY_LABEL, resetToRole, ROLE_LABEL, SCOPE_ITEMS, withRole, withScope,
  type Deliverable, type Party, type ProjectBrief, type ProjectRole, type ScopeId
} from '../model/brief';

type Change = (b: ProjectBrief) => void;

export function PartiesStep({ brief, onChange }: { brief: ProjectBrief; onChange: Change }) {
  const setParty = (role: Party['role'], patch: Partial<Party>) => onChange({ ...brief, parties: brief.parties.map((p) => (p.role === role ? { ...p, ...patch } : p)) });
  const setAuthority = (authority: string) => onChange({ ...brief, authority, parties: brief.parties.map((p) => (p.role === 'authority' ? { ...p, name: authority } : p)) });
  return (
    <div className="brief-parties">
      <label>{tr('Approving authority')}<input value={brief.authority} placeholder={tr('e.g. the supply authority')} onChange={(e) => setAuthority(e.target.value)} /></label>
      {brief.parties.filter((p) => p.role !== 'authority').map((p) => (
        <fieldset key={p.role} className="brief-party">
          <legend>{PARTY_LABEL[p.role]}{p.role === brief.role ? tr(' (you)') : ''}</legend>
          <div className="grid2">
            <label>{tr('Company / name')}<input value={p.name} onChange={(e) => setParty(p.role, { name: e.target.value })} /></label>
            <label>{tr('Contact person')}<input value={p.contact ?? ''} onChange={(e) => setParty(p.role, { contact: e.target.value })} /></label>
            <label>{tr('Phone')}<input value={p.tel ?? ''} onChange={(e) => setParty(p.role, { tel: e.target.value })} /></label>
            <label>{tr('Email')}<input type="email" value={p.email ?? ''} onChange={(e) => setParty(p.role, { email: e.target.value })} /></label>
          </div>
        </fieldset>
      ))}
    </div>
  );
}

export function ScopeStep({ brief, onChange }: { brief: ProjectBrief; onChange: Change }) {
  const toggle = (id: ScopeId) => onChange(withScope(brief, brief.scope.includes(id) ? brief.scope.filter((x) => x !== id) : SCOPE_ITEMS.map((s) => s.id).filter((x) => x === id || brief.scope.includes(x))));
  return (
    <div>
      <p className="m">{tr('Tick what this job covers. Parts you leave out stay available, but are not counted in the project\'s readiness.')}</p>
      <div className="brief-scope">
        {SCOPE_ITEMS.map((s) => (
          <label key={s.id} className="row"><input type="checkbox" checked={brief.scope.includes(s.id)} onChange={() => toggle(s.id)} /> <b>{s.label}</b> <span className="m">— {s.hint}</span></label>
        ))}
      </div>
      {brief.role === 'contractor' && brief.scope.includes('boq') && (
        <label style={{ marginTop: 8 }}>{tr('BOQ is for')}
          <select value={brief.boqType ?? 'new-installation'} onChange={(e) => onChange({ ...brief, boqType: e.target.value as ProjectBrief['boqType'] })}>
            <option value="new-installation">{tr('A new installation')}</option>
            <option value="fit-out">{tr('A fit-out (existing building and assets)')}</option>
          </select>
        </label>
      )}
    </div>
  );
}

export function DeliverablesStep({ brief, onChange }: { brief: ProjectBrief; onChange: Change }) {
  const [extra, setExtra] = useState('');
  const set = (id: string, patch: Partial<Deliverable>) => onChange({ ...brief, deliverables: brief.deliverables.map((d) => (d.id === id ? { ...d, ...patch } : d)) });
  const remove = (id: string) => onChange({ ...brief, deliverables: brief.deliverables.filter((d) => d.id !== id) });
  const suggested = deliverableCatalog(brief.role, brief.scope, brief.authority).filter((s) => !brief.deliverables.some((d) => d.id === s.id));
  const add = () => { const t = extra.trim(); if (t) { onChange({ ...brief, deliverables: [...brief.deliverables, { id: `custom-${Date.now().toString(36)}`, title: t }] }); setExtra(''); } };
  return (
    <div>
      <p className="m">{tr('What is to be delivered, and by when. Tick items as they are issued.')}</p>
      <table className="projects-table">
        <thead><tr><th style={{ width: 28 }} /><th>{tr('Deliverable')}</th><th>{tr('Target date')}</th><th /></tr></thead>
        <tbody>
          {brief.deliverables.map((d) => (
            <tr key={d.id}>
              <td><input type="checkbox" checked={!!d.done} onChange={(e) => set(d.id, { done: e.target.checked })} title={tr('Delivered')} /></td>
              <td><input className="bi-text" value={d.title} onChange={(e) => set(d.id, { title: e.target.value })} /></td>
              <td><input type="date" value={d.targetDate ?? ''} onChange={(e) => set(d.id, { targetDate: e.target.value || undefined })} /></td>
              <td className="acts"><button type="button" className="icon-btn" title={tr('Remove')} onClick={() => remove(d.id)} aria-label={tr('Remove')}><X size={14} aria-hidden /></button></td>
            </tr>
          ))}
          {brief.deliverables.length === 0 && <tr><td colSpan={4} className="m">{tr('No deliverables yet.')}</td></tr>}
        </tbody>
      </table>
      <div className="row mt">
        <input className="bi-text" placeholder={tr('Add your own, e.g. Site survey report')} value={extra} onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" className="chip" disabled={!extra.trim()} onClick={add}>{tr('Add')}</button>
      </div>
      {suggested.length > 0 && (
        <p className="m" style={{ marginTop: 8 }}>{tr('Suggested: ')}{suggested.map((s) => <button type="button" key={s.id} className="chip-lite" onClick={() => onChange({ ...brief, deliverables: [...brief.deliverables, s] })}>+ {s.title}</button>)}</p>
      )}
    </div>
  );
}

/** Role cards, for the first step and for changing the role later. */
function RoleCards({ role, onPick }: { role?: ProjectRole; onPick: (r: ProjectRole) => void }) {
  return (
    <div className="home-actions" style={{ gridTemplateColumns: '1fr 1fr' }}>
      {(Object.keys(ROLE_LABEL) as ProjectRole[]).map((r) => (
        <button key={r} type="button" className={`home-act${role === r ? ' primary' : ''}`} onClick={() => onPick(r)}><b>{ROLE_LABEL[r].title}</b><span>{ROLE_LABEL[r].blurb}</span></button>
      ))}
    </div>
  );
}

const STEPS = [tr('Name and role'), tr('SLD start'), tr('Parties'), tr('Scope'), tr('Deliverables'), tr('Project folder'), tr('Review')];

/** Country → authority → rule set, with the values the project starts with. */
function AuthorityPicker({ choices, country, authId, setId, ruleSet, refs, formats, formatIds, onCountry, onAuthority, onSet, onFormat }: {
  choices: ReturnType<typeof startChoices>; country: string; authId: string; setId: string; ruleSet?: DesignReference; refs?: DesignReference[]; formats: ScheduleFormat[]; formatIds: Record<PanelCategory, string>;
  onCountry: (c: string) => void; onAuthority: (id: string) => void; onSet: (id: string) => void; onFormat: (category: PanelCategory, id: string) => void;
}) {
  const auths = choices.find((c) => c.country === country)?.authorities ?? [];
  const sets = auths.find((a) => a.authority.id === authId)?.sets ?? [];
  const r = ruleSet && resolveReference(ruleSet, refs);
  const v = (k: keyof NonNullable<typeof r>['values']) => r?.values[k]?.value;
  const pair = (a?: number, b?: number, unit = '') => (a === undefined && b === undefined ? undefined : `${a ?? '—'} / ${b ?? '—'}${unit}`);
  const formatText = (f: ScheduleFormat, category: PanelCategory) => {
    const selectedAuthority = auths.find((a) => a.authority.id === authId)?.label;
    const isDefault = f.defaultFor?.includes(category);
    if (f.authorityId === authId && authId) return `${f.name} — ${isDefault ? tr('authority default') : selectedAuthority ?? tr('this authority')}`;
    if (f.country === country && country) return `${f.name} — ${isDefault ? tr('country default') : country}`;
    if (!f.authorityId && !f.country) return `${f.name} — ${isDefault ? tr('General default') : tr('yours')}`;
    return tr`${f.name} — other country/authority`;
  };
  const tags = r ? [
    v('voltageV') !== undefined && `${v('voltageV')} V${v('frequencyHz') ? ` · ${v('frequencyHz')} Hz` : ''}`,
    v('ambientC') !== undefined && tr`Ambient ${v('ambientC')} °C`,
    v('vdLimitPct') !== undefined && `VD ${v('vdLimitPct')} %`,
    pair(v('minWireLightingMm2') ?? STUDY_DEFAULTS.minWireLightingMm2, v('minWirePowerMm2') ?? STUDY_DEFAULTS.minWirePowerMm2, ' mm²')?.replace(/^/, tr('Min wire ')),
    pair(v('elcbLightingMa') ?? STUDY_DEFAULTS.elcbLightingMa, v('elcbPowerMa') ?? STUDY_DEFAULTS.elcbPowerMa, ' mA')?.replace(/^/, 'ELCB '),
    r.rules.length > 0 && tr`${r.rules.length} rule row${r.rules.length > 1 ? 's' : ''}`
  ].filter(Boolean) as string[] : [];
  return (
    <div className="start-rules">
      <h4>{tr('Authority and design rules')}</h4>
      <div className="grid3">
        <label>{tr('Country')}
          <select value={country} onChange={(e) => onCountry(e.target.value)}>
            {choices.map((c) => <option key={c.country} value={c.country}>{c.country}</option>)}
            <option value="">{tr('None (app defaults)')}</option>
          </select>
        </label>
        <label>{tr('Authority')}
          <select value={authId} disabled={!auths.length} onChange={(e) => onAuthority(e.target.value)}>
            {auths.map((a) => <option key={a.authority.id} value={a.authority.id}>{a.label}{a.authority.region ? ` — ${a.authority.region}` : ''}</option>)}
            {!auths.length && <option value="">—</option>}
          </select>
        </label>
        <label>{tr('Rule set')}
          <select value={setId} disabled={!sets.length} onChange={(e) => onSet(e.target.value)}>
            {sets.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.builtIn ? tr`built-in v${s.version}` : tr`yours, v${s.version}`}</option>)}
            {!sets.length && <option value="">—</option>}
          </select>
        </label>
      </div>
      {r ? (
        <>
          <div className="row" style={{ gap: 6 }}>
            {tags.map((t) => <span key={t} className="tag">{t}</span>)}
            {r.status !== 'verified' && <span className="tag warn">{tr('To verify')}</span>}
          </div>
          <p className="m">{tr('The project starts with these values; change any of them later in Project settings. The approving authority on the Parties step is filled in as ')}{auths.find((a) => a.authority.id === authId)?.label}.</p>
        </>
      ) : <p className="m">{tr('No rule set: the project starts with the app defaults, as Quick create does.')}</p>}
      {[PANEL_CATEGORIES.filter((c) => c.kind === 'db'), PANEL_CATEGORIES.filter((c) => c.kind === 'md')].map((row) => (
        <div className="grid3" key={row[0].key}>
          {row.map((c) => (
            <label key={c.key}>{tr`${c.label} schedule format`}
              <select value={formatIds[c.key]} onChange={(e) => onFormat(c.key, e.target.value)}>
                <option value="">{c.kind === 'db' ? tr('General — the app\'s load schedule') : tr('General — the app\'s panel form')}</option>
                {formats.filter((f) => f.category === c.kind).sort((a, b) => formatMatchRank(b, { country, authorityId: authId }) - formatMatchRank(a, { country, authorityId: authId })).map((f) => <option key={f.id} value={f.id}>{formatText(f, c.key)}</option>)}
              </select>
            </label>
          ))}
        </div>
      ))}
      <p className="m">{tr`${formats.length ? tr('Your own layouts, from My formats in Sheets.') : tr('Save a layout as a format in Sheets (Link columns) to choose it here.')} The load summary uses the app's own table.`}</p>
    </div>
  );
}

/** New project: name and role, parties, scope, deliverables, then create. Quick create makes the project from
 * the name alone, as before (no brief). */
export function NewProjectWizard({ initialName, company, taken, templates = [], defaults = [], storage, onChooseFolder, references, folderParent = '', folderClient, folderDisk: disk = folderDisk(), onQuick, onCreate, onCancel }: {
  initialName: string; company?: string; taken?: string[];
  /** What the project will start with, and where each value comes from. */
  defaults?: DefaultRow[];
  /** Where it will be saved (the projects folder, or this browser), with a way to change the folder on the desktop. */
  storage?: string; onChooseFolder?: () => void;
  /** Saved setup templates to start from. */
  templates?: SetupTemplate[];
  /** The Project folder step: where the folder goes to start with, and (for tests) the template store and the disk. */
  folderParent?: string; folderClient?: TemplatesClient; folderDisk?: FolderDisk;
  /** Design references to choose the authority and rule set from (default: built-in and yours). */
  references?: DesignReference[];
  /** `sistema`: el del perfil Colombia; sin él, el proyecto nace en IEC. */
  onQuick: (name: string, sistema?: SistemaBtId) => void; onCreate: (name: string, brief: ProjectBrief, template?: SetupTemplate, reference?: DesignReference, formats?: Partial<Record<PanelCategory, ScheduleFormat>>, folder?: FolderChoice, projectNo?: string, start?: StartChoice, sistema?: SistemaBtId) => void; onCancel: () => void;
}) {
  const [tpl, setTpl] = useState<SetupTemplate | undefined>();
  const [formats] = useState(() => loadFormats());
  const [step, setStep] = useState(0);
  /** Proyecto vacío que lleva el perfil elegido. En español se empieza en Colombia; en inglés no se ofrece y todo sigue en IEC. */
  const [norma, setNorma] = useState<Project | null>(() => (enEspanol() ? nuevoEnColombia(newProject(''), '1f3h-120-240') : null));
  const sistema = norma && perfilDe(norma) === 'co' ? sistemaDe(norma) : undefined;
  const [startPicked, setStart] = useState<StartChoice | null>(null);
  const start = startPicked ?? (sistema ? inicioColombia(sistema) : DEFAULT_START);
  const [name, setName] = useState(initialName);
  const [projectNo, setProjectNo] = useState('');
  const [brief, setBrief] = useState<ProjectBrief | null>(null);
  const folderTemplates = useFolderTemplates(folderClient);
  const [skipFolder, setSkipFolder] = useState(false);
  const [picked, setPicked] = useState<FolderChoice | null>(null);
  const folderVarsNow = useMemo(() => ({ ProjectShort: name.trim() || initialName, ...(projectNo.trim() && { ProjectNo: projectNo.trim() }) }), [name, initialName, projectNo]);
  const folderFlagsNow = useMemo(() => folderFlags({ brief: brief ?? undefined }), [brief]);
  /** Until the user changes something on the Project folder step, the choice follows the name and the scope. */
  const folderChoice = picked ?? firstChoice(folderTemplates, folderVarsNow, folderFlagsNow, folderParent);
  /** The short circuit study start: name, then Create. Parties, scope, deliverables and the project folder are skipped. */
  const scOnly = startIsShortCircuit(start);
  const folderOk = skipFolder || scOnly || choiceReady(folderChoice, disk);
  const atCreate = step === STEPS.length - 1 || (scOnly && step === 1);
  const duplicate = taken?.some((t) => t.trim().toLowerCase() === name.trim().toLowerCase());
  const [refs] = useState(() => references ?? undefined);
  const [choices] = useState(() => startChoices(refs));
  const [country, setCountry] = useState(() => choices[0]?.country ?? '');
  const inCountry = choices.find((c) => c.country === country)?.authorities ?? [];
  const [authId, setAuthId] = useState(() => inCountry[0]?.authority.id ?? '');
  const auth = inCountry.find((a) => a.authority.id === authId);
  const [setId, setSetId] = useState(() => auth?.authority.id ?? '');
  const [formatIds, setFormatIds] = useState<Record<PanelCategory, string>>(() => defaultFormatIds(formats, { country, authorityId: authId }));
  const ruleSet = auth?.sets.find((r) => r.id === setId) ?? auth?.authority;
  const authName = sistema ? ENTIDAD_COLOMBIA : auth?.label;
  /** The approving authority on the Parties step follows the choice here. */
  const withAuthority = (b: ProjectBrief, a: string | undefined): ProjectBrief => (a ? { ...b, authority: a, parties: b.parties.map((x) => (x.role === 'authority' ? { ...x, name: a } : x)) } : b);
  const chooseAuthority = (id: string, list = inCountry, selectedCountry = country) => {
    const a = list.find((x) => x.authority.id === id);
    setAuthId(id); setSetId(a?.authority.id ?? '');
    setFormatIds(defaultFormatIds(formats, { country: selectedCountry, authorityId: id }));
    setBrief((cur) => (cur ? withAuthority(cur, a?.label) : cur));
  };
  const cambiarNorma = (cambiar: (p: Project) => Project) => {
    if (!norma) return;
    const p = { ...cambiar(norma), perfilGuardado: undefined };
    setNorma(p);
    setBrief((cur) => (cur ? withAuthority(cur, perfilDe(p) === 'co' ? ENTIDAD_COLOMBIA : auth?.label) : cur));
  };
  const chooseCountry = (c: string) => {
    setCountry(c);
    const list = choices.find((x) => x.country === c)?.authorities ?? [];
    chooseAuthority(list[0]?.authority.id ?? '', list, c);
  };
  const pick = (r: ProjectRole) => setBrief((cur) => (cur ? withRole(cur, r, company) : newBrief(r, { company, ...(authName && { authority: authName }) })));
  const chosen = Object.fromEntries(PANEL_CATEGORIES.flatMap((c) => { const f = formats.find((x) => x.id === formatIds[c.key]); return f ? [[c.key, f]] : []; })) as Partial<Record<PanelCategory, ScheduleFormat>>;
  const canNext = step === 0 ? !!name.trim() && !!brief : true;
  return (
    <Modal onClose={onCancel} style={{ maxWidth: 780 }} onSubmit={(e) => { e.preventDefault(); if (!atCreate) { if (canNext) setStep(step + 1); } else if (brief && name.trim() && folderOk) onCreate(name.trim(), scOnly ? withScope(brief, ['sld', 'studies']) : brief, tpl, sistema ? undefined : ruleSet, sistema ? {} : chosen, skipFolder || scOnly ? undefined : folderChoice, projectNo.trim() || undefined, start, sistema); }}>
      <h3>{tr('New project ')}<span className="m">{tr`— step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}</span></h3>
      <div className="tabs feeder-tabs" role="tablist">
        {STEPS.map((s, i) => <button key={s} type="button" role="tab" aria-selected={step === i} className={step === i ? 'on' : ''} disabled={(i > 0 && !brief) || (scOnly && i > 1)} onClick={() => (i === 0 || brief) && setStep(i)}>{i + 1}. {s}</button>)}
      </div>
      <div className="feeder-tab-body" style={{ minHeight: 260 }}>
        {step === 0 && (
          <>
            <label>{tr('Project name')}<input autoFocus value={name} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} /></label>
            <label style={{ marginTop: 8 }}>{tr('Project number (optional)')}<input value={projectNo} maxLength={40} onChange={(e) => setProjectNo(e.target.value)} /></label>
            {duplicate && <p className="m" style={{ color: 'var(--warn, #e2a03f)' }}>{tr('A project with this name already exists. It is kept as a separate project.')}</p>}
            {templates.length > 0 && (
              <label style={{ marginTop: 8 }}>{tr('Start from')}
                <select value={tpl?.id ?? ''} onChange={(e) => { const t = templates.find((x) => x.id === e.target.value); setTpl(t); setBrief(t ? briefFromTemplate(t, company) : null); }}>
                  <option value="">{tr('A blank project')}</option>{templates.map((t) => <option key={t.id} value={t.id}>{tr`Setup template: ${t.name}`}</option>)}
                </select>
              </label>
            )}
            {tpl && <p className="m">{tr`The template supplies your side of the job, authority, scope, suggested deliverables${Object.values(tpl.system).some((v) => v !== undefined) ? tr` and system defaults (${Object.entries(tpl.system).filter(([, v]) => v !== undefined).map(([k, v]) => `${SYSTEM_LABEL[k as keyof typeof SYSTEM_LABEL]} ${v}`).join(', ')})` : ''}. It does not copy party names, dates, drawings, equipment or revisions.`}</p>}
            {norma && <div style={{ margin: '12px 0' }}><PerfilNormas proyecto={norma} onCambio={cambiarNorma} /></div>}
            {!sistema && <AuthorityPicker choices={choices} country={country} authId={authId} setId={setId} ruleSet={ruleSet} refs={refs}
              formats={formats} formatIds={formatIds} onCountry={chooseCountry} onAuthority={(id) => chooseAuthority(id)} onSet={setSetId} onFormat={(c, id) => setFormatIds({ ...formatIds, [c]: id })} />}
            <p className="m" style={{ marginTop: 10 }}>{tr('Which side of the job are you on?')}</p>
            <RoleCards role={brief?.role} onPick={pick} />
          </>
        )}
        {step === 1 && brief && (
          <>
            <StartLevelPicker value={start} onChange={setStart} />
            <p className="m">{tr('The choice only sets up the first board. It can be changed afterwards on the board\'s Supply tab.')}</p>
          </>
        )}
        {step === 2 && brief && <PartiesStep brief={brief} onChange={setBrief} />}
        {step === 3 && brief && <ScopeStep brief={brief} onChange={setBrief} />}
        {step === 4 && brief && <DeliverablesStep brief={brief} onChange={setBrief} />}
        {step === 5 && brief && (skipFolder
          ? <p className="m">{tr('No project folder will be made for this project. You can make one later from the project\'s Overview. ')}<button type="button" className="linkish" onClick={() => setSkipFolder(false)}>{tr('Make a project folder')}</button></p>
          : <FolderChoiceForm state={folderTemplates} value={folderChoice} onChange={setPicked} vars={folderVarsNow} flags={folderFlagsNow} buildings={[]} disk={disk} />)}
        {step === 6 && brief && (
          <div className="brief-review">
            <p><b>{name.trim() || tr('Untitled project')}</b> — {ROLE_LABEL[brief.role].title}</p>
            <p className="m">{tr`Authority: ${brief.authority || '—'}`}</p>
            <p className="m">{tr`Design rules: ${sistema ? 'NTC 2050 y RETIE' : ruleSet ? `${ruleSet.name} v${ruleSet.version}${ruleSet.status === 'verified' ? '' : tr(', to verify')}` : tr('none — the app defaults')}`}</p>
            <p><b>{tr('SLD starts from:')}</b> {startLevelText(start)}</p>
            <p>{brief.parties.filter((p) => p.role !== 'authority' && p.name.trim()).map((p) => `${PARTY_LABEL[p.role]}: ${p.name}`).join(' · ') || <span className="m">{tr('No parties entered yet — you can add them in Project settings.')}</span>}</p>
            <p><b>{tr('Scope:')}</b> {brief.scope.map((s) => SCOPE_ITEMS.find((x) => x.id === s)?.label).join(', ') || tr('nothing selected')}</p>
            <p><b>{tr`Deliverables (${brief.deliverables.length}):`}</b> {brief.deliverables.map((d) => d.title).join(' · ') || '—'}</p>
            <p><b>{tr('Project folder:')}</b> {skipFolder ? 'none' : `${folderChoice.template.name}${disk && folderChoice.parent ? tr`, in ${joinPath(folderChoice.parent, cleanFolderName(folderChoice.name))}` : ''}`}
              {!folderOk && <span className="warn">{tr(' — choose its location on the Project folder step, or skip it')}</span>}</p>
            {defaults.length > 0 && (
              <>
                <p style={{ marginTop: 10 }}><b>{tr('The project will start with')}</b> <span className="m">{tr('— change these in Profile & preferences, or the company database')}</span></p>
                <table className="projects-table">
                  <tbody>{withTemplate(sistema && norma ? conColombia(defaults, norma) : defaults, tpl).map((d) => <tr key={d.label}><td>{d.label}</td><td>{d.value}</td><td className="m">{tr(d.source)}</td></tr>)}</tbody>
                </table>
              </>
            )}
            {storage && <p style={{ marginTop: 10 }}><b>{tr('Saved in:')}</b> {storage} {onChooseFolder && <button type="button" className="linkish" onClick={onChooseFolder}>{tr('Change folder…')}</button>} <span className="m">{tr('— it is saved the first time you press Save.')}</span></p>}
            <p className="m">{tr('You can change all of this later from the project\'s Overview and Project settings.')}</p>
          </div>
        )}
      </div>
      <div className="modal-actions">
        <button type="button" className="chip" onClick={() => onQuick(name.trim() || initialName, sistema)} disabled={!name.trim()} title={tr('Create the project now from the name alone, with your defaults — no role, scope or deliverables')}>{tr('Quick create')}</button>
        <span className="sp" />
        <button type="button" className="chip" onClick={onCancel}>{tr('Cancel')}</button>
        {step > 0 && <button type="button" className="chip" onClick={() => setStep(step - 1)}>{tr('Back')}</button>}
        {step === 5 && !skipFolder && <button type="button" className="chip" onClick={() => { setSkipFolder(true); setStep(6); }}>{tr('Skip folders')}</button>}
        {!atCreate
          ? <button type="submit" className="chip primary" disabled={!canNext}>{tr('Next')}</button>
          : <button type="submit" className="chip primary" disabled={!brief || !name.trim() || !folderOk}>{tr('Create project')}</button>}
      </div>
    </Modal>
  );
}

/** Change a project's role, parties, scope and deliverables from its Overview. */
export function BriefDialog({ initial, company, onSave, onSaveTemplate, onCancel }: { initial?: ProjectBrief; company?: string; onSave: (b: ProjectBrief) => void; /** Keep this setup (scope, deliverables, system defaults) as a template for new projects. */ onSaveTemplate?: (b: ProjectBrief) => void; onCancel: () => void }) {
  const [brief, setBrief] = useState<ProjectBrief>(initial ?? newBrief('consultant', { company }));
  const [tab, setTab] = useState<'scope' | 'parties' | 'deliverables'>(initial ? 'deliverables' : 'scope');
  return (
    <Modal onClose={onCancel} style={{ maxWidth: 680 }} onSubmit={(e) => { e.preventDefault(); onSave(brief); }}>
      <h3>{tr('Scope, parties and deliverables')}</h3>
      <label>{tr('Your side of the job')}
        <select value={brief.role} onChange={(e) => setBrief(withRole(brief, e.target.value as ProjectRole, company))} title={tr('Your scope, your own, dated and delivered deliverables and the parties are kept; suggestions you never touched change to the new role\'s')}>
          {(Object.keys(ROLE_LABEL) as ProjectRole[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r].title}</option>)}
        </select>
      </label>
      <p className="m">{tr('Changing the role keeps what you set. ')}<button type="button" className="linkish" onClick={async () => { if (await ask(tr('Replace the scope and deliverables with this role’s suggestions? Your own deliverables, dates and ticks are lost. The parties are kept.'))) setBrief(resetToRole(brief, brief.role, company)); }}>{tr('Reset scope and deliverables to the suggestions…')}</button></p>
      <div className="tabs feeder-tabs" role="tablist">
        {([['scope', tr('Scope')], ['parties', tr('Parties')], ['deliverables', tr('Deliverables')]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div className="feeder-tab-body" style={{ minHeight: 260 }}>
        {tab === 'scope' && <ScopeStep brief={brief} onChange={setBrief} />}
        {tab === 'parties' && <PartiesStep brief={brief} onChange={setBrief} />}
        {tab === 'deliverables' && <DeliverablesStep brief={brief} onChange={setBrief} />}
      </div>
      <div className="modal-actions">{onSaveTemplate && <button type="button" className="chip" onClick={() => onSaveTemplate(brief)} title={tr('Keep this role, scope, deliverables and the system defaults as a template for new projects. Party names are not kept.')}>{tr('Save as setup template…')}</button>}<span className="sp" /><button type="button" className="chip" onClick={onCancel}>{tr('Cancel')}</button><button type="submit" className="chip primary">{tr('Save')}</button></div>
    </Modal>
  );
}
