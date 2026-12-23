import { tr } from '../../idioma';
import { X } from 'lucide-react';
import { ask } from '../ConfirmDialog';
import { useMemo, useState } from 'react';
import { boardLocation } from '../../model/levels';
import type { Project } from '../../types';
import { boardsInSupplyOrder, boardSummary } from '../../calc/summary';
import { iecDiversity, MATERIAL_LABEL, riserFromBuilding, newRiser, sizeRiser, TYPICAL_BUSBAR_DATA, type BusbarData, type BusbarType, type BusMaterial, type BusRiser, type RiserFloor, type RiserResult } from '../../calc/busbar';
import { boardTapOffInfo, DEFAULT_TAP_OFF_CABLE_WARN_M, tapOffCableWarnM } from '../../calc/busway';
import { downstreamSummary } from '../../diagram/riserLayout';
import { buildSection, buildStudyReportHtml, scopeOf, setupOf } from '../../docs/studyReport';
import { buildStudyWorkbook } from '../../docs/studyWorkbook';
import { workbookBytes } from '../../docs/formWorkbook';
import { safeFileName, saveBinary, savePdf } from '../../util/files';
import { Page } from '../ui';
import { addG10RiserMockup } from '../../model/riserMockup';
import { txt } from '../../util/format';

const f0 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 });
const num = (v: string) => (v.trim() === '' || Number.isNaN(+v) ? undefined : +v);

const DATA_COLS: { key: keyof BusbarType; label: string }[] = [
  { key: 'ratingA', label: tr('Rating (A)') }, { key: 'csaMm2', label: tr('Area / phase (mm²)') }, { key: 'rMohmPerM', label: 'R (mΩ/m)' }, { key: 'xMohmPerM', label: 'X (mΩ/m)' },
  { key: 'icwKa', label: tr('Icw 1 s (kA)') }, { key: 'widthMm', label: tr('Width (mm)') }, { key: 'heightMm', label: tr('Height (mm)') }, { key: 'kgPerM', label: tr('Weight (kg/m)') }
];

/** Busbar trunking risers for high-rise buildings: floors and their loads
 * in, rating, material, voltage drop, withstand and physical size out. */
