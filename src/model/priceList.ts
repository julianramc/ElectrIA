import { tr } from '../idioma';
import { pushLibrary } from '../database/librarySync';
import type { BomItem, BomSection } from '../calc/bom';
import { BOM_SECTIONS } from '../calc/bom';
import { precioReferencia, type PrecioReferencia } from '../calc/co/preciosReferencia';
import { totalPresupuesto, type Aiu } from '../calc/co/presupuesto';
import { enColombia } from '../calc/perfilActivo';
import { breakerRateAed, cableRatePerM, monedaBase } from '../data/rates';
import { catalog, catalogRate } from '../database/catalog';
import { packageTarget, type BoqAction, type BoqLineScope, type BoqResponsibility } from './boqScope';
import { fmtDate } from '../util/format';
import { lineMakes, type BoqMakeList } from './boqMakes';

/** Your supplier rates, by BOM item key. Several catalogues can be kept
 * (e.g. Schneider, ABB, local panel builder); a project uses one and keeps a
 * copy of it, so the estimate travels with the file. */
export interface PriceEntry { rate?: number; labour?: number; description?: string }
export interface PriceList {
  id: string;
  name: string;
  date: string; // rates valid on
  currency: string;
  markupPct: number; // overheads and profit on supply + install
  rates: Record<string, PriceEntry>;
}

export const newPriceList = (name = tr('My rates')): PriceList => ({
  id: `pl-${Date.now().toString(36)}`, name, date: new Date().toISOString().slice(0, 10), currency: monedaBase(), markupPct: 0, rates: {}
});

const KEY = 'lvds.priceLists';
/** Price lists: those in Prices.xlsx, then the ones saved on this computer. */
export function loadPriceLists(): PriceList[] {
  let mine: PriceList[] = [];
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); mine = Array.isArray(v) ? v : []; } catch { /* none */ }
  return [...catalog().priceLists, ...mine.filter((l) => !l.id.startsWith('xl-'))];
}
export function savePriceLists(lists: PriceList[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(lists)); void pushLibrary(); } catch { /* storage full or blocked */ }
}

/** Built-in illustrative rates (cables and breakers only) when the list has none. */
export function fallbackRate(key: string): number | undefined {
  const entry = fallbackPriceEntry(key);
  return entry ? (entry.rate ?? 0) + (entry.labour ?? 0) : undefined;
}

/** Preserve supply and installation legs so client-supplied items retain labour only. */
export function fallbackPriceEntry(key0: string): PriceEntry | undefined {
  const key = key0.replace(/:emg$/, ''); // emergency-system lines price like the normal ones
  const c = catalogRate(key);
  if (c) return { rate: c.rate, labour: c.install };
  const [kind, ...rest] = key.split(':');
  if (enColombia()) { // solo precios propios (Cables.xlsx, Breakers.xlsx): los de muestra son dírhams
    const rate = kind === 'cable' ? cableRatePerM(Number(rest[2])) : kind === 'mccb' || kind === 'acb' ? breakerRateAed(Number(rest[0])) : kind === 'mcb' ? breakerRateAed(Number(rest[1])) : 0;
    return rate > 0 ? { rate } : undefined;
  }
  if (kind === 'cable') return { rate: cableRatePerM(Number(rest[2])) };
  if (kind === 'mccb' || kind === 'acb') return { rate: breakerRateAed(Number(rest[0])) };
  if (kind === 'mcb') return { rate: breakerRateAed(Number(rest[1])) };
  const t = typicalRate(kind, rest);
  return t === undefined ? undefined : { rate: Math.round(t) };
}

/** Starting rates (AED, supply) for the remaining design lines — illustrative
 * figures to replace with your own price list; counted as "typical" in the
 * pricing basis. Panels and conductor-metre wiring are left for a real quote. */
