import { tr } from '../idioma';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from './ui';

export type Command = {
  id: string;
  label: string;
  /** Shown dimmed after the label, and searched too (a board's name, a sheet's title…). */
  hint?: string;
  group: string;
  /** Its keyboard shortcut, for display. */
  keys?: string;
  run: () => void;
};

const MAX = 60;

/** Every word typed must appear in the label or hint; label matches rank first, label prefixes before that. */
export function filterCommands(commands: Command[], q: string): Command[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return commands.slice(0, MAX);
  const scored: { c: Command; score: number; i: number }[] = [];
  commands.forEach((c, i) => {
    const label = c.label.toLowerCase();
    const all = `${label} ${(c.hint ?? '').toLowerCase()} ${c.group.toLowerCase()}`;
    if (!words.every((w) => all.includes(w))) return;
    const score = (label.startsWith(words[0]) ? 0 : label.includes(words[0]) ? 1 : 2) + (words.every((w) => label.includes(w)) ? 0 : 1);
    scored.push({ c, score, i });
  });
  return scored.sort((a, b) => a.score - b.score || a.i - b.i).slice(0, MAX).map((x) => x.c);
}

/** ⌘K: type to find a board, a sheet, a page or an action, Enter to go. */
export default function CommandPalette({ commands, onClose, onAsk }: { commands: Command[]; onClose: () => void; onAsk?: (q: string) => void }) {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const list = useMemo(() => filterCommands(commands, q), [commands, q]);
  const items = useMemo(() => {
    const trimmed = q.trim();
    if (!trimmed || !onAsk) return list;
    const askCmd: Command = {
      id: '__assistant_ask',
      group: tr('Assistant'),
      label: tr`Ask the assistant: “${trimmed}”`,
      run: () => onAsk(trimmed),
    };
    return [...list, askCmd];
  }, [list, q, onAsk]);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => setAt(0), [q]);
  useEffect(() => { listRef.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' }); }, [at]);
  const run = (c: Command | undefined) => { if (!c) return; onClose(); c.run(); };
  return (
    <Modal onClose={onClose} className="cmdk" backdropClassName="cmdk-backdrop" label={tr('Command palette')}>
      <input autoFocus className="cmdk-input" placeholder={tr('Go to a board, sheet or page, or run a command…')} value={q} aria-label={tr('Search commands')}
        role="combobox" aria-expanded aria-controls="cmdk-list" aria-activedescendant={items[at] ? `cmdk-${at}` : undefined}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(items.length - 1, i + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); run(items[at]); }
          else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
        }} />
      <div className="cmdk-list" id="cmdk-list" role="listbox" ref={listRef}>
        {!list.length && <p className="m cmdk-empty">{tr`Nothing matches “${q}”.`}</p>}
        {items.map((c, i) => (
          <div key={c.id}>
            {(i === 0 || items[i - 1].group !== c.group) && <div className="cmdk-group">{c.group}</div>}
            <button id={`cmdk-${i}`} data-i={i} role="option" aria-selected={i === at} className={`cmdk-item${i === at ? ' on' : ''}`}
              onMouseMove={() => i !== at && setAt(i)} onClick={() => run(c)}>
              <span className="cmdk-label">{c.label}</span>
              {c.hint && <span className="m cmdk-hint">{c.hint}</span>}
              {c.keys && <kbd>{c.keys}</kbd>}
            </button>
          </div>
        ))}
      </div>
      <div className="cmdk-foot m"><kbd>↑</kbd><kbd>↓</kbd>{tr(' move · ')}<kbd>Enter</kbd>{tr(' go · ')}<kbd>Esc</kbd>{tr(' close · ')}<kbd>?</kbd>{tr(' all shortcuts')}</div>
    </Modal>
  );
}

const mod = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

export const SHORTCUTS: [string, [string, string][]][] = [
  [tr('Anywhere'), [
    [`${mod}K`, tr('Command palette: boards, sheets, pages, commands')],
    ['?', tr('This list of shortcuts')],
    ['F5', tr('Run the network studies')],
    [`${mod}S`, tr('Save')], [`⇧${mod}S`, tr('Save as')],
    [`${mod}Z`, tr('Undo')], [`⇧${mod}Z / ${mod}Y`, tr('Redo')],
    [`${mod}F1`, tr('Collapse / expand the ribbon')]
  ]],
  [tr('Design (SLD)'), [
    [`${mod}1`, tr('System diagram')], [`${mod}2`, tr('Board diagram')], [`${mod}3`, tr('Earthing')], [`${mod}4`, tr('Riser')], [`${mod}5`, tr('Sheets menu')],
    ['[  ]', tr('Previous / next drawing sheet')],
    ['V', tr('Select tool')], ['H', tr('Pan tool')],
    [`${mod}C / ${mod}V`, tr('Copy / paste the selected board')],
    [tr('Delete'), tr('Delete the selected board or circuit')],
    ['F2', tr('Edit the focused board or circuit')],
    ['+ / −', tr('Zoom in / out (click the drawing first)')], ['0', tr('Fit the whole drawing')],
    ['← ↑ → ↓', tr('Pan the drawing')], [tr('Scroll'), tr('Zoom at the pointer')],
    [tr('Esc'), tr('Leave full screen')]
  ]],
  [tr('Panel tree'), [
    ['Tab / ⇧Tab', tr('Indent / outdent (change what supplies it)')],
    ['Alt+↑ / Alt+↓', tr('Move up / down')]
  ]],
  [tr('Drawing sheet'), [
    ['F', tr('Fit the sheet to the window')], [`${mod}+scroll`, tr('Zoom')],
    ['M', tr('Show / hide the markup tools')],
    ['V C B L A T O', tr('Select, Cloud, Box, Line, Arrow, Note, Callout')],
    ['P R', tr('Panel cloud, Panel arrow (system sheets)')],
    [tr('Delete'), tr('Remove the selected markup')], [tr('Esc'), tr('Back to Select')]
  ]]
];

export function ShortcutHelp({ onClose }: { onClose: () => void }) {
  return (
    <Modal onClose={onClose} className="modal kbd-help" label={tr('Keyboard shortcuts')}>
      <h3>{tr('Keyboard shortcuts')}</h3>
      <div className="kbd-cols">
        {SHORTCUTS.map(([group, rows]) => (
          <section key={group}>
            <h4>{group}</h4>
            <dl>{rows.map(([k, what]) => <div key={k + what}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}</dl>
          </section>
        ))}
      </div>
      <div className="modal-actions"><span className="sp" /><button className="chip" onClick={onClose}>{tr('Close')}</button></div>
    </Modal>
  );
}
