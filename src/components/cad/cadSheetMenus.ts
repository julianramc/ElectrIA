import { tr } from '../../idioma';
import { SHEET_STATUSES } from '../../model/drawingSet';
import { isLocked, VP_ARRANGEMENTS, VP_SCALES, type PlanViewport } from '../../model/planViewports';
import type { CadRef } from '../../model/cadRefs';
import { groups, paletteGroup, tidy, undoEntries, zoomList, type CtxAct, type CtxEntry, type CtxHead, type CtxIcon, type CtxItem, type MenuCommon } from './cadContextMenu';

/** Design CAD: the right-click menus of blocks, references and sheets (phase 3 of the context-menu plan, docs/notes/
 * Future development/UI UX proposals - 2026-11-11 - Context-aware right-click menus.md): a block of the opened drawing,
 * a reference drawing, a viewport and the paper of a layout. Pure, as cadContextMenu.ts: each entry is a typed command
 * (`cmd`) or a page action (`act`, its `arg` "action|value"). Blocks drawn here use the drawn-object menu
 * (SketchEditPanel.tsx). */

const item = (act: CtxAct, label: string, action: string, value?: string, key?: string, off?: boolean, more: Partial<CtxItem> = {}): CtxItem =>
  ({ label, act, arg: value === undefined ? action : `${action}|${value}`, ...(key ? { key } : {}), ...(off ? { off } : {}), ...more });
/** "action|value" back into the action and its value. */
export function argOf(arg: string): { action: string; value?: string } {
  const i = arg.indexOf('|');
  return i < 0 ? { action: arg } : { action: arg.slice(0, i), value: arg.slice(i + 1) };
}
/** A list's value: the current one is marked (and off, as it is chosen already). */
const val = (x: CtxItem, now: boolean): CtxItem => (now ? { ...x, now: true, off: true } : x);
const ICON_OF: Record<string, CtxIcon> = { Line: 'line', Polyline: 'pline', 'Closed polyline': 'pline', Circle: 'circle', Arc: 'arc', Ellipse: 'ellipse', Text: 'text', Note: 'mtext', Multileader: 'mtext', Block: 'insert', Hatch: 'hatch', Point: 'point', Dimension: 'dim' };

/** The header of an object of the opened drawing picked: its kind, and its layer. */
export function drawingObjectHead(s: { kind: string; layer?: string; picked: number }): CtxHead {
  if (s.picked !== 1) return { icon: 'boxes', title: tr`${s.picked} picked`, detail: tr('opened drawing') };
  return { icon: ICON_OF[s.kind] ?? 'line', title: s.kind, detail: s.layer ? tr`opened drawing · ${s.layer}` : tr('opened drawing') };
}

/** An object of the opened drawing (the architect's) picked: a block of it, or another object. Its own part of the
 * one order: Block tools, Undo and Redo, Erase, Pan and Zoom, Deselect all, Properties and Options. */
export function drawingObjectMenu(s: MenuCommon & { block?: string; picked: number; zoomSel?: boolean }): CtxEntry[] {
  const dw = (label: string, action: string, key?: string, icon?: CtxIcon) => item('dw', label, action, undefined, key, undefined, icon ? { icon } : {});
  return groups(
    s.block && s.picked === 1 ? [{ label: tr('Block tools'), icon: 'tools', sub: [dw(tr('Count instances'), 'count'), dw(tr('Explode into drawn objects'), 'explode', 'X'), dw(tr('Copy as a block of this drawing'), 'copyblock', 'INSERT'), dw(tr('Crop…'), 'crop', 'CROP')] }] : [],
    undoEntries(s),
    [{ label: tr('Erase'), key: 'Del', cmd: 'ERASE', bad: true, icon: 'erase' }],
    [{ label: tr('Pan'), key: 'P', cmd: 'PAN', icon: 'pan' }, zoomList(!!s.zoomSel)],
    [{ label: tr('Deselect all'), key: 'Esc', act: 'deselect', icon: 'deselect' }],
    paletteGroup(s)
  );
}

/** The fades offered (%), as the References palette has them. */
export const REF_FADES = [0, 25, 50, 70, 90];

