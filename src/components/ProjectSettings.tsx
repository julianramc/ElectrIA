import { tr } from '../idioma';
import { useState } from 'react';
import { builtUpAreaOf } from '../calc/building';
import { txGenPlanOf, txGenSizeList } from '../calc/txGen';
import { txSizeChoices, type TxSizeList } from '../calc/sizeLists';
import { POINT_TEMPLATES, pointTemplateOf, STUDY_DEFAULTS, type Project, type ProjectInfo, type StudySettings } from '../types';
import { Modal } from './ui';
import { loadReferences, settingSource, type RefKey } from '../model/designReference';
import { RuleRows, newRule } from './docs/RuleRows';
import { ruleIssues } from '../model/designRules';
import { fmtDate } from '../util/format';
import { DEFAULT_BASE_MVA } from '../calc/perUnit';
import { motorsRun } from '../calc/electrical';
import { LV_VOLTAGES_V } from '../calc/transformerVoltage';
import { canTurnIntoFull, isStudyProject, SEVERAL_VOLTAGES_NOTE } from '../model/shortCircuitMode';
import TurnIntoFullDialog from './TurnIntoFullDialog';
import { SelectorOperador } from './OperadorRed';
import PerfilNormas from './PerfilNormas';
import { cablesCo, calibreDe } from '../calc/co/cables';

type SettingsTab = 'system' | 'targets' | 'forms' | 'schedule';
const SETTINGS_TABS: [SettingsTab, string][] = [['system', tr('System & limits')], ['targets', tr('Sizing targets')], ['forms', tr('Submission forms')], ['schedule', tr('Load schedule')]];
const WIRES = [1.5, 2.5, 4, 6, 10];
/** Mínimos para elegir según el perfil que se está editando (aún sin guardar), con el valor actual aunque no sea de la lista. */
const wiresFor = (p: Project, now: number) => [...new Set([...(p.perfil === 'co' ? cablesCo('cobre').slice(0, 5).map((c) => c.csaMm2) : WIRES), now])].sort((a, b) => a - b);
const wireText = (p: Project, w: number) => { const c = p.perfil === 'co' ? calibreDe(w) : undefined; return c ? `${c.calibre} ${c.unidad}` : String(w); };
const ELCB_MA = [10, 30, 100, 300];

/** Project-wide design basis: system voltage, frequency, ambient, voltage
 * drop limit, and the sizing targets used by the studies. */
