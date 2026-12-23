import { tr } from '../../idioma';
import { Fragment, useState } from 'react';
import { isPath } from '../../model/cadEdit';
import { kindLabel } from '../../model/cadProps';
import { TRAY_WIDTHS } from '../../model/cadSketch';
import { toolAlias } from './cadCommands';
import type { SketchItem } from '../../types';

/** Design CAD → Draw → Modify / Edit: the toolbar beside drawn objects picked, the side panel of several, and the
 * settings of the edit tools (distances typed in metres). */

export type SketchEdit = 'filter' | 'trim' | 'extend' | 'offset' | 'break' | 'fillet' | 'mirror' | 'scale' | 'array' | 'join' | 'width' | 'move' | 'copy' | 'rotate' | 'erase' | 'clipboard' | 'similar' | 'qselect' | 'edtext' | 'ntwidth' | 'ntjust' | 'draworder' | 'mkblock' | 'selblock' | 'edatt'
  | 'isolate' | 'deselect' | 'addsel' | 'qmeasure' | 'count'
  | 'traysize' | 'traycables' | 'trayfill' | 'reverse' | 'trace' | 'routesld'
  | 'blkreplace' | 'blkreset' | 'blkexplode' | 'blkcount'
  | 'find' | 'txjust' | 'txheight' | 'txcase' | 'txframe' | 'txmask' | 'dimstyle' | 'dimprec' | 'dimpos' | 'dimreset' | 'hscale' | 'hangle' | 'hboundary' | 'hedit' | 'horigin' | 'hislands'
  | 'plclose' | 'explode1' | 'roomfrom' | 'tocable' | 'jointool' | 'chamfer' | 'props' | 'repeat' | 'bedit' | 'refedit' | 'dtagupd' | 'dtagdev';
export type EditTool = 'trim' | 'extend' | 'offset' | 'fillet' | 'chamfer' | 'break' | 'join' | 'explode' | 'mirror' | 'scale' | 'align' | 'stretch' | 'array' | 'tjust' | 'th' | 'talign' | 'tcase' | 'tprefix' | 'tsuffix' | 'torient' | 'tcen' | 'tcopy' | 'tframe' | 'tmask' | 'draworder' | 'texttofront';
/** Offset `through` a point (the copy passes through it), `erase` the source, the copies on the `source` layer or the
 * `current` one; Fillet and Chamfer `trim` the lines to the corner (else they stay and the arc or line is added); a
 * polar array can `rotate` its copies (else they keep the original's direction). */
export interface EditSettings { offset: string; through: boolean; erase: boolean; layer: 'source' | 'current'; radius: string; d1: string; d2: string; trim: boolean; keep: boolean; factor: string; polar: boolean; rotate: boolean; rows: string; cols: string; dx: string; dy: string; n: string; angle: string }
export const ED_START: EditSettings = { offset: '0.3', through: false, erase: false, layer: 'source', radius: '0', d1: '0.5', d2: '0.5', trim: true, keep: true, factor: '2', polar: false, rotate: true, rows: '2', cols: '3', dx: '1', dy: '1', n: '6', angle: '360' };

