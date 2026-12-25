import { sizeText } from './cableTable';
import type { DatosPrecio } from './co/preciosReferencia';
import { cajaMedidor, esCajaMedidor, polosTablero, puestaTierraCantidades, redTablero, salidasTablero, type LineaCantidad } from './co/cantidades';
import { fasesCircuito } from './co/tablero';
import { nombreTamano } from './co/tuberia';
import { circuitosTexto, revisarTuberias } from './co/canalizacionProyecto';
import { grupoDe, tramoPropio_m } from './co/tuberiaCompartida';
import { AISLAMIENTO_BASE, aislamientoDe, nombreAislamiento } from './co/aislamiento';
import { tuberiaCircuito } from './co/tuberiaCircuito';
import { tr } from '../idioma';
import type { Board, Feeder, PointType, Project, Rmu } from '../types';
import { form4SizeText } from './form4';
import { BOARD_KINDS, POINT_TYPES } from '../types';
import { PLAN_SYMBOLS } from '../model/planSymbols';
import { cableTypeOf } from '../model/cableTypes';
import { breakerTypeOf, cpcOf, rcdOf } from './earthing';
import { lightningBoqLines } from './lightningProtection';
import { spareBreaker, spareWaysOf } from '../model/spareWays';
import { runsOf } from './electrical';
import { gridKv, rmuRecord, rmuWays, txKv, txRatio } from './hvSupply';
import { sizeRiser } from './busbar';
import { earthPitsByDefault } from '../diagram/supplyPoint';
import { spareRmus } from '../diagram/mvArrangement';
import { earthingLayout, kindInfo, txUnits } from '../model/earthingPlan';
import { earthRiserLayout, earthRiserQuantities } from '../model/earthRiser';
import { parseEarthCable } from './earthRiserCheck';
import { fmtUpTo } from '../util/format';
import { BRAND_DEVICES } from '../data/brandDevices';
import { matchDevice, type DeviceKind } from '../model/enclosureLibrary';
import { scheduleGroupOf } from '../model/scheduleGroups';
import { mainBoards, txTag } from '../model/transformers';
import { sizeRoute, trayPlanOf, trayQuantities } from './cableTray';
import { elcbGroups, isRcbo, isScheduleCircuit, normalizeLoadItems, pointLabel, rcbosOf, scheduleCircuits } from './loadSchedule';
import { atsOf, changeoverBreakers, incomersOf } from '../model/changeover';
import { luminaireSchedule } from '../model/luminaireSchedule';
import { disenoFv } from './fv/proyecto';
import { esTrifilar } from './sistema';
import type { PvResult } from './solar';
import { loadTypeOf } from './summary';

/** Bill of materials: every item the design already knows about, rolled up
 * into tender BOQ sections. Each item has a stable key, so a price list
 * entered once prices it on every project. */

/** Design sections A–I, optional schedule points J; custom sections follow them. */
export type BomSection = string;
export const BOM_SECTIONS: Record<string, string> = {
  A: tr('Panels and switchboards'),
  B: tr('Switchgear and protection'),
  C: tr('Metering and instruments'),
  D: tr('Power equipment'),
  E: tr('Cables'),
  F: tr('Cable accessories'),
  G: tr('Busbar trunking'),
  H: tr('Cable containment'),
  I: tr('Earthing'),
  J: tr('Schedule points and equipment')
};

export interface BomItem {
  key: string; // stable, e.g. "cable:XLPE/PVC/SWA:4C:95"
  section: BomSection;
  description: string;
  unit: string; // no, m, set, lot, LS
  qty: number;
  where: string[]; // boards / routes / risers it comes from
  quantitySource?: string;
  supplyBy?: 'contractor' | 'client' | 'others';
  /** Who installs it, when the design knows (e.g. DEWA's RMU: others). */
  installBy?: 'contractor' | 'client' | 'others';
  /** Perfil Colombia: polos, fases y corriente, para los precios de referencia. */
  datosPrecio?: DatosPrecio;
}

const kindOf = (b: Board) => b.kind ?? (b.upstreamId ? 'DB' : 'MDB');
const kindLabel = (k: string) => BOARD_KINDS.find((x) => x.value === k)?.label ?? k;
const isFinal = (f: Feeder) => !!f.phase;
/** An RMU's insulation as its BOQ line writes it (none entered: "SF6 / solid insulated"). */
const RMU_INSULATION: Record<NonNullable<Rmu['insulation']>, string> = { SF6: 'SF6 insulated', solid: 'solid insulated', air: 'air insulated', 'eco-gas': 'eco-gas insulated' };

/** Poles of a feeder's devices. */
export function polesOf(f: Feeder, p?: Project): string {
  if (p?.perfil === 'co') return `${Math.max(1, fasesCircuito(p, f).length)}P`; // solo polos que cortan fases
  if (f.phase && f.phase !== 'RYB') return 'SP';
  return f.cores === 2 ? 'SP+N' : f.cores === 3 ? 'TP' : 'TP+N';
}

const POLE_COUNT: Record<string, number> = { SP: 1, 'SP+N': 2, TP: 3, 'TP+N': 4, '1P': 1, '2P': 2, '3P': 3 };
/** Manufacturer reference from the built-in device data, written "ref. … or approved equal" (never part of the key). */
export function brandRef(kind: DeviceKind, poles: string | number, ratingA: number): string {
  const d = matchDevice(BRAND_DEVICES, kind, typeof poles === 'number' ? poles : POLE_COUNT[poles] ?? 0, ratingA);
  return d ? tr` — ref. ${d.manufacturer} ${d.model.replace(/\s+\S+$/, '')} or approved equal` : '';
}