const GLAND_AED: Record<string, number> = { '20S': 15, '20': 18, '25': 25, '32': 35, '40': 55, '50S': 75, '50': 90, '63': 130, '75': 180 };
function typicalRate(kind: string, a: string[]): number | undefined {
  const n = (i: number) => Number(a[i]);
  const perM = (mm2: number) => (Number.isFinite(mm2) ? 1 + 0.7 * mm2 : undefined); // single-core Cu/PVC per metre
  switch (kind) {
    case 'incomer': case 'tie': return breakerRateAed(n(1));
    case 'rccb': case 'rcd': return (a[1] === 'TP+N' ? 320 : 180) + (n(2) || 0);
    case 'spd': return a[0] === 'T1+2' ? 3500 : 1500;
    case 'ct': return 450;
    case 'relay': return 900;
    case 'pfr': return 1500;
    case 'ammeter-ss': return 350;
    case 'voltmeter-ss': return 300;
    case 'lamps-ryb': return 120;
    case 'kwh': return a[0] === 'CT' ? 1200 : a[0] === '3-PH' ? 650 : 250;
    case 'iso': return 150 + 2 * (n(0) || 0);
    case 'ats': return 2500 + 15 * (n(0) || 0);
    case 'acb-il': return breakerRateAed(n(0) || 1600) + breakerRateAed(n(1) || n(0) || 1600) + 3000;
    case 'pmu': return 1400;
    case 'gen': return 400 * (n(0) || 0);
    case 'ups': return 1200 * (n(0) || 0);
    case 'cap': return 120 * (n(0) || 0);
    case 'tx': return 30000 + 65 * (n(0) || 0);
    case 'rmu': return 85000;
    case 'earth-pit': return 1800;
    case 'earth-feb': return 450;
    case 'earth-link': return 450;
    case 'earth-riser-cable': return perM(n(0));
    case 'met': return 900;
    case 'luminaire': return 40 + 8 * (n(1) || 0); // by watts
    case 'em': return a[0] === 'fitting' ? 180 : 250;
    case 'ev-charger': return 1500 + 140 * (n(0) || 0);
    case 'pv-module': return 0.9 * (n(0) || 0); // per Wp
    case 'pv-mount': return 150;
    case 'pv-inverter': return 1500 + 350 * (n(0) || 0);
    case 'pv-dc-cable': return 250; // a string's positive and negative run
    case 'pv-connector': return 15;
    case 'pv-dc-isol': return 400;
    case 'pv-dc-spd': return 600;
    case 'pv-ac-isol': return 150 + 2 * (n(0) || 0);
    // Panels and conductor-metre wiring always need a real quote (no starting rate).
    case 'cpc': case 'ecc': return perM(n(0));
    case 'gland': return GLAND_AED[a[0]];
    case 'lug': return Number.isFinite(n(0)) ? 1.5 + 0.1 * n(0) : undefined;
    default: return undefined;
  }
}

/** Your own BOQ lines and adjustments, kept with the project. */
/** A line's own approved makes and specification reference, in place of its category's. */
export interface LineMakesOverride { makes?: string[]; specRef?: string }
export interface ManualItem extends BoqLineScope, LineMakesOverride { id: string; section: string; description: string; unit: string; qty: number; rate?: number; labour?: number; note?: string }
export interface BoqOverride extends BoqLineScope, LineMakesOverride { qty?: number; description?: string; excluded?: boolean; designQty?: number /* design qty when you set it */ }
export interface BoqCustom {
  projectType?: 'fit-out' | 'new-installation';
  includeSchedulePoints?: boolean;
  scopeReview?: Record<string, 'included' | 'by-others' | 'not-applicable'>;
  scopeNotes?: string;
  sections?: { id: string; title: string }[]; // your sections, J, K…
  manual?: ManualItem[];
  overrides?: Record<string, BoqOverride>;
  wastage?: Record<string, number>; // % per section, on design quantities
  discountPct?: number;
  vatPct?: number; // VAT on the total after markup and discount, e.g. 5 (UAE)
  aiu?: Aiu; // perfil Colombia: administración, imprevistos, utilidad e IVA, en lugar de margen, descuento e IVA sobre todo
  referencia?: boolean; // perfil Colombia: donde la persona no puso precio, usa el de referencia
  document?: BoqDocument; // cover page and footer of the PDF BOQ
  makes?: BoqMakeList; // approved makes, specification references and preambles (copy of an office list)
}

