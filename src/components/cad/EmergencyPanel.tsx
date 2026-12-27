import { marcaParte } from '../../model/criterio';
import { MarcaCriterio } from '../PerfilNormas';
import { tr } from '../../idioma';
import { durationH, EMPHASIS_LABEL, signViewingM, TYPICAL_FITTING, type EmergencyFittingData, type EmergencyLayout, type EmphasisKind } from '../../calc/emergencyLighting';
import { circuitLabel } from '../../model/cadDevices';
import { m } from '../../model/cadMeasure';
import type { Feeder, Project } from '../../types';

/** Emergency (EM) settings: what a click adds, and the fitting's spacing table, sign and premises (typed values). */
export type EmMode = 'route' | 'open' | 'point';
export interface EmSettings { mode: EmMode; kind: EmphasisKind; rs: string; re: string; os: string; ow: string; signMm: string; lit: '200' | '100'; hours: '3' | '1' }
export const EM_START: EmSettings = {
  mode: 'route', kind: 'call-point', rs: String(TYPICAL_FITTING.routeSpacingM), re: String(TYPICAL_FITTING.routeEndM), os: String(TYPICAL_FITTING.openSpacingM), ow: String(TYPICAL_FITTING.openWallM),
  signMm: '150', lit: '200', hours: String(durationH(true)) as '3'
};
export const EM_PROMPT: Record<EmMode, string> = {
  route: tr('EM  Escape route: click its points from the far end to the exit, Enter to finish:'),
  open: tr('EM  Open area: click inside a room (over 60 m², or one the route passes through); click again to take it off:'),
  point: tr('EM  Point of emphasis: choose what it is, then click where it is:')
};

const num = (s: string, d: number) => (s.trim() !== '' && Number.isFinite(Number(s)) ? Number(s) : d);
/** The fitting data and sign viewing distance from the settings. */
export function emFitting(s: EmSettings): { fitting: EmergencyFittingData; signViewM: number } {
  const t = TYPICAL_FITTING;
  return {
    fitting: { routeSpacingM: num(s.rs, t.routeSpacingM), routeEndM: num(s.re, t.routeEndM), openSpacingM: num(s.os, t.openSpacingM), openWallM: num(s.ow, t.openWallM), watts: t.watts },
    signViewM: signViewingM(num(s.signMm, 150), s.lit === '200')
  };
}
const typical = (s: EmSettings) => [s.rs, s.re, s.os, s.ow].join() === [EM_START.rs, EM_START.re, EM_START.os, EM_START.ow].join();

