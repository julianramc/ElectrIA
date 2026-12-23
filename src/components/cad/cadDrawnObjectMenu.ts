import { tr } from '../../idioma';
import { isPath } from '../../model/cadEdit';
import { attachOf, NOTE_ATTACHES } from '../../model/cadMtext';
import { DIM_TEXT_POS } from '../../model/cadStyles';
import { ISO_TEXT_MM, TEXT_FRAMES, TEXT_JUSTS } from '../../model/cadText';
import { TRAY_WIDTHS } from '../../model/cadSketch';
import type { SketchItem } from '../../types';
import { addSelectedTool, countLine, groups, paletteGroup, repeatGroup, undoEntries, viewGroup, type CtxEntry, type CtxHead, type CtxIcon, type CtxItem, type MenuCommon } from './cadContextMenu';
import { CASES, CLIPBOARD, DRAW_ORDER, HATCH_ANGLES, HATCH_SCALES, kindOf, sketchEditsFor, type SketchEdit } from './SketchEditPanel';

/** Design CAD: the right-click menu of the drawn objects picked (and of devices picked with them), in the one order of
 * every object menu (docs/notes/Future development/UI UX proposals - 2026-11-16 - CAD right-click menu look and
 * order.md): the header, Repeat, the kind's own tools (one list, or the electrical tools of a tray or a cable route),
 * clipboard and undo, modify, view, select, Properties and Options. Pure: each entry is a page action ('sk', its `arg`
 * "edit|value": CadPage's editSketch) or a typed command. */

export interface DrawnMenuState extends MenuCommon {
  /** The drawn objects picked. */
  items: readonly SketchItem[];
  /** Devices picked with them. */
  devices: number;
  /** The last command, for Repeat. */
  repeat?: string;
  /** The page can open the SLD (Show in SLD on a cable route). */
  canShow: boolean;
  /** The drawing's blocks (Replace with another block). */
  blocks: readonly string[];
  /** The project's dimension styles. */
  dimStyles: readonly string[];
  /** Whether a block has attributes to edit. */
  withAtts?: (it: SketchItem) => boolean;
  /** One path picked: its length in metres. */
  lengthM?: number;
  /** The one object picked is a block of the opened drawing (its name): `items` are the pieces it stands in as, and it has its own Block tools. */
  dwBlock?: string;
}

/** One entry that edits the drawn objects picked (act 'sk'), with the edit's value in `arg` after a bar. */
const sk = (label: string, edit: SketchEdit, value?: string, key?: string, more: Partial<CtxItem> = {}): CtxItem =>
  ({ label, act: 'sk', arg: value === undefined ? edit : `${edit}|${value}`, ...(key ? { key } : {}), ...more });
/** A list whose entries are the values of one edit; the current one is marked. */
const choice = (label: string, edit: SketchEdit, values: readonly { id: string; label: string }[], now?: string, icon?: CtxIcon, lv?: boolean): CtxItem =>
  ({ label, ...(icon ? { icon } : {}), ...(lv ? { lv } : {}), sub: values.map((v) => sk(v.label, edit, v.id, undefined, v.id === now ? { now: true, off: true } : {})) });
const ICON_OF: Record<string, CtxIcon> = { line: 'line', pline: 'pline', circle: 'circle', arc: 'arc', ellipse: 'ellipse', text: 'text', mtext: 'mtext', mleader: 'mtext', dim: 'dim', insert: 'insert', point: 'point', attdef: 'text' };
/** The kind's icon in the header. */
const iconOf = (it: SketchItem): CtxIcon => (it.tray ? 'tray' : it.cable ? 'route' : it.hatch ? 'hatch' : it.cloud ? 'cloud' : it.infinite ? 'line' : ICON_OF[it.kind] ?? 'line');