const LABEL: Record<SketchEdit, string> = {
  filter: tr('Filter ▾'), trim: tr('Trim'), extend: tr('Extend'), offset: tr('Offset'), break: tr('Break'), fillet: tr('Fillet'), mirror: tr('Mirror'), scale: tr('Scale'), array: tr('Array'),
  join: tr('Join'), width: tr('Width ▾'), move: tr('Move'), copy: tr('Copy'), rotate: tr('Rotate'), erase: tr('Erase'), clipboard: tr('Clipboard ▸'), similar: tr('Select similar'), qselect: tr('Quick select…'), edtext: tr('Edit text'), ntwidth: tr('Width…'), ntjust: tr('Justify ▸'), draworder: tr('Draw order ▸'), mkblock: tr('Make block…'), selblock: tr('Select all of this block'), edatt: tr('Edit attributes'),
  isolate: tr('Isolate ▸'), deselect: tr('Deselect all'), addsel: tr('Add selected'), qmeasure: tr('Quick measure'), count: tr('Count'),
  traysize: tr('Size tray from cables'), traycables: tr('Cables in this route'), trayfill: tr('Fill ratio check'), reverse: tr('Reverse direction'), trace: tr('Trace circuit'), routesld: tr('Show in SLD'),
  blkreplace: tr('Replace with another block ▸'), blkreset: tr('Reset attributes'), blkexplode: tr('Explode'), blkcount: tr('Count instances'),
  find: tr('Find and replace…'), txjust: tr('Justify ▸'), txheight: tr('Text height ▸'), txcase: tr('Case ▸'), txframe: tr('Frame ▸'), txmask: tr('Background mask'), dimstyle: tr('Dimension style ▸'),
  dimprec: tr('Precision ▸'), dimpos: tr('Text position ▸'), dimreset: tr('Remove text override'), hscale: tr('Hatch scale ▸'), hangle: tr('Hatch angle ▸'), hboundary: tr('Recreate boundary'), hedit: tr('Edit hatch…'), horigin: tr('Set origin'), hislands: tr('Remove islands'),
  plclose: tr('Close'), explode1: tr('Explode'), roomfrom: tr('Use as room boundary'), tocable: tr('Convert to cable route'), jointool: tr('Join…'), chamfer: tr('Chamfer'), props: tr('Properties'), repeat: tr('Repeat'), bedit: tr('Open block editor'), refedit: tr('Edit block in place'), dtagupd: tr('Update tag'), dtagdev: tr('Select its device')
};
export const kindOf = kindLabel;
/** Whether a menu entry's edit is one of those (the menu's 'sk' entries run through editSketch). */
export const isSketchEdit = (e: string): e is SketchEdit => e in LABEL;

/** What the toolbar offers for the drawn objects picked (and devices with them: then only Filter, Move, Copy, Erase). */
export function sketchEditsFor(items: SketchItem[], devices: number): SketchEdit[] {
  if (devices) return ['filter', 'move', 'copy', 'erase'];
  if (items.length > 1) return [...(new Set(items.map(kindOf)).size > 1 ? ['filter' as const] : []), ...(items.every((it) => isPath(it) && !it.closed) ? ['join' as const] : []), 'mirror', 'scale', 'array', 'move', 'copy', 'erase'];
  const it = items[0];
  if (it.tray) return ['offset', 'break', 'fillet', 'width', 'move', 'copy', 'erase'];
  if (isPath(it)) return ['trim', 'extend', 'offset', 'break', 'fillet', 'mirror', 'move', 'copy', 'rotate', 'erase'];
  if (it.kind === 'circle' || it.kind === 'arc') return ['offset', 'mirror', 'scale', 'move', 'copy', 'rotate', 'erase'];
  if (it.kind === 'ellipse' || it.cloud) return ['mirror', 'scale', 'move', 'copy', 'rotate', 'erase'];
  return ['move', 'copy', 'rotate', 'erase'];
}

/** The clipboard entries of the menu at the cursor (S1 of the Design CAD 2D gap plan). */
export const CLIPBOARD: { id: string; label: string; key: string; paste?: true }[] = [
  { id: 'cut', label: tr('Cut'), key: 'Ctrl+X' }, { id: 'copy', label: tr('Copy'), key: 'Ctrl+C' }, { id: 'copybase', label: tr('Copy with base point'), key: 'Ctrl+Shift+C' },
  { id: 'paste', label: tr('Paste'), key: 'Ctrl+V', paste: true }, { id: 'pasteorig', label: tr('Paste to original coordinates'), key: '', paste: true }
];

