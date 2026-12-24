import { monedaBase } from '../../data/rates';
import { enEspanol, tr } from '../../idioma';
import { X, Pencil } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BomCommand } from '../Ribbon';
import type { Project } from '../../types';
import type { FeederResult } from '../../calc/electrical';
import { buildBom, BOM_SECTIONS } from '../../calc/bom';
import {
  aiuDe, designQty, validVat, EXTRA_SECTIONS, EXTRAS, fallbackPriceEntry, loadPriceLists, newPriceList, nextSectionId, priceBom, savePriceLists, sectionTitles,
  type BoqCustom, type BoqDocument, type BoqOverride, type LineMakesOverride, type ManualItem, type PriceList, type PricedBom, type PricedItem
} from '../../model/priceList';
import { boqReview, SCOPE_CHECKS, scopeSummary, type BoqLineScope } from '../../model/boqScope';
import { boqBookmarks, buildBoqHtml, buildBoqWorkbook, buildPriceTemplate, readPriceWorkbook } from '../../docs/boqWorkbook';
import { workbookBytes } from '../../docs/formWorkbook';
import { safeFileName, saveBinary, savePdf } from '../../util/files';
import type { SaveValues } from '../../model/outputRoles';
import BoqTable from '../BoqTable';
import PresupuestoNormas from '../PresupuestoNormas';
import { presupuestoExcel } from '../../docs/presupuestoExcel';
import { presupuestoHtml } from '../../docs/presupuestoHtml';
import VariationsView from './VariationsView';
import { variationsOf } from '../../model/variations';
import { toggleIn } from '../../util/sets';
import { offerSubmission } from '../../model/submissions';
import { boqRevisionsOf, boqRevisionState, changeNote, CHANGE_LABEL, compareLines, issueBoqRevision, linesOf, numberBom, type BoqLine, type BoqRevision } from '../../model/boqRevisions';
import { fmtDate, fmtUpTo } from '../../util/format';
import { categoryOf, cleanMakes } from '../../model/boqMakes';
import BoqMakesForm from './BoqMakesForm';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ''));
const UNITS = ['no', 'm', 'set', 'lot', 'LS', 'PS', 'm²', 'kg'];
const numOr = (v: string) => { const t = v.trim().replace(/,/g, ''); if (t === '') return undefined; const n = Number(t); return Number.isFinite(n) ? n : NaN; };

type Dialog =
  | { kind: 'item'; item: ManualItem; isNew: boolean }
  | { kind: 'design'; it: PricedItem; design: number }
  | { kind: 'section'; section?: { id: string; title: string } }
  | { kind: 'extras' }
  | { kind: 'wastage' }
  | { kind: 'markup' }
  | { kind: 'document' }
  | { kind: 'makes' }
  | { kind: 'issue' };

/** BOM / Cost → Bill of quantities: everything in the design rolled up by
 * tender section, your own lines and sections, quantity adjustments,
 * wastage and pricing from your price list; Excel and PDF output, and the
 * BOQ revisions (Rev 0, 1, 2…) with what changed between them. */
/** La unidad guardada ('no', 'set') como se lee en español; no pasa por tr porque 'no' también es la respuesta de sí o no. */
const unidad = (u: string): string => (enEspanol() ? ({ no: 'un.', set: 'juego' } as Record<string, string>)[u] ?? u : u);

