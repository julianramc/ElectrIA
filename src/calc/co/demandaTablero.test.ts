import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import { cuadroCargas } from '../../docs/cuadroCargas';
import type { Board, Project } from '../../types';
import { evaluateFeeder } from '../electrical';
import { panelSummary } from '../panelDemand';
import { setPerfil } from '../perfilActivo';
import { boardTotals } from '../summary';
import { claseDe, demandaTablero, factorDemanda, type DemandaElegida } from './demandaTablero';

let casa: Project;
beforeEach(() => { casa = viviendaEjemplo(); });
afterAll(() => setPerfil(undefined));

const con = (p: Project, demanda: DemandaElegida, id = 'TD-1', resto: Partial<Board> = {}): Project => ({ ...p, boards: p.boards.map((b) => (b.id === id ? { ...b, ...resto, demanda } : b)) });
const tablero = (p: Project, id = 'TD-1') => p.boards.find((b) => b.id === id)!;
const de = (p: Project, id = 'TD-1') => demandaTablero(p, tablero(p, id))!;

describe('vivienda de ejemplo con el método general de la NTC 2050', () => {
  // A mano, 140 m². Alumbrado y tomas: 1.500 W + 2.880 W a fp 0,95 = 4.611 VA, menos que 140 × 33 = 4.620. Cocina: un circuito,
  // se cuentan dos = 3.000. Lavandería: 1.500 ÷ 0,95 = 1.579. Suma 9.199; 3.000 + 0,35 × 6.199 = 5.170. Calentador 3.500.
  // Aire 1.400 ÷ 0,85 = 1.647, más 25 % por ser el motor mayor = 2.059. Total 10.728 VA; ÷ 240 = 44,7 A.
  it('da 10.728 VA y 44,7 A', () => {
    const d = de(con(casa, { metodo: 'general', area_m2: 140 }));
    expect(d.resultado.valor!.demanda_VA).toBeCloseTo(3000 + 0.35 * (4620 + 3000 + 1500 / 0.95 - 3000) + 3500 + 1.25 * (1400 / 0.85), 6);
    expect(Math.round(d.resultado.valor!.demanda_VA)).toBe(10728);
    expect(d.corriente_A).toBeCloseTo(44.7, 1);
    expect(d.resultado.advertencias).toEqual([expect.stringContaining('dos circuitos de 20 A')]);
  });

  it('los tipos salen de los puntos, y cocina y lavandería, de lo que marcó el usuario', () =>
    expect(de(con(casa, { metodo: 'general', area_m2: 140 })).circuitos.map((c) => c.clase)).toEqual(['alumbrado', 'alumbrado', 'tomas', 'tomas', 'cocina', 'lavanderia', 'fijo', 'aire']));

  it('el tablero, la acometida y el cuadro usan esa demanda', () => {
    const p = con(casa, { metodo: 'general', area_m2: 140 }), t = boardTotals(p, 'TD-1'), f = p.feeders.find((x) => x.id === 'ACOMETIDA')!;
    expect(Math.hypot(t.demandKw, t.demandKvar)).toBeCloseTo(10.728, 3);
    expect(boardTotals(p, 'MEDIDOR').demandKw).toBeCloseTo(t.demandKw, 9);
    // La fase más cargada baja en la misma proporción que la demanda.
    expect(evaluateFeeder(p, f).ib).toBeCloseTo(evaluateFeeder(casa, f).ib * factorDemanda(p, tablero(p))!, 6);
    expect(panelSummary(p, tablero(p)).mdlKw).toBeCloseTo(t.demandKw, 9);
    const total = cuadroCargas(p, 'TD-1').totales[1].find((x) => typeof x === 'number') as number;
    expect(total).toBe(Math.round(t.demandKw * 1000));
  });
});

describe('cuándo se aplica al diseño', () => {
  it('sin método, o fuera de Colombia, nada cambia', () => {
    expect(demandaTablero(casa, tablero(casa))).toBeUndefined();
    const iec = { ...con(casa, { metodo: 'general', area_m2: 140 }), perfil: undefined };
    expect(demandaTablero(iec, tablero(iec))).toBeUndefined();
    expect(boardTotals(iec, 'TD-1')).toEqual(boardTotals({ ...casa, perfil: undefined }, 'TD-1'));
  });

  it('sin área no hay resultado ni factor', () => {
    const p = con(casa, { metodo: 'general' });
    expect([de(p).resultado.valor, factorDemanda(p, tablero(p))]).toEqual([null, undefined]);
    expect(boardTotals(p, 'TD-1')).toEqual(boardTotals(casa, 'TD-1'));
  });

  it('el opcional pide una acometida de 100 A y red de tres hilos (220.82(A))', () => {
    const p = con(casa, { metodo: 'opcional', area_m2: 140 });
    expect(de(p).factor).toBeUndefined();
    expect(de(p).resultado.advertencias.join(' ')).toContain('100 A o más');
    const grande = { ...p, feeders: p.feeders.map((f) => (f.id === 'ACOMETIDA' ? { ...f, breakerRatingA: 100 } : f)) };
    // General: 4.620 + 3.000 + 1.579 + 3.500 = 12.699 → 10.000 + 0,4 × 2.699 = 11.080; aire 1.647.
    expect(de(grande).resultado.valor!.demanda_VA).toBeCloseTo(10000 + 0.4 * (4620 + 3000 + 1500 / 0.95 + 3500 - 10000) + 1400 / 0.85, 6);
    expect(de(grande).factor).toBeGreaterThan(0);
  });

  it('un tablero sin cargas muestra la demanda, pero no cambia la acometida', () => {
    const p = con({ ...casa, feeders: [] }, { metodo: 'epm', curva: 'e234', viviendas: 20 }, 'MEDIDOR');
    expect(de(p, 'MEDIDOR').resultado.valor!.demanda_VA).toBe(18280);
    expect(de(p, 'MEDIDOR').factor).toBeUndefined();
  });

  it('una demanda medida manda sobre el método', () => {
    const p = con(casa, { metodo: 'general', area_m2: 140 }, 'TD-1', { existing: { recordedKva: 5 } });
    expect(de(p).resultado.advertencias.join(' ')).toContain('demanda medida');
    expect(de(p).factor).toBeUndefined();
  });
});

it('el tablero general con la curva de EPM lleva la demanda del grupo, aunque cada vivienda tenga la suya', () => {
  // 20 viviendas de estrato 3 o 4: 18,28 kVA (RA8-009 de 2017, tabla 1).
  const p = con(con(casa, { metodo: 'general', area_m2: 140 }), { metodo: 'epm', curva: 'e234', viviendas: 20 }, 'MEDIDOR'), t = boardTotals(p, 'MEDIDOR');
  expect(Math.hypot(t.demandKw, t.demandKvar)).toBeCloseTo(18.28, 6);
  expect(boardTotals(p, 'TD-1').demandKw).toBeCloseTo(boardTotals(con(casa, { metodo: 'general', area_m2: 140 }), 'TD-1').demandKw, 9);
});

it('un tipo desconocido en un archivo no esconde la carga', () => {
  const f = { ...casa.feeders.find((x) => x.room === 'Calentador de agua')!, claseDemanda: 'nada' as never };
  expect(claseDe(f, tablero(casa))).toBe('fijo');
});