export default function ProjectSettings({ project, onSave, onClose, onKeepCopy }: { project: Project; onSave: (p: Project) => void; onClose: () => void; onKeepCopy?: (study: Project) => Promise<void> }) {
  const [p, setP] = useState<Project>(project);
  const [turning, setTurning] = useState(false);
  const [tab, setTab] = useState<SettingsTab>('system');
  const study: Required<StudySettings> = { ...STUDY_DEFAULTS, ...p.studySettings };

  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP((prev) => ({ ...prev, [k]: v }));
  const setStudy = (k: keyof StudySettings, v: number) => setP((prev) => ({ ...prev, studySettings: { ...prev.studySettings, [k]: v } }));
  const setInfo = <K extends keyof ProjectInfo>(k: K, v: ProjectInfo[K]) =>
    setP((prev) => ({ ...prev, info: { ...prev.info, [k]: v === '' ? undefined : v } }));
  const info = p.info ?? {};
  const [refs] = useState(loadReferences);
  /** "From ADDC (Abu Dhabi) v2 · 5.4.8", or "Project value · … has 4 mm²", under a field the design reference sets. */
  const source = (k: RefKey) => {
    const s = settingSource(p, k, refs);
    return s && <span className={`m ref-source${s.override ? ' warn' : ''}`}>{s.text}</span>;
  };
  const ownRules = (p.designRules ?? []).filter((r) => !r.from);
  const rulesIssues = ruleIssues(ownRules);
  const refRules = (p.designRules ?? []).filter((r) => r.from);
  const setOwnRules = (rows: typeof ownRules) => setP((prev) => {
    const rules = [...(prev.designRules ?? []).filter((r) => r.from), ...rows];
    return { ...prev, designRules: rules.length ? rules : undefined };
  });
  const num = (v: string, fallback: number) => (v === '' || Number.isNaN(+v) ? fallback : +v);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!p.name.trim()) return;
    if (rulesIssues.length) { setTab('schedule'); return; }
    onSave(p);
  }

  return (
    <>
    <Modal onClose={onClose} onSubmit={submit}>
      <h3>{tr('Project settings and design basis')}</h3>
      <label className="settings-name">{tr('Project name')}<input value={p.name} required onChange={(e) => set('name', e.target.value)} /></label>
      {p.origin && <p className="m">{tr`${p.origin.kind === 'duplicate' ? tr('Duplicated') : tr('Saved as a copy')} from `}{p.origin.copiedFromName ? <b>{p.origin.copiedFromName}</b> : tr('another project')}{tr` on ${fmtDate(p.origin.copiedAt)}.`}</p>}
      {isStudyProject(project) && (
        <p className="m">
          {isStudyProject(p)
            ? <><button type="button" className="chip" disabled={!canTurnIntoFull(p)} title={tr('Show the hidden tabs, fields and strip items again; everything drawn stays')} onClick={() => setTurning(true)}>{tr('Turn into a full project')}</button>{!canTurnIntoFull(p) && <> {SEVERAL_VOLTAGES_NOTE}</>}</>
            : tr('Turned into a full project: Save settings to apply it.')}
        </p>
      )}
      <div className="tabs feeder-tabs" role="tablist">
        {SETTINGS_TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      <div className="feeder-tab-body settings-body">
      {tab === 'system' && (
        <div className="grid2">
        <div style={{ gridColumn: '1 / -1' }}><PerfilNormas proyecto={p} onCambio={setP} /></div>
        {p.perfil === 'co' && <div className="ed-operador"><SelectorOperador project={p} onChange={setP} /></div>}
        {p.perfil !== 'co' && <><label>{tr('System voltage (V, phase-phase)')}
          <select value={p.voltageV} onChange={(e) => set('voltageV', +e.target.value)}>
            {[...new Set([380, 400, 415, 440, 480, ...LV_VOLTAGES_V, p.voltageV])].sort((x, y) => x - y).map((v) => <option key={v} value={v}>{v} V</option>)}
          </select>
        </label>
        <label>{tr('Frequency')}
          <select value={p.frequencyHz} onChange={(e) => set('frequencyHz', +e.target.value)}>
            <option value={50}>{tr('50 Hz')}</option>
            <option value={60}>{tr('60 Hz')}</option>
          </select>
        </label></>}
        <label>{tr('Design ambient (°C)')}<input type="number" min="20" max="70" value={p.ambientC} onChange={(e) => set('ambientC', num(e.target.value, p.ambientC))} /></label>
        <label title={p.perfil === 'co' ? 'Cables enterrados. En blanco usa la temperatura ambiente del proyecto.' : tr('Buried cables (installation D1 / D2). Blank = IEC reference 20 °C, flagged in To do')}>{tr('Ground temperature, buried cables (°C)')}<input type="number" step="1" min="10" max="50" placeholder={p.perfil === 'co' ? tr`${p.ambientC} (ambiente)` : tr('20 (IEC reference)')} value={p.groundTempC ?? ''} onChange={(e) => set('groundTempC', e.target.value === '' ? undefined : +e.target.value)} /></label>
        {p.perfil !== 'co' && <label title={tr('Buried cables (installation D1 / D2). Blank = IEC reference 2.5 K·m/W, flagged in To do')}>{tr('Soil thermal resistivity (K·m/W)')}<input type="number" step="0.1" min="0.5" max="3" placeholder={tr('2.5 (IEC reference)')} value={p.soilResistivityKmW ?? ''} onChange={(e) => set('soilResistivityKmW', e.target.value === '' ? undefined : +e.target.value)} /></label>}
        <label>{tr('Voltage drop limit, source to load (%)')}<input type="number" step="0.5" min="1" max="10" value={p.vdLimitPct} onChange={(e) => set('vdLimitPct', num(e.target.value, p.vdLimitPct))} /></label>
        <label title={tr('Motor starting study: the largest dip at a motor\'s terminals while it starts. Blank = 15 %')}>{tr('Motor starting dip limit, motor terminals (%)')}<input type="number" step="0.5" min="1" max="30" placeholder="15" value={p.motorStartTerminalLimitPct ?? ''} onChange={(e) => set('motorStartTerminalLimitPct', e.target.value === '' ? undefined : +e.target.value)} /></label>
        <label title={tr('Motor starting study: the largest dip at a busbar while a motor starts, what the other loads on it see. Blank = 10 %')}>{tr('Motor starting dip limit, busbar (%)')}<input type="number" step="0.5" min="1" max="30" placeholder="10" value={p.motorStartBusbarLimitPct ?? ''} onChange={(e) => set('motorStartBusbarLimitPct', e.target.value === '' ? undefined : +e.target.value)} /></label>
        <label>{tr('Conductor temperature for voltage drop')}
          <select value={p.vdTempC ?? ''} onChange={(e) => set('vdTempC', e.target.value === '' ? undefined : +e.target.value)}>
            <option value="">{tr('Standard (R20 × 1.2)')}</option><option value={20}>20 °C</option><option value={70}>{tr('70 °C — PVC')}</option><option value={90}>{tr('90 °C — XLPE')}</option>
            {p.vdTempC !== undefined && ![20, 70, 90].includes(p.vdTempC) && <option value={p.vdTempC}>{p.vdTempC} °C</option>}
          </select>
        </label>
        <label title={tr('Earth fault check: instantaneous tripping needs If ≥ margin × Ia. Blank = no margin')}>{tr('Earth fault trip margin (If ÷ Ia)')}<input type="number" step="0.1" min="1" max="2" placeholder={tr('1.2 usual (blank: none)')} value={p.sensitivityMargin ?? ''} onChange={(e) => set('sensitivityMargin', e.target.value === '' ? undefined : +e.target.value)} /></label>
        <label className="row" style={{ gridColumn: '1 / -1' }} title={tr('Off: a panel\'s diversity factor sets its MD form only. On: the demand it passes up (incomer current and the boards above) is reduced by it')}>
          <input type="checkbox" checked={!!p.panelDiversityInIb} onChange={(e) => set('panelDiversityInIb', e.target.checked || undefined)} />
          {tr('Use each panel\'s diversity factor for its incomer current.')}
        </label>
        <label className="row" style={{ gridColumn: '1 / -1' }}>
          <input type="checkbox" checked={!!p.strictCableData} onChange={(e) => set('strictCableData', e.target.checked || undefined)} />
          {tr('Final design: require manufacturer cable data (every cable size needs a manufacturer and reference document in Cables.xlsx; reference values become failures).')}
        </label>
        <label className="row" style={{ gridColumn: '1 / -1' }}>
          <input type="checkbox" checked={!!p.cableDataByType} onChange={(e) => set('cableDataByType', e.target.checked || undefined)} />
          {tr('Cable data by type: calculate each cable with the data of its own type (copper or aluminium, XLPE or PVC, single-core or multicore). Off: every cable is calculated as copper / XLPE / multicore.')}
        </label>
        <label className="row" style={{ gridColumn: '1 / -1' }}>
          <input type="checkbox" checked={motorsRun(p)} onChange={(e) => set('motorContribution', e.target.checked || (p.purpose === 'shortCircuit' ? false : undefined))} />
          {tr('Fault levels: include the contribution of running motors (5 × rated current each, behind its cable; motors on a variable speed drive are left out). Off: neglected.')}
        </label>
        <label className="row" style={{ gridColumn: '1 / -1' }}>
          <input type="checkbox" checked={!!p.calc?.autoRun} onChange={(e) => set('calc', { ...p.calc, autoRun: e.target.checked })} />
          {tr('Auto-run calculations on every change (otherwise: Run / F5). Load schedule and form totals are always live.')}
        </label>
        </div>
      )}
      {tab === 'targets' && (
        <div className="grid2">
        <label>{tr('Power factor target')}<input type="number" step="0.01" min="0.8" max="1" value={study.pfTarget} onChange={(e) => setStudy('pfTarget', num(e.target.value, study.pfTarget))} /></label>
        <label>{tr('Future load growth (%)')}<input type="number" min="0" max="100" value={study.futureGrowthPct} onChange={(e) => setStudy('futureGrowthPct', num(e.target.value, study.futureGrowthPct))} /></label>
        <label title={tr('One list for the project: Tx & Gen sizing and the MV side Transformers tab offer these sizes')}>{tr('Transformer size list')}
          <select value={txGenSizeList(txGenPlanOf(p))} onChange={(e) => { const sizeList = e.target.value as TxSizeList; setP((prev) => ({ ...prev, txGen: { ...prev.txGen, sizeList } })); }}>
            {txSizeChoices(txGenSizeList(txGenPlanOf(p))).map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
        </label>
        <label>{tr('Transformer max loading (%)')}<input type="number" min="10" max="100" value={study.transformerMaxLoadingPct} onChange={(e) => setStudy('transformerMaxLoadingPct', num(e.target.value, study.transformerMaxLoadingPct))} /></label>
        <label>{tr('Generator max loading (%)')}<input type="number" min="10" max="100" value={study.generatorMaxLoadingPct} onChange={(e) => setStudy('generatorMaxLoadingPct', num(e.target.value, study.generatorMaxLoadingPct))} /></label>
        <label>{tr('Grading margin, relays (s)')}<input type="number" step="0.05" min="0.1" max="2" value={study.gradingMarginRelayS} onChange={(e) => setStudy('gradingMarginRelayS', num(e.target.value, study.gradingMarginRelayS))} /></label>
        <label>{tr('Grading margin, fuse / LV breaker (s)')}<input type="number" step="0.05" min="0.1" max="2" value={study.gradingMarginFuseS} onChange={(e) => setStudy('gradingMarginFuseS', num(e.target.value, study.gradingMarginFuseS))} /></label>
        <label>{tr('Transformer inrush (× FLC)')}<input type="number" step="1" min="4" max="20" value={study.inrushMultiple} onChange={(e) => setStudy('inrushMultiple', num(e.target.value, study.inrushMultiple))} /></label>
        <label>{tr('Inrush time (s)')}<input type="number" step="0.01" min="0.01" max="1" value={study.inrushTimeS} onChange={(e) => setStudy('inrushTimeS', num(e.target.value, study.inrushTimeS))} /></label>
        <label>{tr('Per-unit base power (MVA)')}<input type="number" min="1" step="1" placeholder={String(DEFAULT_BASE_MVA)} value={p.baseMva ?? ''} onChange={(e) => set('baseMva', Number(e.target.value) > 0 ? Number(e.target.value) : undefined)} /></label>
        </div>
      )}
      {tab === 'forms' && (
        <div className="grid2">
        <label style={{ gridColumn: '1 / -1' }}>{tr('Load schedule point columns')}
          <select value={pointTemplateOf(p).id} onChange={(e) => set('pointTemplate', e.target.value)}>
            {POINT_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>{tr('Owner')}<input value={info.owner ?? ''} onChange={(e) => setInfo('owner', e.target.value)} /></label>
        <label>{tr('Consultant')}<input value={info.consultant ?? ''} onChange={(e) => setInfo('consultant', e.target.value)} /></label>
        <label>{tr('Consultant / contractor (form footer)')}<input value={info.contractor ?? ''} onChange={(e) => setInfo('contractor', e.target.value)} /></label>
        <label>{tr('Area')}<input value={info.area ?? ''} placeholder={tr('e.g. VILLA, UAE')} onChange={(e) => setInfo('area', e.target.value)} /></label>
        <label>{tr('Project number')}<input value={info.projectNo ?? ''} maxLength={40} onChange={(e) => setInfo('projectNo', e.target.value)} /></label>
        <label>{tr('Plot no.')}<input value={info.plotNo ?? ''} onChange={(e) => setInfo('plotNo', e.target.value)} /></label>
        <label>{tr('Planned completion date')}<input value={info.plannedCompletion ?? ''} onChange={(e) => setInfo('plannedCompletion', e.target.value)} /></label>
        <label>{tr('Tel')}<input value={info.tel ?? ''} onChange={(e) => setInfo('tel', e.target.value)} /></label>
        <label>{tr('Fax')}<input value={info.fax ?? ''} onChange={(e) => setInfo('fax', e.target.value)} /></label>
        <label>{tr('Total built-up area (m²)')}<input inputMode="decimal" value={info.builtUpAreaM2 ?? ''} placeholder={builtUpAreaOf({ ...p, info: { ...info, builtUpAreaM2: undefined } })?.toString() ?? ''} title={tr('Blank: from Building information')} onChange={(e) => setInfo('builtUpAreaM2', e.target.value === '' || Number.isNaN(+e.target.value) ? undefined : +e.target.value)} /></label>
        <label>{tr('Demand factor for maximum demand')}<input inputMode="decimal" value={info.mdDemandFactor ?? ''} placeholder="0.80" onChange={(e) => setInfo('mdDemandFactor', e.target.value === '' || Number.isNaN(+e.target.value) ? undefined : +e.target.value)} /></label>
        </div>
      )}
      {tab === 'schedule' && (
        <div className="grid2">
        <label>{tr('Lighting circuits — min wire (mm²)')}
          <select value={study.minWireLightingMm2} onChange={(e) => setStudy('minWireLightingMm2', +e.target.value)}>
            {wiresFor(p, study.minWireLightingMm2).map((w) => <option key={w} value={w}>{wireText(p, w)}</option>)}
          </select>
          {source('minWireLightingMm2')}
        </label>
        <label>{tr('Lighting circuits — ELCB (mA)')}
          <select value={study.elcbLightingMa} onChange={(e) => setStudy('elcbLightingMa', +e.target.value)}>
            {ELCB_MA.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          {source('elcbLightingMa')}
        </label>
        <label>{tr('Power circuits — min wire (mm²)')}
          <select value={study.minWirePowerMm2} onChange={(e) => setStudy('minWirePowerMm2', +e.target.value)}>
            {wiresFor(p, study.minWirePowerMm2).map((w) => <option key={w} value={w}>{wireText(p, w)}</option>)}
          </select>
          {source('minWirePowerMm2')}
        </label>
        <label>{tr('Power circuits — ELCB (mA)')}
          <select value={study.elcbPowerMa} onChange={(e) => setStudy('elcbPowerMa', +e.target.value)}>
            {ELCB_MA.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          {source('elcbPowerMa')}
        </label>
        </div>
      )}
      {tab === 'schedule' && (
        <div className="settings-rules">
          <h4>{tr('Design rules for this project ')}<span className="m">{tr('— particular circuits; the most specific row wins, a project row wins a tie')}</span></h4>
          <RuleRows rows={ownRules} fixed={refRules} onChange={setOwnRules}
            empty={tr('No rules: the four values above apply to every lighting and power circuit.')} />
          {rulesIssues.length > 0 && <ul className="warn">{rulesIssues.map((i) => <li key={i}>{i}</li>)}</ul>}
          <div className="row" style={{ marginTop: 6 }}>
            <button type="button" className="chip" onClick={() => setOwnRules([...ownRules, newRule()])}>{tr('+ Add rule')}</button>
            {refRules.length > 0 && <span className="m">{tr('Greyed rows come from the design reference and are replaced when another one is applied. Your rows stay.')}</span>}
          </div>
        </div>
      )}
      </div>
      <p className="m">
        {p.perfil === 'co' ? 'Los calibres, las protecciones y la caída de tensión siguen la NTC 2050 y el RETIE. El cortocircuito usa un método simplificado de la IEC 60909, que el RETIE acepta. Lo que sigue otra norma lleva su etiqueta en la página y en los informes.' : <>{tr('Calculations follow IEC 60364 (cable sizing, protection, earthing) and a simplified, preliminary IEC 60909-based fault-level method (c max = 1.05, cable R at 20 °C, infinite MV source — not a full IEC 60909 study). Set the voltage drop limit and ambient to your authority\'s requirements. ')}{p.designReference
          ? <>{tr('Design reference: ')}<b>{p.designReference.name}</b>{tr` version ${p.designReference.version} (Standards → Design references).`}</>
          : <>{tr('Or apply a design reference (DEWA, IEC, BS 7671, ADDC, EtihadWE or your own) from Standards → Design references.')}</>}</>}
      </p>
      <div className="modal-actions">
        <span className="sp" />
        <button type="button" className="chip" onClick={onClose}>{tr('Cancel')}</button>
        <button type="submit" className="chip primary">{tr('Save settings')}</button>
      </div>
    </Modal>
    {turning && <TurnIntoFullDialog project={p} onKeepCopy={onKeepCopy} onStay={() => setTurning(false)} onConfirm={(next) => { setP(next); setTurning(false); }} />}
    </>
  );
}