/** The header: the one object picked (its kind, length and layer) or how many, counted by kind. */
export function drawnHead(s: Pick<DrawnMenuState, 'items' | 'devices' | 'lengthM'>): CtxHead {
  const n = s.items.length + s.devices, one = n === 1 ? s.items[0] : undefined;
  if (!one) return { icon: 'boxes', title: tr`${n} picked`, second: countLine(s.items.map(kindOf), s.devices) };
  const where = one.tray ? `${one.tray.widthMm} mm` : s.lengthM !== undefined ? `${s.lengthM.toFixed(2)} m` : '';
  return { icon: iconOf(one), title: kindOf(one), detail: [where, one.layer].filter(Boolean).join(' · ') || undefined };
}

const addSel = (): CtxItem => sk(tr('Add selected'), 'addsel', undefined, undefined, { icon: 'addsel' });
const mkBlock = (): CtxItem => sk(tr('Make block…'), 'mkblock', undefined, 'B', { icon: 'mkblock' });
const OPEN: Record<string, CtxItem> = {
  trim: sk(tr('Trim'), 'trim', undefined, 'TR', { icon: 'trim' }), extend: sk(tr('Extend'), 'extend', undefined, 'EX', { icon: 'extend' }), offset: sk(tr('Offset'), 'offset', undefined, 'O', { icon: 'offset' }),
  fillet: sk(tr('Fillet'), 'fillet', undefined, 'F', { icon: 'fillet' }), chamfer: sk(tr('Chamfer'), 'chamfer', undefined, 'CHA', { icon: 'chamfer' }), break: sk(tr('Break'), 'break', undefined, 'BR', { icon: 'break' }),
  join: sk(tr('Join…'), 'jointool', undefined, 'J', { icon: 'join' }), reverse: sk(tr('Reverse direction'), 'reverse', undefined, undefined, { icon: 'reverse' })
};
const qm = (): CtxItem => sk(tr('Quick measure'), 'qmeasure', undefined, 'QM', { icon: 'qmeasure' });
/** Length labels, a label along a segment, and the sum of the lengths (LENTXT, TRAYTAG on trays, LBL, LENSUM; src/model/cadLengthTools.ts), after a bar. */
const lengthTools = (label = tr('Label…'), tags = false): CtxEntry[] => ['-', { label: tr('Length labels'), cmd: 'LENTXT', key: 'LENTXT' }, ...(tags ? [{ label: tr('Tags along…'), cmd: 'TRAYTAG', key: 'TRAYTAG' }] : []), { label, cmd: 'LBL', key: 'LBL' }, { label: tr('Sum lengths'), cmd: 'LENSUM', key: 'LENSUM' }];

/** The tools of a block of the opened drawing picked: counted, taken apart, copied as a block of the app, cropped, or all of it selected (act 'dw'). */
function dwBlockTools(): CtxEntry[] {
  const dw = (label: string, action: string, key?: string, icon?: CtxIcon): CtxItem => ({ label, act: 'dw', arg: action, ...(key ? { key } : {}), ...(icon ? { icon } : {}) });
  return [{ label: tr('Block tools'), icon: 'tools', sub: [dw(tr('Count instances'), 'count'), dw(tr('Explode into drawn objects'), 'explode', 'X', 'explode'), dw(tr('Copy as a block of this drawing'), 'copyblock', 'INSERT'), dw(tr('Crop…'), 'crop', 'CROP'), '-', dw(tr('Select all of this block'), 'selblock')] }];
}