export default function BomView({ command, project, results, me = '', onChange, onStatus }: { command?: { cmd: BomCommand; n: number }; project: Project; results: FeederResult[]; /** The user's initials, the default "by" of a BOQ revision. */ me?: string; onChange: (p: Project) => void; onStatus: (m: string) => void }) {
  const [tab, setTab] = useState<'boq' | 'scope' | 'changes' | 'variations' | 'circuits'>('boq');
  const [library, setLibrary] = useState<PriceList[]>(loadPriceLists);
  const [filter, setFilter] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const list = project.priceList, co = project.perfil === 'co';
  const custom = project.boq;
  const items = useMemo(() => buildBom(project), [project]);
  const revisions = boqRevisionsOf(project);
  const bom = useMemo(() => numberBom(priceBom(items, list, custom), project.boqRevisions), [items, list, custom, project.boqRevisions]);
  const usedCategories = useMemo(() => {
    const n: Record<string, number> = {};
    for (const it of bom.items) { const c = categoryOf(it.key); if (c) n[c] = (n[c] ?? 0) + 1; }
    return n;
  }, [bom.items]);
  const latestIssue = revisions[revisions.length - 1];
  const pending = useMemo(() => new Map(latestIssue ? compareLines(latestIssue.lines, linesOf(bom)).map((c) => [c.key, c]) : []), [latestIssue, bom]);
  const review = useMemo(() => boqReview(project, bom), [project, bom]);
  const titles = sectionTitles(custom);
  const cur = list?.currency ?? monedaBase();

  const setList = (l: PriceList | undefined) => onChange({ ...project, priceList: l });
  const edit = (patch: Partial<PriceList>) => setList({ ...(list ?? newPriceList()), ...patch });
  const setCustom = (patch: Partial<BoqCustom>) => onChange({ ...project, boq: { ...custom, ...patch } });
  const setOverride = (key: string, o: BoqOverride | undefined) => {
    const overrides = { ...custom?.overrides };
    if (o && Object.entries(o).some(([k, v]) => k !== 'designQty' && v !== undefined && v !== '')) overrides[key] = o; else delete overrides[key];
    setCustom({ overrides });
  };
  const saveManual = (m: ManualItem) => setCustom({ manual: [...(custom?.manual ?? []).filter((x) => x.id !== m.id), m] });
  const deleteManual = (id: string) => setCustom({ manual: (custom?.manual ?? []).filter((x) => x.id !== id) });
  const ensureSection = (id: string, c: BoqCustom = custom ?? {}): BoqCustom['sections'] =>
    id in BOM_SECTIONS || (c.sections ?? []).some((s) => s.id === id) ? c.sections : [...(c.sections ?? []), { id, title: EXTRA_SECTIONS[id] ?? tr`Section ${id}` }];

  const setRate = (key: string, field: 'rate' | 'labour', v: string, description: string) => {
    const l = list ?? newPriceList();
    const curE = l.rates[key] ?? fallbackPriceEntry(key) ?? {};
    const n = numOr(v);
    if (Number.isNaN(n) || (n !== undefined && n < 0)) { onStatus(tr('Enter a rate of zero or above.')); return; }
    const rates = { ...l.rates };
    const entry = { ...curE, description, [field]: n };
    if (entry.rate === undefined && entry.labour === undefined) delete rates[key];
    else rates[key] = entry;
    setList({ ...l, rates });
  };
  const setManualRate = (id: string, field: 'rate' | 'labour', v: string) => {
    const m = custom?.manual?.find((x) => x.id === id);
    const n = numOr(v);
    if (!m) return;
    if (Number.isNaN(n) || (n !== undefined && n < 0)) { onStatus(tr('Enter a rate of zero or above.')); return; }
    saveManual({ ...m, [field]: n });
  };
  const saveToLibrary = () => {
    if (!list) return;
    const next = [...library.filter((x) => x.id !== list.id), list];
    setLibrary(next);
    savePriceLists(next);
    onStatus(tr`Price list “${list.name}” saved — use it on your other projects`);
  };
  const applySavedList = (id: string) => {
    const l = library.find((x) => x.id === id);
    if (l) setList(structuredClone(l));
  };
  const newItem = (section = nextManualSection()): ManualItem => ({ id: `m${Date.now().toString(36)}`, section, description: '', unit: 'no', qty: 1 });
  function nextManualSection() { return custom?.sections?.[custom.sections.length - 1]?.id ?? 'K'; }

  /** The issued BOQ revision, for the file name and its Rev-{BoqRev} folder; none while it is a draft. */
  const boqValues = (): SaveValues => { const s = boqRevisionState(project, bom); return s.rev !== undefined && !s.draft ? { Rev: String(s.rev), BoqRev: String(s.rev) } : {}; };
  async function exportBoq() {
    if (co) {
      const m = await saveBinary(`${safeFileName(`${project.name} presupuesto`)}.xlsx`, await workbookBytes(presupuestoExcel(project, bom, aiuDe(custom, list), list)), tr('Excel'), 'xlsx', XLSX, { output: 'boq', project, values: boqValues() });
      if (m) onStatus(m);
      return;
    }
    const wb = buildBoqWorkbook(project, bom, list);
    const m = await saveBinary(`${safeFileName(project.name)} - BOQ.xlsx`, await workbookBytes(wb), tr('Excel'), 'xlsx', XLSX, { output: 'boq', project, values: boqValues() });
    if (m) onStatus(m);
  }
  async function exportPdf(summaryOnly: boolean) {
    try {
      if (co) {
        const m = await savePdf(`${safeFileName(`${project.name} presupuesto`)}.pdf`, presupuestoHtml(project, bom, aiuDe(custom, list), list, custom?.document?.docNo), { pageSize: 'A4', cssPages: true, selfNumbered: true }, { output: 'boq', project, values: boqValues() });
        if (m) onStatus(m);
        return;
      }
      const make = (pages: Record<string, number>) => buildBoqHtml(project, bom, list, summaryOnly, pages);
      const name = `${safeFileName([project.name, custom?.document?.docNo].filter(Boolean).join(' '))} - BOQ${summaryOnly ? ' summary' : ''}.pdf`;
      const m = await savePdf(name, make({}), summaryOnly
        ? { pageSize: 'A4', cssPages: true, selfNumbered: true }
        : { pageSize: 'A4', cssPages: true, selfNumbered: true, paginate: make, bookmarks: boqBookmarks(bom) }, { output: 'boq', project, values: boqValues() });
      if (m) {
        onStatus(m);
        const state = boqRevisionState(project, bom);
        const status = custom?.document?.status ?? '';
        offerSubmission({ kind: 'BOQ', title: tr`Bill of quantities${summaryOnly ? tr(' — summary') : ''}`, purpose: /tender|licitaci/i.test(status) ? tr('For tender') : tr('For approval'),
          docs: [{ number: custom?.document?.docNo ?? 'BOQ', title: tr`Bill of quantities${summaryOnly ? tr(' — summary') : ''}`, rev: state.rev === undefined ? tr('Draft') : `${state.rev}${state.draft ? ' (draft)' : ''}` }] });
      }
    } catch (e) {
      onStatus(tr`PDF export failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  async function exportTemplate() {
    const m = await saveBinary(`${safeFileName(list?.name ?? tr('Price list'))}.xlsx`, await workbookBytes(buildPriceTemplate(items, list)), tr('Excel'), 'xlsx', XLSX, { output: 'priceTemplate' });
    if (m) onStatus(tr`${m} — fill in the rates and import it back`);
  }
  async function importRates(file: File) {
    try {
      const r = await readPriceWorkbook(await file.arrayBuffer(), items);
      if (!r.read) { onStatus(tr('No rates found — the sheet needs a Key or Description column and a Rate column')); return; }
      const l = list ?? newPriceList(file.name.replace(/\.xlsx$/i, ''));
      setList({ ...l, rates: { ...l.rates, ...r.rates }, date: new Date().toISOString().slice(0, 10) });
      onStatus(tr`Imported ${r.read} rates${r.unmatched ? tr` · ${r.unmatched} rows not matched to an item` : ''}`);
    } catch (e) {
      onStatus(tr`Import failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // Ribbon commands (BOM / Cost tab).
  const last = useRef(0);
  // Ribbon commands run once each (command.n counts them) with this render's handlers.
  const actions = useRef({ exportBoq, exportPdf, exportTemplate, saveToLibrary, newItem });
  actions.current = { exportBoq, exportPdf, exportTemplate, saveToLibrary, newItem };
  useEffect(() => {
    if (!command || command.n === last.current) return;
    const { exportBoq, exportPdf, exportTemplate, saveToLibrary, newItem } = actions.current;
    last.current = command.n;
    const c = command.cmd;
    if (c === 'boq' || c === 'scope' || c === 'changes' || c === 'variations' || c === 'circuits') { setTab(c); setDialog(null); }
    else if (c === 'excel') exportBoq();
    else if (c === 'pdf') exportPdf(false);
    else if (c === 'summary-pdf') exportPdf(true);
    else if (c === 'rates-sheet') exportTemplate();
    else if (c === 'import') fileRef.current?.click();
    else if (c === 'save-list') saveToLibrary();
    else if (c === 'add-item') { setTab('boq'); setDialog({ kind: 'item', item: newItem(), isNew: true }); }
    else if (c === 'add-section') setDialog({ kind: 'section' });
    else if (c === 'extras') setDialog({ kind: 'extras' });
    else if (c === 'wastage') setDialog({ kind: 'wastage' });
    else if (c === 'markup') { if (co) { setTab('boq'); setDialog(null); } else setDialog({ kind: 'markup' }); }
    else if (c === 'document') setDialog({ kind: 'document' });
    else if (c === 'issue-rev') setDialog({ kind: 'issue' });
  }, [command, co]);

  const q = filter.trim().toLowerCase();
  const showTab = (t: typeof tab) => { setTab(t); setDialog(null); };
  const openRow = (it: PricedItem) => {
    if (it.manualId) { const m = custom?.manual?.find((x) => x.id === it.manualId); if (m) setDialog({ kind: 'item', item: m, isNew: false }); return; }
    const raw = items.find((x) => x.key === it.key);
    if (raw) setDialog({ kind: 'design', it, design: designQty(raw, custom) });
  };

  return (
    <div className="bom">
      <section className="card bom-bar">
        <div className="bom-tabs">
          <button className={`chip${!dialog && tab === 'boq' ? ' on' : ''}`} aria-pressed={!dialog && tab === 'boq'} onClick={() => showTab('boq')}>{tr('Bill of quantities')}</button>
          <button className={`chip${!dialog && tab === 'scope' ? ' on' : ''}`} aria-pressed={!dialog && tab === 'scope'} onClick={() => showTab('scope')}>{tr`Scope & review${review.length ? ` (${review.length})` : ''}`}</button>
          <button className={`chip${!dialog && tab === 'changes' ? ' on' : ''}`} aria-pressed={!dialog && tab === 'changes'} onClick={() => showTab('changes')}>{tr`Revisions${latestIssue ? tr` (Rev ${latestIssue.id}${pending.size ? tr` + ${pending.size} changes` : ''})` : ''}`}</button>
          <button className={`chip${!dialog && tab === 'variations' ? ' on' : ''}`} aria-pressed={!dialog && tab === 'variations'} onClick={() => showTab('variations')}>{tr`Variations${variationsOf(project).length ? ` (${variationsOf(project).length})` : ''}`}</button>
          <button className={`chip${!dialog && tab === 'circuits' ? ' on' : ''}`} aria-pressed={!dialog && tab === 'circuits'} onClick={() => showTab('circuits')}>{tr('Per circuit')}</button>
          {dialog && <button className="chip on" type="button">{dialog.kind === 'item' || dialog.kind === 'design' ? tr('Edit item') : dialog.kind === 'extras' ? tr('Extra scope') : dialog.kind === 'section' ? tr('Section') : dialog.kind === 'wastage' ? tr('Wastage') : dialog.kind === 'document' ? tr('BOQ document') : dialog.kind === 'makes' ? tr('Makes & preambles') : dialog.kind === 'issue' ? tr('Issue revision') : tr('Markup')}</button>}
        </div>
        <span className="sp" />
        {!co && <>
          <button className="chip" onClick={() => setDialog({ kind: 'item', item: newItem(), isNew: true })}>{tr('+ Item')}</button>
          <button className="chip" onClick={() => setDialog({ kind: 'extras' })}>{tr('+ Extras')}</button>
        </>}
        <button className="chip" onClick={() => setDialog({ kind: 'issue' })} title={tr('Record the bill as issued: the next BOQ revision')}>{tr`Issue Rev ${revisions.length}`}</button>
        {!co && <button className="chip primary" onClick={exportBoq}>{tr('Excel BOQ')}</button>}
      </section>

      {!co && <section className="card bom-prices">
        <label>{tr('Price list')}
          <input className="bi-text" value={list?.name ?? ''} placeholder={project.perfil === 'co' ? tr('No price list yet') : tr('Typical rates (cables and breakers only)')} onChange={(e) => edit({ name: e.target.value })} />
        </label>
        <label>{tr('Rates dated ')}<input className="bi-text" type="date" value={list?.date ?? ''} onChange={(e) => edit({ date: e.target.value })} /></label>
        <label>{tr('Currency ')}<input className="bi-text" style={{ width: 60 }} value={cur} onChange={(e) => edit({ currency: e.target.value })} /></label>
        <button className="chip" onClick={() => setDialog({ kind: 'markup' })}>{tr`Markup ${list?.markupPct ?? 0} % · Discount ${custom?.discountPct ?? 0} % · VAT ${validVat(custom?.vatPct)} %`}</button>
        <button className="chip" onClick={() => setDialog({ kind: 'document' })}>{custom?.document?.docNo ? tr`Doc ${custom.document.docNo}` : tr('BOQ document…')}</button>
        <button className="chip" onClick={() => setDialog({ kind: 'makes' })} title={tr('Approved makes, specification references and section preambles')}>{tr`Makes & preambles (${Object.keys(usedCategories).filter((c) => custom?.makes?.categories[c]?.makes.length).length} / ${Object.keys(usedCategories).length})`}</button>
        <select className="chip" value="" onChange={(e) => e.target.value && applySavedList(e.target.value)}>
          <option value="">{tr('Use a saved price list…')}</option>
          {library.map((l) => <option key={l.id} value={l.id}>{tr`${l.name} (${Object.keys(l.rates).length} rates, ${l.date})`}</option>)}
        </select>
      </section>}
      <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importRates(f); e.target.value = ''; }} />

      {!dialog && tab === 'boq' && co && (
        <PresupuestoNormas bom={bom} aiu={aiuDe(custom, list)} onAiu={(aiu) => setCustom({ aiu })}
          precioDe={(it, k) => (it.manualId ? custom?.manual?.find((x) => x.id === it.manualId)?.[k] : (list?.rates[it.key] ?? fallbackPriceEntry(it.key))?.[k])}
          onPrecio={(it, k, v) => { const t = v === undefined ? '' : String(v); if (it.manualId) setManualRate(it.manualId, k, t); else setRate(it.key, k, t, it.description); }}
          onAbrir={openRow} onEstado={onStatus} onExcel={exportBoq} onPdf={() => exportPdf(false)}
          onAgregar={() => setDialog({ kind: 'item', item: newItem(), isNew: true })} onAdicionales={() => setDialog({ kind: 'extras' })}
          referencia={!!custom?.referencia} onReferencia={(x) => setCustom({ referencia: x || undefined })}
          lista={list} guardadas={library} onLista={edit} onUsar={applySavedList} onGuardarLista={saveToLibrary} onHoja={exportTemplate} onImportar={importRates} />
      )}
      {!dialog && tab === 'boq' && !co && (
        <>
          <div className="bom-totals">
            {bom.sections.map((s) => <span key={s.section} className="bom-sec"><b>{s.section}</b> {s.title} <span className="m">{money(s.amount)}</span></span>)}
            <span className="sp" />
            {bom.changed > 0 && <span className="warn">{tr`⚠ ${bom.changed} adjusted items: design changed — check`}</span>}
            {bom.missing > 0 && <span className="warn">{tr`⚠ ${bom.missing} items without a rate`}</span>}
            {review.length > 0 && <button className="chip" onClick={() => showTab('scope')}>{tr`Review ${review.length} checks`}</button>}
            <span>{tr('Subtotal ')}<b>{money(bom.subtotal)}</b>{list?.markupPct ? <> · +{list.markupPct} % <b>{money(bom.markup)}</b></> : null}{bom.discount ? <> · −{custom?.discountPct} % <b>{money(bom.discount)}</b></> : null}{bom.vat ? <>{tr(' · Total excl. VAT ')}<b>{money(bom.total)}</b>{tr` · VAT ${validVat(custom?.vatPct)} % `}<b>{money(bom.vat)}</b></> : null} · {bom.vat ? tr('Grand total') : tr('Total')} <b>{cur} {money(bom.grandTotal)}</b></span>
          </div>
          <input className="bi-text" style={{ width: 260, margin: '6px 0' }} placeholder={tr('Filter items…')} value={filter} onChange={(e) => setFilter(e.target.value)} />
          <div className="table-scroll">
            <table className="bom-table">
              <thead><tr><th>{tr('Item')}</th><th>{tr('Description')}</th><th>{tr('Unit')}</th><th>{tr('Qty')}</th><th>{tr('Supply rate')}</th><th>{tr('Install rate')}</th><th>{tr('Amount')}</th><th>{tr('Location / note')}</th></tr></thead>
              <tbody>
                {bom.sections.map((s) => {
                  const rows = s.items.filter((it) => !q || [it.description, scopeSummary(it), it.quantitySource ?? '', it.note ?? '', ...it.where].some((text) => text.toLowerCase().includes(q)));
                  const own = (custom?.sections ?? []).some((c) => c.id === s.section);
                  if (!rows.length && !own) return null;
                  return [
                    <tr key={s.section} className="bom-sec-row">
                      <td>{s.section}</td>
                      <td colSpan={5}>{s.title.toUpperCase()}{custom?.wastage?.[s.section] ? <span className="m">{tr` · +${custom.wastage[s.section]} % wastage`}</span> : null}</td>
                      <td className="num">{money(s.amount)}</td>
                      <td className="acts">
                        <button className="icon-btn" title={tr`Add an item to section ${s.section}`} onClick={() => setDialog({ kind: 'item', item: newItem(s.section), isNew: true })}>＋</button>
                        {own && <button className="icon-btn" title={tr('Rename section')} onClick={() => setDialog({ kind: 'section', section: { id: s.section, title: s.title } })} aria-label={tr('Rename section')}><Pencil size={13} aria-hidden /></button>}
                        {own && !s.items.length && <button className="icon-btn" title={tr('Remove the empty section')} onClick={() => setCustom({ sections: (custom?.sections ?? []).filter((c) => c.id !== s.section) })} aria-label={tr('Remove the empty section')}><X size={14} aria-hidden /></button>}
                      </td>
                    </tr>,
                    ...rows.map((it) => {
                      const manual = !!it.manualId;
                      const m = manual ? custom?.manual?.find((x) => x.id === it.manualId) : undefined;
                      const cls = [it.missingRate ? 'bom-missing' : '', it.source === 'excluded' ? 'bom-excluded' : '', it.changed ? 'bom-changed' : ''].filter(Boolean).join(' ');
                      return (
                        <tr key={it.key} className={cls || undefined}>
                          <td className="m bom-no">{it.no ?? `${s.section}.${s.items.indexOf(it) + 1}`}<button className="icon-btn" title={tr('Edit quantity, work action and responsibilities')} onClick={() => openRow(it)} aria-label={tr('Edit quantity, work action and responsibilities')}><Pencil size={13} aria-hidden /></button></td>
                          <td>
                            {it.description || <span className="m">{tr('(no description)')}</span>}
                            {manual && <span className="bom-tag">{tr('manual')}</span>}
                            {it.action !== 'new' && <span className="bom-tag">{it.action}</span>}
                            {it.source === 'excluded' && <span className="bom-tag">{it.includedIn ? tr('in package') : it.action === 'retain' ? 'retained' : tr('by others')}</span>}
                            {it.missingRate && <span className="bom-tag warn">{tr('rate required')}</span>}
                            <div className="m">{tr`Supply: ${tr(it.supplyBy)} · Installation: ${tr(it.installBy)}`}</div>
                            {it.changed && <span className="bom-tag warn" title={tr('The design quantity changed since you adjusted this line')}>{tr('design changed')}</span>}
                            {pending.get(it.key) && <span className="bom-tag" title={tr`Changed since BOQ Rev ${latestIssue!.id}: marked △${revisions.length} in the next issue`}>△{revisions.length} {changeNote(pending.get(it.key)!, money, qtyText)}</span>}
                          </td>
                          <td>{unidad(it.unit)}</td>
                          <td className="num">{fmtUpTo(it.qty, 2)}{it.designQty !== undefined && <div className="m" title={tr('Quantity from the design')}>{tr`design ${fmtUpTo(it.designQty, 2)}`}</div>}</td>
                          <td>{it.supplyCharge && it.source !== 'excluded' ? <input className="bom-rate" inputMode="decimal" aria-label={tr`Supply rate: ${it.description}`} key={`${it.key}-${manual ? m?.rate : list?.rates[it.key]?.rate}`}
                            defaultValue={(manual ? m?.rate : list?.rates[it.key]?.rate) ?? ''} placeholder={it.source === 'typical' ? tr`${it.rate} typ.` : '—'}
                            onBlur={(e) => { const old = String((manual ? m?.rate : list?.rates[it.key]?.rate) ?? ''); if (e.target.value === old) return; if (manual) setManualRate(it.manualId!, 'rate', e.target.value); else setRate(it.key, 'rate', e.target.value, it.description); }} /> : <span className="m">—</span>}</td>
                          <td>{it.installCharge && it.source !== 'excluded' ? <input className="bom-rate" inputMode="decimal" aria-label={tr`Install rate: ${it.description}`} key={`${it.key}-l-${manual ? m?.labour : list?.rates[it.key]?.labour}`}
                            defaultValue={(manual ? m?.labour : list?.rates[it.key]?.labour) ?? ''} placeholder="—" title={tr('Installation per unit')}
                            onBlur={(e) => { const old = String((manual ? m?.labour : list?.rates[it.key]?.labour) ?? ''); if (e.target.value === old) return; if (manual) setManualRate(it.manualId!, 'labour', e.target.value); else setRate(it.key, 'labour', e.target.value, it.description); }} /> : <span className="m">—</span>}</td>
                          <td className="num">{it.source === 'excluded' ? <span className="m">{it.includedIn ? tr('In package') : it.action === 'retain' ? tr('Retained') : tr('By others')}</span> : money(it.amount)}</td>
                          <td className="m" title={it.where.join(', ')}>{it.quantitySource && <div title={it.quantitySource}>{it.quantitySource.split(':')[0]}</div>}{it.evidence && <div>{it.evidence}</div>}{it.note ? <i>{it.note}</i> : null}{it.note && it.where.length ? ' · ' : ''}{it.where.slice(0, 3).join(', ')}{it.where.length > 3 ? ` +${it.where.length - 3}` : ''}</td>
                        </tr>
                      );
                    })
                  ];
                })}
              </tbody>
            </table>
          </div>
          <p className="m">{tr('Design quantities come from panels, schedules and routes. Use the pencil button to adjust a quantity, record existing work or assign supply and installation separately. Schedule equipment counts are optional in Scope & review. “typ.” rates are illustrative; replace them with quoted rates.')}</p>
        </>
      )}

      {!dialog && tab === 'scope' && <ScopePage co={co} custom={custom} review={review} items={bom.items} onEdit={openRow} onChange={setCustom} onExtras={() => setDialog({ kind: 'extras' })} />}

      {!dialog && tab === 'changes' && <RevisionsPage revisions={revisions} bom={bom} cur={cur} onIssue={() => setDialog({ kind: 'issue' })} />}

      {!dialog && tab === 'variations' && <VariationsView project={project} items={items} bom={bom} cur={cur} onChange={onChange} onStatus={onStatus} />}

      {!dialog && tab === 'circuits' && <BoqTable results={results} projectName={project.name} project={project} />}

      {dialog && (
        <section className="card">
          <div className="bom-dialog">
            {dialog.kind === 'item' && <ItemForm key={dialog.item.id} item={dialog.item} isNew={dialog.isNew} titles={titles} packages={bom.items}
              onSave={(m) => { onChange({ ...project, boq: { ...custom, sections: ensureSection(m.section), manual: [...(custom?.manual ?? []).filter((x) => x.id !== m.id), m] } }); setDialog(null); }}
              onDelete={() => { deleteManual(dialog.item.id); setDialog(null); if (revisions.some((r) => r.lines.some((l) => l.key === `manual:${dialog.item.id}`))) onStatus(tr`Deleted — it was issued before, so BOQ Rev ${revisions.length} lists it as omitted under its number`); }} onClose={() => setDialog(null)} />}
            {dialog.kind === 'design' && <DesignForm key={dialog.it.key} it={dialog.it} design={dialog.design} o={custom?.overrides?.[dialog.it.key]} raw={items.find((x) => x.key === dialog.it.key)?.description ?? ''} packages={bom.items}
              onSave={(o) => { setOverride(dialog.it.key, o); setDialog(null); }} onClose={() => setDialog(null)} />}
            {dialog.kind === 'section' && <SectionForm id={dialog.section?.id ?? nextSectionId(custom)} title={dialog.section?.title}
              onSave={(id, title) => { setCustom({ sections: [...(custom?.sections ?? []).filter((c) => c.id !== id), { id, title }] }); setDialog(null); }} onClose={() => setDialog(null)} />}
            {dialog.kind === 'extras' && <ExtrasForm have={new Set((custom?.manual ?? []).map((m) => m.description))}
              onSave={(picked) => {
                let c: BoqCustom = { ...custom };
                const manual = [...(c.manual ?? [])];
                picked.forEach((x, i) => { c = { ...c, sections: ensureSection(x.section, c) }; manual.push({ id: `m${Date.now().toString(36)}${i}`, ...x }); });
                onChange({ ...project, boq: { ...c, manual } });
                onStatus(tr`Added ${picked.length} items — enter their rates`);
                setDialog(null);
              }} onClose={() => setDialog(null)} />}
            {dialog.kind === 'wastage' && <WastageForm titles={Object.fromEntries(Object.entries(BOM_SECTIONS))} value={custom?.wastage ?? {}}
              onSave={(w) => { setCustom({ wastage: w }); setDialog(null); }} onClose={() => setDialog(null)} />}
            {dialog.kind === 'markup' && <MarkupForm markup={list?.markupPct ?? 0} discount={custom?.discountPct ?? 0} vat={custom?.vatPct}
              onSave={(mk, d, v) => { onChange({ ...project, priceList: { ...(list ?? newPriceList()), markupPct: mk }, boq: { ...custom, discountPct: d || undefined, vatPct: v } }); setDialog(null); }} onClose={() => setDialog(null)} />}
            {dialog.kind === 'issue' && <IssueForm next={String(revisions.length)} latest={latestIssue?.id} changes={pending.size} netChange={latestIssue ? bom.total - latestIssue.total : undefined} total={bom.total} cur={cur} unchanged={!!latestIssue && !pending.size && Math.abs(latestIssue.grandTotal - bom.grandTotal) < 0.005} me={me}
              onSave={(r) => { onChange(issueBoqRevision(project, bom, r, cur)); setDialog(null); setTab('changes'); onStatus(tr`BOQ Rev ${revisions.length} issued — export the PDF or Excel BOQ to send it`); }} onClose={() => setDialog(null)} />}
            {dialog.kind === 'makes' && <BoqMakesForm value={custom?.makes} used={usedCategories} titles={Object.fromEntries(bom.sections.map((s) => [s.section, s.title]))} onStatus={onStatus}
              onSave={(makes) => { setCustom({ makes }); setDialog(null); }} onClose={() => setDialog(null)} />}
            {dialog.kind === 'document' && <DocumentForm value={custom?.document ?? {}} fallback={{ preparedBy: project.params?.designedBy, checkedBy: project.params?.checkedBy ?? project.drawing?.checkedBy, approvedBy: project.params?.approvedBy ?? project.drawing?.approvedBy }}
              onSave={(document) => { setCustom({ document }); setDialog(null); }} onClose={() => setDialog(null)} />}
          </div>
        </section>
      )}
    </div>
  );
}

function ScopePage({ co = false, custom, review, items, onEdit, onChange, onExtras }: { co?: boolean; custom?: BoqCustom; review: { id: string; message: string }[]; items: PricedItem[]; onEdit: (it: PricedItem) => void; onChange: (p: Partial<BoqCustom>) => void; onExtras: () => void }) {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const type = custom?.projectType;
  const checks = SCOPE_CHECKS.filter((check) => !type || (type === 'fit-out' ? check.fitOut : check.newInstallation));
  const groupOf = (id: string) => /rate/.test(id.split(':')[0]) ? 'rates' : /^(quantity|evidence|manual-evidence|changed|schedule-points):?/.test(id) ? 'quantities' : id.startsWith('package:') ? 'packages' : 'scope';
  const issues = review.filter((issue) => filter === 'all' || groupOf(issue.id) === filter);
  const lastPage = Math.max(0, Math.ceil(issues.length / 15) - 1);
  const currentPage = Math.min(page, lastPage);
  return <>
    <section className="card">
      <h3>{tr('Contractor scope')}</h3>
      <div className="bom-prices">
        <label>{tr('Work type ')}<select className="chip" value={type ?? ''} onChange={(e) => onChange({ projectType: e.target.value as BoqCustom['projectType'] || undefined })}>
          <option value="">{tr('Choose work type…')}</option><option value="fit-out">{tr('Fit-out / alteration')}</option><option value="new-installation">{tr('New installation')}</option>
        </select></label>
        <label><input type="checkbox" checked={custom?.includeSchedulePoints ?? co} onChange={(e) => onChange({ includeSchedulePoints: e.target.checked })} />{tr(' Include load schedule point counts')}</label>
        <button className="chip" onClick={onExtras}>{tr('+ Extra scope')}</button>
      </div>
      <p className="m">{tr('The work type selects a scope checklist. Review it against drawings and site conditions. Selecting a check does not add quantities. Schedule points count equipment; conduit, boxes and switching require a measured takeoff. Plant loads start as client supply with contractor installation; confirm the contract responsibility for each line.')}</p>
      <table className="bom-table">
        <thead><tr><th>{tr('Scope to check')}</th><th>{tr('Contract decision')}</th></tr></thead>
        <tbody>{checks.map((check) => <tr key={check.id}><td>{check.title}</td><td>
          <select className="chip" aria-label={tr`Scope decision: ${check.title}`} value={custom?.scopeReview?.[check.id] ?? ''} onChange={(e) => {
            const scopeReview = { ...custom?.scopeReview };
            if (e.target.value) scopeReview[check.id] = e.target.value as NonNullable<BoqCustom['scopeReview']>[string]; else delete scopeReview[check.id];
            onChange({ scopeReview });
          }}><option value="">{tr('Not reviewed')}</option><option value="included">{tr('Included — takeoff checked')}</option><option value="by-others">{tr('By others')}</option><option value="not-applicable">{tr('Not applicable')}</option></select>
        </td></tr>)}</tbody>
      </table>
      <label className="row" style={{ marginTop: 8 }}>{tr('Scope notes / exclusions')}</label>
      <textarea className="bi-text" aria-label={tr('Scope notes / exclusions')} style={{ width: '100%' }} rows={3} value={custom?.scopeNotes ?? ''} onChange={(e) => onChange({ scopeNotes: e.target.value || undefined })} placeholder={tr('Drawing revision, site survey, client-supplied equipment, excluded packages…')} />
    </section>
    <section className="card">
      <h3>{tr('Checks before tender')}</h3>
      {review.length ? <>
        <div className="bom-bar">
          <label>{tr('Show ')}<select className="chip" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }}>
            <option value="all">{tr`All checks (${review.length})`}</option>
            <option value="scope">{tr`Scope (${review.filter((issue) => groupOf(issue.id) === 'scope').length})`}</option>
            <option value="quantities">{tr`Quantities / evidence (${review.filter((issue) => groupOf(issue.id) === 'quantities').length})`}</option>
            <option value="rates">{tr`Rates (${review.filter((issue) => groupOf(issue.id) === 'rates').length})`}</option>
            <option value="packages">{tr`Packages (${review.filter((issue) => groupOf(issue.id) === 'packages').length})`}</option>
          </select></label>
          <span className="sp" />
          <button className="chip" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>{tr('Previous')}</button>
          <span className="m">{issues.length ? tr`${currentPage * 15 + 1}–${Math.min((currentPage + 1) * 15, issues.length)} of ${issues.length}` : tr('No checks in this category')}</span>
          <button className="chip" disabled={currentPage >= lastPage} onClick={() => setPage(currentPage + 1)}>{tr('Next')}</button>
        </div>
        <table className="bom-table"><thead><tr><th>{tr('Check')}</th><th>{tr('Action')}</th></tr></thead><tbody>
          {issues.slice(currentPage * 15, (currentPage + 1) * 15).map((issue) => {
            const item = items.find((it) => issue.id.endsWith(`:${it.key}`));
            return <tr key={issue.id}><td className="warn">{issue.message}</td><td>{item && <button className="chip" onClick={() => onEdit(item)}>{tr('Edit item')}</button>}</td></tr>;
          })}
        </tbody></table>
      </> : <p className="ok">{tr('No outstanding automated checks. Confirm the measured scope and supplier quotations before tender.')}</p>}
      <p className="m">{tr('Quantities from the design can be adjusted with the pencil button in Bill of quantities. Keep the source reference on each measured item. Link separately listed components to a quoted package when their cost is already included.')}</p>
    </section>
  </>;
}

