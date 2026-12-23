import { tr } from '../../idioma';
import { inside } from '../../model/cadMeasure';
import { SWITCH_TYPES, type PlacedItem } from '../../model/cadDevices';
import type { DeviceEdit } from '../../model/deviceEdit';
import type { BuildingRoom, RoomType } from '../../types';
import { groups, paletteGroup, repeatGroup, undoEntries, viewGroup, type CtxEntry, type CtxHead, type CtxItem, type MenuCommon } from './cadContextMenu';

/** Design CAD: the right-click menus of LV and ELV objects (phase 2 of the context-menu plan, docs/notes/Future
 * development/UI UX proposals - 2026-11-11 - Context-aware right-click menus.md): devices, boards, ELV devices and
 * rooms. Pure, as cadContextMenu.ts: each entry is a typed command (`cmd`) or a page action (`act`: 'dev' runs a device
 * edit, its `arg` "edit|value"; 'room' a room action on the room under the cursor). */

/** What the page opens from a menu: a board's load schedule, the SLD at a circuit or board, a board's own diagram, the
 * riser, the cable schedule of a board, the ELV page, the drawing register (sheet list). */
export type CadShow = { to: 'load-schedule' | 'sld' | 'board' | 'riser' | 'cable-schedule' | 'cable-tray' | 'elv' | 'drawing-register'; board?: string; feeder?: string };

/** Device edits the menu adds to those of the toolbar (deviceEdit.ts). */
export type DeviceMore = 'samecircuit' | 'sametype' | 'homerun' | 'homeruns' | 'schedule' | 'sld' | 'board' | 'riser' | 'feeder' | 'elvschedule' | 'rotate';

export interface DeviceMenuState extends MenuCommon {
  /** The devices picked. */
  items: readonly PlacedItem[];
  /** The toolbar's edits for them (editsFor). */
  edits: readonly DeviceEdit[];
  /** Circuit ▸: the circuits to put LV devices on ('now' the one they are all on). */
  circuits: readonly { id: string; label: string; now?: boolean }[];
  /** Swap device type ▸ (replacements). */
  swaps: readonly { id: string; label: string; now?: boolean }[];
  /** Filter ▸: the types picked, with how many. */
  types: readonly { id: string; label: string; count: number }[];
  /** The LV devices picked are all on this circuit (wired: it has its home run drawn). */
  circuit?: { id: string; board: string; wired: boolean };
  /** One type picked. */
  oneType: boolean;
  /** The page can open the load schedule, SLD and ELV pages. */
  canShow: boolean;
  /** The last command, for Repeat at the top. */
  repeat?: string;
}

const dev = (label: string, edit: DeviceEdit | DeviceMore, arg?: string, key?: string, more: Partial<CtxItem> = {}): CtxItem => ({ label, act: 'dev', arg: arg === undefined ? edit : `${edit}|${arg}`, ...(key ? { key } : {}), ...more });
/** "edit|value" back into the edit and its value. */
export function devArg(arg: string): { edit: DeviceEdit | DeviceMore; value?: string } {
  const i = arg.indexOf('|');
  return i < 0 ? { edit: arg as DeviceEdit } : { edit: arg.slice(0, i) as DeviceEdit, value: arg.slice(i + 1) };
}
/** An electrical row: its icon in the accent amber. */
const lv = (x: CtxItem, icon: CtxItem['icon']): CtxItem => ({ ...x, icon, lv: true });
/** A list's value: the current one is marked. */
const pick = (x: { id: string; label: string; now?: boolean }, edit: DeviceEdit): CtxItem => dev(x.label, edit, x.id, undefined, x.now ? { now: true, off: true } : {});