/** The kind's own tools of one drawn object: one row with a list (a tray and a cable route are electrical: flat rows). */
function kindTools(s: DrawnMenuState, it: SketchItem): CtxEntry[] {
  const list = (label: string, sub: CtxEntry[]): CtxEntry[] => [{ label, icon: 'tools', sub }];
  if (it.tray) {
    return [sk(tr('Size tray from cables'), 'traysize', undefined, undefined, { icon: 'tray', lv: true }), sk(tr('Fill ratio check'), 'trayfill', undefined, undefined, { icon: 'status', lv: true }), sk(tr('Cables in this route'), 'traycables', undefined, undefined, { icon: 'route', lv: true }),
      choice(tr('Width'), 'width', TRAY_WIDTHS.map((w) => ({ id: String(w), label: tr`${w} mm` })), String(it.tray.widthMm), 'stretch', true),
      { label: tr('Tray tools'), icon: 'tools', lv: true, sub: [OPEN.offset, OPEN.break, OPEN.fillet, OPEN.reverse, '-', qm(), ...lengthTools(tr('Label…'), true)] }];
  }
  if (it.cable) {
    return [sk(tr('Trace circuit'), 'trace', undefined, undefined, { icon: 'circuit', lv: true }), ...(s.canShow ? [sk(tr('Show in SLD'), 'routesld', undefined, undefined, { icon: 'sld', lv: true })] : []), sk(tr('Reverse direction'), 'reverse', undefined, undefined, { icon: 'reverse', lv: true }),
      { label: tr('Route tools'), icon: 'tools', lv: true, sub: [OPEN.trim, OPEN.extend, OPEN.offset, OPEN.fillet, OPEN.break, OPEN.join, '-', qm(), ...lengthTools(tr('Cable label…'))] }];
  }
  const tail = (...x: CtxEntry[]): CtxEntry[] => ['-', ...x];
  switch (it.kind) {
    case 'line':
      if (it.infinite) return addSelectedTool(it) ? list(`${kindOf(it)} tools`, [addSel()]) : [];
      return list(tr('Line tools'), [OPEN.trim, OPEN.extend, OPEN.offset, OPEN.fillet, OPEN.chamfer, OPEN.break, OPEN.join, '-', OPEN.reverse, sk(tr('Convert to cable route'), 'tocable', undefined, undefined, { icon: 'tocable', lv: true }), ...tail(qm(), addSel(), mkBlock()), ...lengthTools(), '-', { label: tr('Jump crossings'), cmd: 'JUMP', key: 'JUMP' }]);
    case 'pline':
      if (it.cloud) return list(`${kindOf(it)} tools`, [qm(), addSel(), mkBlock()]);
      return list(tr('Polyline tools'), [OPEN.offset, OPEN.fillet, OPEN.chamfer, OPEN.trim, OPEN.extend, OPEN.break, OPEN.join, ...(it.pts.length > 2 ? [sk(it.closed ? tr('Open') : tr('Close'), 'plclose')] : []), sk(tr('Explode'), 'explode1', undefined, 'X', { icon: 'explode' }), '-',
        OPEN.reverse, ...(it.closed ? [sk(tr('Use as room boundary'), 'roomfrom', undefined, undefined, { icon: 'room', lv: true })] : []), sk(tr('Convert to cable route'), 'tocable', undefined, undefined, { icon: 'tocable', lv: true }), ...tail(qm(), addSel(), mkBlock()), ...lengthTools(), '-', { label: tr('Jump crossings'), cmd: 'JUMP', key: 'JUMP' }]);
    case 'circle': case 'arc': return list(`${kindOf(it)} tools`, [OPEN.offset, ...tail(qm(), addSel(), mkBlock())]);
    case 'ellipse': return list(tr('Ellipse tools'), [qm(), addSel(), mkBlock()]);
    case 'point': return list(tr('Point tools'), [addSel(), mkBlock()]);
    case 'text':
      return list(tr('Text tools'), [sk(tr('Edit text'), 'edtext', undefined, 'ED', { icon: 'edtext' }), sk(tr('Find and replace…'), 'find', undefined, 'FIND', { icon: 'find' }),
        choice(tr('Justify'), 'txjust', TEXT_JUSTS, it.just ?? 'L'), choice(tr('Text height'), 'txheight', ISO_TEXT_MM.map((h) => ({ id: String(h), label: tr`${h} mm on paper` }))), choice(tr('Case'), 'txcase', CASES),
        choice(tr('Frame'), 'txframe', TEXT_FRAMES, it.frame ?? 'none'), sk(tr('Background mask'), 'txmask', undefined, undefined, { on: !!it.mask }), { label: tr('Total the numbers'), cmd: 'TSUM', key: 'TSUM' }, { label: tr('Join into a note'), cmd: 'TXT2MTXT', key: 'TXT2MTXT' }, ...(it.dtag ? [sk(tr('Update tag'), 'dtagupd', undefined, 'DTAG U'), sk(tr('Select its device'), 'dtagdev')] : []), ...tail(addSel(), mkBlock())]);
    case 'mtext':
      return list(tr('Note tools'), [sk(tr('Edit text'), 'edtext', undefined, 'ED', { icon: 'edtext' }), sk(tr('Width…'), 'ntwidth'), choice(tr('Justify'), 'ntjust', NOTE_ATTACHES, attachOf(it)), sk(tr('Find and replace…'), 'find', undefined, 'FIND', { icon: 'find' }), ...tail(addSel(), mkBlock())]);
    case 'mleader':
      return list(tr('Multileader tools'), [sk(tr('Edit text'), 'edtext', undefined, 'ED', { icon: 'edtext' }), { label: tr('Add leader'), cmd: 'MLEADERADD' }, { label: tr('Remove leader'), cmd: 'MLEADERREMOVE' },
        { label: tr('Align…'), cmd: 'MLA', key: 'MLA' }, { label: tr('Collect…'), cmd: 'MLC', key: 'MLC' }, sk(tr('Find and replace…'), 'find', undefined, 'FIND', { icon: 'find' }), ...tail(addSel(), mkBlock())]);
    case 'dim':
      return list(tr('Dimension tools'), [sk(tr('Edit text'), 'edtext', undefined, 'ED', { icon: 'edtext' }), ...(it.text ? [sk(tr('Remove text override'), 'dimreset')] : []),
        ...(s.dimStyles.length ? [choice(tr('Dimension style'), 'dimstyle', s.dimStyles.map((n) => ({ id: n, label: n })), it.dimStyle ?? tr('Standard'))] : []),
        choice(tr('Precision'), 'dimprec', [0, 1, 2, 3].map((d) => ({ id: String(d), label: d ? `0.${'0'.repeat(d)}` : '0' })), String(it.look?.decimals ?? 2)),
        ...(it.dimKind === 'angular' ? [] : [choice(tr('Text position'), 'dimpos', DIM_TEXT_POS, it.look?.textPos ?? 'outside')]), ...tail(addSel(), mkBlock())]);
    case 'insert':
      return list(tr('Block tools'), [...(it.attrs || it.attrAt || s.withAtts?.(it) ? [sk(tr('Edit attributes'), 'edatt'), sk(tr('Reset attributes'), 'blkreset')] : []), sk(tr('Open block editor'), 'bedit', undefined, 'BE'), sk(tr('Edit block in place'), 'refedit', undefined, 'REFEDIT'),
        sk(tr('Select all of this block'), 'selblock'), sk(tr('Count instances'), 'blkcount'), ...(s.blocks.some((b) => b !== it.block) ? [choice(tr('Replace with another block'), 'blkreplace', s.blocks.filter((b) => b !== it.block).map((b) => ({ id: b, label: b })))] : []),
        sk(tr('Explode'), 'blkexplode', undefined, 'X', { icon: 'explode' }), ...tail(addSel())]);
    default: return [];
  }
}
/** A hatch (a closed polyline or a circle with a pattern, so it is asked before the kind). */
function hatchTools(it: SketchItem): CtxEntry[] {
  return [{ label: tr('Hatch tools'), icon: 'tools', sub: [sk(tr('Edit hatch…'), 'hedit', undefined, 'HE'), choice(tr('Hatch scale'), 'hscale', HATCH_SCALES), choice(tr('Hatch angle'), 'hangle', HATCH_ANGLES.map((a) => ({ id: String(a), label: `${a}°` })), String(it.hatch?.angle ?? 0)),
    sk(tr('Set origin'), 'horigin'), ...(it.holes?.length ? [sk(tr('Remove islands'), 'hislands')] : []), sk(tr('Recreate boundary'), 'hboundary'), '-', qm(), addSel(), mkBlock()] }];
}