function ScopeFields({ value, onChange, currentKey, packages }: { value: BoqLineScope; onChange: (scope: BoqLineScope) => void; currentKey: string; packages: PricedItem[] }) {
  const parents = packages.filter((it) => it.key !== currentKey && (it.section === 'A' || it.manualId));
  return <>
    <h4>{tr('Work and responsibilities')}</h4>
    <div className="form-kv">
      <label>{tr('Work action ')}<select value={value.action ?? 'new'} onChange={(e) => onChange({ ...value, action: e.target.value as BoqLineScope['action'] })}>
        <option value="new">{tr('New')}</option><option value="retain">{tr('Retain existing')}</option><option value="relocate">{tr('Relocate existing')}</option><option value="remove">{tr('Remove existing')}</option><option value="replace">{tr('Replace existing')}</option>
      </select></label>
      <label>{tr('Supply by ')}<select value={value.supplyBy ?? 'contractor'} onChange={(e) => onChange({ ...value, supplyBy: e.target.value as BoqLineScope['supplyBy'] })}>
        <option value="contractor">{tr('Contractor')}</option><option value="client">{tr('Client')}</option><option value="others">{tr('Others')}</option>
      </select></label>
      <label>{tr('Installation by ')}<select value={value.installBy ?? 'contractor'} onChange={(e) => onChange({ ...value, installBy: e.target.value as BoqLineScope['installBy'] })}>
        <option value="contractor">{tr('Contractor')}</option><option value="client">{tr('Client')}</option><option value="others">{tr('Others')}</option>
      </select></label>
      <label>{tr('Cost included in ')}<select value={value.includedIn ?? ''} onChange={(e) => onChange({ ...value, includedIn: e.target.value || undefined })}>
        <option value="">{tr('Separate item')}</option>
        {value.includedIn && !parents.some((it) => it.key === value.includedIn) && <option value={value.includedIn}>{tr('Missing package — review')}</option>}
        {parents.map((it) => <option key={it.key} value={it.key}>{it.description}</option>)}
      </select></label>
      <label>{tr('Quantity / scope reference ')}<input value={value.evidence ?? ''} onChange={(e) => onChange({ ...value, evidence: e.target.value || undefined })} placeholder={tr('Drawing ref., survey, supplier quote…')} /></label>
    </div>
    <p className="m">{tr('Retained items carry no cost. Relocation and removal use installation rates. For client-supplied equipment, the contractor installation remains priced. A package link covers this entire BOQ line, including all its locations. Use a separate manual line for partial package scope.')}</p>
  </>;
}

