import { tr } from '../idioma';
import { X } from 'lucide-react';
import { ask } from './ConfirmDialog';
import { useRef, useState } from 'react';
import type { EnclosureCatalogue, EnclosureConfig, Dims } from '../calc/enclosure';
import {
  allCatalogues, duplicateCatalogue, emptyCatalogue, exportLibrary, importLibrary, isBuiltin, loadDevices,
  saveDevices, saveUserCatalogues, validateCatalogue, type DeviceDim, type DeviceKind
} from '../model/enclosureLibrary';
import { catalogueWorkbook, readCatalogueWorkbook } from '../model/enclosureWorkbook';
import { workbookBytes } from '../docs/formWorkbook';
import { safeFileName, saveBinary, saveText } from '../util/files';

import { BRAND_DEVICES } from '../data/brandDevices';
import { Modal } from './ui';
const KINDS: DeviceKind[] = ['MCB', 'RCBO', 'AFDD+RCBO', 'RCD add-on', 'RCCB', 'MCCB', 'ACB', 'Isolator', 'SPD', 'Contactor', 'Meter', 'Pilot light', 'Other'];
const n = (v: string): number | undefined => (v.trim() === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));

/** Catalogue manager: enclosure catalogues (supplier, range, sizes, allowance cases) and device
 * dimensions. The built-in supplier chart is read-only — duplicate it for edits or another brand.
 * Saved in your library (synced in Library.json); panels keep the copy they were sized with. */