/** Document control of the PDF BOQ: number, status and sign-off names. */
export interface BoqDocument {
  docNo?: string;
  status?: string; // e.g. "Issued for tender"
  preparedBy?: string;
  checkedBy?: string;
  approvedBy?: string;
}

export interface PricedItem extends BomItem {
  no?: string; // item number in the bill (fixed once issued, see numberBom)
  rate?: number;
  labour: number;
  amount: number; // qty × (rate + labour)
  source: 'list' | 'typical' | 'missing' | 'manual' | 'excluded';
  designQty?: number; // quantity from the design, when yours differs
  changed?: boolean; // the design quantity moved since you adjusted it
  note?: string;
  manualId?: string;
  action: BoqAction;
  supplyBy: BoqResponsibility;
  installBy: BoqResponsibility;
  supplyCharge: boolean;
  installCharge: boolean;
  supplyRateMissing: boolean;
  installRateMissing: boolean;
  missingRate: boolean;
  includedIn?: string;
  evidence?: string;
  makes?: string; // "A / B / C or approved equal"
  specRef?: string; // specification clause
  referencia?: PrecioReferencia; // las partes que van con precio de referencia, con su origen
}
export interface PricedBom {
  items: PricedItem[];
  sections: { section: BomSection; title: string; amount: number; items: PricedItem[] }[];
  subtotal: number;
  markup: number;
  discount: number;
  total: number; // excluding VAT
  vat: number;
  grandTotal: number; // total + VAT
  missing: number;
  changed: number;
  projectType?: BoqCustom['projectType'];
}

export const sectionTitles = (custom?: BoqCustom): Record<string, string> => ({
  ...BOM_SECTIONS, ...(enColombia() ? { J: 'Salidas' } : {}), ...Object.fromEntries((custom?.sections ?? []).map((s) => [s.id, s.title]))
});
/** Next free section letter after the design ones. */
export function nextSectionId(custom?: BoqCustom): string {
  const used = new Set(Object.keys(sectionTitles(custom)));
  for (let i = 9; i < 26; i++) { const id = String.fromCharCode(65 + i); if (!used.has(id)) return id; }
  return `S${used.size + 1}`;
}

/** Design quantity with the section's wastage allowance (rounded up). */
export function designQty(raw: BomItem, custom?: BoqCustom): number {
  const w = custom?.wastage?.[raw.section] ?? 0;
  // An invalid allowance is reported by boqReview; never turn it into a credit.
  return Number.isFinite(w) && w > 0 ? Math.ceil(raw.qty * (1 + w / 100)) : raw.qty;
}

const validRate = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value >= 0;

function applyScope(raw: BomItem, scope: BoqLineScope, quote: PriceEntry | undefined, source: PricedItem['source'], excluded = false): PricedItem {
  const action = scope.action ?? 'new';
  const supplyBy = excluded ? 'others' : scope.supplyBy ?? raw.supplyBy ?? 'contractor';
  const installBy = excluded ? 'others' : scope.installBy ?? raw.installBy ?? 'contractor';
  const supplyCharge = !excluded && (action === 'new' || action === 'replace') && supplyBy === 'contractor';
  const installCharge = !excluded && action !== 'retain' && installBy === 'contractor';
  const rate = quote?.rate;
  const labour = quote?.labour ?? 0;
  // Old rate-only quotes remain usable for a complete new/replacement line.
  // Installation-only work requires a distinct labour quote, including quoted zero.
  const bundled = supplyCharge && installCharge && validRate(rate) && quote?.labour === undefined;
  const supplyRateMissing = supplyCharge && !validRate(rate);
  const installRateMissing = installCharge && !validRate(quote?.labour) && !bundled;
  const missingRate = supplyRateMissing || installRateMissing;
  const unitCost = (supplyCharge && validRate(rate) ? rate : 0) + (installCharge && validRate(quote?.labour) ? quote.labour : 0);
  const qtyValid = Number.isFinite(raw.qty) && raw.qty >= 0;
  const omitted = !supplyCharge && !installCharge;
  const note = excluded ? tr('By others') : action === 'retain' ? tr('Existing retained; no new supply or installation charge.') : omitted ? tr('Supply and installation by others.') : undefined;
  return {
    ...raw, action, supplyBy, installBy, supplyCharge, installCharge, rate, labour,
    supplyRateMissing, installRateMissing, missingRate,
    amount: qtyValid ? raw.qty * unitCost : 0,
    source: omitted ? 'excluded' : source === 'manual' ? 'manual' : missingRate ? 'missing' : source,
    includedIn: scope.includedIn?.trim() || undefined, evidence: scope.evidence?.trim() || undefined, note
  };
}