/** A line's own approved makes ("A / B / C") and specification reference; empty uses its category's. */
function MakesFields({ value, onChange, fallback }: { value: LineMakesOverride; onChange: (v: LineMakesOverride) => void; fallback?: { makes?: string; specRef?: string } }) {
  const [text, setText] = useState((value.makes ?? []).join(' / '));
  return <div className="form-kv">
    <label>{tr('Approved makes ')}<input value={text} placeholder={fallback?.makes ?? tr('Make A / Make B / Make C')} onChange={(e) => { setText(e.target.value); onChange({ ...value, makes: e.target.value.split('/') }); }} /></label>
    <label>{tr('Spec ref. ')}<input value={value.specRef ?? ''} placeholder={fallback?.specRef ?? tr('e.g. 26 28 16 cl. 2.2')} onChange={(e) => onChange({ ...value, specRef: e.target.value })} /></label>
  </div>;
}
const cleanOwn = (v: LineMakesOverride): LineMakesOverride => {
  const makes = cleanMakes(v.makes);
  return { makes: makes.length ? makes : undefined, specRef: v.specRef?.trim() || undefined };
};

function Actions({ onClose, onSave, ok = true, extra }: { onClose: () => void; onSave: () => void; ok?: boolean; extra?: React.ReactNode }) {
  return <div className="modal-actions">{extra}<span className="sp" /><button className="chip" onClick={onClose}>{tr('Cancel')}</button><button className="chip primary" disabled={!ok} onClick={onSave}>{tr('Save')}</button></div>;
}