export default function BusbarStudy({ project, onChange, onStatus }: { project: Project; onChange: (p: Project) => void; onStatus?: (m: string) => void }) {
  const risers = project.busRisers ?? [];
  const [sel, setSel] = useState(risers[0]?.id ?? '');
  const [dataMat, setDataMat] = useState<BusMaterial>('cu');
  const [busy, setBusy] = useState(false);
  const riser = risers.find((r) => r.id === sel) ?? risers[0];
  const boards = boardsInSupplyOrder(project);
  const data: BusbarData = project.busbarData ?? TYPICAL_BUSBAR_DATA;
  const res = useMemo(() => (riser ? sizeRiser(project, riser) : undefined), [project, riser]);
  const atOne = useMemo(() => (riser && res?.allBoards && res.diversity < 1 ? sizeRiser(project, { ...riser, diversity: 1 }) : undefined), [project, riser, res]);
  const alt = useMemo(() => (riser ? sizeRiser(project, { ...riser, material: riser.material === 'cu' ? 'al' : 'cu' }) : undefined), [project, riser]);
  const warnM = tapOffCableWarnM(project);
  const boardRows = useMemo(() => {
    if (!res) return [];
    return res.floors.flatMap((fr) => {
      const board = fr.floor.boardId ? project.boards.find((b) => b.id === fr.floor.boardId) : undefined;
      if (!board) return [];
      const summary = boardSummary(project, board);
      const vdPct = 100 - summary.voltagePct;
      return [{
        floor: fr.floor,
        board,
        kw: fr.kw,
        label: downstreamSummary(project, board.id),
        vdPct,
        vdStatus: vdPct > project.vdLimitPct ? 'bad' : vdPct > project.vdLimitPct * 0.85 ? 'warn' : '',
        faultKA: summary.faultKA,
        tapInfo: boardTapOffInfo(project, board)
      }];
    });
  }, [project, res]);

  const setRisers = (next: BusRiser[]) => onChange({ ...project, busRisers: next });
  const setRiser = (patch: Partial<BusRiser>) => riser && setRisers(risers.map((r) => (r.id === riser.id ? { ...r, ...patch } : r)));
  const setFloor = (id: string, patch: Partial<RiserFloor>) => riser && setRiser({ floors: riser.floors.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  const add = () => {
    let n = risers.length + 1;
    while (risers.some((r) => r.id === `BR-${n}`)) n++;
    const r = newRiser(`BR-${n}`, boards.find((b) => !b.upstreamId)?.id);
    setRisers([...risers, r]);
    setSel(r.id);
  };
  const addFloor = () => {
    if (!riser) return;
    let n = riser.floors.length + 1;
    while (riser.floors.some((f) => f.id === `F${n}`)) n++;
    const last = riser.floors[riser.floors.length - 1];
    setRiser({ floors: [...riser.floors, { id: `F${n}`, name: tr`Level ${n}`, kw: last?.kw ?? 50, pf: last?.pf ?? 0.9 }] });
  };
  const addG10Mockup = () => {
    const mock = addG10RiserMockup(project, riser?.sourceBoardId ?? boards.find((b) => !b.upstreamId)?.id);
    onChange(mock.project);
    setSel(mock.riserId);
    onStatus?.(tr`G+10 mock-up added: 11 floor panels and tap-offs, busbar calculation, and drawing ${mock.project.drawingSet?.sheets.find((s) => s.id === mock.sheetId)?.number ?? ''}. Open Reports → Drawings to view the riser diagram.`);
  };
  const fromBoards = () => {
    if (!riser?.sourceBoardId) return;
    const below = boards.filter((b) => b.upstreamId === riser.sourceBoardId);
    if (!below.length) { onStatus?.(tr`${riser.sourceBoardId} feeds no boards — enter the floors’ loads`); return; }
    setRiser({ floors: below.map((b, i) => ({ id: `F${i + 1}`, name: boardLocation(project, b) || b.name || b.id, boardId: b.id })) });
    onStatus?.(tr`One tap-off per board fed from ${riser.sourceBoardId} (${below.length}), with their demand`);
  };
  const setData = (m: BusMaterial, rows: BusbarType[]) => onChange({ ...project, busbarData: { ...data, [m]: [...rows].sort((a, b) => a.ratingA - b.ratingA) } });

  async function exportSheet(kind: 'pdf' | 'xlsx') {
    setBusy(true);
    try {
      const scope = scopeOf(project, { boards: [], downstream: true });
      const section = buildSection('busbar', { project, results: [], earthing: [], selectivity: [] }, scope);
      const setup = setupOf(project);
      const meta = { title: section.title, docNo: setup.docNo, preparedBy: setup.preparedBy, checkedBy: setup.checkedBy };
      const name = safeFileName(tr`${project.name} - Busbar risers`);
      const m = kind === 'pdf'
        ? await savePdf(`${name}.pdf`, buildStudyReportHtml(project, scope, [section], meta), { cssPages: true }, { output: 'busbarReport', project })
        : await saveBinary(`${name}.xlsx`, await workbookBytes(buildStudyWorkbook(project, scope, [section], meta)), tr('Excel workbook'), 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { output: 'busbarReport', project });
      if (m) onStatus?.(m);
    } finally {
      setBusy(false);
    }
  }

  const typeText = (r?: RiserResult) => (r?.type ? `${r.type.ratingA} A ${MATERIAL_LABEL[r.riser.material].toLowerCase()}` : tr('Above the data'));

  return (
    <Page
      title={tr('Busbar trunking risers')}
      intro={tr('For high-rise buildings: a busway riser from a main board with a tap-off unit on each floor, instead of a cable to every floor. Enter the floors (or take them from the boards), and get the rating in copper or aluminium, conductor area, voltage drop floor by floor, short-circuit withstand, and the size, weight and parts.')}
      actions={<>
        <button className="chip" onClick={add}>{tr('+ Riser')}</button>
        <button className="chip" onClick={addG10Mockup} title={tr('Add an editable G+10 building, eleven floor SMDBs and loads, a busbar riser, and a riser drawing sheet')}>{tr('G+10 mock-up')}</button>
        <button className="chip" disabled={busy || !risers.length} onClick={() => exportSheet('pdf')}>{tr('PDF sheet')}</button>
        <button className="chip" disabled={busy || !risers.length} onClick={() => exportSheet('xlsx')}>{tr('Excel')}</button>
      </>}
    >
      {!riser ? (
        <div className="card"><p>{tr('No busbar riser yet.')}</p><button className="chip primary" onClick={add}>{tr('Add a busbar riser')}</button></div>
      ) : (
        <>
          {risers.length > 1 && (
            <div className="seg bb-risers" role="tablist">
              {risers.map((r) => <button key={r.id} role="tab" className={r.id === riser.id ? 'on' : ''} onClick={() => setSel(r.id)}>{r.name}</button>)}
            </div>
          )}
          <section className="card bb-setup">
            <div className="bb-grid">
              <label>{tr('Name')}<input value={riser.name} onChange={(e) => setRiser({ name: e.target.value })} /></label>
              <label>{tr('Fed from')}
                <select value={riser.sourceBoardId ?? ''} onChange={(e) => setRiser({ sourceBoardId: e.target.value || undefined })}>
                  <option value="">—</option>
                  {boards.map((b) => <option key={b.id} value={b.id}>{b.id}</option>)}
                </select>
              </label>
              <label>{tr('Material')}
                <span className="seg">
                  {(['cu', 'al'] as const).map((m) => <button key={m} className={riser.material === m ? 'on' : ''} onClick={() => setRiser({ material: m })}>{MATERIAL_LABEL[m]}</button>)}
                </span>
              </label>
              <label title={tr('No integral PE: a separate earth conductor runs with the busway, and its tap-off panels count in the earth riser cable size (adiabatic)')}>{tr('Busway PE')}
                <span className="seg">
                  {([[false, tr('Integral')], [true, tr('None (separate)')]] as const).map(([v, l]) => <button key={l} className={!!riser.noIntegralPe === v ? 'on' : ''} onClick={() => setRiser({ noIntegralPe: v || undefined })}>{l}</button>)}
                </span>
              </label>
              <label>{tr('Feed to the riser foot (m)')}<input inputMode="decimal" value={riser.feedM} onChange={(e) => setRiser({ feedM: num(e.target.value) ?? 0 })} /></label>
              <label title={tr('From the levels: each tap-off at its level\'s height in Building information')}>{tr('Floor heights')}
                <span className="seg">
                  {([['levels', tr('From the levels')], ['one', tr('One height')]] as const).map(([v, l]) => <button key={v} className={(res?.heightsFrom ?? 'one') === v ? 'on' : ''} onClick={() => setRiser({ floorHeights: v })}>{l}</button>)}
                </span>
              </label>
              <label>{tr('Floor-to-floor height (m)')}<input inputMode="decimal" disabled={res?.heightsFrom === 'levels'} value={riser.floorHeightM} onChange={(e) => setRiser({ floorHeightM: num(e.target.value) ?? 3.6 })} /></label>
              <label title={tr('Floors the riser passes before the first tap-off (e.g. basements, podium)')}>{tr('Floors before the first tap-off')}<input inputMode="numeric" disabled={res?.heightsFrom === 'levels'} value={riser.offsetFloors} onChange={(e) => setRiser({ offsetFloors: Math.max(0, Math.round(num(e.target.value) ?? 0)) })} /></label>
              <label>{tr('Diversity')}
                <select value={res?.diversityRule ?? 'iec'} onChange={(e) => {
                  const v = e.target.value;
                  if (v === 'typed') setRiser({ diversity: res?.diversity ?? 1 });
                  else setRiser({ diversityRule: v as 'forms' | 'iec', diversity: undefined });
                }}>
                  <option value="forms">{tr('Same as the MD forms — 1.00')}</option>
                  <option value="iec">{tr`IEC 61439 by tap-offs — ${iecDiversity(res?.tapOffs ?? 0).toFixed(2)}`}</option>
                  <option value="typed">{tr('Typed')}</option>
                </select>
                {riser.diversity !== undefined && <input inputMode="decimal" value={riser.diversity} onChange={(e) => setRiser({ diversity: num(e.target.value) })} />}
              </label>
              <label>{tr('Ambient (°C)')}<input inputMode="decimal" value={riser.ambientC ?? ''} placeholder={String(project.ambientC)} onChange={(e) => setRiser({ ambientC: num(e.target.value) })} /></label>
              <label>{tr('Straight length (m)')}<input inputMode="decimal" value={riser.elementM} onChange={(e) => setRiser({ elementM: num(e.target.value) ?? 3 })} /></label>
              <label>{tr('Elbows')}<input inputMode="numeric" value={riser.elbows} onChange={(e) => setRiser({ elbows: Math.max(0, Math.round(num(e.target.value) ?? 0)) })} /></label>
              <label title={tr('Warn when a board\'s tap-off cable is longer than this (default 15 m)')}>{tr('Tap-off cable warn (m)')}<input inputMode="decimal" value={project.tapOffCableWarnM ?? ''} placeholder={String(DEFAULT_TAP_OFF_CABLE_WARN_M)} onChange={(e) => { const v = num(e.target.value); onChange({ ...project, tapOffCableWarnM: v !== undefined && v > 0 ? v : undefined }); }} /></label>
            </div>
            <div className="bb-row-actions">
              <button className="linkish bad" style={{ marginLeft: 0 }} onClick={async () => { if (await ask(tr`Delete ${riser.name}?`)) { setRisers(risers.filter((r) => r.id !== riser.id)); setSel(''); } }}>{tr('Delete this riser')}</button>
            </div>
          </section>

          <h3 className="section-title flush">{tr('Floors and tap-offs ')}<span className="m">{tr('(bottom to top)')}</span></h3>
          <table className="bb-floors">
            <thead><tr><th>{tr('Floor')}</th><th>{tr('Board')}</th><th>{tr('Load (kW)')}</th><th>{tr('PF')}</th><th>{tr('Floors like it')}</th><th>{tr('Current (A)')}</th><th>{tr('Tap-off')}</th><th>{tr('Height (m)')}</th><th>{tr('Vd at the tap-off')}</th><th /></tr></thead>
            <tbody>
              {riser.floors.map((f) => {
                const r = res?.floors.find((x) => x.floor.id === f.id);
                return (
                  <tr key={f.id}>
                    <td><input value={f.name} onChange={(e) => setFloor(f.id, { name: e.target.value })} /></td>
                    <td>
                      <select value={f.boardId ?? ''} onChange={(e) => setFloor(f.id, { boardId: e.target.value || undefined })}>
                        <option value="">{tr('— enter the load')}</option>
                        {boards.map((b) => <option key={b.id} value={b.id}>{b.id}</option>)}
                      </select>
                    </td>
                    <td>{f.boardId ? <span title={tr('The board\'s maximum demand on its MD form (TCL × DF)')}>{r ? txt.power(r.kw) : '—'}</span> : <input inputMode="decimal" value={f.kw ?? ''} onChange={(e) => setFloor(f.id, { kw: num(e.target.value) })} />}</td>
                    <td>{f.boardId ? <span className="m">{tr('board')}</span> : <input inputMode="decimal" value={f.pf ?? ''} placeholder="0.9" onChange={(e) => setFloor(f.id, { pf: num(e.target.value) })} />}</td>
                    <td><input inputMode="numeric" value={f.count ?? 1} onChange={(e) => setFloor(f.id, { count: Math.max(1, Math.round(num(e.target.value) ?? 1)) })} title={tr('Typical floors: the same tap-off repeated')} /></td>
                    <td>{r ? txt.current(r.currentA) : '—'}</td>
                    <td title={r?.mccbA ? tr`At least the MCCB in it (${r.mccbA} A)` : undefined}>{r?.tapOffA ? `${r.tapOffA} A${(f.count ?? 1) > 1 ? ` × ${f.count}` : ''}` : '—'}</td>
                    <td>{r ? txt.fixed(r.heightM, 1) : '—'}</td>
                    <td className={r && r.vdPct > project.vdLimitPct / 2 ? 'warn' : ''}>{r ? `${txt.pct(r.vdPct)} %` : '—'}</td>
                    <td><button className="icon-btn" title={tr('Remove')} onClick={() => setRiser({ floors: riser.floors.filter((x) => x.id !== f.id) })} aria-label={tr('Remove')}><X size={14} aria-hidden /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="bb-row-actions">
            <button className="chip" onClick={addFloor}>{tr('+ Floor')}</button>
            <button className="chip" disabled={!riser.sourceBoardId} onClick={fromBoards} title={tr('One tap-off per board fed from the source board')}>{tr('Take floors from the boards')}</button>
            {(project.building?.buildings ?? []).map((b) => (
              <button key={b.id} className="chip" title={tr`One tap-off per level of ${b.name} with rooms: its demand per floor, typical floors repeated, the typical floor height`} onClick={() => {
                const f = riserFromBuilding(project, b.id);
                if (!f) { onStatus?.(tr`${b.name} has no rooms with a load yet — add them in Building information`); return; }
                setRiser(f);
                onStatus?.(tr`${f.floors.length} tap-off rows from ${b.name}'s levels`);
              }}>{tr`Take floors from ${b.name}`}</button>
            ))}
          </div>

          {res && (
            <div className="cards flush bb-results">
              <section className="card">
                <h4>{tr('Load')}</h4>
                <dl className="kv">
                  <dt>{tr('Tap-offs')}</dt><dd>{res.tapOffs}</dd>
                  <dt>{tr('Connected')}</dt><dd>{tr`${txt.power(res.connectedKw)} kW · PF ${res.pf.toFixed(2)}${(res.sections[0]?.q ?? 0) < -1e-9 ? tr(' leading') : ''}`}</dd>
                  <dt>{tr('Diversity')}</dt><dd>{res.diversity.toFixed(2)} <span className="m">{res.diversityRule === 'forms' ? tr('(same as the MD forms)') : res.diversityRule === 'iec' ? tr`(IEC 61439, ${res.tapOffs} tap-offs)` : '(typed)'}</span></dd>
                  {atOne && (
                    <>
                      <dt /><dd>
                        <ul className="bb-notes"><li className="warn">{tr`Applied on top of the boards' maximum demand, which already has their demand factors. ${riser.sourceBoardId ? `${riser.sourceBoardId}'s` : tr('The source board\'s')} MD form counts these boards at 1.0.`}</li></ul>
                        {tr`At 1.0: Ib ${txt.current(atOne.designA)} A · `}{atOne.feederBreakerA}{tr` A breaker · ${atOne.type ? `${atOne.type.ratingA} A ${MATERIAL_LABEL[riser.material].toLowerCase()}` : tr('above the data')} `}
                        <button className="chip" onClick={() => setRiser({ diversityRule: 'forms', diversity: undefined })}>{tr('Use 1.0')}</button>
                      </dd>
                    </>
                  )}
                  <dt>{tr('Maximum demand')}</dt><dd>{tr`${txt.power(res.demandKw)} kW · ${txt.power(res.demandKva)} kVA`}</dd>
                  <dt>{tr('Design current Ib')}</dt><dd><b>{txt.current(res.designA)} A</b></dd>
                </dl>
              </section>
              <section className="card">
                <h4>{tr('Busway')}</h4>
                <dl className="kv">
                  <dt>{tr('Feeding breaker In')}</dt><dd>{res.feederBreakerA} A</dd>
                  <dt>{tr`Needed (÷ ${res.derate.toFixed(2)} at ${res.ambientC} °C)`}</dt><dd>{txt.current(res.requiredA)} A</dd>
                  <dt>{tr('Selected')}</dt><dd><b className={res.type ? 'ok' : 'bad'}>{typeText(res)}</b></dd>
                  {res.type && <><dt>{tr('Conductor area')}</dt><dd>{tr`${txt.plain(res.type.csaMm2)} mm² per phase · ${txt.fixed(res.currentDensity!, 2)} A/mm² at Ib`}</dd></>}
                  {res.type && <><dt>{tr('Short-circuit withstand')}</dt><dd className={res.icwAssumed ? 'warn' : res.icwOk === false ? 'bad' : res.icwOk ? 'ok' : ''}>{tr`Icw ${res.type.icwKa} kA 1 s${res.faultKa !== undefined ? tr` vs ${txt.fault(res.faultKa)} kA at ${riser.sourceBoardId}` : ''}${res.icwAssumed ? tr(' — not verified: source fault level assumed') : ''}`}</dd></>}
                  {!project.busbarData && <><dt /><dd className="warn">{tr('Typical busway data — confirm with the manufacturer')}</dd></>}
                  <dt>{tr('Vd at the top tap-off')}</dt><dd className={res.vdTopPct > project.vdLimitPct / 2 ? 'warn' : 'ok'}>{txt.pct(res.vdTopPct)} % <span className="m">{tr('(riser only)')}</span></dd>
                </dl>
              </section>
              <section className="card">
                <h4>{tr('Physical')}</h4>
                <dl className="kv">
                  {res.type && <><dt>{tr('Size (W × H)')}</dt><dd>{tr`${res.type.widthMm} × ${res.type.heightMm} mm`}</dd></>}
                  <dt>{tr('Length')}</dt><dd>{txt.fixed(res.lengthM, 1)} m <span className="m">{tr`(${txt.fixed(riser.feedM, 1)} feed + ${txt.fixed(res.lengthM - riser.feedM, 1)} vertical)`}</span></dd>
                  <dt>{tr('Straight lengths')}</dt><dd>{res.elements} × {riser.elementM} m</dd>
                  {res.weightKg !== undefined && <><dt>{tr('Weight')}</dt><dd>{tr`${f0(res.weightKg)} kg · ${res.type!.kgPerM} kg/m `}<span className="m">{tr('(check the slab and the riser supports)')}</span></dd></>}
                  <dt>{tr('Parts')}</dt><dd>{tr`1 end-feed unit, 1 end cap, ${riser.elbows} elbows, ${res.tapOffs} tap-off units, fire barriers at each slab`}</dd>
                </dl>
              </section>
              {alt && (
                <section className="card">
                  <h4>{tr`${MATERIAL_LABEL[riser.material]} or ${MATERIAL_LABEL[alt.riser.material].toLowerCase()}?`}</h4>
                  <table className="bb-compare">
                    <thead><tr><th /><th>{MATERIAL_LABEL[riser.material]}</th><th>{MATERIAL_LABEL[alt.riser.material]}</th></tr></thead>
                    <tbody>
                      <tr><td>{tr('Rating')}</td><td>{res.type ? `${res.type.ratingA} A` : '—'}</td><td>{alt.type ? `${alt.type.ratingA} A` : '—'}</td></tr>
                      <tr><td>{tr('Area / phase')}</td><td>{res.type ? tr`${txt.plain(res.type.csaMm2)} mm²` : '—'}</td><td>{alt.type ? tr`${txt.plain(alt.type.csaMm2)} mm²` : '—'}</td></tr>
                      <tr><td>W × H</td><td>{res.type ? `${res.type.widthMm} × ${res.type.heightMm}` : '—'}</td><td>{alt.type ? `${alt.type.widthMm} × ${alt.type.heightMm}` : '—'}</td></tr>
                      <tr><td>{tr('Weight')}</td><td>{res.weightKg !== undefined ? tr`${f0(res.weightKg)} kg` : '—'}</td><td>{alt.weightKg !== undefined ? tr`${f0(alt.weightKg)} kg` : '—'}</td></tr>
                      <tr><td>{tr('Vd top')}</td><td>{txt.pct(res.vdTopPct)} %</td><td>{txt.pct(alt.vdTopPct)} %</td></tr>
                    </tbody>
                  </table>
                  <button className="chip" onClick={() => setRiser({ material: alt.riser.material })}>{tr`Use ${MATERIAL_LABEL[alt.riser.material].toLowerCase()}`}</button>
                </section>
              )}
            </div>
          )}
          {res && boardRows.length > 0 && (
            <section className="card bb-setup">
              <h4>{tr('Boards on this riser')}</h4>
              <p className="m">{tr('Calculated through the busway: its drop and impedance up to each tap-off are in the board\'s voltage drop, fault level and earth loop.')}</p>
              <table className="bb-compare">
                <thead><tr><th>{tr('Floor')}</th><th>{tr('Board')}</th><th>{tr('Vd at the board')}</th><th>{tr('Fault at the board')}</th></tr></thead>
                <tbody>
                  {boardRows.map((row) => (
                    <tr key={row.floor.id}>
                      <td>{row.floor.name}</td>
                      <td>{tr`${row.label} · ${txt.power(row.kw)} kW`}</td>
                      <td className={row.vdStatus}>{txt.pct(row.vdPct)} %</td>
                      <td>{tr`${txt.fault(row.faultKA)} kA`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {(() => {
                const longRows = boardRows.filter((row) => row.tapInfo?.longCableWarning);
                const withCable = boardRows.filter((row) => row.tapInfo?.incomer);
                if (longRows.length) return <ul className="bb-notes">{longRows.map((row) => <li key={row.board.id} className="warn">{row.board.id}: {row.tapInfo!.longCableWarning}</li>)}</ul>;
                if (withCable.length) return <p className="m">{tr`Tap-off cables: ${withCable.length} ≤ ${warnM} m `}<span className="ok">✓</span></p>;
                return null;
              })()}
            </section>
          )}
          {res && res.notes.length > 0 && <ul className="bb-notes">{res.notes.map((n) => <li key={n} className={/above|Above/.test(n) ? 'warn' : 'm'}>{n}</li>)}</ul>}
        </>
      )}

      <details className="card bb-data">
        <summary><b>{tr('Busway data')}</b> <span className="m">— {project.busbarData ? tr('your data') : tr('typical values; replace them with the manufacturer’s catalogue (e.g. RR busbar) when you have it')}</span></summary>
        <div className="bb-row-actions">
          <span className="seg">
            {(['cu', 'al'] as const).map((m) => <button key={m} className={dataMat === m ? 'on' : ''} onClick={() => setDataMat(m)}>{MATERIAL_LABEL[m]}</button>)}
          </span>
          <button className="chip" onClick={() => setData(dataMat, [...data[dataMat], { ...data[dataMat][data[dataMat].length - 1] ?? TYPICAL_BUSBAR_DATA[dataMat][0], ratingA: (data[dataMat][data[dataMat].length - 1]?.ratingA ?? 0) + 1 }])}>{tr('+ Rating')}</button>
          {project.busbarData && <button className="chip" onClick={async () => { if (await ask(tr('Go back to the typical busway data?'))) onChange({ ...project, busbarData: undefined }); }}>{tr('Back to typical')}</button>}
        </div>
        <table className="bb-datatable">
          <thead><tr>{DATA_COLS.map((c) => <th key={c.key}>{c.label}</th>)}<th /></tr></thead>
          <tbody>
            {data[dataMat].map((t, i) => (
              <tr key={`${t.ratingA}-${i}`}>
                {DATA_COLS.map((c) => (
                  <td key={c.key}><input inputMode="decimal" defaultValue={t[c.key]} onBlur={(e) => {
                    const v = num(e.target.value);
                    if (v === undefined || v === t[c.key]) return;
                    setData(dataMat, data[dataMat].map((x, k) => (k === i ? { ...x, [c.key]: v } : x)));
                  }} /></td>
                ))}
                <td><button className="icon-btn" title={tr('Remove')} onClick={() => setData(dataMat, data[dataMat].filter((_, k) => k !== i))} aria-label={tr('Remove')}><X size={14} aria-hidden /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="m">{tr('R and X per phase at operating temperature; Icw is the 1 s short-time withstand. The data are saved with the project.')}</p>
      </details>
    </Page>
  );
}