export function breakerItem(f: Feeder, project?: Project): Pick<BomItem, 'key' | 'description'> {
  const t = f.device === 'ACB' || f.device === 'MCCB' ? f.device : breakerTypeOf(f);
  const p = polesOf(f, project);
  if (project?.perfil === 'co' && t !== 'ACB' && f.device !== 'ISOL') {
    // Sin referencia de marca: la biblioteca heredada es de aparatos de riel, no de los enchufables que se usan aquí.
    return t === 'MCCB'
      ? { key: `mccb:${f.breakerRatingA}:${p}:${f.breakerIcuKa}`, description: `Interruptor de caja moldeada ${f.breakerRatingA} A ${p}, ${f.breakerIcuKa} kA` }
      : { key: `mcb:${t}:${f.breakerRatingA}:${p}:${f.breakerIcuKa}`, description: `Interruptor termomagnético ${f.breakerRatingA} A ${p}, ${f.breakerIcuKa} kA${t === 'C' ? '' : `, curva ${t}`}` };
  }
  if (f.device === 'ISOL') return { key: `switch-isol:${f.breakerRatingA}:${p}`, description: tr`Feeder isolator ${f.breakerRatingA} A ${p}` };
  if (t === 'ACB') return { key: `acb:${f.breakerRatingA}:${p}:${f.breakerIcuKa}`, description: tr`ACB ${f.breakerRatingA} A ${p}, ${f.breakerIcuKa} kA, withdrawable, electronic trip unit${brandRef('ACB', p, f.breakerRatingA)}` };
  if (t === 'MCCB') return { key: `mccb:${f.breakerRatingA}:${p}:${f.breakerIcuKa}`, description: tr`MCCB ${f.breakerRatingA} A ${p}, ${f.breakerIcuKa} kA, adjustable thermal-magnetic${brandRef('MCCB', p, f.breakerRatingA)}` };
  return { key: `mcb:${t}:${f.breakerRatingA}:${p}:${f.breakerIcuKa}`, description: tr`MCB ${f.breakerRatingA} A ${p}, type ${t}, ${f.breakerIcuKa} kA${brandRef('MCB', p, f.breakerRatingA)}` };
}

/** Cable gland size by overall cable size (approximate, CW type for SWA). */
const glandSize = (csa: number, cores: number) => {
  const s = csa * cores;
  return s <= 10 ? '20S' : s <= 30 ? '20' : s <= 70 ? '25' : s <= 150 ? '32' : s <= 300 ? '40' : s <= 500 ? '50S' : s <= 750 ? '50' : s <= 1000 ? '63' : '75';
};