/** Arrange ▸: align in a row or column, space equally, array on line, match: those the toolbar has for them. */
function arrange(s: DeviceMenuState): CtxEntry[] {
  const has = (e: DeviceEdit) => s.edits.includes(e);
  const sub: CtxEntry[] = [
    ...(has('row') ? [dev(tr('Align in a row'), 'row')] : []), ...(has('column') ? [dev(tr('Align in a column'), 'column')] : []),
    ...(has('space') ? [dev(tr('Space equally'), 'space')] : []), ...(has('array') ? [dev(tr('Array on line…'), 'array', undefined, 'ARL')] : []),
    ...(has('match') ? [dev(tr('Match to this'), 'match', undefined, 'MA')] : [])
  ];
  return sub.length ? [lv({ label: tr('Arrange'), sub }, 'arrange')] : [];
}
/** Erase, Move, Copy selection: those the toolbar has for them. */
const modify = (s: DeviceMenuState): CtxEntry[] => [
  ...(s.edits.includes('delete') ? [dev(tr('Erase'), 'delete', undefined, tr('Del'), { icon: 'erase', bad: true })] : []),
  ...(s.edits.includes('move') ? [dev(tr('Move'), 'move', undefined, 'M', { icon: 'move' })] : []), ...(s.edits.includes('copy') ? [dev(tr('Copy selection'), 'copy', undefined, 'CO', { icon: 'copy' })] : [])
];
const filter = (s: DeviceMenuState): CtxEntry[] => (s.edits.includes('filter') ? [{ label: tr('Filter'), icon: 'filter', sub: s.types.map((t) => dev(`${t.label} only`, 'filter', t.id, String(t.count))) }] : []);
/** Invert selection, Deselect all, then the rest of the select group. */
const select = (s: DeviceMenuState, ...before: CtxEntry[]): CtxEntry[] => [...before, { label: tr('Invert selection'), cmd: 'SELECTINVERT', icon: 'invert' }, { label: tr('Deselect all'), key: 'Esc', act: 'deselect', icon: 'deselect' }, ...filter(s), { label: tr('Count'), cmd: 'COUNT', icon: 'count' }];

/** The header of the devices picked: the board, or how many of which device, on which circuit. */
export function deviceHead(s: Pick<DeviceMenuState, 'items' | 'circuit'>): CtxHead {
  const n = s.items.length, first = s.items[0], fam = new Set(s.items.map((d) => d.what));
  if (fam.size > 1) return { icon: 'boxes', title: tr`${n} devices` };
  if (first.what === 'board' && n === 1) return { icon: 'schedule', title: first.id, detail: first.label !== first.id ? first.label : undefined };
  const same = new Set(s.items.map((d) => d.label)).size === 1;
  return { icon: 'device', title: same ? (n > 1 ? `${n} × ${first.label}` : first.label) : tr`${n} devices`, detail: s.circuit ? first.detail.split(' · ')[0] || undefined : undefined };
}

/** The menu of the devices picked: LV devices (lights, sockets, switches…), one board, ELV devices, or a mix. */
export function deviceMenu(s: DeviceMenuState): CtxEntry[] {
  const fam = new Set(s.items.map((d) => d.what));
  const what = fam.size > 1 ? 'mixed' : s.items[0]?.what;
  const c = s.circuit, one = s.items.length === 1;
  let own: CtxEntry[], sel: CtxEntry[], mod = modify(s);
  if (what === 'board' && one) {
    own = [...(s.canShow ? [lv(dev(tr('Open board'), 'board'), 'open'), lv(dev(tr('Load schedule'), 'schedule'), 'schedule'), lv(dev(tr('Show in SLD'), 'sld'), 'sld'), lv(dev(tr('Show in riser'), 'riser'), 'layers')] : []),
      lv({ label: tr('Board tools'), sub: [dev(tr('Select all fed devices'), 'circuits'), dev(tr('Draw home-runs'), 'homeruns', undefined, 'WC'), dev(tr('Rename board…'), 'rename'), ...(s.canShow ? [dev(tr('Feeder cables'), 'feeder')] : [])] }, 'tools')];
    sel = select(s);
  } else if (what === 'lv') {
    own = [...(s.edits.includes('circuit') ? [lv({ label: tr('Circuit'), sub: [...s.circuits.map((x) => pick(x, 'circuit')), '-', ...(c ? [dev(c.wired ? tr('Remove home-run') : tr('Draw home-run'), 'homerun', undefined, 'W1')] : [])] }, 'circuit')] : []),
      ...(s.edits.includes('replace') && s.swaps.length ? [lv({ label: tr('Swap device type'), sub: s.swaps.map((x) => pick(x, 'replace')) }, 'swap')] : []),
      ...(c && s.canShow ? [lv(dev(tr('Show in SLD'), 'sld'), 'sld'), lv(dev(tr('Show in load schedule'), 'schedule'), 'schedule')] : []), ...arrange(s)];
    sel = select(s, ...(c ? [dev(tr('Select same circuit'), 'samecircuit', undefined, undefined, { icon: 'samecircuit' })] : []), ...(s.oneType ? [dev(tr('Select same type'), 'sametype', undefined, undefined, { icon: 'sametype' })] : []));
  } else if (what === 'elv') {
    own = [...(s.edits.includes('replace') && s.swaps.length ? [lv({ label: tr('Swap device (same system)'), sub: s.swaps.map((x) => pick(x, 'replace')) }, 'swap')] : []),
      ...(s.canShow ? [lv(dev(tr('Show in ELV schedule'), 'elvschedule'), 'schedule')] : []), ...(s.edits.includes('coverage') ? [lv(dev(tr('Coverage'), 'coverage', undefined, 'COV'), 'device')] : []), ...arrange(s)];
    mod = [...mod, ...(one ? [dev(tr('Rotate (to face a point)'), 'rotate', undefined, 'RO', { icon: 'rotate' })] : [])];
    sel = select(s, ...(s.oneType ? [dev(tr('Select same type'), 'sametype', undefined, undefined, { icon: 'sametype' })] : []));
  } else {
    // A mix (or several boards): what they all have.
    own = arrange(s);
    sel = select(s);
  }
  // DTAG tags the devices and boards picked, in a group of its own.
  return groups(repeatGroup(s.repeat), own, [{ label: tr('Tag…'), cmd: 'DTAG', key: 'DTAG' }, ...(one && s.items[0].what === 'acc' && SWITCH_TYPES.includes(String(s.items[0].symbol?.plan)) ? [{ label: tr('Lights it controls…'), cmd: 'SWLINK', key: 'SWLINK' }] : [])], undoEntries(s), mod, viewGroup(), sel, paletteGroup(s));
}

