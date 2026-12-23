import { tr } from '../idioma';
import { DRAFT_DEFAULTS, OSNAP_BITS, OSNAP_DEFAULT, OSNAP_MODES, type DraftSettings, type OsnapMode } from './cadDraft';
import type { PalettePref, ThemePref } from '../theme/theme';

/** Design CAD's Options window (OP): every setting on eight pages, which of them are not at their default, and the
 * words to find one by. Pure: the window and its tests read it. */

export type OptPage = 'general' | 'files' | 'display' | 'drafting' | 'selection' | 'plot' | 'shortcuts' | 'drawing';
export type DraftTab = 'snap' | 'polar' | 'osnap' | 'dyn';
/** Where Options opens: a page, a tab of the Drafting page, or the page last used. */
export type OptAt = OptPage | DraftTab | 'last';

export const OPT_PAGES: { k: OptPage; label: string }[] = [
  { k: 'general', label: tr('General') }, { k: 'files', label: tr('Files & saving') }, { k: 'display', label: tr('Display') }, { k: 'drafting', label: tr('Drafting') },
  { k: 'selection', label: tr('Selection') }, { k: 'plot', label: tr('Plot & publish') }, { k: 'shortcuts', label: tr('Shortcuts & aliases') }, { k: 'drawing', label: tr('This drawing') }
];
export const DRAFT_TABS: { k: DraftTab; label: string }[] = [
  { k: 'snap', label: tr('Snap & grid') }, { k: 'polar', label: tr('Polar tracking') }, { k: 'osnap', label: tr('Object snap') }, { k: 'dyn', label: tr('Dynamic input') }
];

/** The settings with a default, as Options holds them while it is open. */
export interface OptValues {
  draft: DraftSettings;
  /** Minutes between recovery copies (Preferences); 0 = off. */
  autosaveMin: number;
  theme: ThemePref;
  palette: PalettePref;
  /** The name of every ribbon tool shown. */
  cadLabels: boolean;
  /** The ribbon panels are in an order of the user's own. */
  ribbonOrder: boolean;
  /** The printer plots go to; '' = the built-in PDF. */
  printer: string;
  /** The user's own typed names (name → the id of its command) and keys (chord → the id), kept in Preferences. */
  aliases: Readonly<Record<string, string>>;
  keys: Readonly<Record<string, string>>;
}
export const OPT_DEFAULTS: OptValues = { draft: DRAFT_DEFAULTS, autosaveMin: 2, theme: 'dark', palette: 'graphite', cadLabels: false, ribbonOrder: false, printer: '', aliases: {}, keys: {} };

export interface OptSetting {
  id: string;
  page: OptPage;
  tab?: DraftTab;
  /** The row's label, as shown. */
  label: string;
  /** More words to find it by: its section, what it does, the typed command or key. */
  words?: string;
  /** What the label belongs to ("Grid" for Style), shown before it where the row stands alone: the find results and Changed. */
  ctx?: string;
  /** The default in words, for the reset tip ("12 px"). Absent: a switch, a folder or a value of the drawing, which has no default and is never marked. */
  def?: string;
  changed?: (v: OptValues) => boolean;
  reset?: (v: OptValues) => OptValues;
}

const same = (a: unknown, b: unknown) => (Array.isArray(a) && Array.isArray(b) ? a.join(',') === b.join(',') : a === b);
/** A setting of the drafting settings: changed when it differs from DRAFT_DEFAULTS, reset puts that key back. */
const dk = (k: Exclude<keyof DraftSettings, 'osnap'>): Pick<OptSetting, 'changed' | 'reset'> => ({
  changed: (v) => !same(v.draft[k], DRAFT_DEFAULTS[k]),
  reset: (v) => ({ ...v, draft: { ...v.draft, [k]: DRAFT_DEFAULTS[k] } })
});
/** A setting held at the top of OptValues. */
const tk = (k: 'autosaveMin' | 'theme' | 'palette' | 'cadLabels' | 'ribbonOrder' | 'printer'): Pick<OptSetting, 'changed' | 'reset'> => ({
  changed: (v) => !same(v[k], OPT_DEFAULTS[k]),
  reset: (v) => ({ ...v, [k]: OPT_DEFAULTS[k] })
});
/** One snap mode: changed when its bit differs from the default modes. */
const mk = (m: OsnapMode): Pick<OptSetting, 'changed' | 'reset'> => {
  const bit = OSNAP_BITS[m];
  return {
    changed: (v) => (v.draft.osnap & bit) !== (OSNAP_DEFAULT & bit),
    reset: (v) => ({ ...v, draft: { ...v.draft, osnap: (v.draft.osnap & ~bit) | (OSNAP_DEFAULT & bit) } })
  };
};