/** Several drawn objects, no devices: Join, Array, Quick measure and Make block. */
function manyTools(items: readonly SketchItem[]): CtxEntry[] {
  const kinds = new Set(items.map(kindOf));
  return [{ label: kinds.size === 1 ? tr`${[...kinds][0]} tools` : tr('Tools'), icon: 'tools', sub: [...(items.every((it) => isPath(it) && !it.closed) ? [OPEN.join] : []), sk(tr('Array'), 'array', undefined, 'AR', { icon: 'array' }), '-', qm(), ...(items.some((it) => !it.tray && !it.cable) ? [mkBlock()] : [])] }];
}

/** The menu of the drawn objects picked (and devices with them). */
export function drawnMenu(s: DrawnMenuState): CtxEntry[] {
  const { items, devices } = s, n = items.length + devices, one = n === 1 ? items[0] : undefined;
  const own = s.dwBlock !== undefined ? dwBlockTools() : one ? (one.hatch ? hatchTools(one) : kindTools(s, one)) : devices ? [] : manyTools(items);
  const edits = sketchEditsFor([...items], devices), has = (e: SketchEdit) => edits.includes(e);
  const kinds = new Set([...items.map(kindOf), ...(devices ? [tr('Devices')] : [])]);
  const modify: CtxEntry[] = [sk(tr('Erase'), 'erase', undefined, tr('Del'), { icon: 'erase', bad: true }), sk(tr('Move'), 'move', undefined, 'M', { icon: 'move' }), sk(tr('Copy selection'), 'copy', undefined, 'CO', { icon: 'copy' }),
    ...(has('scale') || (one && isPath(one) && !one.tray && !devices) ? [sk(tr('Scale'), 'scale', undefined, 'SC', { icon: 'scale' })] : []), ...(has('rotate') ? [sk(tr('Rotate'), 'rotate', undefined, 'RO', { icon: 'rotate' })] : []), ...(has('mirror') ? [sk(tr('Mirror'), 'mirror', undefined, 'MI', { icon: 'mirror' })] : []),
    ...(devices ? [] : [{ label: tr('Draw order'), icon: 'draworder', sub: DRAW_ORDER.map((x) => sk(x.label, 'draworder', x.id)) } as CtxItem,
      { label: tr('Layer'), sub: [{ label: tr('To current layer'), cmd: 'LAYCUR', key: 'LAYCUR' }, { label: tr('Copy to layer…'), cmd: 'COPYTOLAYER', key: 'COPYTOLAYER' }, { label: tr('Merge layer…'), cmd: 'LAYMRG', key: 'LAYMRG' }] } as CtxItem])];
  const filter: CtxEntry[] = kinds.size > 1 && s.dwBlock === undefined ? [{ label: tr('Filter'), icon: 'filter', sub: [
    ...(devices ? [sk(tr('Devices only'), 'filter', 'devices', String(devices)), sk(tr('Drawn objects only'), 'filter', 'drawn', String(items.length)), '-' as const] : []),
    ...[...new Set(items.map(kindOf))].map((k) => sk(`${k} only`, 'filter', k, String(items.filter((it) => kindOf(it) === k).length)))] }] : [];
  return groups(
    repeatGroup(s.repeat), own,
    [{ label: tr('Clipboard'), icon: 'clipboard', sub: CLIPBOARD.map((x) => sk(x.label, 'clipboard', x.id, x.key || undefined, { icon: x.id === 'cut' ? 'cut' : x.id === 'copy' ? 'copyclip' : x.id === 'paste' ? 'paste' : undefined, ...(x.paste && !s.canPaste ? { off: true } : {}) })) }, ...undoEntries(s)],
    modify, viewGroup(),
    [{ label: tr('Select similar'), cmd: 'SELECTSIMILAR', icon: 'similar' }, { label: tr('Invert selection'), cmd: 'SELECTINVERT', icon: 'invert' }, { label: tr('Deselect all'), key: 'Esc', act: 'deselect', icon: 'deselect' },
      { label: tr('Quick select…'), key: 'QS', cmd: 'QSELECT', icon: 'qselect' }, ...filter, { label: tr('Count'), cmd: 'COUNT', icon: 'count' }],
    paletteGroup(s)
  );
}
