import { tr } from '../../idioma';
import { X } from 'lucide-react';
import { ask } from '../ConfirmDialog';
import { STATUS_TEXT } from '../../calc/statusText';
import { useMemo, useRef, useState } from 'react';
import type { Feeder, Project, TrayCable, TrayMethod, TrayPlan, TrayRoute, TraySettings, TraySpacing } from '../../types';
import {
  addFeedersToRoute, CONSTRUCCION, deleteRoute, newTrayId, nextRouteName, odsOf, onRoute as isOnRoute, panelCables, removeFeederFromRoute,
  renameRoute, routeSettings, sizeAll, SPACING_LABEL, textoAncho, textoCorriente, TRAY_DEFAULTS, TRAY_DEPTHS, trayFeeders, trayPlanOf, trayQuantities, unroutedFeeders, type TrayResult
} from '../../calc/cableTray';
import { calibreDe } from '../../calc/co/cables';
import { CONDUCTORES } from '../../calc/co/conductores';
import { sizeText } from '../../calc/cableTable';
import { marcaParte } from '../../model/criterio';
import { boardsInSupplyOrder } from '../../calc/summary';
import { brandOf, CABLE_BRANDS, DEFAULT_CABLE_BRAND } from '../../data/cableBrands';
import { applyOdEdits, applyRoutingEdits, buildOdSheet, buildRoutingSheet } from '../../docs/traySheet';
import { lineNumbers, traySectionSvg } from '../../docs/traySection';
import { buildTrayWorkbook } from '../../docs/trayWorkbook';
import { buildTrayReportHtml } from '../../docs/trayReport';
import { workbookBytes } from '../../docs/formWorkbook';
import { saveBinary, savePdf, safeFileName } from '../../util/files';
import ClassicGrid from '../grid/ClassicGrid';
import { RequisitosBandeja } from '../BandejaPortacables';
import { MarcaCriterio } from '../PerfilNormas';
import { Page } from '../ui';
import ContainmentCalculator from './ContainmentCalculator';
import { sanitizeSvg } from '../../util/sanitize';
import { txt } from '../../util/format';

const f0 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 0 });
const f1 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
const SPACINGS = Object.keys(SPACING_LABEL) as TraySpacing[];
/** Colombia: cómo se llama en la lista de materiales la bandeja de cada fondo, mientras no se escriba otro nombre. */
type Fondo = keyof typeof CONSTRUCCION;
const TEXTO_FONDO: Record<Fondo, string> = { perforated: 'Bandeja de fondo ventilado, galvanizada', ladder: 'Bandeja tipo escalera, galvanizada', solid: 'Bandeja de fondo sólido, galvanizada' };
const textosFondo = [TRAY_DEFAULTS.trayType, ...Object.values(TEXTO_FONDO)];
const ARRANGEMENT = { touching: 'touching', spaced: 'spaced ≥ 1 D', bunched: 'bunched' };

/** Number box that commits on Enter / leaving; blank = undefined (default). */
function Num({ value, placeholder, onSet, width = 70, title }: { value?: number; placeholder?: string; onSet: (v: number | undefined) => void; width?: number; title?: string }) {
  const commit = (t: string) => {
    const s = t.trim().replace(',', '.');
    if (s === '') return value !== undefined && onSet(undefined);
    const n = Number(s);
    if (Number.isFinite(n) && n >= 0 && n !== value) onSet(n);
  };
  return (
    <input
      key={`${value ?? ''}`}
      className="tray-num"
      style={{ width }}
      inputMode="decimal"
      title={title}
      defaultValue={value ?? ''}
      placeholder={placeholder}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
    />
  );
}

const trayText = (r: TrayResult) => `${r.tiers > 1 ? `${r.tiers} × ` : ''}${r.widthMm} × ${r.depthMm}`;

/** Cable tray schedule: each SLD cable gets a route path (A-B-C) once and
 * appears on every route along it; routes are sized from the cables'
 * diameters, spacing and spare, drawn in cross-section, and give the
 * grouping factor back to the cable ratings. */