/** The entries of Draw order ▸ on the menu at the cursor (S7 of the Design CAD 2D gap plan). */
export const DRAW_ORDER: { id: 'front' | 'back' | 'above' | 'under'; label: string }[] = [
  { id: 'front', label: tr('Bring to front') }, { id: 'back', label: tr('Send to back') }, { id: 'above', label: tr('Above object') }, { id: 'under', label: tr('Under object') }
];
/** Case ▸ of a text (TC). */
export const CASES: { id: string; label: string }[] = [{ id: 'upper', label: tr('UPPER CASE') }, { id: 'lower', label: tr('lower case') }, { id: 'title', label: tr('Title Case') }, { id: 'sentence', label: tr('Sentence case') }];
/** Hatch angle ▸ (degrees) and scale ▸ (times the scale now). */
export const HATCH_ANGLES = [0, 45, 90, 135];
export const HATCH_SCALES: { id: string; label: string }[] = [{ id: '0.5', label: tr('× 0.5 (closer)') }, { id: '2', label: tr('× 2 (wider apart)') }];

/** The entries that open a list of their own. */
const OPENERS = new Set<SketchEdit>(['filter', 'width']);
type Opener = 'filter' | 'width';

/** The toolbar beside the drawn objects picked. (The right-click menu of drawn objects is cadDrawnObjectMenu.ts.) */
export function SketchToolbar({ items, devices, lengthM, left, top, place, onEdit }: {
  items: SketchItem[];
  /** Devices picked with them. */
  devices: number;
  /** One path picked: its length in metres. */
  lengthM?: number;
  left: number;
  top: number;
  place: 'above' | 'below';
  onEdit: (e: SketchEdit, arg?: string) => void;
}) {
  const [open, setOpen] = useState<Opener | null>(null);
  const one = items.length === 1 && !devices ? items[0] : undefined;
  const edits: SketchEdit[] = sketchEditsFor(items, devices);
  const list: { id: string; label: string; now?: boolean; key?: string }[] = open === 'width' ? TRAY_WIDTHS.map((w) => ({ id: String(w), label: tr`${w} mm`, now: one?.tray?.widthMm === w }))
    : open === 'filter' ? [...(devices ? [{ id: 'devices', label: tr('Devices only'), key: String(devices) }, { id: 'drawn', label: tr('Drawn only'), key: String(items.length) }] : []),
      ...[...new Set(items.map(kindOf))].map((k) => ({ id: k, label: tr`${k} only`, key: String(items.filter((it) => kindOf(it) === k).length) }))] : [];
  return (
    <div className={`cad-ctx${place === 'above' ? ' above' : ''}`} role="toolbar" aria-label={tr('Edit drawn objects')} style={{ left, top }}
      onMouseDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
      <span className="cad-ctx-what">{one ? `${kindOf(one)}${one.tray ? tr` · ${one.tray.widthMm} mm` : lengthM !== undefined ? ` · ${lengthM.toFixed(2)} m` : ''}` : tr`${items.length + devices} selected`}</span>
      <span className="cad-ctx-bar" />
      {edits.map((e) => (
        <Fragment key={e}>
          {e === 'move' && <span className="cad-ctx-bar" />}
          <button aria-expanded={OPENERS.has(e) ? open === e : undefined} onClick={() => { if (OPENERS.has(e)) setOpen(open === e ? null : e as Opener); else onEdit(e); }}>{LABEL[e]}</button>
        </Fragment>
      ))}
      {open && (
        <div className="cad-ctx-list" role="listbox" aria-label={open === 'width' ? tr('Width') : tr('Filter')}>
          {list.map((x) => <button key={x.id} role="option" aria-selected={!!x.now} disabled={x.now} onClick={() => { setOpen(null); onEdit(open, x.id); }}><span>{x.label}</span><small>{x.now ? 'now' : x.key ?? ''}</small></button>)}
        </div>
      )}
    </div>
  );
}

/** Several objects picked with drawn ones among them: how many, and the edits for them all (the properties palette
 * counts them by kind). */
