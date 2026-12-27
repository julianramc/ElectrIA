import { tr } from '../../idioma';
import { REFLECTANCES } from '../../calc/lighting';
import { alumbrado } from '../../calc/co/iluminacion';
import { lugarDeCuarto, usoDeCuarto } from '../../calc/co/lugarCuarto';
import { luminairesOf, roomLighting, roomLightingDefaults, type RoomLightingInput, type RoomLightingResult } from '../../calc/roomLighting';
import { circuitLabel, circuitWay, type PointLuminaire } from '../../model/cadDevices';
import { m, m2 } from '../../model/cadMeasure';
import { pointMax } from '../../model/circuitRoom';
import { ROOM_SCOPE_MAX, type RoomLightPlan, type RoomScope } from '../../model/roomScope';
import type { AlumbradoCuarto, BuildingRoom, Feeder, Project } from '../../types';
import { MedidorLimite, Sello } from '../../ui/design';
import { CamposLugar, limitesAlumbrado, selloDe } from '../AlumbradoNormas';
import RoomScopeButtons from './RoomScopeButtons';

/** Light room (LUX) settings: the luminaire and the room's values the engineer changed (blank = the room's default). */
export interface LuxSettings { lum: string; mf: string; uf: string; refl: string; replace: boolean; lux?: string; ceil?: string; wp?: string; /** Perfil Colombia: la fila del RETILAP y la de VEEI. */ lugar?: string; uso?: string }
/** `refl` vacío: las reflectancias del perfil. */
export const LUX_START: LuxSettings = { lum: '', mf: '0.8', uf: '', refl: '', replace: true };
/** What belongs to one room only: cleared when another room is taken. */
export const LUX_OTHER_ROOM: Partial<LuxSettings> = { lux: undefined, ceil: undefined, wp: undefined, lugar: undefined, uso: undefined };

const num = (s: string | undefined, d: number) => (s !== undefined && s.trim() !== '' && Number.isFinite(Number(s)) ? Number(s) : d);

const conLugar = (room: BuildingRoom, s: LuxSettings): BuildingRoom => (s.lugar || s.uso ? { ...room, alumbrado: { ...room.alumbrado, ...(s.lugar ? { lugar: s.lugar, uso: undefined } : {}), ...(s.uso ? { uso: s.uso } : {}) } } : room);

/** Perfil Colombia: lo que queda guardado en el cuarto al poner sus luces, para que la memoria lo revise igual. */
export function alumbradoGuardado(p: Project, room: BuildingRoom, s: LuxSettings): AlumbradoCuarto {
  const cuarto = conLugar(room, s), { input, result } = lightingOf(p, room, s), x = lugarDeCuarto(cuarto);
  return {
    lugar: x.ref, ...(cuarto.alumbrado?.uso ? { uso: cuarto.alumbrado.uso } : {}), ...(x.minima_lux === null ? { propia_lux: input.targetLux } : {}),
    altura_m: input.ceilingM - input.suspensionM, plano_m: input.workPlaneM, reflectancias: input.reflectance, mantenimiento: input.mf, ...(result.ufEstimated ? {} : { utilizacion: result.uf })
  };
}

/** The lumen-method input for a room from its defaults and the settings, and the result. */
export function lightingOf(p: Project, room: BuildingRoom, s: LuxSettings): { input: RoomLightingInput; result: RoomLightingResult; luminaire: PointLuminaire } {
  const d = roomLightingDefaults(p, conLugar(room, s));
  const list = luminairesOf();
  const lum = list.find((x) => x.id === s.lum) ?? list[0];
  const input: RoomLightingInput = {
    ...d, targetLux: num(s.lux, d.targetLux), ceilingM: num(s.ceil, d.ceilingM), workPlaneM: num(s.wp, d.workPlaneM), reflectance: s.refl || d.reflectance,
    mf: num(s.mf, d.mf), lumens: lum.lumens, watts: lum.watts, shrMax: lum.shrMax, ...(s.uf.trim() ? { uf: num(s.uf, NaN) } : {})
  };
  const luminaire: PointLuminaire = { id: lum.id, label: lum.label, watts: lum.watts, lumens: lum.lumens, ...(lum.manufacturer ? { manufacturer: lum.manufacturer } : {}) };
  return { input, result: roomLighting(room.outline ?? [], input), luminaire };
}

