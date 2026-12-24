import { describe, expect, it } from 'vitest';
import { newProject, type Feeder, type Project } from '../types';
import { designCurrentA, evaluateFeeder, impedanceToBoard, incomerBasis, sourceAssumed, upstreamVoltageDropPct } from './electrical';
import { evaluateEarthing } from './earthing';
import { minFaultAtBoardKa } from './minFault';
import { boardPhaseKw } from './loadSchedule';
import { phaseBalance } from './phaseBalance';
import { phaseNeutralFault } from './phaseNeutral';
import { recommend } from './sizing';
import { boardSummary } from './summary';
import { unbalancedFlow } from './unbalancedFlow';
import { vdRow, vdFormula } from './voltageDrop';
import { exportDss } from '../engines/opendss/exportDss';
import { balanceBoardPhases, nextPhase } from '../model/phases';
import { projectInputIssues } from '../model/projectValidate';

// Fuente de los valores esperados: ley de Ohm a mano. R del cable = R20 de la tabla del motor × 1,2 (2,5 mm²: 7,41 → 8,892;
// 16 mm²: 1,15 → 1,38 ohm/km), FP 1, así que la reactancia no entra.
const circuito = (id: string, mas: Partial<Feeder>): Feeder => ({
  id, name: id, boardId: 'TD', loadKw: 1, demandFactor: 1, powerFactor: 1, lengthM: 20, cableCsaMm2: 2.5, cores: 2, breakerRatingA: 20, breakerIcuKa: 10, ...mas
} as Feeder);

const casa = (feeders: Feeder[], mas: Partial<Project> = {}): Project => ({
  ...newProject('Casa'), voltageV: 240, frequencyHz: 60, supplySystem: '1f3h', vdLimitPct: 5,
  boards: [
    { id: 'MED', name: 'Medidor', kind: 'MDB', sourceKva: 25, sourceImpedancePct: 3, ratedCurrentA: 100 },
    { id: 'TD', name: 'Tablero', kind: 'DB', upstreamId: 'MED', ratedCurrentA: 100 }
  ],
  feeders: [circuito('ALIM', { boardId: 'MED', feedsBoardId: 'TD', cores: 3, loadKw: 0, lengthM: 15, cableCsaMm2: 16, breakerRatingA: 63 }), ...feeders],
  ...mas
});
const de = (p: Project, id: string) => p.feeders.find((f) => f.id === id)!;