export function DrawnSelectionPanel({ items, devices, onEdit }: { items: SketchItem[]; devices: number; onEdit: (e: SketchEdit) => void }) {
  const edits = sketchEditsFor(items, devices).filter((e) => e !== 'filter' && e !== 'width');
  return (
    <>
      <div><b>{tr`${items.length + devices} objects selected`}</b></div>
      {devices > 0 && <dl className="cad-props" aria-label={tr('Objects selected')}><dt>{tr('Devices')}</dt><dd>{devices}</dd></dl>}
      <div className="cad-devbtns">{edits.map((e) => <button key={e} className="chip" onClick={() => onEdit(e)}>{LABEL[e]}</button>)}</div>
    </>
  );
}

export const EDIT_TITLE: Record<EditTool, string> = {
  trim: tr('Trim'), extend: tr('Extend'), offset: tr('Offset'), fillet: tr('Fillet'), chamfer: tr('Chamfer'), break: tr('Break'), join: tr('Join'), explode: tr('Explode'),
  mirror: tr('Mirror'), scale: tr('Scale'), align: tr('Align'), stretch: tr('Stretch'), array: tr('Array'), tjust: tr('Justify text'), th: tr('Text height'),
  talign: tr('Align text'), tcase: tr('Text case'), tprefix: tr('Text prefix'), tsuffix: tr('Text suffix'), torient: tr('Orient text'), tcen: tr('Centre text'), tcopy: tr('Copy words'), tframe: tr('Frame text'), tmask: tr('Mask text'), draworder: tr('Draw order'), texttofront: tr('Text to front')
};
export const EDIT_HELP: Record<EditTool, string> = {
  trim: tr('Click the part to cut away: it is cut at the nearest lines crossing it, drawn or the architect\'s (shown layers), which are never changed. Shift-click extends instead.'),
  extend: tr('Click near the end to lengthen: it runs on to the next line ahead, drawn or the architect\'s. Shift-click trims instead.'),
  offset: tr('Click the object, then the side for the copy. A tray is copied as a tray of the same width and route; a cable route as a plain line.'),
  fillet: tr('Click the two lines near the ends that make the corner. 0 joins them in a sharp corner; two trays always meet in a sharp corner (the bend fitting).'),
  chamfer: tr('Click the two lines: the corner is cut at the distances along each.'),
  break: tr('Click the object where it breaks, then the second point (the part between is taken out), or Enter to split it at the first point.'),
  join: tr('Click the lines and polylines that meet end to end (or pick them first), then Enter: they become one.'),
  explode: tr('Click a polyline or rectangle: it becomes separate lines.'),
  mirror: tr('Pick the objects (click them, then Enter), then two points of the mirror line.'),
  scale: tr('Pick the objects (click them, then Enter), then the base point.'),
  align: tr('Pick the objects (click them, then Enter), then a source and a destination point. A second pair turns them onto it; Yes to the last question also scales them.'),
  stretch: tr('Drag a window round the points to move (right to left), then the base point and the second point. A tray end moves, its far end stays.'),
  array: tr('Pick the objects (click them, then Enter), then Rectangular or Polar on the command line: rectangular copies are made at once, polar ones round the centre clicked.'),
  tjust: tr('Pick the texts (click them, then Enter), then the justification on the command line (Left, Centre, Right, or TL … BR): each text stays where it is; only its anchor point moves on it.'),
  th: tr('Pick the texts and dimensions (click them, then Enter), then the height on paper in mm (1.8, 2.5, 3.5, 5, 7, 10): each keeps its anchor point. Enter with nothing picked sets the height for new text.'),
  talign: tr('Pick the texts (click them, then Enter), then Left, Right, Centre, Top or Bottom and the text or point to line up with; or Spacing and the gap on paper to space them evenly down the page.'),
  tcase: tr('Pick the texts (click them, then Enter), then Upper, Lower, Title or Sentence.'),
  tprefix: tr('Pick the texts (click them, then Enter), then type the words to put before each (Space types a space).'),
  tsuffix: tr('Pick the texts (click them, then Enter), then type the words to put after each (Space types a space).'),
  torient: tr('Pick the texts (click them, then Enter), then Bottom, Right or Both: each turns about its centre so it reads from the bottom of the sheet, from the right, or whichever of the two it is nearer.'),
  tcen: tr('Pick one text (click it, then Enter), then two points (snaps help): its centre goes to their midpoint.'),
  tcopy: tr('Pick the texts to change (click them, then Enter), then click the text whose words they take.'),
  tframe: tr('Pick the texts (click them, then Enter), then Circle, Box, Hexagon or None: a frame round each, sized from its height, that moves and scales with it.'),
  tmask: tr('Pick the texts (click them, then Enter), then Yes or No: a paper-colour fill under the text so it reads over hatches, trays and underlays.'),
  draworder: 'Pick the objects (click them, then Enter), then Front, Back, Above or Under on the command line; Above and Under then ask for the reference object. Later in the order is on top: a solid hatch sent to the back no longer hides the symbols and texts over it. The order prints on the sheets and saves to DXF / DWG.',
  texttofront: tr('Text, Dimensions, Leaders or All on the command line: those objects go over everything else, in their order.')
};