/** Side panel of Emergency: what to add, the fitting, the result and Place. */
export default function EmergencyPanel({ project, settings, onSettings, layout, routes, openRooms, circuits, feederId, onFeeder, onPlace, onCancel }: {
  project: Project;
  settings: EmSettings;
  onSettings: (s: EmSettings) => void;
  layout: EmergencyLayout;
  routes: number;
  openRooms: string[];
  circuits: Feeder[];
  feederId: string;
  onFeeder: (id: string) => void;
  onPlace: () => void;
  onCancel: () => void;
}) {
  const set = (k: keyof EmSettings) => (e: { target: { value: string } }) => onSettings({ ...settings, [k]: e.target.value });
  const { fitting, signViewM } = emFitting(settings);
  const n = (why: string) => layout.fittings.filter((f) => f.why === why).length;
  const total = layout.fittings.length, signs = layout.signs.length;
  const warnings = [...layout.warnings, ...(typical(settings) ? [tr('Spacings typical — enter the manufacturer\'s spacing table')] : [])];
  return (
    <>
      <h4>{tr('Emergency lighting ')}<span className="m">{tr('BS 5266-1 / EN 1838')}</span></h4>
      <MarcaCriterio marca={marcaParte(project, 'emergencia')} />
      <div className="cad-pal" role="group" aria-label={tr('What to add')}>
        {(['route', 'open', 'point'] as const).map((md) => (
          <button key={md} aria-pressed={settings.mode === md} onClick={() => onSettings({ ...settings, mode: md })}>{{ route: tr('Escape route'), open: tr('Open area'), point: tr('Point of emphasis') }[md]}</button>
        ))}
      </div>
      <div className="cad-devform">
        <label>{tr('Point to mark')}<select aria-label={tr('Point to mark')} value={settings.kind} onChange={set('kind')}>{(Object.keys(EMPHASIS_LABEL) as EmphasisKind[]).map((k) => <option key={k} value={k}>{EMPHASIS_LABEL[k]}</option>)}</select></label>
        <label>{tr('Route spacing / end (m, spacing table)')}<span className="cad-devbtns"><input aria-label={tr('Route spacing')} type="number" step="0.5" value={settings.rs} onChange={set('rs')} /><input aria-label={tr('Route end distance')} type="number" step="0.5" value={settings.re} onChange={set('re')} /></span></label>
        <label>{tr('Open spacing / wall (m)')}<span className="cad-devbtns"><input aria-label={tr('Open area spacing')} type="number" step="0.5" value={settings.os} onChange={set('os')} /><input aria-label={tr('Open area wall distance')} type="number" step="0.5" value={settings.ow} onChange={set('ow')} /></span></label>
        <label>{tr('Exit sign height (mm)')}<span className="cad-devbtns"><input aria-label={tr('Exit sign height')} type="number" step="25" value={settings.signMm} onChange={set('signMm')} /><select aria-label={tr('Exit sign lighting')} value={settings.lit} onChange={set('lit')}><option value="200">{tr('internally lit')}</option><option value="100">{tr('externally lit')}</option></select></span></label>
        <label>{tr('Premises')}<select aria-label={tr('Premises')} value={settings.hours} onChange={set('hours')}><option value="3">{tr('People sleep / reoccupied — 3 h')}</option><option value="1">{tr('Immediate evacuation, not reoccupied — 1 h')}</option></select></label>
        <label>{tr('Circuit')}<select aria-label={tr('Circuit')} value={feederId} onChange={(e) => onFeeder(e.target.value)}>
          <option value="">{tr('Choose a circuit (unswitched)…')}</option>
          {circuits.map((f) => <option key={f.id} value={f.id}>{circuitLabel(project, f)}</option>)}
        </select></label>
      </div>
      <dl className="cad-props" aria-label={tr('Emergency lighting result')}>
        <dt>{tr('Escape routes')}</dt><dd>{routes} · {m(layout.lengthM)}</dd>
        <dt>{tr('Largest gap')}</dt><dd>{m(layout.maxGapM)} (≤ {fitting.routeSpacingM} m)</dd>
        <dt>{tr('At ends / exit')}</dt><dd>{n('end')}</dd>
        <dt>{tr('Changes of direction')}</dt><dd>{n('direction')}</dd>
        <dt>{tr('Points of emphasis')}</dt><dd>{n('emphasis')}</dd>
        <dt>{tr('To meet spacing')}</dt><dd>{n('spacing')}</dd>
        <dt>{tr('Open area')}</dt><dd>{n('open-area')}{openRooms.length ? ` (${openRooms.join(', ')})` : ''}</dd>
        <dt>{tr('Signs')}</dt><dd>{tr`${signs} · ${signViewM.toFixed(0)} m view`}</dd>
        <dt>{tr('Duration')}</dt><dd>{settings.hours} h</dd>
        <dt>{tr('Load')}</dt><dd>{(total + signs) * fitting.watts} W</dd>
      </dl>
      <div className="cad-devform">
        {warnings.map((w) => <span key={w} className="m">⚠ {w}</span>)}
        <div className="cad-devbtns">
          <button className="chip primary" disabled={!total || !feederId} title={feederId ? undefined : tr('Choose the circuit first')} onClick={onPlace}>{tr`Place ${total} fitting${total === 1 ? '' : 's'} and ${signs} sign${signs === 1 ? '' : 's'}`}</button>
          <button className="chip" onClick={onCancel}>{tr('Cancel')}</button>
        </div>
        <span className="m">{tr('Spacings are typical until you enter the manufacturer\'s table')}</span>
      </div>
    </>
  );
}
