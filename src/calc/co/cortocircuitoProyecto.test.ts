import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import { newProject, type Board, type Feeder, type Project } from '../../types';
import { evaluateFeeder, faultWithUnits, impedanceToBoard, sourceAssumed, supplySourceLevel } from '../electrical';
import { evaluateEarthing } from '../earthing';
import { faultPointResult } from '../faultPoints';
import { minFaultAtBoardKa } from '../minFault';
import { setPerfil } from '../perfilActivo';
import { phaseNeutralFault } from '../phaseNeutral';
import { cortocircuito } from './cortocircuito';
import { capacidades, cortoFinal, cortoTablero, cortoTrifilar } from './cortocircuitoProyecto';
import { paresCoordinados } from './coordinacionProyecto';

const casa = (supply?: Board['supply']): Project => { const p = viviendaEjemplo(); return { ...p, boards: p.boards.map((b) => (b.id === 'MEDIDOR' ? { ...b, supply } : b)) }; };
const de = (p: Project, id: string) => p.feeders.find((f) => f.id === id)!;

describe('cortocircuito de un proyecto a 120/240 V', () => {
  beforeEach(() => setPerfil('co'));
  afterEach(() => setPerfil(undefined));
  const trafo = { trafoKva: 25, trafoZPct: 3 };

  it('en el medidor es la del transformador: 1,05 · 25 kVA / (240 V · 3 %) entre fases', () => {
    const v = cortoTablero(casa(trafo), 'MEDIDOR').valor!;
    expect(v.maxima_kA).toBeCloseTo((1.05 * 25) / 240 / 0.03, 6);
    expect(v.mayor_kA).toBeCloseTo(v.faseNeutro_kA!, 9);
    expect(supplySourceLevel(casa(trafo), casa(trafo).boards[0])).toMatchObject({ basis: 'calculated', trafo: true, ka: expect.closeTo(v.maxima_kA, 9) });
  });

  it('la acometida la baja en el tablero, y ese es el número que ven los interruptores', () => {
    const p = casa(trafo), medidor = cortoTablero(p, 'MEDIDOR').valor!, tablero = cortoTablero(p, 'TD-1').valor!;
    expect(tablero.mayor_kA).toBeLessThan(medidor.mayor_kA);
    expect(tablero.minima_kA!).toBeLessThan(tablero.maxima_kA);
    expect(evaluateFeeder(p, de(p, 'TD-1-R1')).breakerFaultKA).toBeCloseTo(tablero.mayor_kA, 9);
    expect(evaluateFeeder(p, de(p, 'ACOMETIDA')).breakerFaultKA).toBeCloseTo(medidor.mayor_kA, 9);
    expect(sourceAssumed(p, 'TD-1')).toBe(false);
  });

  it('al final de un circuito de fase y neutro solo hay falla a neutro; en uno de dos fases, entre fases', () => {
    const p = casa(trafo), luz = cortoFinal(p, de(p, 'TD-1-R1'))!, calentador = cortoFinal(p, de(p, 'TD-1-RYB5'))!;
    expect(luz.entreFases_A).toBe(0);
    expect(luz.mayor_A).toBe(luz.faseNeutro_A);
    expect(calentador.faseNeutro_A).toBeUndefined();
    expect(calentador.mayor_A).toBe(calentador.entreFases_A);
    expect(evaluateFeeder(p, de(p, 'TD-1-R1')).endFaultKA).toBeCloseTo(luz.mayor_A / 1000, 9);
    expect(phaseNeutralFault(p, 'TD-1', de(p, 'TD-1-R1'))!.maxKa).toBeCloseTo(luz.faseNeutro_A! / 1000, 9);
  });

  it('da el lazo de tierra a 120 V: Zs del circuito y la corriente mínima de falla', () => {
    const p = casa(trafo), r = evaluateEarthing(p, de(p, 'TD-1-R1'));
    expect(r.sourceMissing).toBeUndefined();
    expect(r.faultA).toBeCloseTo((0.95 * 120) / r.zsOhm, 6);
    expect(r.zeOhm).toBeCloseTo(Math.hypot(cortoTrifilar(p, 'TD-1', 'minima').valor!.lazoTierra!.r_ohm, cortoTrifilar(p, 'TD-1', 'minima').valor!.lazoTierra!.x_ohm), 9);
  });

  it('el nivel que da el operador manda sobre el transformador, con su mínima', () => {
    const p = casa({ ...trafo, faultKa: 10, faultKaFn: 12, faultKaMin: 5 });
    expect(cortoTablero(p, 'MEDIDOR').valor).toMatchObject({ maxima_kA: expect.closeTo(10, 9), faseNeutro_kA: expect.closeTo(12, 9), minima_kA: expect.closeTo(5, 9) });
  });

  it('compara cada interruptor con la falla de su tablero (NTC 2050, 110.9)', () => {
    const p = casa({ trafoKva: 100, trafoZPct: 2 }), todos = capacidades(p);
    expect(todos).toHaveLength(p.feeders.length);
    expect(todos.find((c) => c.f.id === 'ACOMETIDA')).toMatchObject({ capacidad_kA: 6, estado: 'no-cumple' });
    expect(evaluateFeeder(p, de(p, 'ACOMETIDA')).icuStatus).toBe('bad');
    expect(capacidades(casa(trafo)).every((c) => c.estado === 'cumple')).toBe(true);
  });

  it('la coordinación ya tiene la corriente de falla con la que comparar el disparo instantáneo', () => {
    const par = paresCoordinados(casa(trafo)).find((x) => x.abajo.id === 'TD-1-R1')!;
    expect(par.resultado.valor!.cortocircuito).not.toBe('sin-dato');
  });

  it('un inversor suma su corriente a la falla', () => {
    const p = casa(trafo), pv: Feeder = { ...de(p, 'TD-1-RYB5'), id: 'PV', generation: true, loadKw: 5, powerFactor: 1, inverterKva: 5 };
    const q = { ...p, feeders: [...p.feeders, pv] };
    expect(cortoTablero(q, 'TD-1').valor!.mayor_kA - cortoTablero(p, 'TD-1').valor!.mayor_kA).toBeCloseTo((1.2 * 5) / 240, 6);
  });

  it('sin datos de la red no inventa un número y dice qué falta', () => {
    const p = casa(), r = cortoTablero(p, 'TD-1');
    expect(r.valor).toBeNull();
    expect(r.advertencias[0]).toContain('Falta la potencia y la impedancia del transformador que alimenta a MEDIDOR');
    expect(evaluateFeeder(p, de(p, 'TD-1-R1')).icuStatus).toBe('warn');
    expect(capacidades(p)).toEqual([]);
    expect(minFaultAtBoardKa(p, 'TD-1')).toBeUndefined();
  });
});