/** El AIU del proyecto. Si trae margen o IVA de antes de tener AIU, se conservan: el margen como administración. */
export const aiuDe = (custom?: BoqCustom, list?: PriceList): Aiu =>
  custom?.aiu ?? { ...(list?.markupPct ? { administracion_pct: list.markupPct } : {}), ...(custom?.vatPct ? { iva: 'total' as const } : {}) };

/** El precio de un ítem: el de la persona y, parte por parte, el de referencia donde falte, si lo pidió en el proyecto. */
export function cotizar(raw: Pick<BomItem, 'key' | 'description' | 'datosPrecio'>, list?: PriceList, custom?: BoqCustom): { quote?: PriceEntry; source: 'list' | 'typical' | 'missing'; referencia?: PrecioReferencia } {
  const e = list?.rates[raw.key], fb = e ? undefined : fallbackPriceEntry(raw.key), propio = e ?? fb, source = e ? 'list' : fb ? 'typical' : 'missing';
  const r = custom?.referencia && enColombia() ? precioReferencia(raw, { sinIva: aiuDe(custom, list).iva === 'total' }).valor : null;
  const suministro = propio?.rate === undefined ? r?.suministro : undefined, instalacion = propio?.labour === undefined ? r?.instalacion : undefined;
  if (!suministro && !instalacion) return { quote: propio, source };
  return {
    quote: { ...propio, rate: propio?.rate ?? suministro?.valor, labour: propio?.labour ?? instalacion?.valor }, source: e ? 'list' : 'typical',
    referencia: { ...(suministro && { suministro }), ...(instalacion && { instalacion }) }
  };
}
/** Solo lo que se cobra: si el suministro lo pone otro, su precio de referencia no cuenta ni se muestra. */
function referenciaCobrada(it: PricedItem, r: PrecioReferencia | undefined): Pick<PricedItem, 'referencia'> {
  const suministro = it.supplyCharge ? r?.suministro : undefined, instalacion = it.installCharge ? r?.instalacion : undefined;
  return suministro || instalacion ? { referencia: { ...(suministro && { suministro }), ...(instalacion && { instalacion }) } } : {};
}

