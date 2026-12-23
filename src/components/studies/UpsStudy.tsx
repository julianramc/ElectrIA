import { tr } from '../../idioma';
import { X } from 'lucide-react';
import { ask } from '../ConfirmDialog';
import { useState } from 'react';
import type { Project } from '../../types';
import { LI_MODULE_AH, sizeUps, UPS_DEFAULTS, VRLA_BLOCK_AH, DC_VOLTAGES, UPS_FILTER_KVAR_PCT, GEN_LEADING_KVAR_PCT, type BatteryChem, type UpsLoad, type UpsSystem } from '../../calc/ups';
import { STANDARD_UPS_KVA } from '../../calc/sizing';
import { boardsInSupplyOrder } from '../../calc/summary';
import { buildUpsReportHtml } from '../../docs/upsSolarReport';
import { safeFileName, savePdf } from '../../util/files';
import { NumField, Page } from '../ui';
import { txt } from '../../util/format';

const f1 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
const f0 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 0 });
let seq = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** UPS and battery sizing: one card per UPS, fed from a UPS board of the
 * SLD (its demand) or from a list of loads. */
export default function UpsStudy({ project, onChange, onStatus }: {
  project: Project;
  onChange: (p: Project, step?: boolean) => void;
  onStatus: (m: string) => void;
}) {
  const list = project.upsSystems ?? [];
  const set = (next: UpsSystem[], step = false) => onChange({ ...project, upsSystems: next }, step);
  const patch = (id: string, p: Partial<UpsSystem>, step = false) => set(list.map((s) => (s.id === id ? { ...s, ...p } : s)), step);
  const upsBoards = project.boards.filter((b) => b.kind === 'UPS');
  const [busy, setBusy] = useState(false);

  function fromBoards() {
    const missing = upsBoards.filter((b) => !list.some((s) => s.boardId === b.id));
    if (!missing.length) return onStatus(upsBoards.length ? tr('Every UPS board already has a UPS here') : tr('No UPS boards on the SLD — drop a "UPS" board on a busbar, or add a UPS with a load list'));
    set([...list, ...missing.map((b) => ({ ...UPS_DEFAULTS, id: newId('ups'), name: b.id, boardId: b.id }))], true);
    onStatus(tr`Added ${missing.length} UPS from the SLD: ${missing.map((b) => b.id).join(', ')}`);
  }
  function add() {
    let n = list.length + 1;
    while (list.some((s) => s.name === `UPS-${n}`)) n++;
    set([...list, { ...UPS_DEFAULTS, id: newId('ups'), name: `UPS-${n}`, loads: [{ id: newId('l'), name: tr('Load'), qty: 1, w: 1000, pf: 0.9 }] }], true);
  }
  async function exportPdf() {
    setBusy(true);
    try {
      const m = await savePdf(tr`${safeFileName(project.name)} - UPS and battery sizing.pdf`, buildUpsReportHtml(project, list), { pageSize: 'A4', landscape: false, cssPages: true }, { output: 'upsReport', project });
      if (m) onStatus(m);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page
      title={tr('UPS & battery sizing')}
      intro={tr('UPS rating from the load (a UPS board\'s demand on the SLD, or a list of loads) with growth and the design loading — covering both kVA and kW. Battery sizing uses an Ah estimate or entered manufacturer constant-power data, with ageing, temperature and design margin. Lithium options include SOC reserve and BMS current; charger inputs provide a recharge estimate.')}
      actions={
        <>
          <button className="chip" onClick={fromBoards}>{tr('From UPS boards')}</button>
          <button className="chip" onClick={add}>{tr('+ UPS')}</button>
          <button className="chip primary" disabled={busy || !list.length} onClick={exportPdf}>{busy ? tr('Exporting…') : tr('Export PDF')}</button>
        </>
      }
    >
      {list.map((s) => <UpsCard key={s.id} project={project} s={s} upsBoardIds={upsBoards.map((b) => b.id)}
        onPatch={(p, step) => patch(s.id, p, step)}
        onRemove={async () => (await ask(tr`Remove ${s.name}?`)) && set(list.filter((x) => x.id !== s.id), true)}
        onApply={(kva) => {
          onChange({ ...project, boards: project.boards.map((b) => (b.id === s.boardId ? { ...b, upsKva: kva } : b)) }, true);
          onStatus(tr`${s.boardId}: UPS set to ${kva} kVA on the SLD`);
        }} />)}
      {!list.length && (
        <div className="tray-empty">
          <p className="m">{tr('No UPS yet. ')}<b>{tr('From UPS boards')}</b>{tr(' takes each UPS board of the SLD with its load, or add one with a list of loads.')}</p>
          <button className="chip primary" onClick={fromBoards}>{tr('From UPS boards')}</button> <button className="chip" onClick={add}>{tr('+ UPS')}</button>
        </div>
      )}
    </Page>
  );
}

function UpsCard({ project, s, upsBoardIds, onPatch, onRemove, onApply }: {
  project: Project;
  s: UpsSystem;
  upsBoardIds: string[];
  onPatch: (p: Partial<UpsSystem>, step?: boolean) => void;
  onRemove: () => void;
  onApply: (kva: number) => void;
}) {
  const r = sizeUps(project, s);
  const board = project.boards.find((b) => b.id === s.boardId);
  const setLoad = (id: string, p: Partial<UpsLoad>) => onPatch({ loads: s.loads.map((l) => (l.id === id ? { ...l, ...p } : l)) });
  const boards = boardsInSupplyOrder(project);
  const chem = (c: BatteryChem) => onPatch(c === 'vrla' ? { chem: c, blockV: 12, endCellV: 1.75 } : { chem: c, blockV: 51.2, endCellV: undefined, powerTable: undefined }, true);

  return (
    <section className="dm-card">
      <div className="dm-head">
        <label>{tr('UPS')}<input key={`n-${s.name}`} defaultValue={s.name} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== s.name && onPatch({ name: e.target.value.trim() }, true)} /></label>
        <label>{tr('Load from')}
          <select value={s.boardId ?? ''} onChange={(e) => onPatch({ boardId: e.target.value || undefined }, true)}>
            <option value="">{tr('A list of loads')}</option>
            {boards.map((b) => <option key={b.id} value={b.id}>{tr`${b.id}${upsBoardIds.includes(b.id) ? tr(' (UPS board)') : ''} — its demand`}</option>)}
          </select>
        </label>
        <span className="sp" />
        <button className="icon-btn" title={tr`Remove ${s.name}`} onClick={onRemove} aria-label={tr`Remove ${s.name}`}><X size={14} aria-hidden /></button>
      </div>

      {!s.boardId && (
        <table className="schedule ups-loads">
          <thead><tr><th className="l">{tr('Load')}</th><th>{tr('Qty')}</th><th>{tr('W each')}</th><th>{tr('VA each')}</th><th>{tr('PF')}</th><th>{tr('Total kW')}</th><th /></tr></thead>
          <tbody>
            {s.loads.map((l) => {
              const pf = l.pf ?? 0.9;
              return (
                <tr key={l.id}>
                  <td><input key={`ln-${l.name}`} defaultValue={l.name} onBlur={(e) => e.target.value !== l.name && setLoad(l.id, { name: e.target.value })} /></td>
                  <td><NumField label="" value={l.qty} width={50} min={0} onSet={(v) => setLoad(l.id, { qty: v ?? 1 })} /></td>
                  <td><NumField label="" value={l.w} width={70} optional placeholder={l.va ? f0(l.va * pf) : ''} onSet={(v) => setLoad(l.id, { w: v })} /></td>
                  <td><NumField label="" value={l.va} width={70} optional placeholder={l.w ? f0(l.w / pf) : ''} onSet={(v) => setLoad(l.id, { va: v })} /></td>
                  <td><NumField label="" value={l.pf} width={50} optional placeholder="0.9" min={0.1} max={1} onSet={(v) => setLoad(l.id, { pf: v })} /></td>
                  <td>{txt.power(((l.w ?? (l.va ?? 0) * pf) * l.qty) / 1000)}</td>
                  <td><button className="icon-btn" title={tr('Remove')} onClick={() => onPatch({ loads: s.loads.filter((x) => x.id !== l.id) }, true)} aria-label={tr('Remove')}><X size={14} aria-hidden /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {!s.boardId && <div><button className="chip" onClick={() => onPatch({ loads: [...s.loads, { id: newId('l'), name: tr('Load'), qty: 1, w: 500, pf: 0.9 }] }, true)}>{tr('+ Load')}</button></div>}

      <div className="ups-settings">
        <NumField label={tr('Growth')} unit="%" value={s.growthPct} width={55} min={0} onSet={(v) => onPatch({ growthPct: v ?? 0 })} />
        <NumField label={tr('Max loading')} unit="%" value={s.maxLoadingPct} width={55} min={10} max={100} onSet={(v) => onPatch({ maxLoadingPct: v ?? 80 })} />
        <NumField label={tr('UPS output PF')} value={s.outputPf} width={55} min={0.5} max={1} onSet={(v) => onPatch({ outputPf: v ?? 0.9 })} />
        <NumField label={tr('Input filter')} unit="kvar leading" value={s.inputFilterKvar} optional placeholder={tr`${UPS_FILTER_KVAR_PCT} % of UPS kVA`} width={55} min={0} title={tr('Leading kvar of the UPS input filter at light load, from the datasheet. Blank = the typical figure')} onSet={(v) => onPatch({ inputFilterKvar: v })} />
        <NumField label={tr('Generator absorbs')} unit="% leading" value={s.genLeadingPct} optional placeholder={String(GEN_LEADING_KVAR_PCT)} width={55} min={0} max={100} title={tr('Leading kvar the standby generator absorbs, % of its kVA, from its reactive capability curve. Blank = the typical figure')} onSet={(v) => onPatch({ genLeadingPct: v })} />
        <NumField label={tr('Inverter efficiency')} unit="%" value={+(s.inverterEff * 100).toFixed(1)} width={55} min={50} max={100} onSet={(v) => onPatch({ inverterEff: (v ?? 94) / 100 })} />
        <NumField label={tr('Backup time')} unit="min" value={s.autonomyMin} width={55} min={1} onSet={(v) => onPatch({ autonomyMin: v ?? 15 })} />
        <label className="nf"><span>{tr('Battery')}</span>
          <select value={s.chem} onChange={(e) => chem(e.target.value as BatteryChem)}>
            <option value="vrla">{tr('VRLA lead-acid')}</option>
            <option value="li-ion">{tr('Lithium-ion (LFP)')}</option>
          </select>
        </label>
        <label className="nf"><span>{tr('DC bus')}</span>
          <select value={s.dcVoltage} onChange={(e) => onPatch({ dcVoltage: +e.target.value }, true)}>
            {[...new Set([...DC_VOLTAGES, s.dcVoltage])].sort((a, b) => a - b).map((v) => <option key={v} value={v}>{v} V</option>)}
          </select>
        </label>
        <NumField label={s.chem === 'vrla' ? tr('Block voltage') : tr('Module voltage')} unit="V" value={s.blockV} width={55} min={1} onSet={(v) => onPatch({ blockV: v ?? 12 })} />
        {s.chem === 'vrla' && <NumField label={tr('End voltage / cell')} unit="V" value={s.endCellV} width={55} min={1.6} max={1.9} onSet={(v) => onPatch({ endCellV: v ?? 1.75 })} />}
        <NumField label={tr('Capacity at this rate')} unit="% C10" value={s.rateCapacityPct} optional placeholder={f0(r.rate * 100)} width={55} title={tr('Blank = typical figure for the backup time; enter the manufacturer\'s')} onSet={(v) => onPatch({ rateCapacityPct: v })} />
        <NumField label={tr('Ageing factor')} value={s.ageing} width={55} min={1} onSet={(v) => onPatch({ ageing: v ?? 1.25 })} />
        <NumField label={tr('Temperature factor')} value={s.tempFactor} width={55} min={0.8} onSet={(v) => onPatch({ tempFactor: v ?? 1 })} title={tr('1.0 at 25 °C; e.g. 1.11 at 15 °C (IEEE 485)')} />
        <NumField label={tr('Design margin')} value={s.designMargin} width={55} min={1} onSet={(v) => onPatch({ designMargin: v ?? 1.1 })} />
      </div>

      {s.chem === 'vrla' && <details open={!!s.powerTable}>
        <summary>{tr('Manufacturer constant-power table (W per block)')}</summary>
        <label><input type="checkbox" checked={!!s.powerTable} onChange={e => onPatch({ powerTable: e.target.checked ? { model: '', source: '', blockAh: 100, blockV: s.blockV, endCellV: s.endCellV ?? 1.75, temperatureC: 25, points: [] } : undefined }, true)} />{tr(' Use exact model data instead of generic Ah sizing')}</label>
        {s.powerTable && <>
          <div className="ups-settings">
            <label>{tr('Battery model')}<input value={s.powerTable.model} onChange={e => onPatch({ powerTable: { ...s.powerTable!, model: e.target.value } })} /></label>
            <label>{tr('Datasheet source / revision')}<input value={s.powerTable.source} onChange={e => onPatch({ powerTable: { ...s.powerTable!, source: e.target.value } })} /></label>
            {(['blockAh', 'blockV', 'endCellV', 'temperatureC'] as const).map(key => <NumField key={key} label={{ blockAh: tr('Model capacity (Ah)'), blockV: tr('Table block voltage (V)'), endCellV: tr('Table end voltage / cell (V)'), temperatureC: tr('Table temperature (°C)') }[key]} value={s.powerTable![key]} onSet={v => onPatch({ powerTable: { ...s.powerTable!, [key]: v ?? 0 } })} />)}
          </div>
          <table className="schedule"><thead><tr><th>{tr('Duration (min)')}</th><th>{tr('Watts per block')}</th><th /></tr></thead><tbody>{s.powerTable.points.map((point, i) => <tr key={i}><td><NumField label="" value={point.minutes} onSet={v => onPatch({ powerTable: { ...s.powerTable!, points: s.powerTable!.points.map((p, j) => j === i ? { ...p, minutes: v ?? 0 } : p) } })} /></td><td><NumField label="" value={point.wattsPerBlock} onSet={v => onPatch({ powerTable: { ...s.powerTable!, points: s.powerTable!.points.map((p, j) => j === i ? { ...p, wattsPerBlock: v ?? 0 } : p) } })} /></td><td><button className="chip" onClick={() => onPatch({ powerTable: { ...s.powerTable!, points: s.powerTable!.points.filter((_, j) => j !== i) } }, true)}>{tr('Remove row')}</button></td></tr>)}</tbody></table>
          <button className="chip" onClick={() => onPatch({ powerTable: { ...s.powerTable!, points: [...s.powerTable!.points, { minutes: (s.powerTable!.points[s.powerTable!.points.length - 1]?.minutes ?? 0) + 15, wattsPerBlock: 0 }] } }, true)}>{tr('+ Discharge row')}</button>
          <p className="m">{tr('Enter at least two rows in increasing duration. Use W/block from one model at the stated end voltage and temperature. Between durations the longer-duration row is used; values outside the table are rejected.')}</p>
        </>}
      </details>}
      {s.chem === 'li-ion' && <div className="ups-settings">
        <NumField label={tr('Starting SOC')} unit="%" value={s.startSocPct ?? 100} min={0} max={100} onSet={v => onPatch({ startSocPct: v ?? 100 })} />
        <NumField label={tr('Minimum SOC reserve')} unit="%" value={s.minSocPct ?? 0} min={0} max={100} onSet={v => onPatch({ minSocPct: v ?? 0 })} />
        <NumField label={tr('Module end voltage')} unit="V" optional value={s.endModuleV} placeholder={f1(s.blockV * 2.8 / 3.2)} onSet={v => onPatch({ endModuleV: v })} />
        <NumField label={tr('BMS continuous current / string')} unit="A" optional value={s.bmsDischargeA} onSet={v => onPatch({ bmsDischargeA: v })} title={tr('Parallel strings share current equally. Verify permitted series and parallel module counts with the manufacturer.')} />
      </div>}
      <details open={!!s.surge}><summary>{tr('Inverter starting-load / overload check')}</summary>
        <label><input type="checkbox" checked={!!s.surge} onChange={e => onPatch({ surge: e.target.checked ? { source: '' } : undefined }, true)} />{tr(' Check coincident starting demand')}</label>
        {s.surge && <><div className="ups-settings">
          <label>{tr('Inverter model / overload datasheet')}<input value={s.surge.source} onChange={e => onPatch({ surge: { ...s.surge!, source: e.target.value } })} /></label>
          {(['totalKw', 'totalKva', 'durationSeconds', 'ratedKw', 'ratedKva', 'ratedSeconds'] as const).map(key => <NumField key={key} label={{ totalKw: tr('Total starting kW'), totalKva: tr('Total starting kVA'), durationSeconds: tr('Starting duration (s)'), ratedKw: tr('Inverter peak kW'), ratedKva: tr('Inverter peak kVA'), ratedSeconds: tr('Supported peak duration (s)') }[key]} optional value={s.surge![key]} min={0} onSet={v => onPatch({ surge: { ...s.surge!, [key]: v } })} />)}
        </div><p className="m">{tr('Enter the total simultaneous starting demand, including loads already running. Growth is applied once. Use power and duration from the same overload duty for the selected inverter model; this does not change the continuous UPS selection.')}</p></>}
      </details>
      <details><summary>{tr('Charger and recharge estimate')}</summary><div className="ups-settings">
        <NumField label={tr('Total charger output')} unit="A" optional value={s.chargerCurrentA} onSet={v => onPatch({ chargerCurrentA: v })} />
        <NumField label={tr('Concurrent shared DC load')} unit="A" value={s.rechargeLoadA ?? 0} onSet={v => onPatch({ rechargeLoadA: v ?? 0 })} />
        <NumField label={tr('Recharge starting SOC')} unit="%" value={s.rechargeFromSocPct ?? 20} onSet={v => onPatch({ rechargeFromSocPct: v ?? 20 })} />
        <NumField label={tr('Recharge target SOC')} unit="%" value={s.rechargeToSocPct ?? 100} onSet={v => onPatch({ rechargeToSocPct: v ?? 100 })} />
        <NumField label={tr('Charge efficiency')} unit="%" value={s.chargeEfficiencyPct ?? 95} onSet={v => onPatch({ chargeEfficiencyPct: v ?? 95 })} />
        <NumField label={tr('Absorption / taper allowance')} unit="h" value={s.absorptionHours ?? 0} onSet={v => onPatch({ absorptionHours: v ?? 0 })} />
      </div><p className="m">{tr('Bulk estimate at constant current plus your absorption allowance. Confirm battery charging limits and the charger profile.')}</p></details>
      <div className="plan-cards">
        <div><span>{tr`Load${board ? tr` (${board.id} demand)` : ''}`}</span><b>{tr`${txt.power(r.loadKva)} kVA · ${txt.power(r.loadKw)} kW`}</b><small>{tr`with growth, at ${s.maxLoadingPct} %: ${txt.power(r.designKva)} kVA · ${txt.power(r.designKw)} kW`}</small></div>
        <div><span>{tr('UPS rating')}</span><b className={r.upsKva ? '' : 'bad'}>{r.upsKva ? tr`${r.upsKva} kVA · ${txt.plain(r.upsKw!, 1)} kW` : tr`> ${STANDARD_UPS_KVA[STANDARD_UPS_KVA.length - 1]} kVA`}</b><small>{r.loadingPct !== undefined ? tr`${txt.loading(r.loadingPct)} % loaded today (${r.loadingBy} limit) · ${txt.loading(r.loadingKvaPct!)} % of kVA · ${txt.loading(r.loadingKwPct!)} % of kW` : ''}</small></div>
        <div><span>{tr`Battery${r.busMismatch ? tr` — ${+r.stringV.toFixed(2)} V string, not ${s.dcVoltage} V` : ''}`}</span><b className={r.busMismatch || r.batteryIssue ? 'bad' : ''}>{r.busMismatch ? tr('Not valid: ') : ''}{r.blockAh ? tr`${r.strings > 1 ? `${r.strings} × ` : ''}${r.blocksPerString} × ${s.blockV} V ${r.blockAh} Ah` : '—'}</b><small>{tr`${r.totalBlocks} ${s.chem === 'vrla' ? tr('blocks') : tr('modules')} · ${txt.energy(r.energyKwh)} kWh · ${r.batteryBasis === 'manufacturer table' ? tr`${r.tableWattsPerBlock ?? '—'} W/block at ${r.tableMinutes ?? '—'} min` : tr`needs ${f1(r.requiredAh)} Ah`}`}</small></div>
        <div><span>{tr('Backup with this battery')}</span><b className={!r.busMismatch && !r.batteryIssue && r.runtimeMin !== undefined && r.runtimeMin >= s.autonomyMin ? 'ok' : 'bad'}>{r.runtimeMin !== undefined ? tr`${f0(r.runtimeMin)} min` : '—'}</b><small>{tr`required ${s.autonomyMin} min`}</small></div>
        <div><span>{tr('DC side')}</span><b>{tr`${txt.current(r.dcCurrentMaxA)} A max`}</b><small className={r.dcBreakerNoFit ? 'bad' : ''}>{tr`${txt.power(r.dcKw)} kW from the battery · ${r.dcBreakerNoFit ? tr`No suitable DC breaker in the list — ${txt.current(r.dcBreakerRequiredA)} A needed, largest ${r.dcBreakerMaxA} A` : r.dcBreakerA ? tr`battery-bus DC breaker ${r.dcBreakerA} A` : tr('no DC breaker (no load)')}`}</small></div>
        {s.surge && <div><span>{tr('Inverter surge check')}</span><b className={r.surge.status === 'pass' ? 'ok' : r.surge.status === 'fail' ? 'bad' : ''}>{r.surge.status}</b><small>{r.surge.kw !== undefined ? tr`${txt.power(r.surge.kw)} kW · ${txt.power(r.surge.kva!)} kVA with growth · ` : ''}{r.surge.issue}</small></div>}
        {s.chem === 'li-ion' && <div><span>{tr('Usable SOC / BMS')}</span><b>{tr`${f0(r.usableFraction * 100)} % · ${txt.energy(r.usableEnergyKwh)} kWh nominal`}</b><small>{tr`${txt.current(r.stringCurrentA)} A per string · ${r.bmsOk === undefined ? tr('BMS not checked') : r.bmsOk ? tr('continuous current within limit') : tr('BMS check failed')}`}</small></div>}
        {s.chargerCurrentA !== undefined && <div><span>{tr('Recharge estimate')}</span><b className={r.rechargeIssue ? 'bad' : ''}>{r.rechargeHours !== undefined ? `${f1(r.rechargeHours)} h` : '—'}</b><small>{tr`${txt.current(r.rechargeNetA ?? 0)} A available · bulk + ${s.absorptionHours ?? 0} h absorption allowance`}</small></div>}
      </div>
      {r.notes.length > 0 && <p className="m">{r.notes.join(' · ')}</p>}
      {r.busMismatch && <div><button className="chip" onClick={() => onPatch({ dcVoltage: +r.stringV.toFixed(2) }, true)} title={tr('Only if the UPS, charger and BMS accept this voltage — check the manufacturer\'s data')}>{tr`Set the DC bus to ${+r.stringV.toFixed(2)} V (${r.blocksPerString} × ${s.blockV} V)`}</button></div>}
      {board && r.upsKva && board.upsKva !== r.upsKva && (
        <div><button className="chip" onClick={() => onApply(r.upsKva!)}>{tr`Set ${board.id} to ${r.upsKva} kVA on the SLD${board.upsKva ? tr` (now ${board.upsKva} kVA)` : ''}`}</button></div>
      )}
      <p className="m ups-foot" hidden={!!s.powerTable}>{tr`Block sizes considered: ${(s.chem === 'vrla' ? VRLA_BLOCK_AH : LI_MODULE_AH).join(', ')} Ah. Capacity at ${s.autonomyMin} min: ${f0(r.rate * 100)} % of C10 (${s.rateCapacityPct ? tr('your figure') : tr('typical')}).`}</p>
    </section>
  );
}