/** Cable tray page: the design's routes, or a custom calculation. */
export default function TrayScheduleView(props: { project: Project; onChange: (p: Project, step?: boolean) => void; onStatus: (m: string) => void }) {
  const [mode, setMode] = useState<'design' | 'calc'>(() => (props.project.feeders.length ? 'design' : 'calc'));
  const modeSwitch = <div className="seg">{([['design', tr('From the design')], ['calc', tr('Custom calculation')]] as const).map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>;
  if (mode === 'calc') {
    return (
      <Page title={tr('Cable containment')} intro={tr('A custom calculation, no design needed: list the cables (size and cores, or the diameter) and choose the containment — tray, ladder, basket, trunking, conduit, or buried in a trench or duct bank.')} actions={modeSwitch}>
        <MarcaCriterio marca={marcaParte(props.project, 'canalizacion')} />
        <ContainmentCalculator project={props.project} onChange={(p) => props.onChange(p, true)} onStatus={props.onStatus} />
      </Page>
    );
  }
  return <TrayDesignView {...props} modeSwitch={modeSwitch} />;
}

function TrayDesignView({ project, onChange, onStatus, modeSwitch }: {
  project: Project;
  onChange: (p: Project, step?: boolean) => void;
  onStatus: (m: string) => void;
  modeSwitch: React.ReactNode;
}) {
  const plan = useMemo(() => trayPlanOf(project), [project]);
  const s = plan.settings, ntc = s.norma === 'ntc';
  const setPlan = (next: TrayPlan, step = false) => onChange({ ...project, trays: next }, step);
  const setSettings = (patch: Partial<TraySettings>) => setPlan({ ...plan, settings: { ...s, ...patch } });
  const setRoute = (id: string, patch: Partial<TrayRoute>, step = false) =>
    setPlan({ ...plan, routes: plan.routes.map((r) => (r.id === id ? { ...r, ...patch } : r)) }, step);
  const results = useMemo(() => sizeAll(project, plan), [project, plan]);
  const quantities = useMemo(() => trayQuantities(results, s), [results, s]);
  const [showOds, setShowOds] = useState(false);
  const odSheet = useMemo(() => buildOdSheet(odsOf(plan)), [plan]);
  const boards = boardsInSupplyOrder(project);
  const [busy, setBusy] = useState(false);
  const [withFinal, setWithFinal] = useState(false);
  const [onlyUnrouted, setOnlyUnrouted] = useState(false);
  const [showRouting, setShowRouting] = useState(true);
  const unrouted = useMemo(() => unroutedFeeders(project, withFinal), [project, withFinal]);
  // Rows stay put while you type a path (a cable must not vanish from "only unrouted" mid-typing): the
  // list is taken again only when the filter, the final-circuit option or the number of cables changes.
  const rowsKey = `${onlyUnrouted}|${withFinal}|${project.feeders.length}`;
  const rowsSnapshot = useRef<{ key: string; rows: Feeder[] } | null>(null);
  if (rowsSnapshot.current?.key !== rowsKey) rowsSnapshot.current = { key: rowsKey, rows: onlyUnrouted ? unrouted : trayFeeders(project, withFinal) };
  const routingRows = rowsSnapshot.current.rows;
  const routingSheet = useMemo(() => {
    const live = routingRows.map((f) => project.feeders.find((x) => x.id === f.id)).filter((f): f is NonNullable<typeof f> => !!f);
    return buildRoutingSheet(project, live);
  }, [project, routingRows]);

  function addRoute() {
    const name = nextRouteName(plan);
    setPlan({ ...plan, routes: [...plan.routes, { id: newTrayId('r'), name, cables: [] }] }, true);
    onStatus(tr`Added route ${name} — give cables a path through it in the routing table, or add them on the route`);
  }

  async function exportExcel() {
    setBusy(true);
    try {
      const bytes = await workbookBytes(buildTrayWorkbook(project, plan, results));
      const m = await saveBinary(`${safeFileName(project.name)}-cable-tray-schedule.xlsx`, bytes, tr('Excel workbook'), 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { output: 'cableTraySchedule', project });
      if (m) onStatus(m);
    } finally {
      setBusy(false);
    }
  }
  async function exportPdf() {
    setBusy(true);
    try {
      const m = await savePdf(`${safeFileName(project.name)}-cable-tray-schedule.pdf`, buildTrayReportHtml(project, plan, results), { pageSize: 'A4', landscape: true, cssPages: true }, { output: 'cableTraySchedule', project });
      if (m) onStatus(m);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page
      title={tr('Cable tray schedule')}
      intro={ntc ? 'Escribe una vez por qué rutas pasa cada cable, por ejemplo A-B-C, y aparece en todas. Una ruta nueva se crea al escribirla. El ancho de cada bandeja sale de la ocupación de la NTC 2050, sección 392, como pide el RETIE.' : tr('Give each cable its tray route path once (e.g. A-B-C) in the routing table — type, paste or fill down (⌘D) like Excel — and it appears on every route along the way. New route names create the route. Each route is sized from the cable diameters, the spacing and the spare, drawn in cross-section, and its grouping factor derates the cables on it.')}
      actions={
        <>
          {modeSwitch}
          <button className="chip" onClick={addRoute}>{tr('+ Route')}</button>
          <button className="chip" disabled={busy || !plan.routes.length} onClick={exportPdf}>{tr('Export PDF')}</button>
          <button className="chip primary" disabled={busy || !plan.routes.length} onClick={exportExcel}>{busy ? tr('Exporting…') : tr('Export Excel')}</button>
        </>
      }
    >
      <div className="plan-settings">
        {!ntc && <label>{tr('Method')}
          <select value={s.method} onChange={(e) => setSettings({ method: e.target.value as TrayMethod })}>
            <option value="spacing">{tr('Single layer, spaced')}</option>
            <option value="fill">{tr('Fill % (bunched)')}</option>
          </select>
        </label>}
        {!ntc && s.method === 'spacing' && (
          <label>{tr('Spacing between cables')}
            <select value={s.spacing} onChange={(e) => setSettings({ spacing: e.target.value as TraySpacing })}>
              {SPACINGS.map((k) => <option key={k} value={k}>{SPACING_LABEL[k]}</option>)}
            </select>
          </label>
        )}
        {!ntc && s.method === 'spacing' && s.spacing === 'mm' && <label>{tr('Spacing (mm)')}<Num value={s.spacingMm} onSet={(v) => setSettings({ spacingMm: v ?? 0 })} /></label>}
        {!ntc && s.method === 'fill' && <label>{tr('Max fill %')}<Num value={s.fillPct} onSet={(v) => v && setSettings({ fillPct: Math.min(100, v) })} /></label>}
        <label>{tr('Spare %')}<Num value={s.sparePct} onSet={(v) => setSettings({ sparePct: v ?? 0 })} /></label>
        <label>{tr('Tray depth')}
          <select value={s.depthMm} onChange={(e) => setSettings({ depthMm: +e.target.value })}>
            {TRAY_DEPTHS.map((d) => <option key={d} value={d}>{tr`${d} mm`}</option>)}
          </select>
        </label>
        <label>{tr('Max width (then tiers)')}
          <select value={s.maxWidthMm} onChange={(e) => setSettings({ maxWidthMm: +e.target.value })}>
            {s.widths.map((w) => <option key={w} value={w}>{tr`${w} mm`}</option>)}
          </select>
        </label>
        <label>{tr('Construction')}
          {ntc ? (
            <select value={s.kind} onChange={(e) => { const kind = e.target.value as Fondo; setSettings({ kind, ...(textosFondo.includes(s.trayType) ? { trayType: TEXTO_FONDO[kind] } : {}) }); }}>
              {(Object.keys(CONSTRUCCION) as Fondo[]).map((k) => <option key={k} value={k}>{CONSTRUCCION[k]}</option>)}
            </select>
          ) : (
            <select value={s.kind} onChange={(e) => setSettings({ kind: e.target.value as 'perforated' | 'ladder' })}>
              <option value="perforated">{tr('Perforated tray')}</option>
              <option value="ladder">{tr('Cable ladder')}</option>
            </select>
          )}
        </label>
        <label>{tr('Tray type (text)')}<input key={s.trayType} defaultValue={s.trayType} style={{ width: 170 }} onBlur={(e) => e.target.value !== s.trayType && setSettings({ trayType: e.target.value })} /></label>
        <label>{tr('Supports every (m)')}<Num value={s.supportSpacingM} onSet={(v) => v && setSettings({ supportSpacingM: v })} /></label>
        <label>{tr('Tray length (m)')}<Num value={s.lengthM} onSet={(v) => v && setSettings({ lengthM: v })} title={tr('Standard length: one coupler set per joint')} /></label>
        <label className="tray-check"><input type="checkbox" checked={s.includeEcc} onChange={(e) => setSettings({ includeEcc: e.target.checked })} />{tr(' Separate 1C ECC with each feeder')}</label>
        <label className="tray-check"><input type="checkbox" checked={s.covers} onChange={(e) => setSettings({ covers: e.target.checked })} />{ntc ? ' Con tapa en más de 1,8 m seguidos' : tr(' Tray covers')}</label>
        <label className="tray-check" title={ntc ? 'La tapa baja la corriente de los multiconductores al 95 %, NTC 2050, 392.80(A)(1)(b). Los circuitos lo usan en el próximo cálculo (F5).' : tr('Derate the cables on each route for grouping (IEC 60364-5-52 Table B.52.20); the cable checks use it after the next Run (F5)')}>
          <input type="checkbox" checked={s.applyGrouping} onChange={(e) => setSettings({ applyGrouping: e.target.checked })} />{ntc ? ' Usarlo en la corriente de los circuitos' : tr(' Apply grouping to cable ratings')}
        </label>
        <label>{tr('Cable data (brand)')}
          <select
            value={plan.ods ? 'custom' : brandOf(plan.brand).id}
            onChange={async (e) => {
              if (e.target.value === 'custom') return;
              if (plan.ods && !(await ask(tr('Replace your edited cable data with the brand\'s?')))) return;
              setPlan({ ...plan, brand: e.target.value, ods: undefined }, true);
            }}
          >
            {CABLE_BRANDS.map((b) => <option key={b.id} value={b.id}>{b.name}{b.id === DEFAULT_CABLE_BRAND ? tr(' (default)') : ''}</option>)}
            {plan.ods && <option value="custom">{tr`Edited (${brandOf(plan.brand).name} based)`}</option>}
          </select>
        </label>
        <button className="chip" onClick={() => setShowOds(!showOds)}>{tr`${showOds ? tr('Hide') : tr('View / edit')} cable sizes (OD)`}</button>
      </div>

      {showOds && (
        <div className="plan-uses">
          <p className="warn m">
            {tr`${plan.ods ? tr`Your edited cable data (started from ${brandOf(plan.brand).name}).` : `${brandOf(plan.brand).note}.`} Outer diameter and minimum bending radius in mm, weight in kg/m; blank weight = typical, blank bending radius = 8 × D. Sizes missing from the table use the next bigger size. Editing makes a project copy; paste from Excel works (select the first cell, ⌘V).`}
          </p>
          <ClassicGrid
            model={odSheet}
            className="tray-od-grid"
            onStatus={onStatus}
            onEdits={(edits) => {
              const { ods, rejected } = applyOdEdits(odsOf(plan), odSheet, edits);
              if (ods !== odsOf(plan)) setPlan({ ...plan, ods }, true);
              return { changed: ods !== odsOf(plan), rejected };
            }}
          />
          {plan.ods && <button className="chip" onClick={() => setPlan({ ...plan, ods: undefined }, true)}>{tr`Back to the ${brandOf(plan.brand).name} data`}</button>}
        </div>
      )}

      {unrouted.length > 0 && (
        <div className="tray-unrouted">
          <b>{tr`${unrouted.length} cable${unrouted.length === 1 ? tr(' is') : tr('s are')} not on any tray`}</b>
          <span className="m">{unrouted.slice(0, 8).map((f) => f.id).join(', ')}{unrouted.length > 8 ? ` … +${unrouted.length - 8}` : ''}</span>
          <button className="chip" onClick={() => { setShowRouting(true); setOnlyUnrouted(true); }}>{tr('Show them')}</button>
        </div>
      )}

      <h3 className="section-title">
        {tr('1 · Cable routing')}
        <button className="chip" onClick={() => setShowRouting(!showRouting)}>{showRouting ? tr('Hide') : tr('Show')}</button>
      </h3>
      {showRouting && (
        <>
          <div className="tray-add">
            <label className="tray-check"><input type="checkbox" checked={onlyUnrouted} onChange={(e) => setOnlyUnrouted(e.target.checked)} />{tr(' Only cables not on a tray')}</label>
            <label className="tray-check"><input type="checkbox" checked={withFinal} onChange={(e) => setWithFinal(e.target.checked)} />{tr(' Include final circuits (load schedules)')}</label>
            <span className="m">{tr('Path = the routes in order, e.g. ')}<b>A-B-C</b>{tr('. Select a column block and ⌘D fills the top path down.')}</span>
          </div>
          {routingSheet.feeders.length ? (
            <ClassicGrid
              model={routingSheet}
              className="tray-routing-grid"
              onStatus={onStatus}
              onEdits={(edits) => {
                const r = applyRoutingEdits(project, routingSheet, edits);
                if (r.project !== project) onChange(r.project, true);
                if (r.created.length) onStatus(tr`Created route${r.created.length === 1 ? '' : 's'} ${r.created.join(', ')}`);
                return { changed: r.project !== project, rejected: r.rejected };
              }}
            />
          ) : (
            <p className="m">{onlyUnrouted ? tr('Every cable is on a tray.') : tr('No cables in the design yet.')}</p>
          )}
        </>
      )}

      <h3 className="section-title">{tr('2 · Routes ')}<button className="chip" onClick={addRoute}>{tr('+ Route')}</button></h3>
      {results.map((res) => (
        <RouteCard
          key={res.route.id}
          project={project}
          plan={plan}
          res={res}
          boards={boards.map((b) => b.id)}
          onProject={(p) => onChange(p, true)}
          onRoute={(patch, step) => setRoute(res.route.id, patch, step)}
          onRemove={async () => (await ask(tr`Remove route ${res.route.name}? It is also taken off the cables' paths.`)) && onChange(deleteRoute(project, res.route.id), true)}
          onStatus={onStatus}
        />
      ))}
      {!plan.routes.length && (
        <div className="tray-empty">
          <p className="m">{tr('No routes yet — type paths in the routing table above (e.g. A, A-B), or:')}</p>
          <button className="chip primary" onClick={addRoute}>{tr('+ Route A')}</button>
        </div>
      )}

      {ntc && <details className="ed-grupo ed-perfil"><summary>Dónde se permite y qué más pide el RETIE</summary><div><RequisitosBandeja /></div></details>}

      {plan.routes.length > 0 && (
        <>
          <h3 className="section-title">{tr('3 · Summary')}</h3>
          <table className="schedule tray-summary">
            <thead>
              <tr><th>{tr('Route')}</th><th>{tr('From')}</th><th>{tr('To')}</th><th>{tr('Panels (cables from)')}</th><th>{tr('Cables')}</th><th>{tr('Required width (mm)')}</th><th>{tr('Tray W × D (mm)')}</th><th>{tr('Spare')}</th><th>{tr('Grouping')}</th><th>{tr('Weight (kg/m)')}</th><th>{tr('Length (m)')}</th><th>{tr('Status')}</th></tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.route.id}>
                  <td><b>{r.route.name}</b></td>
                  <td className="l">{r.route.from ?? ''}</td>
                  <td className="l">{r.route.to ?? ''}</td>
                  <td className="l">{r.panels.join(', ') || '—'}</td>
                  <td>{r.cableCount}</td>
                  <td>{f0(r.requiredMm)}</td>
                  <td><b>{r.cableCount ? trayText(r) : '—'}</b>{r.manual && <span className="m">{tr(' (chosen)')}</span>}</td>
                  <td>{r.cableCount ? `${f0(r.sparePctActual)} %` : '—'}</td>
                  <td>{r.cableCount ? r.groupFactor.toFixed(2) : '—'}</td>
                  <td>{txt.weight(r.kgPerM)}</td>
                  <td>{r.route.lengthM ?? '—'}</td>
                  <td className={r.status}>{STATUS_TEXT[r.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {quantities.length > 0 && (
            <>
              <h3 className="section-title">{tr`4 · Tray BOQ (${s.trayType})`}</h3>
              <table className="schedule tray-summary">
                <thead><tr><th>{tr('Size W × D (mm)')}</th><th>{tr('Tray (m)')}</th><th>{tr('Bends')}</th><th>{tr('Tees')}</th><th>{tr('Reducers')}</th><th>{tr('Risers')}</th><th>{tr('Supports')}</th><th>{tr('Coupler sets')}</th>{s.covers && <th>{tr('Cover (m)')}</th>}<th>{tr('Bend radius ≥ (mm)')}</th><th>{tr('Routes')}</th></tr></thead>
                <tbody>
                  {quantities.map((q) => (
                    <tr key={q.size}>
                      <td><b>{q.size}</b></td><td>{q.lengthM ? f0(q.lengthM) : tr('— enter route lengths')}</td>
                      <td>{q.bends}</td><td>{q.tees}</td><td>{q.reducers}</td><td>{q.risers}</td><td>{q.supports}</td><td>{q.couplers}</td>
                      {s.covers && <td>{f0(q.coverM)}</td>}
                      <td>{q.bendRadiusMm || '—'}</td>
                      <td className="l">{q.routes.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="m">{tr`Tiers counted. Supports every ${s.supportSpacingM} m (both ends included); one coupler set per joint of ${s.lengthM} m lengths. Enter each route's fittings on the route.`}</p>
            </>
          )}
        </>
      )}
    </Page>
  );
}

function RouteCard({ project, plan, res, boards, onProject, onRoute, onRemove, onStatus }: {
  project: Project;
  plan: ReturnType<typeof trayPlanOf>;
  res: TrayResult;
  boards: string[];
  onProject: (p: Project) => void;
  onRoute: (patch: Partial<TrayRoute>, step?: boolean) => void;
  onRemove: () => void;
  onStatus: (m: string) => void;
}) {
  const r = res.route;
  const s = plan.settings, ntc = res.ntc;
  const eff = routeSettings(plan, r);
  const [panel, setPanel] = useState(boards[0] ?? '');
  const [withFinal, setWithFinal] = useState(false);
  const [showSection, setShowSection] = useState(true);
  const nums = lineNumbers(res.lines);
  const svg = useMemo(() => (res.cableCount ? traySectionSvg(res, plan) : ''), [res, plan]);
  /** A manual cable's fields, or a feeder's overrides on this route. */
  const setCable = (id: string | undefined, feederId: string | undefined, patch: Partial<TrayCable>) => {
    if (id) onRoute({ cables: r.cables.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
    else if (feederId) onRoute({ cables: [...r.cables, { id: newTrayId('c'), feederId, ...patch }] });
  };
  const fit = r.fittings ?? {};
  const setFit = (k: keyof NonNullable<TrayRoute['fittings']>, v: number | undefined) => onRoute({ fittings: { ...fit, [k]: v === undefined ? undefined : Math.round(v) } }, true);
  const text = (key: 'from' | 'to', width: number, placeholder: string) => (
    <input
      key={`${key}-${r[key] ?? ''}`}
      style={{ width }}
      defaultValue={r[key] ?? ''}
      placeholder={placeholder}
      onBlur={(e) => { const v = e.target.value.trim(); if (v !== (r[key] ?? '')) onRoute({ [key]: v || undefined }, true); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
    />
  );

  function addPanel() {
    const fs = panelCables(project, panel, withFinal);
    const { project: next, added } = addFeedersToRoute(project, r.name, fs.map((f) => f.id));
    if (added) onProject(next);
    onStatus(fs.length ? tr`Route ${r.name}: added ${added} cable${added === 1 ? '' : 's'} from ${panel}${added < fs.length ? tr` (${fs.length - added} already on it)` : ''}` : tr`${panel} has no outgoing cables${withFinal ? '' : tr(' (final circuits are not included)')}`);
  }

  return (
    <section className="tray-route">
      <div className="tray-head">
        <label>{tr('Route')}
          <input
            key={`name-${r.name}`}
            style={{ width: 60 }}
            defaultValue={r.name}
            title={tr('Renaming also renames it in every cable\'s path')}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (!v || v.toUpperCase() === r.name.toUpperCase()) { e.target.value = r.name; return; }
              const next = renameRoute(project, r.id, v);
              if (next === project) { e.target.value = r.name; onStatus(tr`Route ${v.toUpperCase()} already exists`); return; }
              onProject(next);
            }}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
          />
        </label>
        <label>{tr('From ')}{text('from', 170, tr('e.g. Substation'))}</label>
        <label>{tr('To ')}{text('to', 170, tr('e.g. Block A riser'))}</label>
        <label>{tr('Length (m) ')}<Num value={r.lengthM} onSet={(v) => onRoute({ lengthM: v }, true)} /></label>
        <span className="tray-fit">
          {tr('Fittings: ')}<label>{tr('bends ')}<Num value={fit.bends} width={40} placeholder="0" onSet={(v) => setFit('bends', v)} /></label>
          <label>{tr('tees ')}<Num value={fit.tees} width={40} placeholder="0" onSet={(v) => setFit('tees', v)} /></label>
          <label>{tr('reducers ')}<Num value={fit.reducers} width={40} placeholder="0" onSet={(v) => setFit('reducers', v)} /></label>
          <label>{tr('risers ')}<Num value={fit.risers} width={40} placeholder="0" onSet={(v) => setFit('risers', v)} /></label>
        </span>
        <span className="sp" />
        <button className="icon-btn" title={tr`Remove route ${r.name}`} onClick={onRemove} aria-label={tr`Remove route ${r.name}`}><X size={14} aria-hidden /></button>
      </div>

      <div className="tray-add">
        <span className="m">{tr('Add cables:')}</span>
        <select value={panel} onChange={(e) => setPanel(e.target.value)} title={tr('Panel the cables come from')}>
          {boards.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <button className="chip" onClick={addPanel} disabled={!panel}>{tr`All cables from ${panel || '…'}`}</button>
        <label className="tray-check"><input type="checkbox" checked={withFinal} onChange={(e) => setWithFinal(e.target.checked)} />{tr(' incl. final circuits')}</label>
        <select
          value=""
          onChange={(e) => {
            if (!e.target.value) return;
            onProject(addFeedersToRoute(project, r.name, [e.target.value]).project);
            onStatus(tr`Route ${r.name}: added ${e.target.value}`);
          }}
        >
          <option value="">{tr('One cable…')}</option>
          {boards.map((b) => (
            <optgroup key={b} label={tr`From ${b}`}>
              {project.feeders.filter((f) => f.boardId === b && !isOnRoute(r, f)).map((f) => (
                <option key={f.id} value={f.id}>{f.id} → {f.feedsBoardId ?? f.name} ({f.parallel && f.parallel > 1 ? `${f.parallel} × ` : ''}{ntc ? `${f.cores} × ${sizeText(f.cableCsaMm2)}` : `${f.cores}C × ${f.cableCsaMm2}`})</option>
              ))}
            </optgroup>
          ))}
        </select>
        <button className="chip" onClick={() => onRoute({ cables: [...r.cables, { id: newTrayId('c'), cores: 4, qty: 1 }] }, true)}>{tr('+ Manual cable')}</button>
      </div>

      <div className={`tray-body${showSection && svg ? ' with-section' : ''}`}>
        <table className="schedule tray-table">
          <thead>
            <tr><th>#</th><th>{tr('From')}</th><th>{tr('To')}</th><th>{tr('Cable')}</th><th>{tr('Path')}</th><th>{tr('No.')}</th><th>{tr('OD (mm)')}</th><th>{tr('kg/m')}</th><th>Σ D</th><th /></tr>
          </thead>
          <tbody>
            {res.lines.map((l) => {
              const c = l.cableId ? r.cables.find((x) => x.id === l.cableId) : undefined;
              const manual = !l.feederId;
              return (
                <tr key={l.id} className={l.ecc ? 'tray-ecc' : undefined}>
                  <td>{nums.get(l.id)}</td>
                  {l.ecc ? (
                    <><td className="m l">{l.from}</td><td className="m l">{l.to}</td></>
                  ) : manual && c ? (
                    <>
                      <td><input key={`f-${c.from ?? ''}`} defaultValue={c.from ?? ''} placeholder={tr('Panel')} onBlur={(e) => setCable(c.id, undefined, { from: e.target.value.trim() || undefined })} /></td>
                      <td><input key={`t-${c.to ?? ''}`} defaultValue={c.to ?? ''} placeholder={tr('To')} onBlur={(e) => setCable(c.id, undefined, { to: e.target.value.trim() || undefined })} /></td>
                    </>
                  ) : (
                    <><td className="l">{l.from}</td><td className="l">{l.to}</td></>
                  )}
                  <td className={`l${l.missing ? ' bad' : ''}`}>
                    {manual && c && !l.ecc ? (
                      <span className="tray-size">
                        <select value={c.cores ?? 4} onChange={(e) => setCable(c.id, undefined, { cores: +e.target.value })}>
                          {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{ntc ? n : `${n}C`}</option>)}
                        </select>
                        ×
                        {ntc ? (
                          <select value={calibreDe(c.csaMm2 ?? 0)?.seccion_mm2 ?? ''} aria-label="Calibre" onChange={(e) => setCable(c.id, undefined, { csaMm2: e.target.value ? +e.target.value : undefined })}>
                            <option value="">Calibre…</option>
                            {CONDUCTORES.map((k) => <option key={k.calibre} value={k.seccion_mm2}>{k.calibre} {k.unidad}</option>)}
                          </select>
                        ) : <>
                        <Num value={c.csaMm2} placeholder={tr('mm²')} width={56} onSet={(v) => setCable(c.id, undefined, { csaMm2: v })} />
                        {tr('mm²')}</>}
                      </span>
                    ) : (
                      <>{l.description}{l.feederId && !l.ecc && <span className="m"> · {l.feederId}</span>}{l.missing && ` — ${l.missing}`}</>
                    )}
                  </td>
                  <td className="m">{l.ecc ? '' : manual ? tr`${r.name} only` : l.path ?? r.name}</td>
                  <td>{l.ecc ? l.qty : <Num value={c?.qty} placeholder={String(l.qty)} width={44} title={manual ? tr('Number of cables') : tr('Blank = the parallel runs of the design')} onSet={(v) => setCable(c?.id, l.feederId, { qty: v === undefined ? undefined : Math.max(1, Math.round(v)) })} />}</td>
                  <td className={l.unknownSize ? 'warn' : undefined} title={l.unknownSize ? tr('Size not in the cable data — next size up') : undefined}>
                    {l.ecc ? f1(l.odMm) : <Num value={c?.odMm} placeholder={f1(l.odMm)} width={52} title={tr('Blank = from the cable data')} onSet={(v) => setCable(c?.id, l.feederId, { odMm: v || undefined })} />}
                  </td>
                  <td>{txt.weight(l.kgPerM)}</td>
                  <td>{f0(l.qty * l.odMm)}</td>
                  <td>
                    {!l.ecc && (
                      <button
                        className="icon-btn"
                        title={manual ? tr('Remove this cable') : tr`Take ${l.feederId} off route ${r.name} (and its path)`}
                        onClick={() => (manual ? onRoute({ cables: r.cables.filter((x) => x.id !== l.cableId) }, true) : onProject(removeFeederFromRoute(project, r.id, l.feederId!)))}
                        aria-label={manual ? tr('Remove this cable') : tr`Take ${l.feederId} off route ${r.name} (and its path)`}
                      ><X size={14} aria-hidden /></button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!res.lines.length && <tr><td colSpan={10} className="m">{tr`No cables on this route yet — give cables the path ${r.name} in the routing table, or add them here.`}</td></tr>}
          </tbody>
        </table>
        {showSection && svg && (
          <figure className="tray-section" title={tr`Cross-section of route ${r.name}, to scale`}>
            <div dangerouslySetInnerHTML={{ __html: sanitizeSvg(svg) }} />
            <figcaption className="m">{tr`Route ${r.name} — to scale; numbers as in the table, hatched = spare`}</figcaption>
          </figure>
        )}
      </div>

      <div className="tray-calc">
        <div className="tray-opts">
          {!ntc && <label>{tr('Method')}
            <select value={r.method ?? ''} onChange={(e) => onRoute({ method: (e.target.value || undefined) as TrayMethod | undefined })}>
              <option value="">{tr`Default (${s.method === 'spacing' ? tr('spaced') : tr('fill %')})`}</option>
              <option value="spacing">{tr('Single layer, spaced')}</option>
              <option value="fill">{tr('Fill % (bunched)')}</option>
            </select>
          </label>}
          {ntc ? null : eff.method === 'spacing' ? (
            <label>{tr('Spacing')}
              <select value={r.spacing ?? ''} onChange={(e) => onRoute({ spacing: (e.target.value || undefined) as TraySpacing | undefined })}>
                <option value="">{tr`Default (${SPACING_LABEL[s.spacing]}${s.spacing === 'mm' ? ` ${s.spacingMm}` : ''})`}</option>
                {SPACINGS.map((k) => <option key={k} value={k}>{SPACING_LABEL[k]}</option>)}
              </select>
              {eff.spacing === 'mm' && <Num value={r.spacingMm} placeholder={String(s.spacingMm)} width={50} onSet={(v) => onRoute({ spacingMm: v })} />}
            </label>
          ) : (
            <label>{tr('Fill % ')}<Num value={r.fillPct} placeholder={String(s.fillPct)} width={50} onSet={(v) => onRoute({ fillPct: v })} /></label>
          )}
          <label>{tr('Spare % ')}<Num value={r.sparePct} placeholder={String(s.sparePct)} width={50} onSet={(v) => onRoute({ sparePct: v })} /></label>
          <label>{tr('Depth')}
            <select value={r.depthMm ?? ''} onChange={(e) => onRoute({ depthMm: e.target.value ? +e.target.value : undefined })}>
              <option value="">{tr`Default (${s.depthMm})`}</option>
              {TRAY_DEPTHS.map((d) => <option key={d} value={d}>{tr`${d} mm`}</option>)}
            </select>
          </label>
          {svg && <button className="chip" onClick={() => setShowSection(!showSection)}>{tr`${showSection ? tr('Hide') : tr('Show')} cross-section`}</button>}
        </div>
        <div className="tray-result">
          {ntc ? <span className="m">{textoAncho(res, eff.sparePct)}</span> : <span className="m">
            {eff.method === 'spacing'
              ? <>{tr`Σ D ${f0(res.sumOdMm)} + spacing ${f0(res.clearanceMm)} = `}<b>{tr`${f0(res.occupiedMm)} mm`}</b></>
              : <>{tr`Cable area ${f0(res.cableAreaMm2)} mm² ÷ (${eff.fillPct} % × ${eff.depthMm} mm) = `}<b>{tr`${f0(res.occupiedMm)} mm`}</b></>}
            {tr` + ${eff.sparePct} % spare → required `}<b>{tr`${f0(res.requiredMm)} mm`}</b>
          </span>}
          <span className="tray-pick">
            {tr('Tray')}
            <select
              value={r.widthMm ?? ''}
              onChange={(e) => onRoute({ widthMm: e.target.value ? +e.target.value : undefined, ...(e.target.value ? {} : { tiers: undefined }) }, true)}
            >
              <option value="">{tr`Auto (${res.autoTiers > 1 ? `${res.autoTiers} × ` : ''}${res.autoWidthMm})`}</option>
              {s.widths.map((w) => <option key={w} value={w}>{tr`${w} mm`}</option>)}
            </select>
            ×
            <select value={r.tiers ?? ''} onChange={(e) => onRoute({ tiers: e.target.value ? +e.target.value : undefined }, true)} title={tr('Tiers')}>
              <option value="">{r.widthMm !== undefined || r.tiers !== undefined ? tr`${res.tiers} tier${res.tiers > 1 ? 's' : ''} (auto)` : tr('Auto tiers')}</option>
              {[1, 2, 3, 4, 5, 6].map((t) => <option key={t} value={t}>{tr`${t} tier${t > 1 ? 's' : ''}`}</option>)}
            </select>
          </span>
          <b className={`tray-answer ${res.status}`}>
            {res.cableCount ? tr`${trayText(res)} mm · spare ${f0(res.sparePctActual)} % · ${txt.weight(res.kgPerM)} kg/m` : '—'}
          </b>
          {res.notes.length > 0 && <span className="m">{res.notes.join(' · ')}</span>}
        </div>
        {res.cableCount > 0 && (
          <div className="m">
{ntc ? textoCorriente(res, s.covers, s.applyGrouping) : <>{tr('Grouping ')}<b>× {res.groupFactor.toFixed(2)}</b>{tr` — ${res.loadedPerTier} loaded cable${res.loadedPerTier === 1 ? '' : 's'} per tier, ${ARRANGEMENT[res.arrangement]}, ${res.tiers} tier${res.tiers === 1 ? '' : 's'}, ${s.kind === 'ladder' ? tr('cable ladder') : tr('perforated tray')} (IEC 60364-5-52 ${res.arrangement === 'bunched' ? 'B.52.17' : 'B.52.20'})${s.applyGrouping ? tr(' — applied to the cable ratings (Run / F5)') : tr(' — not applied (switched off)')}`}</>}
            {res.bendMm > 0 && <>{ntc ? ' Curvas y tes: radio interior ≥ ' : tr(' · Bends and tees: inside radius ≥ ')}<b>{tr`${res.bendMm} mm`}</b>{res.bendEstimated ? tr(' (8 × D, estimated)') : ''}</>}
          </div>
        )}
      </div>
    </section>
  );
}