export function priceBom(items: BomItem[], list?: PriceList, custom?: BoqCustom): PricedBom {
  const ov = custom?.overrides ?? {};
  const priced: PricedItem[] = items.map((raw) => {
    const design = designQty(raw, custom);
    const o = ov[raw.key];
    const qty = o?.qty ?? design;
    const it = { ...raw, qty, description: o?.description || raw.description };
    const extra = { designQty: o?.qty !== undefined && o.qty !== design ? design : undefined, changed: o?.designQty !== undefined && o.designQty !== design };
    const { quote, source, referencia } = cotizar(raw, list, custom);
    const cobrado = applyScope({ ...it, quantitySource: o?.qty !== undefined ? tr`${raw.quantitySource ?? tr('Design model')}; BOQ quantity override` : raw.quantitySource }, o ?? {}, quote, source, o?.excluded);
    return { ...cobrado, ...referenciaCobrada(cobrado, referencia), ...extra, ...lineMakes(raw.key, custom?.makes, o) };
  });
  for (const m of custom?.manual ?? []) {
    const scoped = applyScope({ key: `manual:${m.id}`, section: m.section, description: m.description, unit: m.unit, qty: m.qty, where: [], quantitySource: tr('Manual quantity') }, m, { rate: m.rate, labour: m.labour }, 'manual');
    priced.push({ ...scoped, manualId: m.id, note: [m.note, scoped.note].filter(Boolean).join(' · ') || undefined, ...lineMakes(scoped.key, custom?.makes, m) });
  }
  // Evaluate against the unsuppressed snapshot so package chains are order-independent.
  const packageResults = priced.map((it) => packageTarget(it, priced));
  for (let i = 0; i < priced.length; i++) {
    const parent = packageResults[i].parent;
    if (!parent) continue;
    const it = priced[i];
    priced[i] = { ...it, amount: 0, source: 'excluded', missingRate: false, supplyRateMissing: false, installRateMissing: false,
      supplyCharge: false, installCharge: false, referencia: undefined, note: [it.note, tr`Included in package: ${parent.description}`].filter(Boolean).join(' · ') };
  }
  const titles = sectionTitles(custom);
  const order = [...Object.keys(titles), ...new Set(priced.map((x) => x.section).filter((s) => !(s in titles)))];
  const sections = order
    .map((s) => ({ section: s, title: titles[s] ?? s, items: priced.filter((x) => x.section === s) }))
    .filter((s) => s.items.length || (custom?.sections ?? []).some((c) => c.id === s.section))
    .map((s) => ({ ...s, amount: s.items.reduce((a, x) => a + x.amount, 0) }));
  const subtotal = priced.reduce((a, x) => a + x.amount, 0);
  const resumen = { items: priced, sections, subtotal, missing: priced.filter((x) => x.missingRate).length, changed: priced.filter((x) => x.changed).length, projectType: custom?.projectType };
  if (enColombia()) {
    const t = totalPresupuesto(subtotal, aiuDe(custom, list)).valor;
    return { ...resumen, markup: t.antesDeIva - t.directo, discount: 0, total: t.antesDeIva, vat: t.iva, grandTotal: t.total };
  }
  const markupPct = list?.markupPct ?? 0;
  const discountPct = custom?.discountPct ?? 0;
  const markup = subtotal * (Number.isFinite(markupPct) && markupPct >= 0 ? markupPct / 100 : 0);
  const discount = (subtotal + markup) * (Number.isFinite(discountPct) && discountPct >= 0 && discountPct <= 100 ? discountPct / 100 : 0);
  const total = subtotal + markup - discount;
  const vat = total * validVat(custom?.vatPct) / 100;
  return { ...resumen, markup, discount, total, vat, grandTotal: total + vat };
}

/** VAT % in use: 0 when unset or invalid (below 0 or above 100). */
export function validVat(pct: number | undefined): number { return pct !== undefined && Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : 0; }