const sn = (id: string, label: string, words: string, def?: string, k?: Exclude<keyof DraftSettings, 'osnap'>): OptSetting => ({ id, page: 'drafting', tab: 'snap', label, words, ...(def !== undefined && k ? { def, ...dk(k) } : {}) });
const po = (id: string, label: string, words: string, def?: string, k?: Exclude<keyof DraftSettings, 'osnap'>): OptSetting => ({ id, page: 'drafting', tab: 'polar', label, words, ...(def !== undefined && k ? { def, ...dk(k) } : {}) });
const dy = (id: string, label: string, words: string, def?: string, k?: Exclude<keyof DraftSettings, 'osnap'>): OptSetting => ({ id, page: 'drafting', tab: 'dyn', label, words, ...(def !== undefined && k ? { def, ...dk(k) } : {}) });
const se = (id: Exclude<keyof DraftSettings, 'osnap'>, label: string, words: string, def: string): OptSetting => ({ id, page: 'selection', label, words, def, ...dk(id) });
const di = (id: Exclude<keyof DraftSettings, 'osnap'>, label: string, words: string, def: string): OptSetting => ({ id, page: 'display', label, words, def, ...dk(id) });
const fi = (id: string, label: string, words: string, def?: string, k?: Exclude<keyof DraftSettings, 'osnap'>): OptSetting => ({ id, page: 'files', label, words, ...(def !== undefined && k ? { def, ...dk(k) } : {}) });