/** Side panel of Light room: the room kept, its inputs, the result and Place. */
export default function RoomLightingPanel({ project, room, lit, settings, onSettings, circuits, feederId, onFeeder, onPlace, onCancel, scope, onScope, counts, plan, levelName, typeLabel }: {
  project: Project;
  room?: BuildingRoom;
  lit?: { input: RoomLightingInput; result: RoomLightingResult };
  settings: LuxSettings;
  onSettings: (s: LuxSettings) => void;
  circuits: Feeder[];
  feederId: string;
  onFeeder: (id: string) => void;
  onPlace: () => void;
  onCancel: () => void;
  /** All rooms like this: the rooms one run takes, and what they come to. */
  scope?: RoomScope;
  onScope?: (s: RoomScope) => void;
  counts?: Record<RoomScope, number>;
  plan?: RoomLightPlan;
  levelName?: string;
  typeLabel?: string;
}) {
  if (!room || !lit) return (<><h4>{tr('Light room')}</h4><div className="cad-devform"><span className="m">{tr('Point at a room to see its lights, click to keep them. The room needs an outline (Room area, Trace or Rooms).')}</span></div></>);
  const { input, result: r } = lit;
  const set = (k: keyof LuxSettings) => (e: { target: { value: string } }) => onSettings({ ...settings, [k]: e.target.value });
  const bad = !!r.invalid;
  const co = project.perfil === 'co', cuarto = conLugar(room, settings), lugar = lugarDeCuarto(cuarto);
  const retilap = co && !bad && r.count ? alumbrado({ lugar: lugar.ref, uso: usoDeCuarto(project, cuarto), area_m2: r.areaM2, flujo_lm: r.count * input.lumens, potencia_W: r.totalW, utilizacion: r.uf, mantenimiento: input.mf, propia_lux: input.targetLux }) : undefined;
  const lumId = luminairesOf().find((x) => x.id === settings.lum)?.id ?? luminairesOf()[0].id;
  return (
    <>
      <h4>{tr('Light room ')}<span className="m">{tr`${room.name} · ${m2(r.areaM2)} · perimeter ${m(r.perimeterM)}`}</span></h4>
      <div className="cad-devform">
        {co && <CamposLugar lugar={lugar.ref} uso={cuarto.alumbrado?.uso} propuesto={usoDeCuarto(project, cuarto)}
          onLugar={(v) => onSettings({ ...settings, ...LUX_OTHER_ROOM, ceil: settings.ceil, lugar: v })} onUso={(v) => onSettings({ ...settings, uso: v })} />}
        <label>{co ? (lugar.minima_lux === null ? 'Lux de tu diseño' : `Lux que buscas (mínimo ${lugar.minima_lux})`) : tr`Target lux (room type: ${roomLightingDefaults(project, room).targetLux})`}<input aria-label={tr('Target lux')} type="number" value={settings.lux ?? String(input.targetLux)} onChange={set('lux')} /></label>
        <label>{tr('Ceiling (m)')}<input aria-label={tr('Ceiling height')} type="number" step="0.1" value={settings.ceil ?? String(input.ceilingM)} onChange={set('ceil')} /></label>
        <label>{tr('Working plane (m)')}<input aria-label={tr('Working plane')} type="number" step="0.05" value={settings.wp ?? String(input.workPlaneM)} onChange={set('wp')} /></label>
        <label>{tr('Reflectances')}<select aria-label={tr('Reflectances')} value={input.reflectance} onChange={set('refl')}>{REFLECTANCES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
        <label>{tr('Luminaire (database: Luminaires)')}<select aria-label={tr('Luminaire')} value={lumId} onChange={set('lum')}>{luminairesOf().map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label>{tr('Maintenance factor')}<input aria-label={tr('Maintenance factor')} type="number" step="0.05" value={settings.mf} onChange={set('mf')} /></label>
        <label>{tr('UF (blank = estimated)')}<input aria-label={tr('Utilisation factor')} type="text" placeholder={tr('estimated')} value={settings.uf} onChange={set('uf')} /></label>
        <label>{tr('Circuit')}<select aria-label={tr('Circuit')} value={feederId} onChange={(e) => onFeeder(e.target.value)}>
          <option value="">{tr('Choose a circuit…')}</option>
          {circuits.map((f) => <option key={f.id} value={f.id}>{circuitLabel(project, f)}</option>)}
        </select></label>
        {scope && onScope && <div className="cad-scope-wrap"><span>{tr('Rooms')}</span><RoomScopeButtons scope={scope} onScope={onScope} counts={counts} /></div>}
        <label className="m"><span><input type="checkbox" checked={settings.replace} onChange={(e) => onSettings({ ...settings, replace: e.target.checked })} />{tr(' Replace the lights already in this room')}</span></label>
      </div>
      {plan ? <RoomsLighting plan={plan} scope={scope} levelName={levelName} typeLabel={typeLabel} onPlace={onPlace} onCancel={onCancel} /> : <>
      {bad ? <div className="cad-devform"><span className="m">{r.invalid}</span></div> : (
        <dl className="cad-props" aria-label={tr('Lighting result')}>
          <dt>{tr('Room index K')}</dt><dd>{r.k.toFixed(2)}</dd>
          <dt>{tr`UF${r.ufEstimated ? tr(' (est.)') : ''}`}</dt><dd>{r.uf.toFixed(2)}</dd>
          <dt>{tr('Needed')}</dt><dd>{r.required.toFixed(1)}</dd>
          <dt>{tr('Placed')}</dt><dd>{r.count}</dd>
          <dt>{tr('Achieved')}</dt><dd>{tr`${Math.round(r.achievedLux)} lx`}</dd>
          <dt>{tr('Spacing')}</dt><dd>{r.spacingXM.toFixed(2)} × {r.spacingYM.toFixed(2)} m</dd>
          <dt>{tr('SHR')}</dt><dd>{r.shr.toFixed(2)}{input.shrMax ? ` / ${input.shrMax}` : ''}</dd>
          <dt>{tr('Power')}</dt><dd>{r.totalW} W · {r.wPerM2.toFixed(1)} W/m²</dd>
        </dl>
      )}
      <div className="cad-devform">
        {retilap?.valor && <div className="ed-panel-alumbrado">{limitesAlumbrado(retilap.valor).map((x) => <MedidorLimite key={x.etiqueta} {...x} />)}{selloDe(retilap.valor) && <Sello estado={selloDe(retilap.valor)!} />}</div>}
        {retilap && retilap.advertencias.map((w) => <span key={w} className="m">{w}</span>)}
        {!bad && (r.warnings.length ? r.warnings.map((w) => <span key={w} className="m">⚠ {w}</span>) : !co && <span className="m">{tr('✓ Meets the target')}</span>)}
        <div className="cad-devbtns">
          <button className="chip primary" disabled={bad || !r.count || !feederId} title={feederId ? undefined : tr('Choose the circuit first')} onClick={onPlace}>{tr`Place ${r.count} light${r.count === 1 ? '' : 's'}`}</button>
          <button className="chip" onClick={onCancel}>{tr('Cancel')}</button>
        </div>
        {!co && <span className="m">{tr('Average illuminance only — DIALux / Relux for uniformity and glare')}</span>}
      </div>
      </>}
    </>
  );
}

/** The lights of several rooms, each room on one circuit, and Place. */
function RoomsLighting({ plan, scope, levelName, typeLabel, onPlace, onCancel }: { plan: RoomLightPlan; scope?: RoomScope; levelName?: string; typeLabel?: string; onPlace: () => void; onCancel: () => void }) {
  const n = plan.rows.length, s = (k: number) => (k === 1 ? '' : 's');
  const out = plan.rows.filter((r) => !r.feederId), max = pointMax('ltg');
  const per = plan.rows.filter((r) => r.feederId).map((r) => r.points.length);
  return (
    <>
      <dl className="cad-props" aria-label={tr('Lighting of the rooms')}>
        <dt>{tr('Rooms')}</dt><dd>{(scope === 'type' ? tr`${n} ${typeLabel ?? ''} room${s(n)} on ${levelName ?? ''}` : tr`${n} room${s(n)} on ${levelName ?? ''}`).replace(/ {2,}/g, ' ').trim()}</dd>
        <dt>{tr('Lights')}</dt><dd>{plan.lights}{per.length ? ` (${per.slice(0, 12).join(' · ')}${per.length > 12 ? ' …' : ''})` : ''}</dd>
        <dt>{tr('Circuits')}</dt><dd>{plan.circuits.map((c) => <div key={c.feeder.id}>{circuitWay(c.feeder)} +{c.added} → {c.after} / {max}</div>)}</dd>
        {out.length > 0 && <><dt>{tr('Left out')}</dt><dd>{out.map((r) => <div key={r.room.id}>{r.room.name}: {r.why}</div>)}</dd></>}
      </dl>
      <div className="cad-devform">
        <div className="cad-devbtns"><button className="chip primary" disabled={!plan.lights} onClick={onPlace}>{tr`Place ${plan.lights} light${s(plan.lights)} in ${plan.rooms} room${s(plan.rooms)}`}</button><button className="chip" onClick={onCancel}>{tr('Cancel')}</button></div>
        <span className="m">{tr`Each room's lights go on one circuit. Up to ${ROOM_SCOPE_MAX} rooms a run.`}</span>
      </div>
    </>
  );
}
