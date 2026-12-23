import { tr } from '../../idioma';
import { useState } from 'react';
import type { Project } from '../../types';
import { childRows, countsLine, deviceRows, devicesOf, type ChildRow, type LevelNode, type LevelTree } from '../../model/levelTree';
import type { PlanTarget } from '../../model/planTarget';

/** Design CAD's Plans list as a tree: buildings (when there are several), levels with elevation, plan file and
 * status, and under a level (folded until opened) its counts, rooms, boards and, for the drawing shown, its sheets
 * and Check level. The page does the opening and showing; the tree keeps only what is folded, on this computer. */

const KEY = 'lvds.cad.levelTree';
/** What is open: levels and their lists ("l:<level>", "r:<level>", "b:<level>", "d:<level>") are open when listed; a building
 * ("c:<building>") is folded when listed. */
const load = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };
const save = (list: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* not kept */ } };

/** "+4.50 m", "0.00 m", "−4.50 m". */
export const elevationText = (m: number) => `${m > 0 ? '+' : m < 0 ? '−' : ''}${Math.abs(m).toFixed(2)} m`;

export interface LevelTreeProps {
  project: Project;
  tree: LevelTree;
  /** The level of the drawing shown (when it is set), and what is known of it for its list. */
  shownKey?: string;
  layouts: { id: string; name: string }[];
  /** Check level: the items to look at, once it has been run on the shown level. */
  toLook?: number;
  busy: boolean;
  canOpen: (file: string) => boolean;
  isOpen: (file: string) => boolean;
  /** The newer revision of a level's plan found in its folder, if any. */
  newer?: (node: LevelNode) => string | undefined;
  onOpen: (node: LevelNode) => void;
  onLocate: (node: LevelNode) => void;
  onShow: (node: LevelNode, target: PlanTarget) => void;
  onLayout: (id: string) => void;
  onCheck: (node: LevelNode) => void;
  onContext: (node: LevelNode, at: { x: number; y: number }) => void;
}

export default function CadLevelTree(p: LevelTreeProps) {
  const [open, setOpen] = useState<string[]>(load);
  const flip = (k: string) => setOpen((o) => { const n = o.includes(k) ? o.filter((x) => x !== k) : [...o, k]; save(n); return n; });
  const many = p.tree.buildings.length > 1;

  const row = (n: LevelNode) => {
    const here = n.key === p.shownKey;
    const inTab = !!n.file && p.isOpen(n.file);
    const canOpen = !!n.file && p.canOpen(n.file);
    const newer = p.newer?.(n);
    const status = newer ? tr('! newer file in folder') : here || inTab ? 'open' : n.file ? (canOpen ? '' : tr('Locate…')) : 'open…';
    const unfolded = open.includes(`l:${n.key}`);
    return (
      <div key={n.key} role="listitem" className="cad-lt-lvl">
        <div className="cad-lt-head" onContextMenu={(e) => { e.preventDefault(); p.onContext(n, { x: e.clientX, y: e.clientY }); }}>
          <button className="cad-lt-fold" aria-expanded={unfolded} aria-label={tr`What is on ${n.label}`} onClick={() => flip(`l:${n.key}`)}>{unfolded ? '▾' : '▸'}</button>
          <button className={`cad-lyr${n.file ? '' : ' off'}`} aria-current={here || undefined} disabled={p.busy || (here && !!n.file)}
            title={n.file ? (canOpen ? tr`Open ${n.file}` : tr`${n.file}: its folder is not known on this computer. Click to find it`) : tr`Open a drawing as the plan of ${n.floor.name}`}
            onClick={() => (n.file && !canOpen ? p.onLocate(n) : p.onOpen(n))}>
            <b>{n.label}</b><span className="m cad-lt-el">{elevationText(n.elevationM)}</span>{n.file ?? tr('no plan')}<span className="m" title={newer ? tr`${newer} is a newer revision of ${n.file}` : undefined}>{status}</span>
          </button>
        </div>
        {unfolded && level(n, here)}
      </div>
    );
  };

  const list = (n: LevelNode, id: 'r' | 'b', title: string, rows: ChildRow[]) => {
    if (!rows.length) return null;
    const k = `${id}:${n.key}`, on = open.includes(k);
    return (
      <div className="cad-lt-sub">
        <button className="cad-lt-fold cad-lt-title" aria-expanded={on} onClick={() => flip(k)}>{on ? '▾' : '▸'} {title} ({rows.length})</button>
        {on && rows.map((r) => (
          <button key={r.id} className="cad-lyr cad-lt-item" disabled={p.busy || !r.target} title={r.target ? tr`Show ${r.label} on the plan` : tr`${r.label} is not placed on a plan`}
            onClick={() => r.target && p.onShow(n, r.target)}>{r.label}<span className="m">{r.detail}</span></button>
        ))}
      </div>
    );
  };

  const level = (n: LevelNode, here: boolean) => {
    const line = countsLine(n.counts);
    const rows = childRows(p.project, n);
    return (
      <div className="cad-lt-in">
        {line ? <div className="m cad-lt-counts">{line}</div> : <div className="m cad-lt-counts">{tr('Nothing on this level yet')}</div>}
        {list(n, 'r', tr('Rooms'), rows.rooms)}
        {list(n, 'b', tr('Boards'), rows.boards)}
        {devicesOf(n.counts) > 0 && (
          <div className="cad-lt-sub">
            <button className="cad-lt-fold cad-lt-title" aria-expanded={open.includes(`d:${n.key}`)} onClick={() => flip(`d:${n.key}`)}>{tr`${open.includes(`d:${n.key}`) ? '▾' : '▸'} Devices (${devicesOf(n.counts)})`}</button>
            {open.includes(`d:${n.key}`) && deviceRows(n.counts).map(([k, c]) => <div key={k} className="cad-lyr cad-lt-item">{k}<span className="m">{c}</span></div>)}
          </div>
        )}
        {here && p.layouts.length > 0 && (
          <div className="cad-lt-sub">
            <span className="m cad-lt-title">{tr`Sheets (${p.layouts.length})`}</span>
            {p.layouts.map((l) => <button key={l.id} className="cad-lyr cad-lt-item" onClick={() => p.onLayout(l.id)}>{l.name}</button>)}
          </div>
        )}
        {here && (
          <button className="cad-lyr cad-lt-item" onClick={() => p.onCheck(n)}>{tr('Check level')}{p.toLook !== undefined ? <span className="m">{tr`${p.toLook} to look at`}</span> : null}</button>
        )}
      </div>
    );
  };

  return (
    <div className="cad-layers" role="list" aria-label={tr('Plans of this project')}>
      {p.tree.buildings.map((b) => {
        const folded = open.includes(`c:${b.id}`);
        return (
          <div key={b.id} className="cad-lt-bld">
            {many && <button className="cad-lyr cad-lt-bhead" aria-expanded={!folded} onClick={() => flip(`c:${b.id}`)}>{folded ? '▸' : '▾'} <b>{b.name}</b></button>}
            {!folded && b.levels.map(row)}
          </div>
        );
      })}
    </div>
  );
}