describe('red monofásica trifilar 120/240 V', () => {
  const p = casa([circuito('TOMAS', { loadKw: 3, phase: 'R' }), circuito('LUCES', { loadKw: 1, phase: 'Y' }), circuito('ESTUFA', { loadKw: 4, phase: 'RYB' })]);

  it('corriente: 120 V fase-neutro y 240 V entre fases', () => {
    const q = casa([circuito('A', { loadKw: 1.5, phase: 'R' }), circuito('B', { loadKw: 3.6, phase: 'RYB' }), circuito('C', { loadKw: 3.6, cores: 3 })]);
    expect(designCurrentA(de(q, 'A'), q)).toBeCloseTo(12.5, 9); // 1500 / 120
    expect(designCurrentA(de(q, 'B'), q)).toBeCloseTo(15, 9); // 3600 / 240
    expect(designCurrentA(de(q, 'C'), q)).toBeCloseTo(15, 9);
  });

  it('caída de un ramal: ida y vuelta, sobre su propia tensión', () => {
    const q = casa([circuito('A', { loadKw: 1.5, phase: 'R' }), circuito('B', { loadKw: 3.6, phase: 'RYB' })]);
    // 2 · 12,5 A · 0,020 km · 8,892 = 4,446 V de 120 V; 2 · 15 · 0,020 · 8,892 = 5,3352 V de 240 V.
    expect(vdRow(q, de(q, 'A')).vdPct).toBeCloseTo(3.705, 6);
    expect(vdRow(q, de(q, 'B')).vdPct).toBeCloseTo(2.223, 6);
    expect(evaluateFeeder(q, de(q, 'A')).vdPct).toBeCloseTo(3.705, 6);
    expect(evaluateFeeder(q, de(q, 'B')).vdPct).toBeCloseTo(2.223, 6);
  });

  it('reparte la carga en dos fases y saca la corriente de neutro', () => {
    expect(boardPhaseKw(p, 'TD')).toEqual({ R: 5, Y: 3, B: 0 });
    const b = phaseBalance(p, 'TD');
    expect(b.currentA.R).toBeCloseTo(41.6667, 3); // 5000 / 120
    expect(b.currentA.Y).toBeCloseTo(25, 9);
    expect(b.neutralA).toBeCloseTo(16.6667, 3); // la diferencia: las fases están a 180°
    expect(b.averageA).toBeCloseTo(33.3333, 3);
    expect(b.unbalancePct).toBeCloseTo(25, 6);
    expect(b.unassigned).toEqual([]); // la estufa a 240 V no es un circuito sin fase
  });

  it('el alimentador lleva la fase más cargada y su caída incluye el neutro', () => {
    const b = incomerBasis(de(p, 'ALIM'), p);
    expect(b.current.a).toBeCloseTo(41.6667, 3);
    // Fase R: 0,015 km · 1,38 · (41,667 fase + 16,667 neutro) = 1,2075 V de 120 V.
    expect(b.vd.pct).toBeCloseTo(1.00625, 6);
    expect(vdRow(p, de(p, 'ALIM')).vdPct).toBeCloseTo(1.00625, 6);
    expect(vdFormula(p, vdRow(p, de(p, 'ALIM')))).toContain('% of 120 V');
    expect(upstreamVoltageDropPct(p, 'TD')).toBeCloseTo(1.00625, 6);
    expect(boardSummary(p, p.boards[1]).currentA).toBeCloseTo(41.6667, 3);
  });

  it('equilibrado, el neutro no aporta: igual que un circuito de 240 V', () => {
    const q = casa([circuito('A', { loadKw: 3, phase: 'R' }), circuito('B', { loadKw: 3, phase: 'Y' })]);
    // 6000 / 240 = 25 A; 2 · 25 · 0,015 · 1,38 = 1,035 V de 240 V.
    expect(vdRow(q, de(q, 'ALIM')).vdPct).toBeCloseTo(0.43125, 6);
    expect(phaseBalance(q, 'TD').neutralA).toBeCloseTo(0, 9);
  });

  it('un tablero alimentado con 2 conductores carga todo en una fase', () => {
    const q = casa([circuito('A', { loadKw: 1.2, phase: 'R' }), circuito('B', { loadKw: 1.2, phase: 'Y' })]);
    q.feeders[0] = { ...q.feeders[0], cores: 2, phase: 'Y' };
    expect(incomerBasis(q.feeders[0], q).current.a).toBeCloseTo(20, 9); // 2400 / 120
    // 2 · 20 · 0,015 · 1,38 = 0,828 V de 120 V.
    expect(vdRow(q, q.feeders[0]).vdPct).toBeCloseTo(0.69, 6);
    expect(boardPhaseKw(q, 'MED')).toEqual({ R: 0, Y: 2.4, B: 0 });
  });

  it('el balance usa solo las dos fases', () => {
    const q = balanceBoardPhases(casa([3, 2, 2, 1].map((loadKw, i) => circuito(`C${i}`, { loadKw }))), 'TD');
    expect(boardPhaseKw(q, 'TD')).toEqual({ R: 4, Y: 4, B: 0 });
    expect(nextPhase('Y', q)).toBe('R');
  });

  it('dimensiona el conductor con la caída a 120 V', () => {
    const q = casa([circuito('A', { loadKw: 1.5, phase: 'R', lengthM: 40 })]);
    const r = recommend(q, de(q, 'A'), 'optimise');
    const con = { ...q, feeders: q.feeders.map((f) => (f.id === 'A' ? { ...f, cableCsaMm2: r.cableCsaMm2!, breakerRatingA: r.breakerRatingA! } : f)) };
    expect(r.cableCsaMm2).toBeGreaterThan(2.5); // 2,5 mm² caería 7,41 %
    expect(evaluateFeeder(con, de(con, 'A')).vdStatus).not.toBe('bad');
  });

  // 16 mm², 15 m a 20 °C: 1,15 · 0,015 = 17,25 mΩ por conductor. A mano, con X/R 1,1 y Z = 69,12 mΩ del transformador.
  it('cortocircuito con el transformador del tablero', () => {
    const f = de(p, 'TOMAS'), r = evaluateFeeder(p, f);
    expect(sourceAssumed(p, 'TD')).toBe(false);
    expect(evaluateFeeder(p, de(p, 'ALIM')).breakerFaultKA).toBeCloseTo(5.425, 3); // 1,05 · 120 / 23,23 mΩ, fase a neutro
    expect(r.breakerFaultKA).toBeGreaterThan(r.endFaultKA);
    expect(r.icuStatus).toBe('ok');
    expect(minFaultAtBoardKa(p, 'TD')!).toBeLessThan(r.breakerFaultKA);
    expect(phaseNeutralFault(p, 'TD', f)!.maxKa).toBeCloseTo(r.endFaultKA, 9);
  });

  it('no da por bueno lo que no puede calcular: sin datos del transformador, o con un estudio trifásico', () => {
    const q = { ...p, boards: p.boards.map((b) => (b.id === 'MED' ? { ...b, sourceKva: undefined, sourceImpedancePct: undefined } : b)) };
    const f = de(q, 'TOMAS'), r = evaluateFeeder(q, f);
    expect(sourceAssumed(q, 'TD')).toBe(true);
    expect(r.breakerFaultKA).toBeNaN();
    expect(r.endFaultKA).toBeNaN();
    expect(r.icuStatus).toBe('warn');
    expect(minFaultAtBoardKa(q, 'TD')).toBeUndefined();
    expect(phaseNeutralFault(q, 'TD', f)).toBeUndefined();
    expect(evaluateEarthing(q, f).status).not.toBe('ok');
    expect(impedanceToBoard(p, 'TD').r).toBeNaN();
    expect(unbalancedFlow(p).boards).toEqual([]);
    expect(exportDss(p).script).not.toContain('New ');
    expect(exportDss(p).warnings).toHaveLength(1);
    expect(projectInputIssues(p).some((i) => i.text.includes('120/240 V'))).toBe(true);
  });

  it('señala un circuito en la fase B, que no existe', () => {
    const q = casa([circuito('MAL', { phase: 'B' })]);
    expect(projectInputIssues(q).some((i) => i.status === 'bad' && i.text.includes('MAL'))).toBe(true);
    expect(boardPhaseKw(q, 'TD')).toEqual({ R: 0.5, Y: 0.5, B: 0 });
  });

  it('sin el campo, el mismo proyecto sigue siendo trifásico', () => {
    const q = casa([circuito('A', { loadKw: 1.5, phase: 'R' })], { supplySystem: undefined, voltageV: 208 });
    expect(designCurrentA(de(q, 'A'), q)).toBeCloseTo(1500 / (208 / Math.sqrt(3)), 9);
    expect(impedanceToBoard(q, 'TD').r).toBeGreaterThan(0);
    expect(projectInputIssues(q).some((i) => i.text.includes('120/240'))).toBe(false);
  });
});
