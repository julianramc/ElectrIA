import { tr } from '../../idioma';
import { X } from 'lucide-react';
import { Modal } from '../ui';
import { useMemo, useState } from 'react';
import type { BuildingInfo, MeterType, Project, ProjectBuilding, RoomType, UnitType } from '../../types';
import { METER_TYPES } from '../../types';
import { roomTypesOf } from '../../calc/building';
import { unitTypeLibrary } from '../../model/buildingPreset';
import { saveUnitTypesToLibrary, UnitLibraryDialog } from './BuildingReuse';
import { addServices, benchOf, floorLoads, generateBuildingDbs, plannedDbs, roomDensities, rulesOf, lpdOf, servicesFromAssessment, unitLoads, type ServiceItem } from '../../calc/buildingDesign';
import { reconcileLumps } from '../../calc/loadAssessmentLumps';
import { txt } from '../../util/format';

const f0 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 });
const f1 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
const hasLumps = (p: Project) => !!p.loadAssessment && p.feeders.some((f) => f.fromRoom?.startsWith('la:') || f.fromRoom?.startsWith('sp:'));
const lumpNote = (changes: { label: string; fromKw: number; toKw: number }[]) => (changes.length ? tr`; the assessment's lump feeders were reduced: ${changes.map((c) => tr`${c.label} ${Math.round(c.fromKw)} to ${Math.round(c.toKw)} kW`).join(', ')}` : '');
const num = (v: string) => (v.trim() === '' || Number.isNaN(+v.replace(/,/g, '')) ? undefined : +v.replace(/,/g, ''));

function N({ value, onSet, width = 60, placeholder }: { value?: number; onSet: (v: number | undefined) => void; width?: number; placeholder?: string }) {
  return <input className="bi-num" style={{ width }} inputMode="decimal" defaultValue={value ?? ''} key={value ?? ''} placeholder={placeholder}
    onBlur={(e) => { const v = num(e.target.value); if (v !== value) onSet(v); }} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />;
}

