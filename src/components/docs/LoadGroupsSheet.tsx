import { tr } from '../../idioma';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ask } from '../ConfirmDialog';
import { CheckedNum } from '../ui';
import { siteSummary, siteSummaryTsv } from '../../calc/laSiteSummary';
import type { LaResult, LoadAssessment } from '../../calc/loadAssessment';
import {
  essentialState, groupIssues, groupLetter, groupTotals, groupUnits, hiddenOverrides, LA_COLUMNS, newGroup, newRow, newType, resetOverrides, rowFigures, setEssentialAll,
  typeTotals, type LaColumnKey, type LaGroup, type LaGroupKind, type LaGroupRow, type LaUnitType
} from '../../calc/loadGroups';

const f2 = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f0 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 0 });

function Num({ value, onSet, width = 58, min, max, minExclusive, title }: { value: number; onSet: (v: number) => void; width?: number; min?: number; max?: number; minExclusive?: boolean; title?: string }) {
  return <CheckedNum value={value} shown={String(+value.toFixed(3))} onSet={onSet} width={width} title={title} rule={{ min, max, minExclusive }} />;
}
function Text({ value, onSet, width = 170, label }: { value: string; onSet: (v: string) => void; width?: number; label?: string }) {
  return <input className="bi-text" style={{ width }} defaultValue={value} key={value} aria-label={label}
    onBlur={(e) => e.target.value !== value && onSet(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />;
}
function Tri({ state, onClick, label }: { state: 'all' | 'none' | 'mixed'; onClick: () => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = state === 'mixed'; }, [state]);
  return <input ref={ref} type="checkbox" checked={state === 'all'} onChange={onClick} aria-label={label} />;
}

/** Load assessment on group sheets: a Summary tab and one tab per group (villas, back of house, flats, common
 * services …). The group's power factor, demand factor and diversity factor are the defaults of its items; an
 * item that types its own is an override (right-click it to go back to the group's). Step 1 of the supply
 * chain: it only calculates the load — substations, transformers and panels come later. */
export function LoadGroupsSheet({ a, r, onChange }: { a: LoadAssessment; r: LaResult; onChange: (a: LoadAssessment) => void }) {
  const groups = a.groups ?? [];
  const hide = a.groupHide ?? [];
  const [tab, setTab] = useState<string>('summary');
  const [typeSel, setTypeSel] = useState<Record<string, string>>({});
  const gi = groups.findIndex((g) => g.id === tab);
  const g = gi >= 0 ? groups[gi] : undefined;
  const setGroups = (next: LaGroup[]) => onChange({ ...a, groups: next });
  const upd = (id: string, fn: (g: LaGroup) => LaGroup) => setGroups(groups.map((x) => (x.id === id ? fn(x) : x)));
  const vis = (k: LaColumnKey) => !hide.includes(k);
  const toggle = (k: LaColumnKey) => onChange({ ...a, groupHide: hide.includes(k) ? hide.filter((x) => x !== k) : [...hide, k] });

  const addGroup = (kind: LaGroupKind) => { const n = newGroup(groups, kind); setGroups([...groups, n]); setTab(n.id); };
  const removeGroup = async (x: LaGroup) => {
    if (groups.length <= 1) return;
    if (!(await ask(tr`Remove the group “${x.name}” and its items?`))) return;
    setGroups(groups.filter((y) => y.id !== x.id)); setTab('summary');
  };
  const copyGroup = (x: LaGroup) => {
    const n = newGroup(groups, x.kind);
    setGroups([...groups, { ...x, id: n.id, name: `${x.name} copy`, types: x.types.map((t) => newType(x, t.label, t)).map((t, i) => ({ ...t, qty: x.types[i].qty })) }]); setTab(n.id);
  };

  const tabs = (
    <div className="lg-tabs" role="tablist">
      <button className={`lg-tab${tab === 'summary' ? ' on' : ''}`} role="tab" aria-selected={tab === 'summary'} onClick={() => setTab('summary')}>{tr('Summary')}</button>
      {groups.map((x, i) => <button key={x.id} className={`lg-tab${tab === x.id ? ' on' : ''}`} role="tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)}>{groupLetter(i)} · {x.name}</button>)}
      <button className="lg-tab add" onClick={() => addGroup('units')} title={tr('A class of similar units: villas, flats, back of house')}>{tr('+ Add group')}</button>
      <button className="lg-tab add" onClick={() => addGroup('services')} title={tr('Plant that does not repeat: fire pumps, chillers, lifts')}>{tr('+ Add services group')}</button>
    </div>
  );

  if (!g) return <div>{tabs}<SummaryTab a={a} r={r} groups={groups} onOpen={setTab} onChange={onChange} /></div>;

  const letter = groupLetter(gi);
  const type = g.types.find((t) => t.id === typeSel[g.id]) ?? g.types[0];
  const setType = (fn: (t: LaUnitType) => LaUnitType) => upd(g.id, (x) => ({ ...x, types: x.types.map((t) => (t.id === type.id ? fn(t) : t)) }));
  const setRow = (rid: string, p: Partial<LaGroupRow>) => setType((t) => ({ ...t, rows: t.rows.map((x) => (x.id === rid ? { ...x, ...p } : x)) }));
  const clear = (rid: string, k: 'pf' | 'uf' | 'df' | 'density') => setType((t) => ({ ...t, rows: t.rows.map((x) => { if (x.id !== rid) return x; const { [k]: _gone, ...rest } = x; return rest; }) }));
  const tt = typeTotals(type, g), gt = groupTotals(g);
  const hiddenN = hiddenOverrides(g, hide);
  const issues = groupIssues([g]);
  const ess = essentialState(g);

  return (
    <div>
      {tabs}
      <div className="bi-actions" style={{ marginTop: 0 }}>
        <span className="m">{tr('Columns')}</span>
        {LA_COLUMNS.map((c) => <button key={c.key} className={`chip${vis(c.key) ? ' on' : ''}`} aria-pressed={vis(c.key)} onClick={() => toggle(c.key)}>{c.label}</button>)}
      </div>
      <div className="bi-actions">
        <label className="m">{tr('Group name ')}<Text value={g.name} onSet={(v) => upd(g.id, (x) => ({ ...x, name: v.trim() || x.name }))} width={150} label={tr('Group name')} /></label>
        <select className="bi-sel" value={g.kind} aria-label={tr('Group type')} onChange={(e) => upd(g.id, (x) => ({ ...x, kind: e.target.value as LaGroupKind }))}>
          <option value="units">{tr('Units (rows describe one unit, × quantity)')}</option><option value="services">{tr('Services (plant, quantity 1)')}</option>
        </select>
        <span className="sp" />
        <button className="chip" onClick={() => setType((t) => ({ ...t, rows: [...t.rows, newRow()] }))}>{tr('Add item')}</button>
        <button className="chip" title={tr('Take every item\'s own power factor, demand factor and diversity factor off, so they follow the group\'s')} onClick={() => upd(g.id, resetOverrides)}>{tr('Reset overrides')}</button>
        <button className="chip" onClick={() => copyGroup(g)}>{tr('Copy group')}</button>
        <button className="chip bad-btn" disabled={groups.length <= 1} onClick={() => void removeGroup(g)}>{tr('Remove group')}</button>
      </div>
      <div className="bi-grid" style={{ marginBottom: 10 }}>
        <label>{tr('Building')}<Text value={g.ref?.building ?? ''} onSet={(v) => upd(g.id, (x) => ({ ...x, ref: { ...x.ref, building: v || undefined } }))} width={150} label={tr('Building')} /></label>
        <label>{tr('Plots / levels')}<Text value={g.ref?.levels ?? ''} onSet={(v) => upd(g.id, (x) => ({ ...x, ref: { ...x.ref, levels: v || undefined } }))} width={150} label={tr('Plots or levels')} /></label>
        <label>{tr('Drawing reference')}<Text value={g.ref?.drawing ?? ''} onSet={(v) => upd(g.id, (x) => ({ ...x, ref: { ...x.ref, drawing: v || undefined } }))} width={150} label={tr('Drawing reference')} /></label>
      </div>
      {g.kind === 'units' && (
        <div className="lg-types">
          <span className="m">{tr('Unit types')}</span>
          {g.types.map((t) => <button key={t.id} className={`chip${t.id === type.id ? ' on' : ''}`} aria-pressed={t.id === type.id} onClick={() => setTypeSel({ ...typeSel, [g.id]: t.id })}>{t.label} × {f0(t.qty)}</button>)}
          <button className="chip" onClick={() => { const n = newType(g, undefined, type); upd(g.id, (x) => ({ ...x, types: [...x.types, n] })); setTypeSel({ ...typeSel, [g.id]: n.id }); }} title={tr('A new type that starts as a copy of this one')}>{tr('+ Add type')}</button>
          <span className="sp" />
          <label className="m">{tr('Type name ')}<Text value={type.label} onSet={(v) => setType((t) => ({ ...t, label: v.trim() || t.label }))} width={110} label={tr('Type name')} /></label>
          <label className="m">{tr('Quantity ')}<Num value={type.qty} onSet={(v) => setType((t) => ({ ...t, qty: Math.max(0, Math.round(v)) }))} width={56} min={0} /></label>
          <button className="chip bad-btn" disabled={g.types.length <= 1} onClick={() => { upd(g.id, (x) => ({ ...x, types: x.types.filter((t) => t.id !== type.id) })); setTypeSel({ ...typeSel, [g.id]: g.types.find((t) => t.id !== type.id)!.id }); }}>{tr('Remove type')}</button>
        </div>
      )}
      {issues.length > 0 && <div className="warn" role="alert">{issues.map((x) => x.text).join('; ')}</div>}
      <div style={{ overflowX: 'auto' }}>
        <table className="lg-table">
          <thead><tr>
            <th>{tr('Item')}</th><th>{tr('Description')}</th>
            {vis('area') && <><th>{tr('Area m²')}</th><th>{tr('Load density')}</th><th>{tr('Unit')}</th></>}
            <th>{tr('Total power kW')}</th>
            {vis('pf') && <th className="ctl">{tr('Power factor')}</th>}
            {vis('kva') && <th>{tr('Total power kVA')}</th>}
            {vis('uf') && <th className="ctl">{tr('Demand factor')}</th>}
            <th>{tr('Demanded kVA')}</th>
            {vis('df') && <th className="ctl">{tr('Diversity factor')}</th>}
            <th>{tr('Diversified kVA')}</th><th>{tr('Total diversified kVA')}</th>
            {vis('ess') && <><th className="ctl">{tr('Essential load (% on generator)')}</th><th>{tr('Essential kVA')}</th></>}
            {vis('rem') && <th>{tr('Remarks')}</th>}
          </tr></thead>
          <tbody>
            <tr className="lg-gv">
              <td>{letter}</td>
              <td className="l">{tr`${g.name.toUpperCase()} — group values`}{hiddenN > 0 && <span className="warn">{tr` · ${hiddenN} override${hiddenN === 1 ? '' : 's'} hidden`}</span>}</td>
              {vis('area') && <td colSpan={3} className="l m">{tr('density per item')}</td>}
              <td />
              {vis('pf') && <td><Num value={g.pf} onSet={(v) => upd(g.id, (x) => ({ ...x, pf: v }))} min={0} max={1} minExclusive title={tr('Power factor of the items that do not set their own')} /></td>}
              {vis('kva') && <td />}
              {vis('uf') && <td><Num value={g.uf} onSet={(v) => upd(g.id, (x) => ({ ...x, uf: v }))} min={0} max={1} title={tr('Demand factor of the items that do not set their own')} /></td>}
              <td />
              {vis('df') && <td><Num value={g.df} onSet={(v) => upd(g.id, (x) => ({ ...x, df: v }))} min={0} max={1} title={tr('Diversity factor of the items that do not set their own')} /></td>}
              <td /><td />
              {vis('ess') && <><td><Tri state={ess} label={tr('Mark every item essential')} onClick={() => upd(g.id, (x) => setEssentialAll(x, ess === 'all' ? 0 : 100))} /> {ess === 'mixed' ? 'mixed' : ''}</td><td /></>}
              {vis('rem') && <td />}
            </tr>
            {type.rows.map((row, ri) => {
              const f = rowFigures(row, g);
              const byDensity = row.density !== undefined;
              const cell = (k: 'pf' | 'uf' | 'df', min: number, max: number, exclusive = false) => (
                <td className={row[k] !== undefined ? 'ovr' : 'inh'} title={row[k] !== undefined ? tr('Your own value — right-click to go back to the group\'s') : tr('The group\'s value — type to override')}
                  onContextMenu={(e) => { if (row[k] !== undefined) { e.preventDefault(); clear(row.id, k); } }}>
                  <Num value={f[k]} onSet={(v) => setRow(row.id, { [k]: v })} min={min} max={max} minExclusive={exclusive} />
                </td>
              );
              return (
                <tr key={row.id}>
                  <td>{letter}.{ri + 1}</td>
                  <td className="l"><Text value={row.label} onSet={(v) => setRow(row.id, { label: v })} width={220} label={tr('Description')} /></td>
                  {vis('area') && <>
                    <td>{byDensity ? <Num value={row.area ?? 0} onSet={(v) => setRow(row.id, { area: v })} min={0} width={64} /> : ''}</td>
                    <td>{byDensity ? <Num value={row.density ?? 0} onSet={(v) => setRow(row.id, { density: v })} min={0} width={56} /> : ''}</td>
                    <td><select className="bi-sel" value={byDensity ? 'wm2' : 'kw'} aria-label={tr('Unit')}
                      onChange={(e) => e.target.value === 'wm2' ? setRow(row.id, { area: row.area ?? 0, density: row.density ?? 0 }) : setType((t) => ({ ...t, rows: t.rows.map((x) => { if (x.id !== row.id) return x; const { area: _a, density: _d, ...rest } = x; return { ...rest, kw: +f.kw.toFixed(3) }; }) }))}>
                      <option value="wm2">W/m²</option><option value="kw">{tr('kW')}</option></select></td>
                  </>}
                  <td className={byDensity ? 'c' : ''}>{byDensity ? f2(f.kw) : <Num value={row.kw ?? 0} onSet={(v) => setRow(row.id, { kw: v })} min={0} width={64} />}</td>
                  {vis('pf') && cell('pf', 0, 1, true)}
                  {vis('kva') && <td className="c">{f2(f.kva)}</td>}
                  {vis('uf') && cell('uf', 0, 1)}
                  <td className="c">{f2(f.demandKva)}</td>
                  {vis('df') && cell('df', 0, 1)}
                  <td className="c">{f2(f.diversifiedKva)}</td>
                  {ri === 0 && <td className="lg-m" rowSpan={type.rows.length}>{f2(tt.diversifiedKva)}</td>}
                  {vis('ess') && <>
                    <td className={row.essentialPct ? 'ovr' : 'inh'}>
                      <input type="checkbox" checked={!!row.essentialPct} aria-label={tr`${row.label} essential`} onChange={(e) => setRow(row.id, { essentialPct: e.target.checked ? 100 : undefined })} />
                      {row.essentialPct ? <> <Num value={row.essentialPct} onSet={(v) => setRow(row.id, { essentialPct: v > 0 ? v : undefined })} min={0} max={100} width={44} /> %</> : ' —'}
                    </td>
                    <td className="c">{row.essentialPct ? f2(f.essentialKva) : ''}</td>
                  </>}
                  {vis('rem') && <td className="l"><Text value={row.remarks ?? ''} onSet={(v) => setRow(row.id, { remarks: v || undefined })} width={120} label={tr('Remarks')} /> <button className="icon-btn" title={tr('Remove item')} aria-label={tr`Remove ${row.label}`} onClick={() => setType((t) => ({ ...t, rows: t.rows.filter((x) => x.id !== row.id) }))}><X size={14} aria-hidden /></button></td>}
                  {!vis('rem') && <td className="l"><button className="icon-btn" title={tr('Remove item')} aria-label={tr`Remove ${row.label}`} onClick={() => setType((t) => ({ ...t, rows: t.rows.filter((x) => x.id !== row.id) }))}><X size={14} aria-hidden /></button></td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <table className="lg-res"><tbody>
        <tr className="hi"><td><b>{tr`Sub total — ${letter} · one ${g.kind === 'units' ? type.label : g.name}`}</b></td><td className="v">{f2(tt.diversifiedKva)}</td><td className="u">{tr('kVA')}</td></tr>
        <tr><td>{tr('Same, in kW (each item at its own power factor)')}</td><td className="v">{f2(tt.demandKw)}</td><td className="u">{tr('kW')}</td></tr>
        {vis('ess') && <tr><td>{tr('Essential load on the standby generator')}</td><td className="v">{f2(tt.essentialKva)}</td><td className="u">{tr('kVA')}</td></tr>}
        {g.kind === 'units' && (groupUnits(g) !== type.qty || type.qty !== 1) && <>
          <tr className="hi"><td><b>{tr`Group total — ${letter} · ${f0(groupUnits(g))} unit${groupUnits(g) === 1 ? '' : 's'}`}</b></td><td className="v">{f2(gt.diversifiedKva)}</td><td className="u">{tr('kVA')}</td></tr>
          {vis('ess') && <tr><td>{tr('Essential load of the group')}</td><td className="v">{f2(gt.essentialKva)}</td><td className="u">{tr('kVA')}</td></tr>}
        </>}
      </tbody></table>
      <p className="lg-hint">{tr('Group values (amber-topped row) are the defaults of every item. An item that types its own power factor, demand factor or diversity factor keeps it (bold, amber edge); right-click it to go back to the group\'s. A hidden column still applies its values.')}</p>
    </div>
  );
}

function SummaryTab({ a, r, groups, onOpen, onChange }: { a: LoadAssessment; r: LaResult; groups: LaGroup[]; onOpen: (id: string) => void; onChange: (a: LoadAssessment) => void }) {
  const x = siteSummary({ ...a, groups }, r);
  const [copied, setCopied] = useState(false);
  const setSupply = (patch: Partial<LoadAssessment['supply']>) => onChange({ ...a, supply: { ...a.supply, ...patch } });
  const copy = () => { void navigator.clipboard?.writeText(siteSummaryTsv(x)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => undefined); };
  const pct = (v: number) => `${Math.round(v * 100)} %`;
  const tail = (label: string, value: React.ReactNode, unit: string, note = '', hi = false) => (
    <tr className={hi ? 'lg-gv' : undefined}><td colSpan={10} className="l">{label}</td><td className={hi ? undefined : 'c'}>{value}</td><td className="l">{unit}</td><td colSpan={3} className="l">{note}</td></tr>
  );
  return (
    <div>
      <div style={{ marginBottom: 6 }}><button className="chip" onClick={copy} title={tr('Copies the table as tab-separated text: paste it into Excel')}>{copied ? tr('Copied') : tr('Copy as Excel')}</button></div>
      <div style={{ overflowX: 'auto' }}>
        <table className="lg-table">
          <thead><tr><th>{tr('Ref')}</th><th>{tr('Group')}</th><th>{tr('Kind')}</th><th>{tr('Quantity')}</th><th>{tr('Connected kW')}</th><th>{tr('Power factor')}</th><th>{tr('Connected kVA')}</th><th>{tr('Demand factor')}</th><th>{tr('Demanded kVA')}</th><th>{tr('Diversity factor')}</th><th>{tr('Diversified kVA')}</th><th>{tr('Essential %')}</th><th>{tr('Essential kVA')}</th><th>{tr('Share of site')}</th><th>{tr('Remarks')}</th></tr></thead>
          <tbody>
            {x.lines.map((l) => (
              <tr key={l.groupId}>
                <td>{l.ref}</td>
                <td className="l"><button className="linkish" onClick={() => onOpen(l.groupId)}>{l.name}</button></td>
                <td>{l.kind === 'units' ? tr('Units') : tr('Services')}</td>
                <td className="c">{f0(l.quantity)}</td><td className="c">{f0(l.kw)}</td><td className="c">{f2(l.pf)}</td><td className="c">{f0(l.kva)}</td>
                <td className="c">{f2(l.uf)}</td><td className="c">{f0(l.demandKva)}</td><td className="c">{f2(l.df)}</td><td className="c">{f0(l.diversifiedKva)}</td>
                <td className="c">{pct(l.essentialPct)}</td><td className="c">{f0(l.essentialKva)}</td><td className="c">{pct(l.share)}</td>
                <td className="l"><Text value={l.remarks} width={190} label={tr('Remarks')} onSet={(v) => onChange({ ...a, groups: groups.map((y) => (y.id === l.groupId ? { ...y, remarks: v || undefined } : y)) })} /></td>
              </tr>
            ))}
            <tr className="lg-gv"><td>Σ</td><td className="l">{tr('All groups')}</td><td /><td />
              <td>{f0(x.total.kw)}</td><td>{f2(x.total.pf)}</td><td>{f0(x.total.kva)}</td><td>{f2(x.total.uf)}</td><td>{f0(x.total.demandKva)}</td><td>{f2(x.total.df)}</td><td>{f0(x.total.diversifiedKva)}</td>
              <td>{pct(x.total.essentialPct)}</td><td>{f0(x.total.essentialKva)}</td><td>{pct(x.total.share)}</td><td /></tr>
            {tail(tr('Site coincidence factor (between groups)'), <Num value={x.coincidence} min={0} max={1} minExclusive onSet={(v) => setSupply({ coincidence: v })} title={tr('Between 0 and 1')} />, '', tr('typed · the supply settings value'))}
            {tail(tr('Spare / future growth'), <Num value={x.sparePct} min={0} onSet={(v) => setSupply({ sparePct: v })} />, '%', 'typed')}
            {tail(tr('Site maximum demand'), f0(x.mdKva), 'kVA', tr('Σ diversified × coincidence × (1 + spare): the total the transformer stage starts from'), true)}
            {tail(tr('Site maximum demand'), f0(x.mdKw), 'kW', tr('each item at its own power factor'))}
            {tail(tr('Site power factor'), f2(x.pf), '')}
            {tail(tr`Rated current at ${f0(x.voltage)} V`, f0(x.currentA), 'A', 'three-phase')}
            {tail(tr('Essential load (generator basis)'), f0(x.essentialKva), 'kVA', tr('from the Essential marks'))}
            {tail(tr`Generator required (× margin ${f2(x.genMargin)})`, f0(x.generatorKva), 'kVA')}
          </tbody>
        </table>
      </div>
      <p className="lg-hint">{tr('The group lines follow the group sheets: change a factor there. The coincidence factor and the spare are typed here. Splitting the load between transformers, substations and LV panels are the next stages.')}</p>
    </div>
  );
}