function ItemForm({ item, isNew, titles, packages, onSave, onDelete, onClose }: { item: ManualItem; isNew: boolean; titles: Record<string, string>; packages: PricedItem[]; onSave: (m: ManualItem) => void; onDelete: () => void; onClose: () => void }) {
  const [m, setM] = useState(item);
  const [qty, setQty] = useState(String(item.qty));
  const [rate, setRate] = useState(item.rate === undefined ? '' : String(item.rate));
  const [labour, setLabour] = useState(item.labour === undefined ? '' : String(item.labour));
  const q = numOr(qty), r = numOr(rate), l = numOr(labour);
  const ok = !!m.description.trim() && q !== undefined && q >= 0 && !Number.isNaN(q) && !Number.isNaN(r) && !Number.isNaN(l) && (r === undefined || r >= 0) && (l === undefined || l >= 0);
  const sections = { ...EXTRA_SECTIONS, ...titles, ...(m.section in titles ? {} : { [m.section]: EXTRA_SECTIONS[m.section] ?? tr`Section ${m.section}` }) };
  return (
    <>
      <h3>{isNew ? tr('Add a BOQ item') : tr('Edit item')}</h3>
      <div className="form-kv">
        <label>{tr('Section')}
          <select value={m.section} onChange={(e) => setM({ ...m, section: e.target.value })}>
            {Object.entries(sections).map(([id, t]) => <option key={id} value={id}>{id} — {t}</option>)}
          </select>
        </label>
        <label style={{ gridColumn: '1 / -1' }}>{tr('Description ')}<textarea autoFocus rows={2} value={m.description} onChange={(e) => setM({ ...m, description: e.target.value })} placeholder={tr('e.g. Supply and install LED downlight 12 W, IP44')} /></label>
        <label>{tr('Unit ')}<select value={m.unit} onChange={(e) => setM({ ...m, unit: e.target.value })}>{UNITS.map((u) => <option key={u}>{u}</option>)}</select></label>
        <label>{tr('Quantity ')}<input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        <label>{tr('Supply rate ')}<input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="—" /></label>
        <label>{tr('Install rate ')}<input inputMode="decimal" value={labour} onChange={(e) => setLabour(e.target.value)} placeholder="—" /></label>
        <label style={{ gridColumn: '1 / -1' }}>{tr('Note ')}<input value={m.note ?? ''} onChange={(e) => setM({ ...m, note: e.target.value || undefined })} placeholder={tr('e.g. as per spec clause 16.4')} /></label>
      </div>
      <ScopeFields value={m} onChange={(scope) => setM({ ...m, ...scope })} currentKey={`manual:${m.id}`} packages={packages} />
      <MakesFields value={m} onChange={(own) => setM({ ...m, ...own })} />
      {q === 0 && <p className="warn">{tr('Enter a measured quantity before tender. Zero keeps this line as an unmeasured scope item.')}</p>}
      <Actions onClose={onClose} ok={ok} onSave={() => onSave({ ...m, ...cleanOwn(m), description: m.description.trim(), qty: q!, rate: r, labour: l })}
        extra={!isNew && <button className="chip bad" onClick={onDelete}>{tr('Delete item')}</button>} />
    </>
  );
}