/** A reference drawing under the cursor. */
export function xrefMenu(r: Pick<CadRef, 'name' | 'clip' | 'fade' | 'unloaded' | 'print'>): CtxEntry[] {
  const x = (label: string, action: string, value?: string, key?: string, off?: boolean, icon?: CtxIcon) => item('xref', label, action, value, key, off, icon ? { icon } : {});
  return tidy([
    x(tr('Open reference'), 'open', undefined, undefined, undefined, 'open'), '-',
    { label: tr('Clip'), icon: 'crop', sub: [x(tr('New boundary'), 'clip', undefined, 'XCLIP'), x(tr('Remove clip'), 'unclip', undefined, undefined, !r.clip)] },
    { label: tr('Fade'), sub: REF_FADES.map((f) => val(x(`${f} %`, 'fade', String(f)), r.fade === f)) },
    x(tr('Compare with new revision…'), 'compare', undefined, 'XCOMPARE'), x(tr('Detect rooms from walls'), 'rooms', undefined, 'DETECTROOMS'), x(tr('Reload'), 'reload', undefined, undefined, undefined, 'reload'),
     x(r.unloaded ? tr('Load') : tr('Unload'), 'unload', undefined, undefined, undefined, 'unload'), x(tr('Detach'), 'detach', undefined, undefined, undefined, 'detach'), x(tr('Bind (save a copy)…'), 'bind', undefined, undefined, undefined, 'bind'), '-',
    x(r.print ? tr('Do not print on sheets') : tr('Print on sheets'), 'print', undefined, undefined, undefined, 'print'), x(tr('Reference layers…'), 'layers', undefined, 'LM', undefined, 'layers'), '-',
    x(tr('Properties (References palette)…'), 'manager', undefined, 'XR', undefined, 'references')
  ]);
}

/** Right-click inside a viewport frame on a layout (on the paper, not working in it). */
export function viewportMenu(v: PlanViewport, scales: number[] = VP_SCALES, propsOn = false): CtxEntry[] {
  const vp = (label: string, action: string, value?: string, key?: string, off?: boolean, more: Partial<CtxItem> = {}) => item('vp', label, action, value, key, off, more);
  return tidy([
    vp(tr('Activate (model space)'), 'ms', undefined, 'Dbl-click', undefined, { icon: 'activate' }), vp(tr('Show on the Model tab'), 'max', undefined, undefined, undefined, { icon: 'expand' }), '-',
    { label: tr('Viewport scale'), icon: 'scale', sub: (scales.includes(v.scale) ? scales : [...scales, v.scale].sort((a, b) => a - b)).map((k) => val(vp(`1:${k}`, 'scale', String(k)), v.scale === k)) },
    isLocked(v) ? vp(tr('Unlock display'), 'lock', undefined, 'VPLOCK', undefined, { icon: 'unlock' }) : vp(tr('Lock display'), 'lock', undefined, 'VPLOCK', undefined, { icon: 'lock' }),
    vp(v.frame ? tr('Frame does not print') : tr('Frame prints'), 'frame', undefined, undefined, undefined, { icon: 'frame' }), vp(tr('Clip to an outline…'), 'clip', undefined, 'VPCLIP', undefined, { icon: 'crop' }), ...(v.clip ? [vp(tr('Remove the outline'), 'unclip')] : []), '-',
    vp(tr('Viewport layers…'), 'layers', undefined, 'LM', undefined, { icon: 'layers' }), '-',
    vp(tr('Erase viewport'), 'erase', undefined, tr('Del'), undefined, { icon: 'erase', bad: true }), '-',
    item('paper', tr('Plot this layout…'), 'cmd', 'PLOT', 'PLOT', undefined, { icon: 'plot' }), item('paper', tr('Page setup and title block…'), 'cmd', 'PAGESETUP', undefined, undefined, { icon: 'pagesetup' }), '-',
    { label: tr('Properties'), key: 'Ctrl+1', act: 'properties', on: propsOn, icon: 'properties' }
  ]);
}

/** The header of the viewport under the cursor. */
export const viewportHead = (v: Pick<PlanViewport, 'scale'>): CtxHead => ({ icon: 'viewport', title: tr('Viewport'), detail: `1:${v.scale}` });

/** Right-click on the paper of a layout, outside the viewports: new viewport and tables, the sheet's issue status and the
 * sheet list, plot. Layout commands (MV, LEGEND, PLOT…) are read on the page, so they run as 'paper' actions. */
export function paperMenu(s: { status?: string }): CtxEntry[] {
  const pp = (label: string, action: string, value?: string, key?: string, off?: boolean, icon?: CtxIcon) => item('paper', label, action, value, key, off, icon ? { icon } : {});
  return tidy([
    pp(tr('New viewport'), 'cmd', 'MV', 'MV', undefined, 'plus'), { label: tr('Arrange viewports'), icon: 'arrangevp', sub: VP_ARRANGEMENTS.map((a) => pp(a.label, 'cmd', `VPORTS ${a.id}`)) }, pp(tr('Legend table'), 'cmd', 'LEGEND', 'LEGEND', undefined, 'legend'), pp(tr('Notes table'), 'cmd', 'NOTES', 'NOTES', undefined, 'notes'), '-',
    { label: tr('Issue status'), icon: 'status', sub: SHEET_STATUSES.map((st) => val(pp(st, 'status', st), s.status === st)) },
    pp(tr('Sheet list'), 'register', undefined, undefined, undefined, 'sheets'), '-',
    pp(tr('Plot this layout…'), 'cmd', 'PLOT', 'PLOT', undefined, 'plot'), pp(tr('Page setup and title block…'), 'cmd', 'PAGESETUP', undefined, undefined, 'pagesetup'), '-',
    pp(tr('Model tab'), 'cmd', 'MODEL', 'MODEL', undefined, 'model')
  ]);
}