export default function CatalogueManager({ onClose, onStatus }: { onClose: () => void; onStatus: (m: string) => void }) {
  const [tab, setTab] = useState<'enclosures' | 'devices'>('enclosures');
  const [cats, setCats] = useState<EnclosureCatalogue[]>(() => allCatalogues());
  const [selId, setSelId] = useState(cats[0]?.id ?? '');
  const [devices, setDevices] = useState<DeviceDim[]>(() => loadDevices());
  const jsonRef = useRef<HTMLInputElement>(null);
  const xlsxRef = useRef<HTMLInputElement>(null);
  const sel = cats.find((c) => c.id === selId);
  const locked = !sel || isBuiltin(sel);
  const issues = sel ? validateCatalogue(sel) : [];

  const persist = (list: EnclosureCatalogue[]) => { setCats(list); if (!saveUserCatalogues(list)) onStatus(tr('Could not save the library on this computer (storage blocked)')); };
  const update = (patch: Partial<EnclosureCatalogue>) => sel && !locked && persist(cats.map((c) => (c.id === sel.id ? { ...c, ...patch } : c)));
  const add = (c: EnclosureCatalogue) => { persist([...cats, c]); setSelId(c.id); };
  const setConfig = (i: number, patch: Partial<EnclosureConfig>) => sel && update({ configs: sel.configs.map((k, j) => (j === i ? { ...k, ...patch } : k)) });
  const setDim = (i: number, m: 'surface' | 'flush' | 'fabricated', key: keyof Dims, v: string) => {
    if (!sel) return;
    const k = sel.configs[i];
    const d = { h: 0, w: 0, d: 0, ...k.dims[m], [key]: n(v) ?? 0 };
    setConfig(i, { dims: { ...k.dims, [m]: d } });
  };
  const saveDevs = (list: DeviceDim[]) => { setDevices(list); saveDevices(list); };

  async function exportJson() {
    const m = await saveText(tr('LV enclosure library.json'), JSON.stringify(exportLibrary(), null, 2), 'JSON', 'json', { output: 'enclosureLibrary' });
    if (m) onStatus(m);
  }
  async function exportXlsx(c?: EnclosureCatalogue) {
    const bytes = await workbookBytes(catalogueWorkbook(c));
    const m = await saveBinary(`${safeFileName(c ? `${c.supplier} ${c.range}` : tr('Enclosure catalogue template'))}.xlsx`, bytes, tr('Excel workbook'), 'xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { output: 'catalogueTemplate' });
    if (m) onStatus(m);
  }

  return (
    <Modal onClose={onClose} className="modal cm">
      <div className="row">
        <h3>{tr('Catalogue manager')}</h3>
        <div className="seg"><button className={tab === 'enclosures' ? 'on' : ''} onClick={() => setTab('enclosures')}>{tr('Enclosures')}</button><button className={tab === 'devices' ? 'on' : ''} onClick={() => setTab('devices')}>{tr('Device dimensions')}</button></div>
        <span className="sp" />
        <button className="chip" onClick={exportJson} title={tr('Your catalogues and device dimensions as one JSON file — backup or share')}>{tr('Export JSON')}</button>
        <button className="chip" onClick={() => jsonRef.current?.click()}>{tr('Import JSON')}</button>
        <input ref={jsonRef} type="file" accept=".json,application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
          try { const r = importLibrary(await f.text()); setCats(allCatalogues()); setDevices(loadDevices()); onStatus(tr`Imported ${r.catalogues} catalogue(s) and ${r.devices} device record(s)`); } catch (err) { onStatus(tr`Import failed: ${err instanceof Error ? err.message : String(err)}`); }
        }} />
      </div>
      <p className="m">{tr('Saved in your library on this computer and in Library.json in the database folder. Panels keep the copy and revision they were sized with — editing here never resizes a designed panel.')}</p>

      {tab === 'enclosures' ? (
        <div className="cm-cols">
          <section className="card">
            <h4>{tr('Catalogues')}</h4>
            {cats.map((c) => (
              <div key={c.id} className={`cm-item${c.id === selId ? ' on' : ''}`} onClick={() => setSelId(c.id)}>
                <b>{c.supplier}</b> — {c.range} <span className="m">{tr`rev. ${c.revision} · ${c.configs.length} sizes${isBuiltin(c) ? tr(' · built-in, read-only') : ''}`}</span>
              </div>
            ))}
            <div className="row">
              <button className="chip" onClick={() => add(emptyCatalogue())}>{tr('Add')}</button>
              <button className="chip" disabled={!sel} onClick={() => sel && add(duplicateCatalogue(sel))} title={tr('Copy, then change the supplier, dimensions and rules')}>{tr('Duplicate')}</button>
              <button className="chip" disabled={locked} onClick={async () => { if (sel && (await ask(tr`Delete ${sel.supplier} — ${sel.range} from your library? Panels sized with it keep their copy.`))) { persist(cats.filter((c) => c.id !== sel.id)); setSelId(cats[0]?.id ?? ''); } }}>{tr('Delete')}</button>
            </div>
            <h4>{tr('Excel')}</h4>
            <div className="row">
              <button className="chip" onClick={() => exportXlsx()}>{tr('Blank template')}</button>
              <button className="chip" disabled={!sel} onClick={() => sel && exportXlsx(sel)}>{tr('Export selected')}</button>
              <button className="chip" onClick={() => xlsxRef.current?.click()}>{tr('Import Excel')}</button>
            </div>
            <input ref={xlsxRef} type="file" accept=".xlsx" hidden onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
              try { const c = await readCatalogueWorkbook(await f.arrayBuffer()); add(c); const bad = validateCatalogue(c).filter((x) => x.level === 'bad').length; onStatus(tr`Imported ${c.supplier} — ${c.range}: ${c.configs.length} sizes${bad ? tr` · ${bad} problem(s) to fix` : ''}`); } catch (err) { onStatus(tr`Excel import failed: ${err instanceof Error ? err.message : String(err)}`); }
            }} />
          </section>

          {sel && (
            <section className="card cm-edit">
              {locked && <p className="warn">{tr('Built-in supplier chart — read-only. Duplicate it to edit or to enter another brand.')}</p>}
              <fieldset disabled={locked}>
                <div className="form-kv">
                  <label>{tr('Supplier / brand')}<input className="bi-text" value={sel.supplier} onChange={(e) => update({ supplier: e.target.value })} /></label>
                  <label>{tr('Product range')}<input className="bi-text" value={sel.range} onChange={(e) => update({ range: e.target.value })} /></label>
                  <label>{tr('Family')}<select value={sel.family} onChange={(e) => update({ family: e.target.value as EnclosureCatalogue['family'] })}><option value="modular">{tr('Modular DB (rows × modules, flush / surface)')}</option><option value="fabricated">{tr('Fabricated enclosure (H × W × D)')}</option></select></label>
                  <label>{tr('Source document')}<input className="bi-text" value={sel.source} onChange={(e) => update({ source: e.target.value })} /></label>
                  <label>{tr('Revision')}<input className="bi-text" value={sel.revision} onChange={(e) => update({ revision: e.target.value })} /></label>
                  <label>{tr('Notes (one per line)')}<textarea className="bi-text" rows={3} value={sel.notes.join('\n')} onChange={(e) => update({ notes: e.target.value.split('\n') })} /></label>
                </div>
                <h4>{tr('Allowance cases ')}<span className="m">{tr('— what the supplier deducts and when (blank = any)')}</span></h4>
                <table className="bi-table compact">
                  <thead><tr><th>{tr('Id')}</th><th>{tr('Label')}</th><th>{tr('Deduct')}</th><th>{tr('ELCB from')}</th><th>{tr('to')}</th><th>{tr('Incomer from A')}</th><th>{tr('to')}</th><th>{tr('Extra')}</th><th /></tr></thead>
                  <tbody>{sel.rules.map((r, i) => {
                    const set = (p: Partial<typeof r>) => update({ rules: sel.rules.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                    const opt = (k: 'elcbMin' | 'elcbMax' | 'incomerMinA' | 'incomerMaxA') => <input className="bi-num" style={{ width: 52 }} value={r[k] ?? ''} onChange={(e) => { const v = n(e.target.value); const { [k]: _x, ...rest } = r; update({ rules: sel.rules.map((x, j) => (j === i ? (v === undefined ? rest : { ...rest, [k]: v }) : x)) }); }} />;
                    return (
                      <tr key={i}>
                        <td><input className="bi-text" style={{ width: 70 }} value={r.id} onChange={(e) => { const id = e.target.value; update({ rules: sel.rules.map((x, j) => (j === i ? { ...x, id } : x)), configs: sel.configs.map((k) => { const { [r.id]: v, ...u } = k.usable; return { ...k, usable: { ...u, [id]: v ?? null } }; }) }); }} /></td>
                        <td><input className="bi-text" value={r.label} onChange={(e) => set({ label: e.target.value })} /></td>
                        <td><input className="bi-num" style={{ width: 52 }} value={r.deductModules} onChange={(e) => set({ deductModules: n(e.target.value) ?? 0 })} /></td>
                        <td>{opt('elcbMin')}</td><td>{opt('elcbMax')}</td><td>{opt('incomerMinA')}</td><td>{opt('incomerMaxA')}</td>
                        <td><input className="bi-text" value={r.extra ?? ''} onChange={(e) => set({ extra: e.target.value || undefined })} /></td>
                        <td><button className="icon-btn" onClick={() => update({ rules: sel.rules.filter((_, j) => j !== i) })} aria-label={tr('Remove')}><X size={14} aria-hidden /></button></td>
                      </tr>
                    );
                  })}</tbody>
                </table>
                <button className="chip" onClick={() => update({ rules: [...sel.rules, { id: `r${sel.rules.length + 1}`, label: tr('New case'), deductModules: 0 }] })}>{tr('+ Case')}</button>
                <h4>{tr('Sizes ')}<span className="m">{tr('— usable = modules left after each case\'s allowance, as the supplier states it; blank = not offered')}</span></h4>
                <div className="cm-scroll">
                  <table className="bi-table compact">
                    <thead><tr><th>{tr('Size')}</th>{sel.family === 'modular' && <><th>{tr('Rows')}</th><th>{tr('Per row')}</th></>}<th>{tr('Gross')}</th>
                      {sel.family === 'modular' ? <><th>{tr('Surface H × W × D')}</th><th>{tr('Flush H × W × D')}</th></> : <th>H × W × D</th>}
                      {sel.rules.map((r) => <th key={r.id} title={r.label}>{tr`Usable · ${r.id}`}</th>)}<th /></tr></thead>
                    <tbody>{sel.configs.map((k, i) => {
                      const dims = (m: 'surface' | 'flush' | 'fabricated') => <span className="cm-dims">{(['h', 'w', 'd'] as const).map((x) => <input key={x} className="bi-num" style={{ width: 46 }} value={k.dims[m]?.[x] || ''} placeholder={x.toUpperCase()} onChange={(e) => setDim(i, m, x, e.target.value)} />)}</span>;
                      return (
                        <tr key={k.id}>
                          <td><input className="bi-text" style={{ width: 96 }} value={k.ref} onChange={(e) => setConfig(i, { ref: e.target.value })} /></td>
                          {sel.family === 'modular' && <>
                            <td><input className="bi-num" style={{ width: 38 }} value={k.rows ?? ''} onChange={(e) => setConfig(i, { rows: n(e.target.value) })} /></td>
                            <td><input className="bi-num" style={{ width: 38 }} value={k.modulesPerRow ?? ''} onChange={(e) => setConfig(i, { modulesPerRow: n(e.target.value) })} /></td>
                          </>}
                          <td><input className="bi-num" style={{ width: 46 }} value={k.grossModules} onChange={(e) => setConfig(i, { grossModules: n(e.target.value) ?? 0 })} /></td>
                          {sel.family === 'modular' ? <><td>{dims('surface')}</td><td>{dims('flush')}</td></> : <td>{dims('fabricated')}</td>}
                          {sel.rules.map((r) => <td key={r.id}><input className="bi-num" style={{ width: 46 }} value={k.usable[r.id] ?? ''} onChange={(e) => setConfig(i, { usable: { ...k.usable, [r.id]: n(e.target.value) ?? null } })} /></td>)}
                          <td><button className="icon-btn" onClick={() => update({ configs: sel.configs.filter((_, j) => j !== i) })} aria-label={tr('Remove')}><X size={14} aria-hidden /></button></td>
                        </tr>
                      );
                    })}</tbody>
                  </table>
                </div>
                <button className="chip" onClick={() => update({ configs: [...sel.configs, { id: `c-${Date.now().toString(36)}`, ref: tr('New size'), grossModules: 0, dims: {}, usable: Object.fromEntries(sel.rules.map((r) => [r.id, null])) }] })}>{tr('+ Size')}</button>
              </fieldset>
              {issues.length > 0 && <ul className="bh-checks">{issues.map((x) => <li key={x.text} className={x.level}>{x.level === 'bad' ? '✕' : '!'} {x.text}</li>)}</ul>}
            </section>
          )}
        </div>
      ) : (
        <section className="card">
          <p className="m">{tr('Each device\'s real width, from the manufacturer\'s data — the schedule\'s devices are matched by type, poles and rating. Widths are never guessed from pole or circuit counts.')}</p>
          <div className="cm-scroll">
            <table className="bi-table compact">
              <thead><tr><th>{tr('Manufacturer')}</th><th>{tr('Model')}</th><th>{tr('Type')}</th><th>{tr('Poles')}</th><th>{tr('Rating from A')}</th><th>{tr('to A')}</th><th>{tr('Modules (18 mm)')}</th><th>{tr('W × H × D mm')}</th><th>{tr('Mounting')}</th><th>{tr('Accessories')}</th><th /></tr></thead>
              <tbody>{devices.map((d, i) => {
                const set = (p: Partial<DeviceDim>) => saveDevs(devices.map((x, j) => (j === i ? { ...x, ...p } : x)));
                return (
                  <tr key={d.id}>
                    <td><input className="bi-text" value={d.manufacturer} onChange={(e) => set({ manufacturer: e.target.value })} /></td>
                    <td><input className="bi-text" value={d.model} onChange={(e) => set({ model: e.target.value })} /></td>
                    <td><select className="bi-sel" value={d.kind} onChange={(e) => set({ kind: e.target.value as DeviceKind })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></td>
                    <td><input className="bi-num" style={{ width: 40 }} value={d.poles} onChange={(e) => set({ poles: n(e.target.value) ?? 1 })} /></td>
                    <td><input className="bi-num" style={{ width: 50 }} value={d.ratingMinA ?? ''} onChange={(e) => set({ ratingMinA: n(e.target.value) })} /></td>
                    <td><input className="bi-num" style={{ width: 50 }} value={d.ratingMaxA ?? ''} onChange={(e) => set({ ratingMaxA: n(e.target.value) })} /></td>
                    <td><input className="bi-num" style={{ width: 50 }} value={d.modules} onChange={(e) => set({ modules: n(e.target.value) ?? 0 })} /></td>
                    <td className="cm-dims">{(['widthMm', 'heightMm', 'depthMm'] as const).map((k) => <input key={k} className="bi-num" style={{ width: 44 }} value={d[k] ?? ''} onChange={(e) => set({ [k]: n(e.target.value) })} />)}</td>
                    <td><input className="bi-text" style={{ width: 80 }} value={d.mounting ?? ''} onChange={(e) => set({ mounting: e.target.value || undefined })} /></td>
                    <td><input className="bi-text" value={d.accessories ?? ''} onChange={(e) => set({ accessories: e.target.value || undefined })} /></td>
                    <td><button className="icon-btn" title={tr('Duplicate')} onClick={() => saveDevs([...devices.slice(0, i + 1), { ...d, id: `dv-${Date.now().toString(36)}` }, ...devices.slice(i + 1)])}>⧉</button><button className="icon-btn" onClick={() => saveDevs(devices.filter((_, j) => j !== i))} aria-label={tr('Remove')}><X size={14} aria-hidden /></button></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          <button className="chip" onClick={() => saveDevs([...devices, { id: `dv-${Date.now().toString(36)}`, manufacturer: '', model: '', kind: 'MCB', poles: 1, modules: 0 }])}>{tr('+ Device')}</button>
          <h4>{tr('Manufacturer data (built in)')}</h4>
          <p className="m">{tr('Used after your own records and before the typical widths. Read-only — copy a row to your records to change it.')}</p>
          <div className="cm-scroll">
            <table className="bi-table compact">
              <thead><tr><th>{tr('Manufacturer')}</th><th>{tr('Series / poles')}</th><th>{tr('Type')}</th><th>{tr('Rating A')}</th><th>{tr('Modules')}</th><th>{tr('W × H × D mm')}</th><th>{tr('Mounting')}</th><th /></tr></thead>
              <tbody>{BRAND_DEVICES.map((d) => (
                <tr key={d.id}>
                  <td>{d.manufacturer}</td><td>{d.model}</td><td>{d.kind}</td>
                  <td>{d.ratingMinA !== undefined || d.ratingMaxA !== undefined ? `${d.ratingMinA ?? ''}–${d.ratingMaxA ?? ''}` : '—'}</td>
                  <td>{d.modules || '—'}</td><td>{d.widthMm} × {d.heightMm} × {d.depthMm}</td><td>{d.mounting}</td>
                  <td><button className="chip" title={tr('Copy to your records to edit')} onClick={() => saveDevs([...devices, { ...d, id: `dv-${Date.now().toString(36)}`, note: tr`Copied from ${d.manufacturer} ${d.model}` }])}>{tr('Copy')}</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
      <div className="modal-actions"><span className="sp" /><button className="chip primary" onClick={() => { onClose(); }}>{tr('Done')}</button></div>
    </Modal>
  );
}