/** The side panel of an edit tool: what it does, its distances, and what has been picked so far. */
export function EditToolPanel({ tool, settings, onSettings, step, picked, onApply }: {
  tool: EditTool;
  settings: EditSettings;
  onSettings: (s: EditSettings) => void;
  /** What the tool is waiting for, shown under the help. */
  step?: string;
  picked: number;
  onApply?: () => void;
}) {
  const set = (k: keyof EditSettings) => (e: { target: { value: string } }) => onSettings({ ...settings, [k]: e.target.value });
  const field = (k: keyof EditSettings, label: string, step = 0.05) => <label>{label}<input aria-label={label} type="number" step={step} value={String(settings[k])} onChange={set(k)} /></label>;
  return (
    <>
      <h4>{EDIT_TITLE[tool]} <span className="m">{toolAlias(tool)}</span></h4>
      <div className="cad-devform">
        {tool === 'offset' && field('offset', tr('Distance (m)'))}
        {tool === 'fillet' && field('radius', tr('Radius (m)'))}
        {tool === 'chamfer' && <>{field('d1', tr('First distance (m)'))}{field('d2', tr('Second distance (m)'))}</>}
        {tool === 'mirror' && <label><input type="checkbox" checked={settings.keep} onChange={(e) => onSettings({ ...settings, keep: e.target.checked })} />{tr(' Keep the originals')}</label>}
        {tool === 'scale' && field('factor', tr('Factor'), 0.1)}
        {tool === 'array' && (
          <>
            <label>{tr('Kind')}<select aria-label={tr('Array kind')} value={settings.polar ? 'polar' : 'rect'} onChange={(e) => onSettings({ ...settings, polar: e.target.value === 'polar' })}><option value="rect">{tr('Rectangular')}</option><option value="polar">{tr('Polar')}</option></select></label>
            {settings.polar ? <>{field('n', tr('Number in all'), 1)}{field('angle', tr('Angle to fill (°)'), 15)}</> : <>{field('rows', tr('Rows'), 1)}{field('cols', tr('Columns'), 1)}{field('dx', tr('Column spacing (m)'), 0.1)}{field('dy', tr('Row spacing (m)'), 0.1)}</>}
          </>
        )}
        <span className="m">{EDIT_HELP[tool]}</span>
        {step && <span className="m">{step}</span>}
        {(tool === 'join' || tool === 'mirror' || tool === 'scale' || tool === 'align' || tool === 'array') && <span className="m">{tr`${picked} object${picked === 1 ? '' : 's'} picked`}</span>}
        {onApply && <div className="cad-devbtns"><button className="chip primary" disabled={!picked} onClick={onApply}>{tool === 'join' ? tr('Join') : tr('Apply')}</button></div>}
      </div>
    </>
  );
}