export function buildBom(project: Pick<Project, 'boards' | 'feeders'> & Partial<Project>): BomItem[] {
  const p = project as Project;
  let units: Map<string, number> | undefined; // transformers per main board, as the sizing shows them (2 × … when split or N+1)
  const m = new Map<string, BomItem>();
  const groupedRcdCircuits = new Set<string>();
  // Items of the emergency system (EMDB and everything below it) are listed on their own lines.
  const emergency = new Set(p.boards.filter((b) => scheduleGroupOf(p, b) === 'emg').map((b) => b.id));
  const add = (section: BomSection, key0: string, description0: string, unit: BomItem['unit'], qty: number, where: string,
    basis: Pick<BomItem, 'quantitySource' | 'supplyBy' | 'installBy' | 'datosPrecio'> = {}) => {
    if (!(qty > 0)) return;
    const emg = emergency.has(where);
    const key = emg ? `${key0}:emg` : key0;
    const description = emg ? tr`Emergency system — ${description0}` : description0;
    const it = m.get(key) ?? { key, section, description, unit, qty: 0, where: [], quantitySource: tr('Design model'), supplyBy: 'contractor', ...basis };
    it.qty += qty;
    // Dos tableros en el mismo renglón: el precio va con el de más polos.
    if ((basis.datosPrecio?.polos ?? 0) > (it.datosPrecio?.polos ?? 0)) it.datosPrecio = basis.datosPrecio;
    if (where && !it.where.includes(where)) it.where.push(where);
    m.set(key, it);
  };

  const co = p.perfil === 'co', linea = (where: string) => (l: LineaCantidad) => add(l.seccion, l.clave, l.descripcion, l.unidad, l.cantidad, where, l.origen ? { quantitySource: l.origen } : {});
  // Panels, incomers and board-mounted equipment (an existing board and its transformer are already installed)
  for (const b of p.boards) {
    if (b.existing) continue;
    const k = kindOf(b);
    const rating = b.ratedCurrentA ?? (!b.upstreamId ? b.supply?.ratingA : undefined) ?? p.feeders.find((f) => f.feedsBoardId === b.id)?.breakerRatingA;
    const bus = b.busbarMaterial === 'aluminium' ? 'Al' : 'Cu';
    const enc = b.enclosure;
    const f4 = b.form4;
    const encText = enc ? tr`, enclosure ${enc.supplier} ${enc.range} ${enc.config.ref}${enc.mounting ? tr`, ${enc.mounting} mounted` : ''}, rev. ${enc.revision}${enc.dims ? tr` (H${enc.dims.h} × W${enc.dims.w} × D${enc.dims.d} mm)` : ''}`
      : f4 ? tr`, Form-4 enclosure ${form4SizeText(f4.dims)} (worksheet rev. ${f4.revision}, bottom entry)` : '';
    const encKey = enc ? `:${enc.catalogueId}:${enc.config.id}:${enc.mounting ?? '-'}:${enc.dims ? `${enc.dims.h}x${enc.dims.w}x${enc.dims.d}` : '-'}:${encodeURIComponent(enc.revision)}`
      : f4 ? `:form4:${f4.dims.h}+${f4.dims.plinth}x${f4.dims.w}x${f4.dims.d}:${encodeURIComponent(f4.revision)}` : '';
    const make = [b.manufacturer, b.model].filter(Boolean).join(' ');
    const makeKey = [b.manufacturer, b.model].map((s) => encodeURIComponent(s?.trim() || '-')).join(':');
    const caja = co && esCajaMedidor(p, b);
    if (caja) cajaMedidor(p).forEach(linea(b.id));
    else add('A', `panel:${k}:${rating ?? '-'}:${b.ipRating ?? '-'}:${bus}:${makeKey}${encKey}`,
      co ? `${kindLabel(k)} ${redTablero(p, b)}${rating ? `, ${rating} A` : ''}, barraje en ${bus === 'Al' ? 'aluminio' : 'cobre'}, para ${polosTablero(p, b)} polos o más${make ? `, ${make}` : ''}${b.ipRating ? `, ${b.ipRating}` : ''}${encText}`
        : tr`${kindLabel(k)} (${k})${rating ? `, ${rating} A` : ''}, ${bus} busbar${make ? `, ${make}` : ''}${b.ipRating ? `, ${b.ipRating}` : ''}${encText}, form of separation to spec.`, 'no', 1, b.id,
      co ? { datosPrecio: { polos: polosTablero(p, b), trifilar: esTrifilar(p), corriente_A: rating } } : {});
    // Extra the supplier's chart adds for the enclosure case (e.g. an 800 mm busbar).
    if (enc?.extra) add('A', `enc-extra:${enc.extra}`, enc.extra.replace(/ to add in the estimate$/, '').replace(/^./, (c) => c.toUpperCase()) + tr(' for the distribution board (supplier chart allowance)'), 'no', 1, b.id);
    // Incomer device of a board fed from a transformer or the authority
    const incomerRating = b.supply?.ratingA ?? rating;
    if (!b.upstreamId && incomerRating && !caja) {
      const dev = b.supply?.device ?? (incomerRating > 630 ? 'ACB' : 'MCCB');
      if (co) add('B', `incomer:${dev}:${incomerRating}:${esTrifilar(p) ? '2P' : '3P'}`, `Interruptor general ${incomerRating} A ${esTrifilar(p) ? '2P' : '3P'}`, 'no', 1, b.id);
      else add('B', `incomer:${dev}:${incomerRating}`, tr`Incomer ${dev} ${incomerRating} A 4P${dev === 'ACB' ? tr(', withdrawable, electronic trip unit') : ''}`, 'no', 1, b.id);
    }
    if (!b.upstreamId && b.supply?.meter && !caja) {
      const meter = b.supply.meter;
      add('C', `kwh:${meter}`, meter === 'CT' ? tr('kWh meter, CT operated, with CTs and test block') : tr`kWh meter, direct ${meter === '1-PH' ? tr('1-phase') : tr('3-phase')}`, 'no', 1, b.id);
    }
    const circuits = scheduleCircuits(p, b.id);
    const inc = p.feeders.find((f) => f.feedsBoardId === b.id);
    const threePhase = !!inc && inc.cores >= 3 || circuits.some((c) => c.cores !== 2 || c.phase === 'RYB') || new Set(circuits.map((c) => c.phase)).size > 1;
    for (const group of elcbGroups(p, b)) {
      const poles = group.byHand?.poles === 3 ? 'TP' : threePhase ? 'TP+N' : 'SP+N';
      const t = group.rcdType === 'A' ? '' : group.rcdType; // Type A, the usual one, keeps the line as before
      const s = group.sType ? ':S' : '';
      add('B', `rccb:${group.sensitivityMa}:${poles}:${group.ratingA}${t ? `:${t}` : ''}${s}`, tr`RCCB / ELCB ${group.sensitivityMa} mA, ${poles}, ${group.ratingA} A${t ? tr`, Type ${t}` : ''}${s ? tr(', S-type (time-delayed)') : ''}${brandRef('RCCB', poles, group.ratingA)}`, 'no', 1, b.id,
        { quantitySource: tr('Load schedule ELCB groups') });
      group.circuits.forEach((c) => groupedRcdCircuits.add(c.id));
    }
    rcbosOf(p, b).forEach((r) => groupedRcdCircuits.add(r.circuit.id));
    // Instruments, PMU and SPD are counted per incomer: two on a mains / generator changeover.
    const incomers = incomersOf(b);
    if (b.spd) add('B', `spd:${b.spd}`, tr`Surge protection device, Type ${b.spd === 'T1+2' ? '1+2' : b.spd.slice(1)}, 4P, with backup fuse / MCB`, 'no', incomers, b.id);
    if (b.pmu) add('C', 'pmu', tr('Power meter (PMU) with CTs, RS485 / Modbus to BMS'), 'no', incomers, b.id);
    const prot = b.protection;
    const ct = prot?.ctRatio ?? b.supply?.ctRatio;
    if (ct) add('C', `ct:${ct}`, tr`Current transformers ${ct}, class 1 / 5P (set of 3)`, 'set', 1, b.id);
    for (const r of prot?.relays ?? []) add('B', `relay:${r}`, { ELR: tr('Earth leakage relay with core balance CT'), EFR: tr('Earth fault relay'), UVR: tr('Under-voltage relay'), OVR: tr('Over-voltage relay') }[r], 'no', 1, b.id);
    if (prot?.apfc) add('C', 'pfr', tr('Power factor relay (APFC controller) with CT'), 'no', 1, b.id);
    if (b.standby) {
      const co = changeoverBreakers(p, b);
      const ats = atsOf(p, b);
      if (co) {
        const brk = (k: typeof co.mains, who: string) => `${who} ${k.device} ${k.ratingA ?? ''} A 4P${k.drawOut ? ' draw-out' : ''}${k.icuKa ? ` ${k.icuKa} kA` : ''}`;
        add('B', `acb-il:${co.mains.ratingA ?? '-'}:${co.generator.ratingA ?? '-'}:${co.mains.icuKa ?? '-'}`,
          tr`Mains / generator changeover: ${brk(co.mains, 'mains')} + ${brk(co.generator, 'generator')}, with electro-mechanical interlock (one closed at a time)`, 'set', 1, b.id);
      } else if (ats) {
        add('B', `ats:${ats.ratingA ?? '-'}:${ats.transition}:${ats.category}`,
          tr`Automatic transfer switch ${ats.ratingA ?? ''} A 4P, switched neutral, ${ats.transition} transition, ${ats.category} (IEC 60947-6-1)`, 'no', 1, b.id);
      }
      add('D', `gen:${b.standby.kva}`, tr`Standby diesel generator ${b.standby.kva} kVA, 400/230 V, with AMF panel, fuel tank and canopy`, 'no', 1, b.id);
    }
    if ((b.instruments ?? (!co && !b.upstreamId)) && p.feeders.some((f) => f.boardId === b.id)) {
      add('C', 'ammeter-ss', tr('Ammeter with selector switch and CTs, 96 × 96 mm'), 'no', incomers, b.id);
      add('C', 'voltmeter-ss', tr('Voltmeter with selector switch and protection fuses, 96 × 96 mm'), 'no', incomers, b.id);
      add('C', 'lamps-ryb', tr('Indicating lamps R-Y-B, LED, with fuses'), 'set', incomers, b.id);
    }
    if (co && !p.earthingPlan) {
      if (!b.upstreamId || b.earthing?.show) puestaTierraCantidades(p, b).forEach(linea(b.id));
    } else if (b.earthing?.show ?? earthPitsByDefault(b)) {
      const el = b.earthing?.electrodeM ?? p.earthingPlan?.electrodeM ?? 3;
      // With an earthing schematic, its pits are counted below instead.
      if (!p.earthingPlan) add('I', `earth-pit:${el}`, tr`Earth pit: ${el} m copper-bonded earth electrode with inspection pit and cover, tested`, 'no', b.earthing?.pits ?? 2, b.id);
      const inc = p.feeders.find((f) => f.feedsBoardId === b.id);
      const mm = b.earthing?.conductorMm2 ?? (inc ? Math.max(16, cpcOf(inc, p)) : 50);
      add('I', `met:${mm}`, tr`Main earth terminal bar with test link; earth conductor 1C × ${mm} mm² Cu/PVC to the pits (length to site)`, 'set', 1, b.id);
    }
    if (b.sourceKva) {
      const kv = txKv(p, b); // an 11 kV transformer keeps its key, and so its BOQ item number
      add('D', `tx:${b.sourceKva}:${b.sourceImpedancePct ?? '-'}${kv === '11' ? '' : `:${kv}kV`}`, tr`Distribution transformer ${b.sourceKva} kVA, ${txRatio(p, b, '/')}, ${b.vectorGroup ?? tr('Dyn11')}${b.sourceImpedancePct ? `, Z ${b.sourceImpedancePct} %` : ''}`, 'no', (units ??= txUnits(p)).get(b.id) ?? 1, b.id, co ? { datosPrecio: { trifilar: esTrifilar(p) } } : {});
    }
    if (k === 'UPS' && b.upsKva) add('D', `ups:${b.upsKva}`, tr`UPS ${b.upsKva} kVA online double conversion, with batteries`, 'no', 1, b.id);
  }

  // Earth pits from the earthing schematic (RMU, transformer neutral / body, LV)
  if (p.earthingPlan) {
    const L = earthingLayout(p);
    for (const pit of L.pits) {
      if (pit.kind === 'lp') continue; // lightning protection pits: counted with the study's own BOQ lines, when chosen
      const it = L.items.find((i) => i.key === pit.itemKey)!;
      add('I', `earth-pit:${L.electrodeM}:${pit.kind}`, tr`Earth pit (${kindInfo(pit.kind).label}): ${L.electrodeM} m copper-bonded earth electrode with inspection pit and cover, tested`, 'no', 1, it.equipment);
    }
    const bodies = L.items.filter((i) => i.sharesPitsOf && i.pits === 0).length;
    if (bodies) add('I', `earth-body:${L.conductorMm2}`, tr`Earth conductor 1C × ${L.conductorMm2} mm² Cu/PVC G/Y, transformer tank / body earth bar to the RMU earth bar (length to site)`, 'no', bodies, tr('Earthing schematic'));
    if (L.links.length) add('I', `earth-link:${L.conductorMm2}`, tr`Earth pit interconnection 1C × ${L.conductorMm2} mm² Cu (length to site)`, 'no', L.links.length, tr('Earthing schematic'));
  }

  // Building earth risers: floor earth bars, riser cable (vertical + allowance per bar), LV room cable and panel earth conductors.
  const riserBuildings = p.building?.buildings ?? [];
  if (riserBuildings.length) {
    const EL = earthingLayout(p);
    for (const bld of riserBuildings) {
      const RL = earthRiserLayout(p, bld.id, EL);
      if (RL.empty) continue;
      const q = earthRiserQuantities(p, RL);
      const where = RL.buildingName;
      if (q.bars > 0) add('I', 'earth-feb', tr('Floor earth bar with two test links'), 'no', q.bars, where, { quantitySource: tr('Earth riser') });
      if (q.riserCableM > 0) {
        const mm2 = parseEarthCable(RL.tape).mm2;
        add('I', `earth-riser-cable:${mm2 ?? '-'}:${encodeURIComponent(RL.tape)}`, tr`Earth riser cable — ${RL.tape}`, 'm', q.riserCableM, where, {
          quantitySource: tr`Earth riser: ${fmtUpTo(q.verticalM, 2)} m vertical + ${q.riserBars} × ${fmtUpTo(q.allowanceM, 2)} m allowance = ${fmtUpTo(q.riserCableM, 2)} m (rounded up after aggregation)`
        });
      }
      if (q.lvRoomRuns > 0) {
        add('I', `earth-lv-cable:${encodeURIComponent(RL.lvRoomCable)}`, tr`Earth cable, LV room earth bar to riser — ${RL.lvRoomCable} (length to site)`, 'no', q.lvRoomRuns, where, { quantitySource: tr('Earth riser') });
      }
      for (const pc of q.panelConductors) {
        add('I', `earth-panel-cpc:${pc.mm2}`, tr`Panel earth conductor 1C × ${pc.mm2} mm² Cu/PVC G/Y, panel earth bar to floor earth bar (length to site)`, 'no', pc.count, where, { quantitySource: tr('Earth riser') });
      }
    }
  }

  // RMUs feeding the transformers (one line per RMU with a new transformer; normally DEWA supply). Its ways, tee-off
  // device and insulation follow its record (Panels → Transformers); with no configuration entered, the SLD's: two
  // ring switches and a tee-off per main board on it. The standard unit keeps the key rmu:<kV>kV, and its item number.
  const rmus = new Map<string, { txs: string[]; tees: number; kv: string; named: boolean }>();
  for (const b of mainBoards(p).filter((x) => x.sourceKva || (x.rmu?.trim() && !x.supply))) {
    const name = b.rmu?.trim() || tr`RMU (${txTag(p, b.id)})`;
    const key = `${b.substation?.trim() || ''}|${name}`;
    const r = rmus.get(key) ?? { txs: [], tees: 0, kv: gridKv(p, b), named: !!b.rmu?.trim() };
    rmus.set(key, { ...r, txs: b.sourceKva && !b.existing ? [...r.txs, txTag(p, b.id) ?? b.id] : r.txs, tees: r.tees + 1 });
  }
  const addRmu = (kv: string, rec: Rmu | undefined, tees: number, who: string) => {
    const config = rec?.config?.trim();
    const ways = config ? rmuWays(config) : undefined;
    const ring = ways ? Math.max(1, ways.ring) : 2;
    const tOff = Math.max(ways?.tOff ?? 0, tees, 1);
    const code = 'R'.repeat(ring) + 'T'.repeat(tOff);
    const vcb = rec?.tOff === 'vcb';
    const ins = rec?.insulation && RMU_INSULATION[rec.insulation] ? rec.insulation : undefined;
    add('D', `rmu:${kv}kV${code === 'RRT' ? '' : `:${code}`}${vcb ? ':vcb' : ''}${ins ? `:${ins}` : ''}`,
      tr`${kv} kV ring main unit (RMU): ${ring} × ring load-break switch + ${tOff} × T-off ${vcb ? tr('circuit breaker with protection relay') : tr('switch-fuse')}, ${ins ? RMU_INSULATION[ins] : tr('SF6 / solid insulated')}, with earthing switches`,
      'no', 1, who, { supplyBy: 'others', installBy: 'others' });
  };
  for (const [key, { txs, tees, kv, named }] of rmus) {
    if (!txs.length) continue;
    const name = key.split('|')[1];
    addRmu(kv, named ? rmuRecord(p, name) : undefined, tees, named ? `${name} (${txs.join(', ')})` : name);
  }
  // An RMU record no main board names feeds nothing yet, but is still bought: priced like a used one, no transformer.
  for (const r of spareRmus(p)) addRmu(txKv(p, { rmu: r.name } as Board), r, 0, r.name);
  // Bus couplers between main boards (normally open, or closed for transformers in parallel)
  for (const t of p.ties ?? []) {
    const dev = t.ratingA > 630 ? 'ACB' : 'MCCB';
    add('B', `tie:${dev}:${t.ratingA}${t.closed ? ':nc' : ''}`, tr`Bus coupler ${dev} ${t.ratingA} A 4P, ${t.closed ? tr('normally closed, transformers in parallel') : tr('normally open, interlocked with the incomers')}${brandRef(dev, 3, t.ratingA)}`, 'no', 1, `${t.a} – ${t.b}`);
  }

  // Spare ways: their breakers (a space has no device); an existing board's spares are already there
  for (const b of p.boards) {
    if (b.existing) continue;
    for (const s of spareWaysOf(b)) {
      if (s.kind !== 'spare') continue;
      const bi = breakerItem(spareBreaker(b, s), p);
      add('B', bi.key, bi.description, 'no', 1, b.id);
    }
  }

  // Outgoing ways: breakers, earth leakage, meters, isolators, equipment (existing ways are already installed)
  const ownRcd = new Map(p.boards.flatMap((b) => rcbosOf(p, b).map((r) => [r.circuit.id, r] as const)));
  for (const f of p.feeders) {
    if (f.existing) continue;
    const poles = polesOf(f, p);
    if (isScheduleCircuit(f) && isRcbo(f)) {
      // An RCBO is the circuit's breaker and its earth leakage protection in one: no MCB, no RCCB share. An AFDD + RCBO adds
      // arc fault detection; an RCD add-on block keeps the MCB and clips the earth leakage protection to it.
      const ma = rcdOf(p, f);
      const rp = p.perfil === 'co' ? poles : f.phase === 'RYB' ? 'TP+N' : 'SP+N';
      const A = f.breakerRatingA;
      const own = ownRcd.get(f.id);
      const t = !own || own.rcdType === 'A' ? '' : own.rcdType;
      const tk = t ? `:${t}` : '', td = t ? `, Type ${t}` : '';
      if (f.rcboKind === 'addon') {
        const bi = breakerItem(f, p);
        add('B', bi.key, bi.description, 'no', 1, f.boardId);
        add('B', `rcdaddon:${ma}:${rp}:${A}${tk}`, tr`RCD add-on block ${ma} mA, ${rp}${td}, for a ${A} A MCB${brandRef('RCD add-on', rp, A)}`, 'no', 1, f.boardId);
      } else if (f.rcboKind === 'afdd') add('B', `afdd:${ma}:${rp}:${A}${tk}`, tr`AFDD + RCBO ${A} A, ${ma} mA, ${rp}${td}, arc fault detection (IEC 62606)${brandRef('AFDD+RCBO', rp, A)}`, 'no', 1, f.boardId);
      else add('B', `rcbo:${ma}:${rp}:${A}${tk}`, tr`RCBO ${A} A, ${ma} mA, ${rp}${td}${brandRef('RCBO', rp, A)}`, 'no', 1, f.boardId);
    } else {
      const bi = breakerItem(f, p);
      add('B', bi.key, bi.description, 'no', 1, f.boardId);
    }
    if (f.rcdMa && !groupedRcdCircuits.has(f.id)) add('B', `rcd:${f.rcdMa}:${poles}:${f.breakerRatingA}`, tr`Earth leakage protection ${f.rcdMa} mA, ${poles}, ${f.breakerRatingA} A`, 'no', 1, f.boardId);
    if (f.kwhMeter) add('C', `kwh:${f.kwhMeter}`, f.kwhMeter === 'CT' ? tr('kWh meter, CT operated, with CTs and test block') : tr`kWh meter, direct ${f.kwhMeter === '1-PH' ? tr('1-phase') : tr('3-phase')}`, 'no', 1, f.boardId);
    if (f.localIsolator) add('B', `iso:${f.breakerRatingA}:${poles}`, tr`Local isolator ${f.breakerRatingA} A ${poles}, weatherproof enclosure`, 'no', 1, f.boardId);
    if (f.kvar) add('D', `cap:${f.kvar}:${f.capSteps ?? 1}:${f.detunedPct ?? 0}`, `${f.capSteps ? tr('Capacitor bank') : tr('Fixed capacitor')} ${f.kvar} kvar${f.capSteps && f.capSteps > 1 ? `, ${f.capSteps} steps` : ''}${f.detunedPct ? `, ${f.detunedPct} % detuned` : ''}${f.capSteps ? tr(', with APFC relay') : ''}`, 'no', 1, f.boardId);

    if (f.busduct) continue; // a busduct is not a cable: no cable, gland or lug lines
    // Cable and its earth conductor
    const runs = runsOf(f);
    const len = f.lengthM * runs;
    const t = cableTypeOf(p, f);
    if (p.perfil === 'co' && !f.cableType && !t.fireRated) {
      // Conductores sueltos en tubería: metros de cada conductor. Sin prensaestopas ni cable armado; la tubería se mide aparte.
      const a = aislamientoDe(f), otro = a === AISLAMIENTO_BASE ? '' : `:${a}`; // el mismo calibre con otro aislamiento es otro renglón
      add('E', `wire-conductor:${f.cableCsaMm2}${otro}`, tr`Copper conductor ${sizeText(f.cableCsaMm2)}, ${nombreAislamiento(a)} (conductor metres; conduit measured separately)`, 'm', len * f.cores, f.boardId);
      // En una tubería compartida el tubo y la tierra común se cuentan una vez, abajo; aquí, solo lo que el circuito hace aparte.
      const grupo = grupoDe(p, f), propio_m = tramoPropio_m(p, f);
      add('I', `cpc:${cpcOf(f, p)}`, tr`Equipment grounding conductor ${sizeText(cpcOf(f, p))} Cu, green (conductor metres)`, 'm', grupo && !grupo.tuberia.tierra ? propio_m * runs : len, f.boardId);
      const t = tuberiaCircuito(p, f), v = t?.resultado.valor;
      if (t && v) add('H', `conduit:${t.tipo}:${v.tamano.designacion_mm}`, tr`Tubería conduit ${t.nombre}, ${nombreTamano(v.tamano)}`, 'm', propio_m * t.tubos, f.boardId, { quantitySource: tr('Longitud del circuito por número de tuberías; curvas, uniones y cajas aparte') });
      continue;
    }
    if (isFinal(f)) {
      // Procurement metres of each conductor, not metres of a complete circuit.
      // Distinct keys prevent legacy circuit-route rates from silently transferring.
      const basis = { quantitySource: tr('Conductor metres: circuit route length × parallel runs × conductor count; rounded up after aggregation') };
      add('E', `wire-conductor:${f.cableCsaMm2}`, tr`Single-core live / neutral wiring ${f.cableCsaMm2} mm² Cu/PVC (conductor metres; conduit measured separately)`, 'm', len * f.cores, f.boardId, basis);
      add('I', `cpc:${cpcOf(f, p)}`, tr`Circuit protective conductor 1C × ${cpcOf(f, p)} mm² Cu/PVC, green/yellow (conductor metres)`, 'm', len, f.boardId,
        { quantitySource: tr('CPC conductor metres: circuit route length × parallel runs; rounded up after aggregation') });
      continue;
    }
    add('E', `cable:${t.value}:${f.cores}C:${f.cableCsaMm2}`, `${f.cores}C × ${f.cableCsaMm2} mm² Cu ${t.label.replace(/ \(.*\)$/, '')}`, 'm', len, f.boardId);
    const cpc = cpcOf(f, p);
    if (t.armoured) add('I', `ecc:${cpc}`, tr`Earth continuity conductor 1C × ${cpc} mm² Cu/PVC, green/yellow`, 'm', len, f.boardId);
    // Two ends per run: glands and lugs
    const g = glandSize(f.cableCsaMm2, f.cores);
    add('F', `gland:${g}:${!t.armoured ? 'A2' : 'CW'}`, tr`Cable gland size ${g}, ${!t.armoured ? tr('A2 (unarmoured)') : tr('CW (armoured)')} with shroud`, 'no', 2 * runs, f.boardId);
    add('F', `lug:${f.cableCsaMm2}`, tr`Crimp lug ${f.cableCsaMm2} mm² Cu`, 'no', 2 * runs * f.cores, f.boardId);
    if (t.armoured) add('F', `lug:${cpc}`, tr`Crimp lug ${cpc} mm² Cu`, 'no', 2 * runs, f.boardId);
  }

  // Tuberías que comparten varios circuitos: sus metros, y los de la tierra común, una sola vez.
  if (p.perfil === 'co') for (const t of revisarTuberias(p)) {
    if (t.circuitos.every((f) => f.existing)) continue;
    const v = t.resultado.valor, tamano = v?.llenado?.tamano, tierra_mm2 = Math.max(...t.circuitos.map((f) => cpcOf(f, p))), origen = { quantitySource: tr`${t.tuberia.nombre} de ${t.tablero.id}, compartida por los circuitos ${circuitosTexto(p, t)}: los metros se cuentan una vez` };
    if (tamano) add('H', `conduit:${t.material.id}:${tamano.designacion_mm}`, tr`Tubería conduit ${t.material.nombre}, ${nombreTamano(tamano)}`, 'm', t.longitud_m, t.tablero.id, origen);
    if (!t.tuberia.tierra) add('I', `cpc:${tierra_mm2}`, tr`Equipment grounding conductor ${sizeText(tierra_mm2)} Cu, green (conductor metres)`, 'm', t.longitud_m, t.tablero.id, origen);
  }

  // EV chargers: the charger itself (its breaker, RCD and cable are the circuit's lines above).
  for (const f of p.feeders) {
    if (f.existing || f.feedsBoardId || loadTypeOf(f) !== 'ev' || !(f.loadKw > 0)) continue;
    const ph = f.phase && f.phase !== 'RYB' ? '1P' : '3P';
    const kw = Math.round(f.loadKw * 10) / 10;
    add('D', `ev-charger:${kw}:${ph}`, tr`EV charger ${kw} kW ${ph === '1P' ? tr('single-phase') : tr('three-phase')}, Mode 3, Type 2 socket, with 6 mA DC fault detection (IEC 61851-1)`,
      'no', 1, f.boardId, { quantitySource: tr('EV charger circuits (load type EV)') });
  }

  // Solar PV system from the PV sizing; the AC breaker is the PV way on the SLD when one is drawn.
  if (p.pv) {
    let r: PvResult | undefined;
    try { r = disenoFv(p).r; } catch { /* incomplete PV data */ }
    if (r && r.panels > 0) {
      const { panel, inverter } = p.pv;
      const where = p.pv.boardId ?? tr('Solar PV');
      const basis = { quantitySource: tr('Solar PV sizing') };
      const pvLine = (key: string, description: string, unit: BomItem['unit'], qty: number, src = basis) => add('D', key, tr`Solar PV — ${description}`, unit, qty, where, src);
      pvLine(`pv-module:${panel.pmaxW}:${encodeURIComponent(panel.name.trim() || '-')}`, tr`PV module ${panel.name}, ${panel.pmaxW} Wp`, 'no', r.panels);
      pvLine('pv-mount', tr('mounting structure per module (rails, clamps and roof fixings to the roof type)'), 'no', r.panels);
      pvLine(`pv-inverter:${inverter.acKw}:${inverter.phases}:${inverter.mppts}`,
        tr`grid-tie string inverter ${inverter.name}, ${inverter.acKw} kW ${inverter.phases === 3 ? tr('three-phase') : tr('single-phase')}, ${inverter.mppts} MPPT, ${inverter.maxDcV} V DC max.`, 'no', r.inverters);
      pvLine('pv-dc-cable', tr`DC solar cable H1Z2Z2-K 1C, positive and negative per string (${r.strings} strings of ${r.perString} modules; length to site)`, 'set', r.strings);
      pvLine('pv-connector', tr('PV connector pair (male + female), matched to the module connectors'), 'set', 2 * r.strings);
      pvLine(`pv-dc-isol:${inverter.maxDcV}`, tr`DC switch-disconnector ${inverter.maxDcV} V DC per MPPT input in use (IEC 60364-7-712)`, 'no', Math.min(r.strings, r.inverters * inverter.mppts));
      pvLine(`pv-dc-spd:${inverter.maxDcV}`, tr`DC surge protection device Type 2, ${inverter.maxDcV} V DC, per inverter`, 'no', r.inverters);
      const bateria = p.pv.almacenamiento?.bateria;
      if (bateria && bateria.capacidad_kWh > 0) pvLine(`pv-battery:${bateria.capacidad_kWh}:${bateria.potencia_kW}`, tr`battery storage ${bateria.capacidad_kWh} kWh, ${bateria.potencia_kW} kW, with its battery inverter`, 'no', 1);
      const drawn = p.feeders.some((f) => !f.existing && loadTypeOf(f) === 'pv');
      if (!drawn && r.acBreakerA) {
        const poles = inverter.phases === 3 ? 'TP+N' : 'SP+N';
        pvLine(`pv-ac-isol:${r.acBreakerA}:${poles}`, tr`AC isolator ${r.acBreakerA} A ${poles} at the inverters (no PV way drawn on the SLD)`, 'no', 1);
      }
    }
  }

  // Luminaires and emergency fittings placed on the plans, by type (the luminaire schedule); the lighting point
  // itself (wiring, switch) stays a load schedule point.
  for (const t of luminaireSchedule(p)) {
    for (const [board, n] of Object.entries(t.byBoard)) add('J', t.key, tr`Luminaire type ${t.code}: ${t.description} — supply and fix, counted on the plans`, 'no', n, board,
      { quantitySource: tr('Luminaires placed on the CAD plans (luminaire schedule)') });
  }

  // Switches, boxes and breaker boxes placed on the plans: no load, counted here by type.
  const accCount = new Map<string, number>();
  for (const d of p.cadAccessories ?? []) accCount.set(d.type, (accCount.get(d.type) ?? 0) + 1);
  for (const [t, n] of accCount) add('J', `acc:${t}`, tr`${PLAN_SYMBOLS[t]?.label ?? t} — supply and fix, counted on the plans`, 'no', n, '',
    { quantitySource: tr('Accessories placed on the CAD plans') });

  // Point counts are opt-in: a design load does not establish who supplies the equipment.
  if (co) {
    if (p.boq?.includeSchedulePoints !== false) for (const b of p.boards) salidasTablero(p, b).forEach(linea(b.id));
  } else if (p.boq?.includeSchedulePoints) {
    const electricalPoints = new Set<PointType>(['ltg', 'shaver', 's13', 's15', 's13t', 'spur', 'isol']);
    for (const b of p.boards) for (const f of scheduleCircuits(p, b.id)) {
      if (f.existing) continue;
      // Mixed items are listed as themselves (e.g. L1 and L2 separately); their type's count is covered by them.
      const items = normalizeLoadItems(f.loadItems);
      for (const it of items) {
        const point = POINT_TYPES.find((x) => x.value === it.pointType)!;
        const spec = it.reference && it.reference !== it.name ? `${it.reference} ${it.name}` : it.name;
        add('J', `point:${it.pointType}:${encodeURIComponent(it.name)}`, tr`${spec} — load schedule point count`, 'no', it.quantity, b.id,
          { quantitySource: tr('Load schedule circuit load items'), supplyBy: electricalPoints.has(point.value) ? 'contractor' : 'client' });
      }
      const itemized = new Set(items.map((it) => it.pointType));
      for (const point of POINT_TYPES) {
        if (itemized.has(point.value)) continue;
        const count = f.points?.[point.value] ?? 0;
        const selected = b.pointItems?.[point.value]?.trim();
        const label = pointLabel(b, point.value, p);
        const spec = selected || (point.value === 'spare1' || point.value === 'spare2' ? label : point.title);
        const key = `point:${point.value}:${encodeURIComponent(spec)}`;
        add('J', key, tr`${spec} — load schedule point count${selected ? '' : tr('; product / scope to confirm')}`, 'no', count, b.id,
          { quantitySource: tr('Load schedule point counts'), supplyBy: electricalPoints.has(point.value) ? 'contractor' : 'client' });
      }
    }
  }

  // Busbar trunking risers
  for (const r of p.busRisers ?? []) {
    const s = sizeRiser(p, r);
    const mat = r.material === 'al' ? 'Al' : 'Cu';
    const rating = s.type?.ratingA;
    const tag = `${rating ?? '—'} A ${mat}`;
    add('G', `busway:${r.material}:${rating ?? '-'}`, tr`Busbar trunking ${tag}, straight lengths`, 'm', s.lengthM, r.name);
    add('G', `busway-el:${r.material}:${rating ?? '-'}`, tr`Busbar trunking ${tag}, elbow`, 'no', r.elbows, r.name);
    add('G', `busway-feed:${r.material}:${rating ?? '-'}`, tr`Busbar trunking ${tag}, feed unit / flanged end`, 'no', 1, r.name);
    add('G', `busway-end:${r.material}:${rating ?? '-'}`, tr`Busbar trunking ${tag}, end cap`, 'no', 1, r.name);
    add('G', `busway-tap:${r.material}`, tr`Tap-off unit with MCCB (rating to schedule), ${mat} busway`, 'no', s.tapOffs, r.name);
    add('G', 'busway-fix', tr('Busbar trunking fixing / spring hangers per floor'), 'no', r.floors.length + r.offsetFloors, r.name);
  }

  // Cable trays
  if (p.trays?.routes.length) {
    const plan = trayPlanOf(p);
    const q = trayQuantities(plan.routes.map((r) => sizeRoute(p, plan, r)), plan.settings);
    const kind = plan.settings.trayType || (plan.settings.kind === 'ladder' ? tr('Cable ladder') : tr('Perforated cable tray'));
    for (const t of q) {
      const w = t.routes.join(', ');
      add('H', `tray:${plan.settings.kind}:${t.size}`, `${kind} ${t.size} mm, HDG`, 'm', t.lengthM, w);
      add('H', `tray-bend:${t.size}`, `${kind} bend 90°, ${t.size} mm`, 'no', t.bends, w);
      add('H', `tray-tee:${t.size}`, `${kind} tee, ${t.size} mm`, 'no', t.tees, w);
      add('H', `tray-red:${t.size}`, `${kind} reducer, ${t.size} mm`, 'no', t.reducers, w);
      add('H', `tray-riser:${t.size}`, tr`${kind} riser (inside / outside), ${t.size} mm`, 'no', t.risers, w);
      add('H', `tray-sup:${t.widthMm}`, tr`Tray support / cantilever arm, ${t.widthMm} mm`, 'no', t.supports, w);
      add('H', `tray-cpl:${t.size}`, tr`Coupler set (splice plates, bolts), ${t.size} mm`, 'set', t.couplers, w);
      add('H', `tray-cover:${t.widthMm}`, tr`Tray cover ${t.widthMm} mm`, 'm', t.coverM, w);
    }
  }

  // Lightning protection quantities, when the engineer put the study in the BOQ (not by default). With the earthing items.
  if (p.lightning?.inBoq) for (const l of lightningBoqLines(p.lightning)) add('I', l.key, l.description, l.unit, l.qty, '', { quantitySource: tr('Lightning protection study') });

  // ELV systems the engineer added to the project BOQ (none by default): section P, Optional ELV systems.
  for (const l of p.elvBoq?.lines ?? []) add('P', `elv:${l.key}`, l.description, l.unit, l.qty, '', { quantitySource: tr('ELV design') });

  return [...m.values()]
    .filter((x) => x.qty > 0)
    .map((x) => ({ ...x, qty: x.unit === 'm' ? Math.ceil(x.qty) : x.qty }))
    .sort((a, b) => a.section.localeCompare(b.section) || a.description.localeCompare(b.description, undefined, { numeric: true }));
}