/** One entry per row, in the order the rows show (also the order of find results). */
export const OPT_SETTINGS: OptSetting[] = [
  { id: 'cadLabels', page: 'general', label: tr('Show the name of every tool, the small ones too'), words: tr('ribbon tool names labels sub-tabs'), def: 'off', ...tk('cadLabels') },
  { id: 'ribbonOrder', page: 'general', label: tr('Panel order'), words: tr('ribbon panels order reset'), def: tr('Standard'), ...tk('ribbonOrder') },
  { id: 'rightClick', page: 'general', label: tr('Right-click in the drawing'), words: tr('mouse right click menu repeat enter'), def: tr('Opens the menu'), ...dk('rightClick') },
  { id: 'wheelPct', page: 'general', label: tr('Wheel zoom step'), words: tr('mouse wheel zoom speed'), def: '15 %', ...dk('wheelPct') },
  { id: 'wheelReverse', page: 'general', label: tr('Reverse the wheel direction'), words: tr('mouse wheel zoom'), def: 'off', ...dk('wheelReverse') },
  { id: 'settingsFile', page: 'general', label: tr('Your settings file'), words: tr('export import backup another computer libraries reset all') },
  { ...fi('folderProjects', tr('Projects'), tr('folder projects files')), ctx: tr('Folder') },
  { ...fi('folderDatabase', tr('LV Database'), tr('folder database workbooks')), ctx: tr('Folder') },
  { ...fi('folderBlocks', tr('Block library'), tr('folder blocks library dwg dxf')), ctx: tr('Folder') },
  { ...fi('folderRecovery', tr('Recovery copies'), tr('folder recovery unsaved')), ctx: tr('Folder') },
  fi('saveFormat', tr('Save As format'), tr('saving dwg dxf format'), 'DWG', 'saveFormat'),
  fi('keepBak', tr('Keep the previous copy as .bak on Save'), tr('saving backup bak'), 'on', 'keepBak'),
  { id: 'autosaveMin', page: 'files', label: tr('Recovery copy every'), words: tr('saving recovery autosave minutes'), def: '2 min', ...tk('autosaveMin') },
  { id: 'theme', page: 'display', label: tr('Colour theme'), words: tr('dark light screen colours'), def: tr('Dark'), ...tk('theme') },
  { id: 'palette', page: 'display', label: tr('Colour palette'), words: tr('graphite blueprint screen colours'), def: tr('Graphite'), ...tk('palette') },
  di('crossPct', tr('Crosshair size'), 'cursor crosshair', '100 %'),
  di('crossColor', tr('Crosshair colour'), 'cursor crosshair', tr('Drawing ink')),
  di('cursorOutline', tr('Outline the cursor'), tr('cursor crosshair pick box'), 'on'),
  { id: 'lwt', page: 'display', label: tr('Show lineweights (LWT)'), words: tr('line widths lwt') },
  sn('snapOn', tr('Snap on'), tr('snap f9')),
  { ...sn('snapX', 'X spacing', tr('snap spacing f9'), '0 mm', 'snapX'), ctx: tr('Snap') },
  { ...sn('snapY', tr('Y spacing (0 = as X)'), tr('snap spacing f9'), '0 mm', 'snapY'), ctx: tr('Snap') },
  sn('gridOn', tr('Grid on'), tr('grid f7')),
  { ...sn('gridStyle', tr('Style'), tr('grid lines dots f7')), ctx: tr('Grid') },
  { ...sn('gridMm', tr('Spacing (0 = adapt to zoom)'), tr('grid spacing f7'), '0 mm', 'gridMm'), ctx: tr('Grid') },
  { ...sn('gridMajor', tr('Major line every'), tr('grid major line'), '5', 'gridMajor'), ctx: tr('Grid') },
  po('polarOn', tr('Polar tracking on'), tr('polar f10')),
  { ...po('polarInc', tr('Increment angle'), tr('polar angle f10'), '45°', 'polarInc'), ctx: tr('Polar tracking') },
  { ...po('polarExtra', tr('Extra angles'), 'polar angle', 'none', 'polarExtra'), ctx: tr('Polar tracking') },
  po('otrackOn', tr('Object snap tracking on'), tr('otrack f11 tracking')),
  { ...po('trackAllPolar', tr('Track along'), tr('otrack tracking f11'), tr('Straight only'), 'trackAllPolar'), ctx: tr('Object snap tracking') },
  { id: 'osnapOn', page: 'drafting', tab: 'osnap', label: tr('Object snap on (F3)'), words: tr('osnap f3') },
  ...OSNAP_MODES.map((m): OptSetting => ({ id: `osnap.${m.k}`, page: 'drafting', tab: 'osnap', label: m.label, words: tr('object snap mode osnap'), def: (OSNAP_DEFAULT & OSNAP_BITS[m.k]) !== 0 ? 'on' : 'off', ...mk(m.k) })),
  { id: 'aperturePx', page: 'drafting', tab: 'osnap', label: tr('Snap aperture'), words: tr('object snap aperture'), def: '10 px', ...dk('aperturePx') },
  { id: 'markerPx', page: 'drafting', tab: 'osnap', label: tr('Snap marker size'), words: tr('object snap marker'), def: '7 px', ...dk('markerPx') },
  { id: 'snapTip', page: 'drafting', tab: 'osnap', label: tr('Snap name beside the marker'), words: tr('object snap marker name'), def: 'on', ...dk('snapTip') },
  dy('dynOn', tr('Dynamic input on (F12)'), tr('dyn f12')),
  { ...dy('dynBoxes', tr('Length and angle boxes'), 'dynamic input', 'on', 'dynBoxes'), ctx: tr('Dynamic input') },
  { ...dy('dynPrompt', tr('The prompt at the cursor'), 'dynamic input', 'on', 'dynPrompt'), ctx: tr('Dynamic input') },
  { ...dy('dynOptions', tr('The options list'), 'dynamic input', 'on', 'dynOptions'), ctx: tr('Dynamic input') },
  dy('attDialog', tr('Attribute prompts in a dialog'), 'block attributes', 'off', 'attDialog'),
  se('pickBoxPx', tr('Pick box size'), 'picking cursor', '12 px'),
  se('hoverMark', tr('Highlight what is under the pick box'), 'picking hover', 'on'),
  se('hoverTag', tr('Name tag after a pause'), 'picking hover', 'off'),
  se('windowFill', tr('Shade the selection window'), 'window crossing', 'on'),
  se('pickLook', tr('Picked objects look'), 'selected', 'Dashed + halo'),
  se('selColor', tr('Selection colour'), tr('selected grips colour'), tr('Blue')),
  se('grips', tr('Grips on what is picked'), 'grips', 'on'),
  se('gripPx', tr('Grip size'), 'grips', '8 px'),
  se('gripMax', tr('Grips on up to'), 'grips', '100 objects'),
  { id: 'layoutPaper', page: 'plot', label: tr('Paper'), ctx: tr('New layout'), words: tr('new layout paper size'), def: 'A3', ...dk('layoutPaper') },
  { id: 'layoutPortrait', page: 'plot', label: tr('Orientation'), ctx: tr('New layout'), words: tr('new layout portrait landscape'), def: tr('Landscape'), ...dk('layoutPortrait') },
  { id: 'layoutSetupOpen', page: 'plot', label: tr('Open Page setup when a layout is made'), words: tr('new layout page setup'), def: 'off', ...dk('layoutSetupOpen') },
  { id: 'printer', page: 'plot', label: tr('Plot to'), words: tr('printer plot print'), def: 'PDF', ...tk('printer') },
  { id: 'pageSetups', page: 'plot', label: tr('Page setups'), words: tr('page setup paper plot') },
  { id: 'penTables', page: 'plot', label: tr('Pen tables'), words: tr('pens lineweights ctb stb plot') },
  { id: 'ownAliases', page: 'shortcuts', label: tr('Typed names of your own'), words: tr('alias aliases shortcut command typed name'), def: 'none', changed: (v) => Object.keys(v.aliases).length > 0, reset: (v) => ({ ...v, aliases: {} }) },
  { id: 'ownKeys', page: 'shortcuts', label: tr('Keys of your own'), words: tr('keyboard shortcut key f-key function'), def: 'none', changed: (v) => Object.keys(v.keys).length > 0, reset: (v) => ({ ...v, keys: {} }) },
  { id: 'level', page: 'drawing', label: tr('Level'), words: tr('level plan drawing') },
  { id: 'units', page: 'drawing', label: tr('Units'), words: tr('units mm drawing un') }
];

