import { tr } from '../idioma';
import type { Feeder, Project } from '../types';
import { sizeText } from '../calc/cableTable';
import { enColombia } from '../calc/perfilActivo';
import { esTrifilar } from '../calc/sistema';
import { applyRecommendation, recommend } from '../calc/sizing';
import type { PvResult, PvSystem } from '../calc/solar';
import { txt } from '../util/format';

interface Fuente {
  id: string;
  boardId: string;
  name: string;
  acKw: number;
  onePhase: boolean;
  /** Which phase a one-phase inverter uses, when chosen. */
  acPhase?: PvSystem['acPhase'];
  genKind?: Feeder['genKind'];
}
interface EnUnifilar { project: Project; feeder: Feeder; existing: boolean; unresolved?: string }

/** One generation feeder on the SLD, whose phase system follows its inverter — 2 cores (phase + neutral) for one-phase
 * inverters, 4 cores for three-phase — set before the breaker and cable are sized, on creation and on update. En una red
 * 120/240 V trifilar va entre las dos fases (2 conductores, fase RYB), salvo que se elija una fase. */
function fuenteAlUnifilar(project: Project, { id, boardId, name, acKw, onePhase, acPhase, genKind }: Fuente): EnUnifilar {
  const existing = project.feeders.find((f) => f.id === id);
  const base: Feeder = existing ?? {
    id, boardId, name, loadKw: 0, demandFactor: 1, powerFactor: 1,
    lengthM: 30, cableCsaMm2: 16, cores: 4, breakerRatingA: 100, breakerIcuKa: 25, loadType: 'pv', generation: true
  };
  // One-phase: the chosen R / Y / B, else the feeder's own explicit phase, else unspecified.
  // Three-phase: a leftover R / Y / B label no longer applies.
  const keptPhase = base.phase && base.phase !== 'RYB' ? base.phase : undefined;
  const trifilar = esTrifilar(project);
  const phase = onePhase ? acPhase ?? (trifilar ? 'RYB' as const : keptPhase) : undefined;
  const f: Feeder = { ...base, loadKw: acKw, demandFactor: 1, powerFactor: 1, generation: true, loadType: 'pv', cores: onePhase ? 2 : 4, phase, name, ...(genKind ? { genKind } : {}) };
  if (!phase) delete f.phase;
  if (trifilar && !onePhase) return { project, feeder: f, existing: !!existing, unresolved: 'el inversor es trifásico y la red es monofásica trifilar' };
  const p0 = { ...project, feeders: existing ? project.feeders.map((x) => (x.id === id ? f : x)) : [...project.feeders, f] };
  // The feeder is sized by the general recommendation (its own breaker rule, I ÷ 0.85 or, in Colombia, 1.25 × I, and
  // the shared breaker list). When that finds no breaker or no cable, nothing is applied: the SLD is left
  // unchanged and the reason is returned, so a placeholder or old rating is never shown as sized.
  const rec = recommend(p0, f, 'optimise');
  if (!rec.breakerRatingA || !rec.cableCsaMm2) {
    return { project, feeder: f, existing: !!existing, unresolved: rec.note ?? tr('No breaker or cable fits this connection') };
  }
  const sized = applyRecommendation(f, rec);
  return { project: { ...p0, feeders: p0.feeders.map((x) => (x.id === id ? sized : x)) }, feeder: sized, existing: !!existing };
}

/** Solar PV → "Add / Update on the SLD": the generation feeder PV-<board>, with all the inverters. */
export function pvToSld(project: Project, pv: PvSystem, r: Pick<PvResult, 'inverters' | 'kwp'>, boardId: string): EnUnifilar | null {
  if (!boardId || !r.inverters) return null;
  const res = fuenteAlUnifilar(project, {
    id: `PV-${boardId}`, boardId, acKw: r.inverters * pv.inverter.acKw, onePhase: pv.inverter.phases === 1, acPhase: pv.acPhase,
    name: `Solar PV ${r.inverters} × ${pv.inverter.acKw} kW (${r.kwp.toFixed(1)} kWp)`
  });
  return res.unresolved ? res : { ...res, project: { ...res.project, pv: { ...pv, boardId } } };
}

/** La batería con inversor propio, o integrada, en el unifilar: el circuito BAT-<tablero>, como el de cualquier otro inversor. */
export function bateriaToSld(project: Project, pv: PvSystem, boardId: string): EnUnifilar | null {
  const b = pv.almacenamiento?.bateria, c = pv.almacenamiento?.conexion;
  if (!boardId || !b || !c || c.acople === 'hibrido' || !(b.potencia_kW > 0)) return null;
  const res = fuenteAlUnifilar(project, {
    id: `BAT-${boardId}`, boardId, acKw: b.potencia_kW, onePhase: (c.fases ?? pv.inverter.phases) === 1, acPhase: pv.acPhase, genKind: 'battery',
    name: `Batería ${txt.plain(b.potencia_kW, 1)} kW (${txt.plain(b.capacidad_kWh, 1)} kWh)`
  });
  return res.unresolved ? res : { ...res, project: { ...res.project, pv: { ...pv, boardId } } };
}

/** What the SLD connection would be, without changing the project: the breaker and cable the general
 * sizing gives the PV feeder (length, tray, cable type as on the SLD feeder when it exists), or why one
 * aggregate connection can't be built. Shown on the Solar page and in its report beside the AC breaker. */
export function pvConnection(project: Project, pv: PvSystem, r: Pick<PvResult, 'inverters' | 'kwp'>, boardId: string): { ok: boolean; text: string } | undefined {
  const res = pvToSld(project, pv, r, boardId);
  if (!res) return undefined;
  if (res.unresolved) return { ok: false, text: tr`Can't be built as one connection on ${boardId}: ${res.unresolved}. Configure separate inverter groups / feeders explicitly.` };
  const f = res.feeder;
  if (enColombia()) return { ok: true, text: `En ${boardId}: interruptor de ${f.breakerRatingA} A, ${f.parallel && f.parallel > 1 ? `${f.parallel} × ` : ''}${f.cores} × ${sizeText(f.cableCsaMm2)}, ${f.lengthM} m (al menos 125 % de la corriente, NTC 2050 705.60(B); cable por capacidad y caída de tensión)` };
  return { ok: true, text: tr`On ${boardId}: ${f.breakerRatingA} A breaker, ${f.parallel && f.parallel > 1 ? `${f.parallel} × ` : ''}${f.cores}C × ${f.cableCsaMm2} mm², ${f.lengthM} m (SLD sizing: I ÷ 0.85, cable for Iz and voltage drop)` };
}