/** Ready-made extra scope lines (one click to add). */
export const EXTRAS: ({ section: string; description: string; unit: string; qty: number } & BoqLineScope)[] = [
  { section: 'J', description: tr('Luminaire: type and product to schedule'), unit: 'no', qty: 0 },
  { section: 'J', description: tr('Lighting switch / dimmer / occupancy sensor: type to schedule'), unit: 'no', qty: 0 },
  { section: 'J', description: tr('Socket outlet / switched fused connection unit: type to schedule'), unit: 'no', qty: 0 },
  { section: 'J', description: tr('Emergency luminaire: type and autonomy to schedule'), unit: 'no', qty: 0 },
  { section: 'J', description: tr('Exit sign: type and autonomy to schedule'), unit: 'no', qty: 0 },
  { section: 'K', description: tr('Testing and commissioning of the LV installation, with test certificates'), unit: 'LS', qty: 1 },
  { section: 'K', description: tr('Utility inspection, meter application and authority fees'), unit: 'LS', qty: 1 },
  { section: 'K', description: tr('Insulation resistance and earth loop impedance tests of all circuits'), unit: 'LS', qty: 1 },
  { section: 'K', description: tr('As-built drawings (SLD, layouts, schedules), 3 hard copies + soft copy'), unit: 'set', qty: 1 },
  { section: 'K', description: tr('Operation and maintenance manuals'), unit: 'set', qty: 1 },
  { section: 'K', description: tr('Training of the client\'s maintenance staff'), unit: 'LS', qty: 1 },
  { section: 'L', description: tr('Cable pulling labour for main feeders'), unit: 'LS', qty: 1 },
  { section: 'L', description: tr('Scaffolding and access equipment'), unit: 'LS', qty: 1 },
  { section: 'L', description: tr('Core drilling and fire stopping of wall / slab penetrations'), unit: 'no', qty: 0 },
  { section: 'L', description: tr('Excavation, sand bedding, cable tiles and backfill for buried cables'), unit: 'm', qty: 0 },
  { section: 'L', description: tr('Cable trench / duct bank with draw pits'), unit: 'm', qty: 0 },
  { section: 'L', description: tr('Conduit / local trunking: measured route, fittings basis to confirm'), unit: 'm', qty: 0 },
  { section: 'L', description: tr('Back box / junction box: type to schedule'), unit: 'no', qty: 0 },
  { section: 'M', description: tr('Provisional sum for authority requirements'), unit: 'PS', qty: 1 },
  { section: 'M', description: tr('Contingency'), unit: 'LS', qty: 1 },
  { section: 'N', description: tr('Existing installation survey and reusable-asset verification'), unit: 'LS', qty: 1 },
  { section: 'N', description: tr('Controlled shutdown / occupied-site access'), unit: 'no', qty: 0, action: 'relocate' },
  { section: 'N', description: tr('Temporary electrical supply and protection'), unit: 'LS', qty: 1 },
  { section: 'N', description: tr('Disconnect and remove existing electrical point / equipment'), unit: 'no', qty: 0, action: 'remove' },
  { section: 'N', description: tr('Relocate existing electrical point / equipment'), unit: 'no', qty: 0, action: 'relocate' },
  { section: 'N', description: tr('Make good after removal / relocation: area and finish to confirm'), unit: 'm²', qty: 0, action: 'relocate' },
  { section: 'O', description: tr('Mechanical equipment local isolator / final connection: type to schedule'), unit: 'no', qty: 0 },
  { section: 'O', description: tr('Mechanical equipment controls / BMS interface: scope to confirm'), unit: 'no', qty: 0 },
  { section: 'O', description: tr('Client-supplied plant installation / electrical interface'), unit: 'no', qty: 0, supplyBy: 'client' },
  { section: 'P', description: tr('Data / structured cabling point: specification to schedule'), unit: 'no', qty: 0 },
  { section: 'P', description: tr('Fire alarm device / interface: specification to schedule'), unit: 'no', qty: 0 },
  { section: 'P', description: tr('CCTV / access control point: specification to schedule'), unit: 'no', qty: 0 }
];
export const EXTRA_SECTIONS: Record<string, string> = { J: tr('Lighting, emergency lighting and wiring devices'), K: tr('Testing, commissioning and documentation'), L: tr('Installation works'), M: tr('Provisional sums'), N: tr('Existing installation and fit-out works'), O: tr('Plant and mechanical interfaces'), P: tr('Optional ELV systems') };

/** Change between two BOMs (e.g. revision A and now), priced with the same list. */
export interface BomChange { key: string; section: BomSection; description: string; unit: string; before: number; after: number; delta: number; cost: number }
export function compareBom(before: BomItem[], after: BomItem[], list?: PriceList): BomChange[] {
  const a = new Map(before.map((x) => [x.key, x]));
  const b = new Map(after.map((x) => [x.key, x]));
  const rateOf = (k: string) => {
    const quote = list?.rates[k] ?? fallbackPriceEntry(k);
    return (validRate(quote?.rate) ? quote.rate : 0) + (validRate(quote?.labour) ? quote.labour : 0);
  };
  const out: BomChange[] = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const x = b.get(k) ?? a.get(k)!;
    const before = a.get(k)?.qty ?? 0, after = b.get(k)?.qty ?? 0;
    if (before === after) continue;
    out.push({ key: k, section: x.section, description: x.description, unit: x.unit, before, after, delta: after - before, cost: (after - before) * rateOf(k) });
  }
  return out.sort((p, q) => p.section.localeCompare(q.section) || Math.abs(q.cost) - Math.abs(p.cost));
}