function DesignForm({ it, design, o, raw, packages, onSave, onClose }: { it: PricedItem; design: number; o?: BoqOverride; raw: string; packages: PricedItem[]; onSave: (o: BoqOverride | undefined) => void; onClose: () => void }) {
  const [qty, setQty] = useState(o?.qty === undefined ? '' : String(o.qty));
  const [desc, setDesc] = useState(o?.description ?? '');
  const [excluded, setExcluded] = useState(!!o?.excluded);
  const [scope, setScope] = useState<BoqLineScope>({ action: it.action, supplyBy: it.supplyBy, installBy: it.installBy, evidence: o?.evidence, includedIn: o?.includedIn });
  const [own, setOwn] = useState<LineMakesOverride>({ makes: o?.makes, specRef: o?.specRef });
  const n = numOr(qty);
  return (
    <>
      <h3>{tr`${it.section} — design item`}</h3>
      <p className="m">{raw}<br />{tr('Design quantity: ')}<b>{fmtUpTo(design, 2)} {it.unit}</b>{it.where.length ? ` · ${it.where.join(', ')}` : ''}</p>
      {it.quantitySource && <p className="m">{tr`Quantity basis: ${it.quantitySource}`}</p>}
      {o?.designQty !== undefined && o.designQty !== design && <p className="warn">{tr`⚠ The design quantity was ${fmtUpTo(o.designQty, 2)} when you adjusted it; now ${fmtUpTo(design, 2)}. Saving marks it checked.`}</p>}
      <div className="form-kv">
        <label>{tr('Your quantity ')}<input autoFocus inputMode="decimal" value={qty} placeholder={tr`${qtyText(design)} (design)`} onChange={(e) => setQty(e.target.value)} /></label>
        <label style={{ gridColumn: '1 / -1' }}>{tr('Your description ')}<textarea rows={2} value={desc} placeholder={raw} onChange={(e) => setDesc(e.target.value)} /></label>
        <label className="row" style={{ gridColumn: '1 / -1' }}><input type="checkbox" checked={excluded} onChange={(e) => setExcluded(e.target.checked)} style={{ width: 'auto' }} />{tr(' Entire item by others — exclude supply and installation')}</label>
      </div>
      <ScopeFields value={scope} onChange={setScope} currentKey={it.key} packages={packages} />
      <MakesFields value={own} onChange={setOwn} fallback={it} />
      <Actions onClose={onClose} ok={!Number.isNaN(n) && (n === undefined || n >= 0)}
        onSave={() => onSave({ ...scope, ...cleanOwn(own), qty: n, description: desc.trim() || undefined, excluded: excluded || undefined, designQty: design })}
        extra={o && <button className="chip" onClick={() => onSave(undefined)}>{tr('Back to the design')}</button>} />
    </>
  );
}