/** Room type rules: how many points per m², fixed points, A/C, LPD limit. */
export function RoomRulesTable({ types, onChange }: { types: RoomType[]; onChange: (t: RoomType[]) => void }) {
  const set = (id: string, patch: Partial<NonNullable<RoomType['rules']>> | { lpdMax?: number } | { benchWPerM2?: number }) =>
    onChange(types.map((t) => {
      if (t.id !== id) return t;
      if ('lpdMax' in patch) return { ...t, lpdMax: patch.lpdMax };
      if ('benchWPerM2' in patch) return { ...t, benchWPerM2: (patch as { benchWPerM2?: number }).benchWPerM2 };
      return { ...t, rules: { ...rulesOf(t), ...patch } };
    }));
  return (
    <table className="bi-table">
      <thead><tr><th>{tr('Type')}</th><th title={tr('One lighting point per … m²')}>{tr('Lighting m²/pt')}</th><th title={tr('One 13 A socket per … m²')}>{tr('13A S/O m²/pt')}</th><th title={tr('One split A/C per … m² (blank = none)')}>{tr('A/C m²/unit')}</th><th>{tr('A/C kW')}</th><th>W/H</th><th>{tr('Cooker')}</th><th>{tr('Exh. fan')}</th><th title={tr('Lighting power density limit, W/m² (e.g. ASHRAE 90.1)')}>{tr('LPD max W/m²')}</th><th title={tr('Typical total W/m² — rooms far from it are flagged')}>{tr('Typical W/m²')}</th></tr></thead>
      <tbody>
        {types.map((t) => {
          const r = rulesOf(t);
          return (
            <tr key={t.id}>
              <td>{t.label}</td>
              <td><N value={r.ltgM2PerPoint} onSet={(v) => set(t.id, { ltgM2PerPoint: v })} /></td>
              <td><N value={r.s13M2PerPoint} onSet={(v) => set(t.id, { s13M2PerPoint: v })} /></td>
              <td><N value={r.acM2PerUnit} onSet={(v) => set(t.id, { acM2PerUnit: v })} /></td>
              <td><N value={r.acKwPerUnit} onSet={(v) => set(t.id, { acKwPerUnit: v })} /></td>
              <td><N value={r.wh} onSet={(v) => set(t.id, { wh: v })} width={44} /></td>
              <td><N value={r.cooker} onSet={(v) => set(t.id, { cooker: v })} width={44} /></td>
              <td><N value={r.exfan} onSet={(v) => set(t.id, { exfan: v })} width={44} /></td>
              <td><N value={lpdOf(t)} onSet={(v) => set(t.id, { lpdMax: v })} /></td>
              <td><N value={benchOf(t)} onSet={(v) => set(t.id, { benchWPerM2: v })} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Flat / tenant layouts: rooms of each unit type and its meter. */
export function UnitTypesCard({ info, onChange, onStatus }: { info: BuildingInfo; onChange: (i: BuildingInfo) => void; onStatus: (m: string) => void }) {
  const types = roomTypesOf(info);
  const [picking, setPicking] = useState(false);
  const libCount = picking ? 0 : unitTypeLibrary().length;
  const units = info.unitTypes ?? [];
  const set = (next: UnitType[]) => onChange({ ...info, unitTypes: next });
  const setU = (id: string, patch: Partial<UnitType>) => set(units.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  const add = () => {
    let n = units.length + 1;
    while (units.some((u) => u.id === `U${n}`)) n++;
    const t = (id: string) => types.find((x) => x.id === id)?.id ?? types.find((x) => x.id === 'apartment')?.id ?? types[0]?.id ?? 'apartment';
    set([...units, { id: `U${n}`, name: n === 1 ? tr('2BR apartment') : tr`Unit type ${n}`, rooms: [
      { name: tr('Living / dining'), type: t('living'), areaM2: 35 }, { name: tr('Bedroom 1'), type: t('bedroom'), areaM2: 16 }, { name: tr('Bedroom 2'), type: t('bedroom'), areaM2: 14 },
      { name: tr('Kitchen'), type: t('kitchen'), areaM2: 10 }, { name: tr('Bathroom 1'), type: t('bathroom'), areaM2: 5 }, { name: tr('Bathroom 2'), type: t('bathroom'), areaM2: 4 }] }]);
  };
  const used = (id: string) => info.buildings.some((b) => b.levels.some((l) => l.units?.some((x) => x.unitTypeId === id)));
  return (
    <section className="card bi-units">
      <div className="bi-actions" style={{ marginTop: 0 }}>
        <b>{tr('Flats / tenants')}</b><span className="m">{tr('a layout entered once, placed on levels (Levels → Flats). Each flat gets its own DB and meter.')}</span>
        <span className="sp" />
        <button className="chip" title={tr('Add layouts from your library (UnitTypes.xlsx in the database)')} onClick={() => setPicking(true)}>{tr`From library${libCount ? ` (${libCount})` : ''}…`}</button>
        <button className="chip" disabled={!units.length} title={tr('Write these layouts to your library (UnitTypes.xlsx) — same name updates, new ones are added')} onClick={() => void saveUnitTypesToLibrary(units, onStatus)}>{tr('Save to library')}</button>
        <button className="chip" onClick={add}>{tr('+ Unit type')}</button>
      </div>
      {!units.length && <p className="m">{tr('No unit types yet — e.g. Studio, 1BR, 2BR, 3BR, shop.')}</p>}
      <div className="bi-unit-grid">
        {units.map((u) => {
          const area = u.rooms.reduce((s, r) => s + r.areaM2, 0);
          return (
            <div key={u.id} className="bi-unit">
              <div className="bi-unit-head">
                <input className="bi-text" style={{ width: 150, fontWeight: 600 }} defaultValue={u.name} key={u.name} onBlur={(e) => e.target.value && setU(u.id, { name: e.target.value })} />
                <span className="m">{txt.size(area)} m²</span>
                <select className="bi-sel" value={u.meter ?? ''} onChange={(e) => setU(u.id, { meter: (e.target.value || undefined) as MeterType | undefined })} title={tr('kWh meter on the unit\'s incomer')}>
                  <option value="">{tr('Meter: by load')}</option>{METER_TYPES.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
                <button className="icon-btn" disabled={used(u.id)} title={used(u.id) ? tr('Placed on a level — remove it there first') : tr('Remove')} onClick={() => set(units.filter((x) => x.id !== u.id))} aria-label={used(u.id) ? tr('Placed on a level — remove it there first') : tr('Remove')}><X size={14} aria-hidden /></button>
              </div>
              <table className="bi-table compact">
                <tbody>
                  {u.rooms.map((r, i) => (
                    <tr key={i}>
                      <td><input className="bi-text" style={{ width: 120 }} defaultValue={r.name} key={r.name} onBlur={(e) => setU(u.id, { rooms: u.rooms.map((x, k) => (k === i ? { ...x, name: e.target.value || x.name } : x)) })} /></td>
                      <td><select className="bi-sel" value={r.type} onChange={(e) => setU(u.id, { rooms: u.rooms.map((x, k) => (k === i ? { ...x, type: e.target.value } : x)) })}>{types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></td>
                      <td><N value={r.areaM2} onSet={(v) => v && setU(u.id, { rooms: u.rooms.map((x, k) => (k === i ? { ...x, areaM2: v } : x)) })} width={54} /> m²</td>
                      <td><button className="icon-btn" onClick={() => setU(u.id, { rooms: u.rooms.filter((_, k) => k !== i) })} aria-label={tr('Remove')}><X size={14} aria-hidden /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="linkish" style={{ marginLeft: 0 }} onClick={() => setU(u.id, { rooms: [...u.rooms, { name: tr('Room'), type: u.rooms[0]?.type ?? types[0]?.id ?? 'apartment', areaM2: 12 }] })}>{tr('+ room')}</button>
            </div>
          );
        })}
      </div>
      {picking && <UnitLibraryDialog info={info} onClose={() => setPicking(false)} onAdd={(next, m) => { set(next); setPicking(false); onStatus(m); }} />}
    </section>
  );
}

/** Flats on one level: unit type and how many per floor. */
export function LevelUnitsDialog({ info, b, levelId, onSave, onClose }: { info: BuildingInfo; b: ProjectBuilding; levelId: string; onSave: (u: { unitTypeId: string; count: number }[]) => void; onClose: () => void }) {
  const l = b.levels.find((x) => x.id === levelId)!;
  const [rows, setRows] = useState(l.units ?? []);
  const units = info.unitTypes ?? [];
  return (
    <Modal onClose={onClose} className="modal" style={{ maxWidth: 460 }}>
      <h3>{tr`Flats on ${l.name}${(l.count ?? 1) > 1 ? tr` (each of ${l.count} floors)` : ''}`}</h3>
      {!units.length ? <p className="m">{tr('Add unit types first (Flats / tenants, below the rooms).')}</p> : (
        <>
          {rows.map((r, i) => (
            <div key={i} className="row" style={{ gap: 8, margin: '4px 0' }}>
              <select className="bi-sel" value={r.unitTypeId} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, unitTypeId: e.target.value } : x)))}>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
              ×<input className="bi-num" style={{ width: 54 }} inputMode="numeric" value={r.count} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, count: Math.max(0, Math.round(Number(e.target.value) || 0)) } : x)))} />{tr(' per floor')}
              <button className="icon-btn" onClick={() => setRows(rows.filter((_, k) => k !== i))} aria-label={tr('Remove')}><X size={14} aria-hidden /></button>
            </div>
          ))}
          <button className="chip" onClick={() => setRows([...rows, { unitTypeId: units[0].id, count: 4 }])}>{tr('+ Unit type')}</button>
        </>
      )}
      <div className="modal-actions"><span className="sp" /><button className="chip" onClick={onClose}>{tr('Cancel')}</button><button className="chip primary" onClick={() => onSave(rows.filter((r) => r.count > 0))}>{tr('Save')}</button></div>
    </Modal>
  );
}

/** Generate the DBs and load schedules from the rooms and flats. */
export function GenerateDialog({ project, b, onDone, onClose }: { project: Project; b: ProjectBuilding; onDone: (p: Project, msg: string) => void; onClose: () => void }) {
  const plan = useMemo(() => plannedDbs(project, b.id), [project, b.id]);
  const [src, setSrc] = useState(b.riser?.fromBoardId ?? project.boards.find((x) => !x.upstreamId)?.id ?? '');
  const existing = plan.filter((d) => project.boards.some((x) => x.id === d.id)).length;
  const flats = plan.filter((d) => d.unit).length;
  const [reduce, setReduce] = useState(true);
  return (
    <Modal onClose={onClose} className="modal" style={{ maxWidth: 560 }}>
      <h3>{tr`Generate DBs and load schedules — ${b.name}`}</h3>
      <p>{tr('From the rooms and flats: ')}<b>{tr`${plan.length} DBs`}</b>{tr` (${plan.length - flats} common, ${flats} flats), each with lighting, socket, A/C, water heater and cooker circuits by the room type rules, phases balanced, incomer sized with its length from the riser${flats ? tr(' and a kWh meter per flat') : ''}.`}</p>
      {existing > 0 && <p className="warn">{tr`${existing} of these DBs already exist: their generated circuits are replaced; circuits you added yourself are kept.`}</p>}
      <label className="row" style={{ gap: 8 }}>{tr('Fed from')}
        <select className="bi-sel" value={src} onChange={(e) => setSrc(e.target.value)}>{project.boards.filter((x) => (x.kind ?? (x.upstreamId ? 'DB' : 'MDB')) !== 'DB').map((x) => <option key={x.id} value={x.id}>{x.id} — {x.name}</option>)}</select>
      </label>
      <p className="m">{tr('Rooms with a DB chosen in “Served by” are left on that DB. Watts per point are placeholders (lighting 40 W, 13A socket 200 W, water heater 1.5 kW, cooker 3 kW, A/C by the rule) — edit them on each load schedule.')}</p>
      <div className="bi-plan">{plan.slice(0, 40).map((d) => <span key={d.id} className={project.boards.some((x) => x.id === d.id) ? 'm' : ''}>{d.id}</span>)}{plan.length > 40 && <span className="m">{tr`+${plan.length - 40} more`}</span>}</div>
      {hasLumps(project) && <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={reduce} onChange={(e) => setReduce(e.target.checked)} />{tr(' Reduce the load assessment\'s lump feeders by the load of these DBs, so it is not counted twice')}</label>}
      <div className="modal-actions"><span className="sp" /><button className="chip" onClick={onClose}>{tr('Cancel')}</button>
        <button className="chip primary" disabled={!plan.length || !src} onClick={() => {
          const r = generateBuildingDbs({ ...project, building: { ...project.building!, buildings: project.building!.buildings.map((x) => (x.id === b.id ? { ...x, riser: { ...x.riser, fromBoardId: src } } : x)) } }, b.id, src);
          const rec = reduce && hasLumps(r.project) ? reconcileLumps(r.project, r.project.loadAssessment!) : undefined;
          onDone(rec?.project ?? r.project, tr`${r.dbs.length} DBs, ${r.circuits} circuits${r.replaced ? tr` (${r.replaced} earlier generated circuits replaced)` : ''} — check the load schedules${lumpNote(rec?.changes ?? [])}`);
        }}>{tr`Generate ${plan.length} DBs`}</button>
      </div>
    </Modal>
  );
}

/** Common area services checklist: lifts, pumps, fans, lighting, EV… */
export function ServicesDialog({ project, b, onDone, onClose }: { project: Project; b: ProjectBuilding; onDone: (p: Project, msg: string) => void; onClose: () => void }) {
  const [items, setItems] = useState<ServiceItem[]>(() => servicesFromAssessment(project, b.id));
  const [board, setBoard] = useState(b.riser?.fromBoardId ?? project.boards.find((x) => !x.upstreamId)?.id ?? '');
  const set = (id: string, patch: Partial<ServiceItem>) => setItems(items.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const total = items.reduce((s, x) => s + x.kw * x.qty, 0);
  const fromLa = items.some((x) => x.from);
  const [reduce, setReduce] = useState(true);
  return (
    <Modal onClose={onClose} className="modal" style={{ maxWidth: fromLa ? 780 : 640 }}>
      <h3>{tr`Common area services — ${b.name}`}</h3>
      <p className="m">{tr`${fromLa ? tr('Starting values from the load assessment where it has them, else typical values from the building (floors, car park area)') : tr('Typical starting values from the building (floors, car park area)')} — placeholders, set your own kW. Each unit becomes a feeder; standby units are left out of the TCL duty; life-safety loads are marked essential.`}</p>
      <table className="bi-table">
        <thead><tr><th>{tr('Service')}</th><th>{tr('Qty')}</th><th>{tr('kW each')}</th><th>{tr('Standby')}</th><th>{tr('Essential')}</th>{fromLa && <th>{tr('From the load assessment')}</th>}</tr></thead>
        <tbody>
          {items.map((x) => (
            <tr key={x.id} className={x.qty ? '' : 'm'}>
              <td>{x.label}</td>
              <td><input className="bi-num" style={{ width: 48 }} inputMode="numeric" value={x.qty} onChange={(e) => set(x.id, { qty: Math.max(0, Math.round(Number(e.target.value) || 0)) })} /></td>
              <td><input className="bi-num" style={{ width: 60 }} inputMode="decimal" value={x.kw} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) set(x.id, { kw: v }); }} /></td>
              <td><input className="bi-num" style={{ width: 40 }} inputMode="numeric" value={x.standby ?? 0} onChange={(e) => set(x.id, { standby: Math.max(0, Math.round(Number(e.target.value) || 0)) || undefined })} /></td>
              <td><input type="checkbox" checked={!!x.essential} onChange={(e) => set(x.id, { essential: e.target.checked || undefined })} /></td>
              {fromLa && <td className="m">{x.from ?? ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {hasLumps(project) && <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={reduce} onChange={(e) => setReduce(e.target.checked)} />{tr(' Reduce the load assessment\'s lump feeders by these services, so the load is not counted twice')}</label>}
      <div className="modal-actions">
        <label className="row" style={{ gap: 6 }}>{tr('On board ')}<select className="bi-sel" value={board} onChange={(e) => setBoard(e.target.value)}>{project.boards.map((x) => <option key={x.id} value={x.id}>{x.id}</option>)}</select></label>
        <span className="m">{tr`${txt.power(total)} kW in ${items.reduce((s, x) => s + x.qty, 0)} feeders`}</span>
        <span className="sp" /><button className="chip" onClick={onClose}>{tr('Cancel')}</button>
        <button className="chip primary" disabled={!board || !items.some((x) => x.qty)} onClick={() => {
          const r = addServices(project, board, items.filter((x) => x.qty > 0));
          const rec = reduce && hasLumps(r.project) ? reconcileLumps(r.project, r.project.loadAssessment!) : undefined;
          onDone(rec?.project ?? r.project, tr`Added ${r.added} service feeders on ${board}${lumpNote(rec?.changes ?? [])}`);
        }}>{tr`Add to ${board}`}</button>
      </div>
    </Modal>
  );
}

/** Load density: W/m² per floor (chart), rooms outside their benchmarks, flats. */
export function DensityPanel({ project, b }: { project: Project; b: ProjectBuilding }) {
  const floors = useMemo(() => floorLoads(project, b.id), [project, b.id]);
  const rooms = useMemo(() => roomDensities(project, b.id), [project, b.id]);
  const units = useMemo(() => unitLoads(project, b.id), [project, b.id]);
  const [all, setAll] = useState(false);
  const flagged = rooms.filter((r) => r.status === 'warn');
  const shownRooms = all ? rooms : flagged;
  const data = floors.filter((f) => f.connectedKw > 0);
  if (!data.length && !rooms.length) return <p className="m">{tr('No designed load on this building\'s floors yet — generate the DBs, or choose the DB serving each room.')}</p>;
  const max = Math.max(1, ...data.map((f) => (f.grossM2 ? (f.connectedKw * 1000) / f.grossM2 : 0)), ...data.map((f) => f.connectedKw));
  const useDensity = data.some((f) => f.grossM2 > 0);
  return (
    <>
      <div className="bi-density">
        <div className="bi-chart" role="img" aria-label={tr('Load per floor')}>
          {[...data].reverse().map((f) => {
            const v = useDensity ? (f.grossM2 ? (f.connectedKw * 1000) / f.grossM2 : 0) : f.connectedKw;
            const top = useDensity ? Math.max(...data.map((x) => (x.grossM2 ? (x.connectedKw * 1000) / x.grossM2 : 0)), 1) : max;
            return (
              <div key={f.floor.tag} className="bi-bar-row" title={tr`${f.floor.name}: ${txt.power(f.connectedKw)} kW connected, ${txt.power(f.demandKw)} kW demand${f.grossM2 ? `, ${f1((f.connectedKw * 1000) / f.grossM2)} W/m²` : ''}`}>
                <span className="bi-bar-lbl">{f.floor.tag}</span>
                <span className="bi-bar-track"><span className="bi-bar-fill" style={{ width: `${Math.max(1, (v / top) * 100)}%` }} /><span className="bi-bar-dem" style={{ width: `${Math.max(0, (useDensity ? (f.grossM2 ? (f.demandKw * 1000) / f.grossM2 : 0) : f.demandKw) / top * 100)}%` }} /></span>
                <span className="bi-bar-val">{useDensity ? `${f1(v)} W/m²` : tr`${txt.power(v)} kW`}</span>
              </div>
            );
          })}
          <p className="m">{useDensity ? tr('Connected W/m² of each floor’s gross area (darker: demand).') : tr('Connected kW per floor (enter the gross area per floor for W/m²).')}</p>
        </div>
        <div className="bi-density-side">
          <div className="bi-kpis">
            <span>{tr('Rooms checked ')}<b>{rooms.length}</b></span>
            <span className={flagged.length ? 'warn' : 'ok'}>{flagged.length ? tr`⚠ ${flagged.length} outside the benchmark` : tr('✓ all within the benchmarks')}</span>
          </div>
          {units.length > 0 && (
            <table className="bi-table compact">
              <thead><tr><th>{tr('Flat')}</th><th>{tr('DB')}</th><th>{tr('Meter')}</th><th>{tr('kW')}</th></tr></thead>
              <tbody>{units.slice(0, 12).map((u) => <tr key={u.db}><td>{u.unit} <span className="m">{u.type}</span></td><td>{u.db}</td><td>{u.meter ?? '—'}</td><td>{txt.power(u.connectedKw)}</td></tr>)}</tbody>
            </table>
          )}
          {units.length > 12 && <p className="m">{tr`+ ${units.length - 12} more flats · meters: ${Object.entries(units.reduce<Record<string, number>>((a, u) => { if (u.meter) a[u.meter] = (a[u.meter] ?? 0) + 1; return a; }, {})).map(([m, n]) => `${n} × ${m}`).join(', ')}`}</p>}
        </div>
      </div>
      {rooms.length > 0 && (
        <>
          <div className="bi-actions"><b>{tr('Rooms')}</b><label className="row"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />{tr` show all (${rooms.length})`}</label></div>
          {shownRooms.length > 0 && (
            <table className="bi-table">
              <thead><tr><th>{tr('Room')}</th><th>{tr('Floor')}</th><th>{tr('DB')}</th><th>{tr('Area')}</th><th>{tr('Lighting W/m²')}</th><th>{tr('LPD max')}</th><th>{tr('Power W')}</th><th>A/C W</th><th>{tr('Total W/m²')}</th><th>{tr('Type W/m²')}</th><th>{tr('Check')}</th></tr></thead>
              <tbody>
                {shownRooms.slice(0, 80).map((r) => (
                  <tr key={r.key}>
                    <td>{r.name}</td><td>{r.floor}</td><td>{r.db}</td><td>{txt.size(r.areaM2)} m²</td>
                    <td className={r.lpdMax && r.lpd > r.lpdMax ? 'warn' : ''}>{f1(r.lpd)}</td><td className="m">{r.lpdMax ?? '—'}</td>
                    <td>{f0(r.powerW)}</td><td>{f0(r.acW)}</td><td>{f1(r.wPerM2)}</td><td className="m">{r.expectedWPerM2 ?? '—'}</td>
                    <td className={r.status}>{r.note ?? 'OK'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="m">{tr('Lighting against the room type\'s LPD limit (e.g. ASHRAE 90.1); total against the room type\'s W/m² (½× to 1½×). Benchmarks are placeholders — set yours in Room types.')}</p>
        </>
      )}
    </>
  );
}