/** Right-click on a layout of the drawing (its own, from the file, or one made here with +): the model through a
 * viewport, its scale, display lock and frame (one made here), the layout itself, and the Model tab. The file's own
 * layouts are still shown as saved: their viewports are not changed here; layouts made here are. */
export function drawingPaperMenu(s: { inside: boolean; editable: boolean; scale?: number; scales?: number[]; locked?: boolean; frame?: boolean; clipped?: boolean }): CtxEntry[] {
  const scales = s.scales ?? VP_SCALES;
  const fp = (label: string, action: string, value?: string, key?: string, off?: boolean, more: Partial<CtxItem> = {}) => item('fpaper', label, action, value, key, off, more);
  if (s.inside && s.editable) {
    return tidy([
      fp(tr('Activate (model space)'), 'ms', undefined, 'Dbl-click', undefined, { icon: 'activate' }), fp(tr('Show on the Model tab'), 'max', undefined, undefined, undefined, { icon: 'expand' }), '-',
      { label: tr('Viewport scale'), icon: 'scale', sub: (s.scale && !scales.includes(s.scale) ? [...scales, s.scale].sort((a, b) => a - b) : scales).map((k) => val(fp(`1:${k}`, 'scale', String(k)), s.scale === k)) },
      s.locked ? fp(tr('Unlock display'), 'lock', undefined, 'VPLOCK', undefined, { icon: 'unlock' }) : fp(tr('Lock display'), 'lock', undefined, 'VPLOCK', undefined, { icon: 'lock' }),
      fp(s.frame ? tr('Frame does not print') : tr('Frame prints'), 'frame', undefined, undefined, undefined, { icon: 'frame' }), fp(tr('Clip to an outline…'), 'clip', undefined, 'VPCLIP', undefined, { icon: 'crop' }), ...(s.clipped ? [fp(tr('Remove the outline'), 'unclip')] : []), '-',
      fp(tr('Erase viewport'), 'erase', undefined, undefined, undefined, { icon: 'erase', bad: true }), '-',
      fp(tr('Plot this layout…'), 'cmd', 'PLOT', 'PLOT', undefined, { icon: 'plot' }), fp(tr('Page setup…'), 'cmd', 'PAGESETUP', undefined, undefined, { icon: 'pagesetup' })
    ]);
  }
  if (s.inside) return tidy([fp(tr('Show on the Model tab'), 'max', undefined, undefined, undefined, { icon: 'expand' }), '-', fp(tr('Plot this layout…'), 'cmd', 'PLOT', 'PLOT', undefined, { icon: 'plot' }), '-', fp(tr('New layout'), 'cmd', 'LAYOUT', 'LAYOUT', undefined, { icon: 'newlayout' }), fp(tr('Model tab'), 'cmd', 'MODEL', 'MODEL', undefined, { icon: 'model' })]);
  if (s.editable) {
    return tidy([
      fp(tr('New viewport'), 'cmd', 'MV', 'MV', undefined, { icon: 'plus' }), { label: tr('Arrange viewports'), icon: 'arrangevp', sub: VP_ARRANGEMENTS.map((a) => fp(a.label, 'cmd', `VPORTS ${a.id}`)) }, '-',
      fp(tr('Plot this layout…'), 'cmd', 'PLOT', 'PLOT', undefined, { icon: 'plot' }), fp(tr('Page setup…'), 'cmd', 'PAGESETUP', 'PAGESETUP', undefined, { icon: 'pagesetup' }), '-',
      fp(tr('New layout'), 'cmd', 'LAYOUT', 'LAYOUT', undefined, { icon: 'newlayout' }), fp(tr('From another drawing…'), 'cmd', 'LAYOUT I', undefined, undefined, { icon: 'fromfile' }), fp(tr('Layout manager…'), 'cmd', 'LAYOUTMANAGER', undefined, undefined, { icon: 'layouts' }), fp(tr('Rename layout…'), 'rename', undefined, undefined, undefined, { icon: 'rename' }), fp(tr('Copy layout'), 'copy', undefined, undefined, undefined, { icon: 'copy' }), fp(tr('Delete layout'), 'delete', undefined, undefined, undefined, { icon: 'delete', bad: true }), '-',
      fp(tr('Model tab'), 'cmd', 'MODEL', 'MODEL', undefined, { icon: 'model' })
    ]);
  }
  return tidy([fp(tr('Plot this layout…'), 'cmd', 'PLOT', 'PLOT', undefined, { icon: 'plot' }), '-', fp(tr('New layout'), 'cmd', 'LAYOUT', 'LAYOUT', undefined, { icon: 'newlayout' }), fp(tr('From another drawing…'), 'cmd', 'LAYOUT I', undefined, undefined, { icon: 'fromfile' }), fp(tr('Layout manager…'), 'cmd', 'LAYOUTMANAGER', undefined, undefined, { icon: 'layouts' }), '-', fp(tr('Model tab'), 'cmd', 'MODEL', 'MODEL', undefined, { icon: 'model' })]);
}