/** The room under the cursor, on the blank-canvas menu: one flyout of the room's tools. */
export interface RoomMenuState {
  room: BuildingRoom;
  /** The room type's name. */
  typeLabel?: string;
  /** The ELV device Fill room places (chosen on the arrow of Fill room). */
  elv?: string;
}
export function roomEntry(s: RoomMenuState): CtxItem {
  const r = (label: string, arg: string, key?: string): CtxItem => ({ label, act: 'room', arg, ...(key ? { key } : {}) });
  return {
    label: tr`Room ${s.room.name}`, icon: 'room', lv: true,
    sub: [r(tr('Light room…'), 'lux', 'LUX'), r(tr('Socket room…'), 'sock', 'SOCK'), r(tr('Lux check'), 'luxcheck'), r(tr('Emergency lighting'), 'em', 'EM'), r(s.elv ? tr`Fill with ${s.elv}` : tr('Fill with an ELV device…'), 'fill', 'FILL'),
      r(tr('Select devices in room'), 'select'), r(tr('Room loads'), 'loads'), r(tr('Area'), 'area'), r(tr('Rename room…'), 'rename'), r(tr('Room type…'), 'type', s.typeLabel)]
  };
}

type Pt = [number, number];
/** The devices whose point (metres on the plan) is inside the room's outline. */
export function devicesInRoom(items: readonly PlacedItem[], room: BuildingRoom): PlacedItem[] {
  const o = room.outline;
  if (!o || o.length < 3) return [];
  return items.filter((d) => inside([d.x, d.y] as Pt, o));
}

/** Room loads: the connected load from the room type's W/m² over its area, the demand after its demand factor, and the
 * devices placed in it by kind ("6 Lighting · 4 Socket"). */
export function roomLoads(room: BuildingRoom, type: RoomType | undefined, placed: readonly PlacedItem[]): { connectedKw: number; demandKw: number; line: string } {
  const n = room.count ?? 1;
  const connectedKw = type ? (type.wPerM2 * room.areaM2 * n) / 1000 : 0;
  const demandKw = type ? connectedKw * type.demandFactor : 0;
  const by = new Map<string, number>();
  for (const d of devicesInRoom(placed, room)) by.set(d.label, (by.get(d.label) ?? 0) + 1);
  const devices = [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, c]) => `${c} ${k}`).join(' · ');
  return { connectedKw, demandKw, line: tr`${type ? `${type.label}: ` : ''}${connectedKw.toFixed(2)} kW connected, ${demandKw.toFixed(2)} kW demand${type ? ` (${type.wPerM2} W/m² × ${room.areaM2.toFixed(1)} m²${n > 1 ? ` × ${n}` : ''}, ×${type.demandFactor})` : tr(' (no room type)')}${devices ? ` · ${devices}` : tr(' · no devices placed')}` };
}

/** Lux check: the lights placed in the room against the number the lumen method asks for. */
export function luxCheckLine(name: string, placed: number, needed: number, lux: number): string {
  const verdict = placed >= needed ? 'enough' : `${needed - placed} short`;
  return tr`LUX CHECK  ${name}: ${placed} light${placed === 1 ? '' : 's'} placed, ${needed} needed for ${lux} lx — ${verdict}`;
}

/** The tray-route side of a cable tray drawn: the route's cables, and its fill at the drawn width. */
export function trayCheckLine(widthMm: number, fillPct: number, limitPct: number, autoWidthMm: number): string {
  const ok = fillPct <= limitPct;
  return tr`FILL  ${widthMm} mm tray: ${fillPct.toFixed(1)}% full (limit ${limitPct}%) — ${ok ? tr('OK') : tr('over the limit')}${autoWidthMm !== widthMm ? tr` · the cables need ${autoWidthMm} mm` : ''}`;
}