function SectionForm({ id: id0, title: title0, onSave, onClose }: { id: string; title?: string; onSave: (id: string, title: string) => void; onClose: () => void }) {
  const [id, setId] = useState(id0);
  const [title, setTitle] = useState(title0 ?? '');
  return (
    <>
      <h3>{title0 ? tr('Rename section') : tr('Add a section')}</h3>
      <div className="form-kv">
        <label>{tr('Letter ')}<input value={id} disabled={!!title0} onChange={(e) => setId(e.target.value.toUpperCase().slice(0, 3))} /></label>
        <label style={{ gridColumn: '1 / -1' }}>{tr('Title ')}<input autoFocus value={title} placeholder={tr('e.g. Lighting fixtures')} onChange={(e) => setTitle(e.target.value)} /></label>
      </div>
      <p className="m">{tr('Suggestions: Lighting fixtures · Wiring devices · Fire alarm · ELV / data · Civil works · Testing and commissioning · Provisional sums')}</p>
      <Actions onClose={onClose} ok={!!id.trim() && !!title.trim() && (!!title0 || !(id in BOM_SECTIONS))} onSave={() => onSave(id.trim(), title.trim())} />
    </>
  );
}

function ExtrasForm({ have, onSave, onClose }: { have: Set<string>; onSave: (x: typeof EXTRAS) => void; onClose: () => void }) {
  const [on, setOn] = useState<Set<number>>(new Set());
  return (
    <>
      <h3>{tr('Add extra scope')}</h3>
      <p className="m">{tr('Select the additional work in your scope. Measured items start at zero; enter quantities, rates and the drawing or survey reference before tender. Check point takeoff and package inclusions to avoid counting the same work twice.')}</p>
      {Object.entries(EXTRA_SECTIONS).map(([sec, title]) => (
        <div key={sec} className="bom-extras">
          <b>{sec} — {title}</b>
          {EXTRAS.map((x, i) => x.section === sec && (
            <label key={i} className="row">
              <input type="checkbox" disabled={have.has(x.description)} checked={on.has(i) || have.has(x.description)} onChange={() => setOn((s) => toggleIn(s, i))} />
              {x.description} <span className="m">({x.unit})</span>{have.has(x.description) && <span className="m">{tr(' — added')}</span>}
            </label>
          ))}
        </div>
      ))}
      <Actions onClose={onClose} ok={on.size > 0} onSave={() => onSave([...on].map((i) => EXTRAS[i]))} />
    </>
  );
}

function WastageForm({ titles, value, onSave, onClose }: { titles: Record<string, string>; value: Record<string, number>; onSave: (w: Record<string, number>) => void; onClose: () => void }) {
  const [w, setW] = useState<Record<string, string>>(Object.fromEntries(Object.entries(value).map(([k, v]) => [k, String(v)])));
  return (
    <>
      <h3>{tr('Wastage allowance')}</h3>
      <p className="m">{tr('Added to the design quantities of each section and rounded up (e.g. cables 5 %, trays 10 %). Your own quantities are not changed.')}</p>
      <div className="form-kv">
        {Object.entries(titles).map(([id, t]) => (
          <label key={id}>{id} — {t} <input inputMode="decimal" value={w[id] ?? ''} placeholder="0 %" onChange={(e) => setW({ ...w, [id]: e.target.value })} /></label>
        ))}
      </div>
      <Actions onClose={onClose} onSave={() => onSave(Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Number(v)]).filter(([, v]) => Number.isFinite(v as number) && (v as number) > 0)))} />
    </>
  );
}

function MarkupForm({ markup, discount, vat, onSave, onClose }: { markup: number; discount: number; vat?: number; onSave: (m: number, d: number, v: number | undefined) => void; onClose: () => void }) {
  const [m, setM] = useState(String(markup));
  const [d, setD] = useState(String(discount));
  const [v, setV] = useState(vat === undefined ? '' : String(vat));
  const mn = numOr(m) ?? 0, dn = numOr(d) ?? 0, vn = numOr(v);
  const vatOk = vn === undefined || (!Number.isNaN(vn) && vn >= 0 && vn <= 100);
  return (
    <>
      <h3>{tr('Markup, discount and VAT')}</h3>
      <div className="form-kv">
        <label>{tr('Overheads and profit (%) ')}<input autoFocus inputMode="decimal" value={m} onChange={(e) => setM(e.target.value)} /></label>
        <label>{tr('Discount (%) ')}<input inputMode="decimal" value={d} onChange={(e) => setD(e.target.value)} /></label>
        <label>{tr('VAT (%) ')}<input inputMode="decimal" value={v} placeholder={tr('none (e.g. 5)')} onChange={(e) => setV(e.target.value)} /></label>
      </div>
      <p className="m">{tr('Total = subtotal + overheads and profit − discount (on the total with markup). VAT is added on that total; leave it empty for a BOQ excluding VAT.')}</p>
      <Actions onClose={onClose} ok={!Number.isNaN(mn) && !Number.isNaN(dn) && mn >= 0 && dn >= 0 && dn <= 100 && vatOk} onSave={() => onSave(mn, dn, vn || undefined)} />
    </>
  );
}

const BOQ_STATUSES = [tr('Issued for tender'), tr('For review'), tr('For approval'), tr('For construction'), tr('Priced BOQ'), tr('Cost estimate')];

