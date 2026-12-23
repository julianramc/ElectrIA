import { tr } from '../idioma';
import { buildingInfoOf } from '../calc/building';
import { floorLabel, floorList, type Floor } from './levels';
import { planFloors, planOfLevel } from './cadPlans';
import { lvItemOf } from './cadDevices';
import { planTarget, windowOf, type PlanTarget } from './planTarget';
import { sketchOf } from './cadSketch';
import type { Project } from '../types';

/** The level tree of Design CAD's Drawing panel: buildings, their levels (a typical group is one row) with the plan
 * file of each, and what the project holds on each level. Read from what is stored; nothing is kept here. */

export interface LevelCounts { rooms: number; boards: number; lighting: number; power: number; elv: number; routes: number; trays: number; sheets: number }
export interface LevelNode {
  floor: Floor;
  key: string;
  /** "L1 First floor", or "L2–L9  Typical ×8" for a typical group. */
  label: string;
  elevationM: number;
  typical?: { count: number; last: Floor };
  file?: string;
  counts: LevelCounts;
}
export interface BuildingNode { id: string; name: string; levels: LevelNode[] }
export interface LevelTree { buildings: BuildingNode[]; withPlan: number; total: number }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function countsOf(p: Project, f: Floor, file: string | undefined): LevelCounts {
  const b = f.ref.building, l = f.ref.level;
  const lv = (p.lvPoints ?? []).filter((d) => d.buildingId === b && d.levelId === l);
  const lighting = lv.filter((d) => lvItemOf(d.type, d.variant)?.group === 'Lighting').length;
  const links = file ? (p.cadPlanLinks ?? []).filter((x) => same(x.file, file)) : [];
  return {
    rooms: buildingInfoOf(p).rooms.filter((r) => r.buildingId === b && r.levelId === l).length,
    boards: p.boards.filter((x) => x.level?.building === b && x.level.level === l).length,
    lighting, power: lv.length - lighting,
    elv: (p.elvDevices ?? []).filter((d) => d.buildingId === b && d.levelId === l).length,
    routes: links.reduce((n, x) => n + Object.keys(x.routes ?? {}).length, 0),
    trays: file ? sketchOf(p, file).filter((it) => it.tray).length : 0,
    sheets: (p.drawingSet?.sheets ?? []).filter((s) => s.kind === 'plan' && s.buildingId === b && s.levelId === l).length
  };
}

/** Buildings and levels, bottom to top, each with its plan file and counts. */
export function levelTree(p: Project): LevelTree {
  const all = floorList(p.building);
  const nodes = planFloors(p).map((floor): LevelNode => {
    const group = all.filter((f) => f.ref.building === floor.ref.building && f.ref.level === floor.ref.level);
    const last = group[group.length - 1];
    const file = planOfLevel(p, floor.ref)?.file;
    const typical = group.length > 1 ? { count: group.length, last } : undefined;
    return {
      floor, key: floor.key, file, elevationM: floor.elevationM, ...(typical ? { typical } : {}),
      label: typical ? tr`${floor.tag}–${last.tag}  Typical ×${group.length}` : `${floor.tag} ${floor.name}`.trim(),
      counts: countsOf(p, floor, file)
    };
  });
  const buildings: BuildingNode[] = [];
  for (const n of nodes) {
    let b = buildings.find((x) => x.id === n.floor.buildingId);
    if (!b) { b = { id: n.floor.buildingId, name: n.floor.buildingName, levels: [] }; buildings.push(b); }
    b.levels.push(n);
  }
  return { buildings, withPlan: nodes.filter((n) => n.file).length, total: nodes.length };
}

/** Devices on a level: lighting, power and ELV together. */
export const devicesOf = (c: LevelCounts): number => c.lighting + c.power + c.elv;

/** What a level's counts line says: "Rooms 14 · Boards 2 · Devices 186", zero counts left out (the services are in the Devices list). */
export function countsLine(c: LevelCounts): string {
  const all: [string, number][] = [[tr('Rooms'), c.rooms], [tr('Boards'), c.boards], [tr('Devices'), devicesOf(c)], [tr('Routes'), c.routes], [tr('Trays'), c.trays], [tr('Sheets'), c.sheets]];
  return all.filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(' · ');
}

/** The rows of a level's Devices list: one per service, zero left out. */
export function deviceRows(c: LevelCounts): [string, number][] {
  return ([[tr('Lighting'), c.lighting], [tr('Power'), c.power], ['ELV', c.elv]] as [string, number][]).filter(([, n]) => n > 0);
}

/** One row of a level's Rooms or Boards list; `target` is what a click shows on the plan (none when it is not placed). */
export interface ChildRow { id: string; label: string; detail: string; target?: PlanTarget }

/** The rooms and boards of a level, for the list under its row. */
export function childRows(p: Project, node: LevelNode): { rooms: ChildRow[]; boards: ChildRow[] } {
  const file = node.file;
  const { building: b, level: l } = node.floor.ref;
  const lvl = floorLabel(p.building, node.floor);
  const rooms = buildingInfoOf(p).rooms.filter((r) => r.buildingId === b && r.levelId === l).map((r): ChildRow => ({
    id: r.id, label: r.name, detail: `${Math.round(r.areaM2 * 10) / 10} m²`,
    ...(file && (r.outline?.length ?? 0) >= 3 ? { target: { level: node.floor.ref, file, kind: 'devices', keys: [], itemIds: [], box: windowOf(r.outline!), label: `${r.name} · ${lvl}` } as PlanTarget } : {})
  }));
  const boards = p.boards.filter((x) => x.level?.building === b && x.level.level === l).map((x): ChildRow => {
    const t = planTarget(p, { board: x.id });
    return { id: x.id, label: x.id, detail: typeof t === 'string' ? tr('not placed') : 'placed', ...(typeof t === 'string' ? {} : { target: t }) };
  });
  return { rooms, boards };
}