/** Cuánto del presupuesto va con precios de referencia, y qué parte del costo directo es estimada. */
export function resumenReferencia(bom: PricedBom): { items: number; publicados: number; estimados: number; instalaciones: number; estimado_pct: number } | null {
  const con = bom.items.filter((x) => x.referencia);
  if (!con.length) return null;
  const estimado = con.reduce((s, { qty, referencia: r }) => s + qty * ((r!.suministro?.origen === 'estimado' ? r!.suministro.valor : 0) + (r!.instalacion?.valor ?? 0)), 0);
  const n = (o: 'publicado' | 'estimado') => con.filter((x) => x.referencia!.suministro?.origen === o).length;
  return { items: con.length, publicados: n('publicado'), estimados: n('estimado'), instalaciones: con.filter((x) => x.referencia!.instalacion).length, estimado_pct: bom.subtotal > 0 ? (100 * estimado) / bom.subtotal : 0 };
}
/** Lo mismo en palabras, para la página y para lo que se exporta. */
export function textoReferencia(bom: PricedBom): string | null {
  const r = resumenReferencia(bom);
  if (!r) return null;
  const s = r.publicados + r.estimados, parte = Math.round(r.estimado_pct);
  return [
    `Van con precio de referencia ${r.items} de ${bom.items.length} ítems.`,
    ...(s ? [`Del suministro, ${r.publicados} ${r.publicados === 1 ? 'es publicado' : 'son publicados'} por una tienda y ${r.estimados} ${r.estimados === 1 ? 'es estimado' : 'son estimados'}.`] : []),
    ...(r.instalaciones ? ['La instalación siempre es estimada: horas por el salario mínimo de 2027 con prestaciones.'] : []),
    `En total, el ${parte} % del costo directo es estimado. No reemplaza una cotización.`
  ].join(' ');
}

/** How the BOQ total is made up, for the reader of the PDF / Excel:
 * items priced from the list, at the built-in typical rates, with no rate
 * (left out of the total), by others, and quantities you changed. */
export interface PricingBasis { list: number; typical: number; missing: number; manual: number; excluded: number; qtyChanged: number; designMoved: number; lines: string[] }
export function pricingBasis(bom: PricedBom, list?: PriceList): PricingBasis {
  const n = (f: (x: PricedItem) => boolean) => bom.items.filter(f).length;
  const b = {
    list: n((x) => x.source === 'list'), typical: n((x) => x.source === 'typical' && !x.referencia), missing: bom.missing,
    manual: n((x) => x.source === 'manual' && !x.missingRate), excluded: n((x) => x.source === 'excluded'),
    qtyChanged: n((x) => x.designQty !== undefined), designMoved: bom.changed
  };
  const lines = [
    list ? tr`${b.list} item(s) priced from ${list.name}${list.date ? ` (${fmtDate(list.date)})` : ''}.` : tr('No price list selected.'),
    ...(b.typical ? [tr`${b.typical} item(s) at built-in typical rates — illustrative, replace with quoted rates.`] : []),
    ...(textoReferencia(bom) ? [textoReferencia(bom)!] : []),
    ...(b.manual ? [tr`${b.manual} item(s) with rates entered by hand.`] : []),
    ...(b.missing ? [tr`${b.missing} item(s) have an unquoted supply or installation charge — the total is incomplete; known charges remain included.`] : []),
    ...(b.excluded ? [tr`${b.excluded} item(s) retained, by others or included in priced packages (not separately charged).`] : []),
    ...(b.qtyChanged ? [tr`${b.qtyChanged} quantity(ies) changed from the design${b.designMoved ? tr`; ${b.designMoved} of them where the design has moved since — review` : ''}.`] : [])
  ];
  return { ...b, lines };
}