describe('cortocircuito de un proyecto trifásico', () => {
  const base = newProject('Trifásico');
  const p: Project = {
    ...base, voltageV: 208,
    boards: [{ id: 'TG', name: 'General', kind: 'MDB', supply: { trafoKva: 75, trafoZPct: 4 } }, { id: 'T1', name: 'Uno', kind: 'DB', upstreamId: 'TG' }],
    feeders: [{ id: 'A1', boardId: 'TG', feedsBoardId: 'T1', name: 'A1', loadKw: 0, demandFactor: 1, powerFactor: 0.9, lengthM: 20, cableCsaMm2: 35, cores: 4, breakerRatingA: 100, breakerIcuKa: 10 }]
  };
  it('con el transformador de la entrega usa el motor de siempre y coincide con la cuenta suelta', () => {
    const v = cortoTablero(p, 'TG').valor!, suelta = cortocircuito({ sistema: '3f', tension_V: 208, fuente: { tipo: 'transformador', potencia_kVA: 75, impedancia_pct: 4 }, tramos: [] }).valor!;
    expect(v.maxima_kA).toBeCloseTo((1.05 * 75) / (Math.sqrt(3) * 208 * 0.04), 6);
    expect(v.maxima_kA * 1000).toBeCloseTo(suelta.entreFases_A, 6);
    expect(cortoTablero(p, 'T1').valor!.maxima_kA).toBeCloseTo(faultWithUnits(p, 'T1', impedanceToBoard(p, 'T1')).ikKa, 9);
  });
  it('sin datos dice qué falta', () => {
    const q = { ...p, boards: p.boards.map((b) => (b.id === 'TG' ? { ...b, supply: undefined } : b)) };
    expect(cortoTablero(q, 'T1')).toMatchObject({ valor: null, advertencias: [expect.stringContaining('alimenta a TG')] });
  });
});

describe('un punto de falla marcado en el unifilar de una red 120/240 V', () => {
  beforeEach(() => setPerfil('co'));
  afterEach(() => setPerfil(undefined));
  it('da la mayor falla en el tablero y al final del cable, con la mínima y la de tierra', () => {
    const p = viviendaEjemplo(), f = de(p, 'TD-1-R1');
    const tablero = faultPointResult(p, { id: 'F1', boardId: 'TD-1' }), final = faultPointResult(p, { id: 'F2', feederId: f.id, distanceM: f.lengthM });
    expect(tablero.ikKa).toBeCloseTo(cortoTablero(p, 'TD-1').valor!.mayor_kA, 9);
    expect(final.ikKa).toBeCloseTo(evaluateFeeder(p, f).endFaultKA, 9);
    expect(final.ikMinKa!).toBeLessThan(final.ikKa);
    expect(final.earthKa! * 1000).toBeCloseTo(evaluateEarthing(p, f).faultA, 3);
    expect(tablero.icuOk).toBe(true);
  });
  it('sin datos de la red dice qué falta', () => expect(faultPointResult(casa(), { id: 'F1', boardId: 'TD-1' }).problem).toContain('Falta la potencia'));
});