/** Where Options shows: `placeKey` written as `page` or `drafting/<tab>`. */
export function placeOf(at: OptAt, last?: string | null): { page: OptPage; tab: DraftTab } {
  const page = (s: string) => OPT_PAGES.find((p) => p.k === s)?.k;
  const tab = (s: string | undefined) => DRAFT_TABS.find((t) => t.k === s)?.k ?? 'snap';
  if (at === 'last') {
    const [a, b] = (last ?? '').split('/');
    const p = page(a);
    return p ? { page: p, tab: p === 'drafting' ? tab(b) : 'snap' } : { page: 'general', tab: 'snap' };
  }
  const t = DRAFT_TABS.find((x) => x.k === at);
  if (t) return { page: 'drafting', tab: t.k };
  return { page: page(at) ?? 'general', tab: 'snap' };
}
/** The string `placeOf` reads back. */
export const placeKey = (page: OptPage, tab: DraftTab): string => (page === 'drafting' ? `drafting/${tab}` : page);
/** A setting's place as shown: `Display`, or `Drafting › Object snap`. */
export function placeLabel(s: OptSetting): string {
  const p = OPT_PAGES.find((x) => x.k === s.page)?.label ?? s.page;
  const t = s.tab ? DRAFT_TABS.find((x) => x.k === s.tab)?.label : undefined;
  return t ? `${p} › ${t}` : p;
}
/** The settings that match every word of the query in their label, words, page or tab name; none for an empty query. */
export function findSettings(q: string): OptSetting[] {
  const ws = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!ws.length) return [];
  return OPT_SETTINGS.filter((s) => {
    const hay = `${s.label} ${s.ctx ?? ''} ${s.words ?? ''} ${OPT_PAGES.find((p) => p.k === s.page)?.label ?? ''} ${DRAFT_TABS.find((t) => t.k === s.tab)?.label ?? ''}`.toLowerCase();
    return ws.every((w) => hay.includes(w));
  });
}
/** The settings not at their default; with a page, only that page; with a tab too (Drafting), only that tab. */
export const changedSettings = (v: OptValues, page?: OptPage, tab?: DraftTab): OptSetting[] =>
  OPT_SETTINGS.filter((s) => (!page || s.page === page) && (!tab || s.tab === tab) && s.changed?.(v));
/** The values with each of the settings put back to its default. */
export const resetSettings = (v: OptValues, list: OptSetting[]): OptValues => list.reduce((a, s) => (s.reset ? s.reset(a) : a), v);