function DocumentForm({ value, fallback, onSave, onClose }: { value: BoqDocument; fallback: BoqDocument; onSave: (d: BoqDocument | undefined) => void; onClose: () => void }) {
  const [d, setD] = useState<BoqDocument>(value);
  const field = (k: keyof BoqDocument, label: string, placeholder?: string, list?: string) => (
    <label>{label} <input className="bi-text" list={list} value={d[k] ?? ''} placeholder={placeholder} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>
  );
  const save = () => {
    const out = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v?.trim()]).filter(([, v]) => v)) as BoqDocument;
    onSave(Object.keys(out).length ? out : undefined);
  };
  return (
    <>
      <h3>{tr('BOQ document')}</h3>
      <p className="m">{tr('Cover page and page footer of the PDF BOQ. Names left empty use the project parameters and the drawing title block; the revision comes from the project’s issued revisions.')}</p>
      <div className="form-kv">
        {field('docNo', tr('Document no.'), tr('e.g. VC-ELE-BOQ-001'))}
        {field('status', tr('Status'), tr('e.g. Issued for tender'), 'boq-statuses')}
        {field('preparedBy', tr('Prepared by'), fallback.preparedBy)}
        {field('checkedBy', tr('Checked by'), fallback.checkedBy)}
        {field('approvedBy', tr('Approved by'), fallback.approvedBy)}
      </div>
      <datalist id="boq-statuses">{BOQ_STATUSES.map((s) => <option key={s} value={s} />)}</datalist>
      <p className="m">{tr('A status with “tender” adds the tenderer’s signature block to the grand summary.')}</p>
      <Actions onClose={onClose} onSave={save} />
    </>
  );
}

function IssueForm({ next, latest, changes, netChange, total, cur, unchanged, me, onSave, onClose }: { next: string; latest?: string; changes: number; netChange?: number; total: number; cur: string; unchanged: boolean; me: string; onSave: (r: { description: string; by?: string; date: string }) => void; onClose: () => void }) {
  const [description, setDescription] = useState(latest === undefined ? tr('Issued for tender') : '');
  const [by, setBy] = useState(me);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  return (
    <>
      <h3>{tr`Issue BOQ Rev ${next}`}</h3>
      <p className="m">{tr`Records the bill as it is now — every line, rate and total — as BOQ Rev ${next}. BOQ revisions are numbered separately from the design revisions. Issued item numbers stay fixed; lines changed afterwards are shaded and marked △ in the next revision, and deleted lines are listed as omitted.`}</p>
      {latest === undefined ? <p>{tr`First issue · total excluding VAT ${cur} ${money(total)}`}</p>
        : unchanged ? <p className="warn">{tr`Nothing changed since BOQ Rev ${latest}.`}</p>
        : <p>{tr`${changes} line(s) changed since Rev ${latest} · net change ${netChange! >= 0 ? '+' : '−'}${cur} ${money(Math.abs(netChange!))} (excluding VAT)`}</p>}
      <div className="form-kv">
        <label>{tr('Description ')}<input className="bi-text" autoFocus value={description} placeholder={tr('e.g. Addendum 1: cable quantities revised')} onChange={(e) => setDescription(e.target.value)} /></label>
        <label>{tr('By ')}<input className="bi-text" value={by} onChange={(e) => setBy(e.target.value)} /></label>
        <label>{tr('Date ')}<input className="bi-text" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      <Actions onClose={onClose} ok={!!description.trim() && !!date && !unchanged} onSave={() => onSave({ description, by, date })} />
    </>
  );
}

const CURRENT = 'current';
/** BOQ revisions: the issued history, and what changed between any two of them (or since the latest issue). */
function RevisionsPage({ revisions, bom, cur, onIssue }: { revisions: BoqRevision[]; bom: PricedBom; cur: string; onIssue: () => void }) {
  const last = revisions[revisions.length - 1];
  const [from, setFrom] = useState(revisions.length > 1 ? revisions[revisions.length - 2].id : last?.id ?? '');
  const [to, setTo] = useState(CURRENT);
  const lines = (id: string): BoqLine[] | undefined => (id === CURRENT ? linesOf(bom) : revisions.find((r) => r.id === id)?.lines);
  const a = lines(from), b = lines(to);
  const rows = a && b ? compareLines(a, b) : [];
  const totalOf = (id: string) => (id === CURRENT ? bom.total : revisions.find((r) => r.id === id)?.total ?? 0);
  const rate = (l?: BoqLine) => (l && (l.rate !== undefined || l.labour !== undefined) ? money((l.rate ?? 0) + (l.labour ?? 0)) : '—');
  if (!last) return (
    <section className="card">
      <p>{tr('No BOQ revision issued yet. Issue Rev 0 when the bill goes out (for tender, review or approval); from then on every change is tracked line by line and marked △ in the next revision.')}</p>
      <button className="chip primary" onClick={onIssue}>{tr('Issue Rev 0…')}</button>
    </section>
  );
  return (
    <section className="card">
      <table className="bom-table">
        <thead><tr><th>{tr('Rev')}</th><th>{tr('Date')}</th><th>{tr('Description')}</th><th>{tr('Design rev')}</th><th>{tr('Total excl. VAT')}</th><th>{tr('Grand total')}</th><th>{tr('By')}</th></tr></thead>
        <tbody>{[...revisions].reverse().map((r) => <tr key={r.id}><td><b>{r.id}</b>{r.contract && <span className="bom-tag">{tr('contract')}</span>}</td><td>{fmtDate(r.date)}</td><td>{r.description}</td><td>{r.designRev ?? '—'}</td><td className="num">{money(r.total)}</td><td className="num">{money(r.grandTotal)}</td><td>{r.by ?? ''}</td></tr>)}</tbody>
      </table>
      <div className="row" style={{ gap: 8, margin: '10px 0' }}>
        <label className="row" style={{ gap: 6 }}>{tr('Compare Rev')}
          <select className="chip" value={from} onChange={(e) => setFrom(e.target.value)}>{revisions.map((r) => <option key={r.id} value={r.id}>{r.id}</option>)}</select>
        </label>
        <label className="row" style={{ gap: 6 }}>{tr('with')}
          <select className="chip" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value={CURRENT}>{tr('Current (not issued)')}</option>
            {revisions.map((r) => <option key={r.id} value={r.id}>{tr`Rev ${r.id}`}</option>)}
          </select>
        </label>
        <b>{tr`Net change: ${totalOf(to) - totalOf(from) >= 0 ? '+' : '−'}${cur} ${money(Math.abs(totalOf(to) - totalOf(from)))}`}</b>
        <span className="sp" />
        <button className="chip" onClick={onIssue}>{tr`Issue Rev ${revisions.length}…`}</button>
      </div>
      {!rows.length ? <p className="ok">{tr`✓ No line changed${to === CURRENT ? tr` since Rev ${from}` : ''}.`}</p> : (
        <table className="bom-table">
          <thead><tr><th>{tr('Item')}</th><th>{tr('Description')}</th><th>{tr('Change')}</th><th>{tr('Qty')}</th><th>{tr('Rate')}</th><th>{tr('Amount change')}</th></tr></thead>
          <tbody>{rows.map((c) => (
            <tr key={c.key}>
              <td>{c.no}</td>
              <td>{c.kinds.includes('omitted') ? <s>{c.description}</s> : c.description}</td>
              <td>{c.kinds.map((k) => CHANGE_LABEL[k]).join(', ')}</td>
              <td className="num">{c.before ? fmtUpTo(c.before.qty, 2) : '—'} → {c.after ? fmtUpTo(c.after.qty, 2) : '—'}</td>
              <td className="num">{rate(c.before)} → {rate(c.after)}</td>
              <td className="num">{c.delta ? `${c.delta > 0 ? '+' : '−'}${money(Math.abs(c.delta))}` : '—'}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <p className="m">{tr('Lines are matched by their item; quantity, rate (supply + installation), description and scope (responsibility, action, by others) changes are listed. Markup, discount and VAT show in the totals.')}</p>
    </section>
  );
}
