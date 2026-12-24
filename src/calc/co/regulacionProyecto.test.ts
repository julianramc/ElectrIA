import { beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { Board, Feeder, Project } from '../../types';
import { buildDashboard } from '../dashboard';
import { setPerfil } from '../perfilActivo';
import { vdRow } from '../voltageDrop';
import { conductor } from './conductores';
import { peoresCasos, regulacionCircuito, regulacionPorRevisar, tipoTramo, tramosDe } from './regulacionProyecto';

beforeEach(() => setPerfil('co'));
const mm2 = (c: string) => conductor(c)!.seccion_mm2;
const con = (cambios: Partial<Feeder>, id = 'ACOMETIDA', p: Project = viviendaEjemplo()): Project => ({ ...p, feeders: p.feeders.map((f) => (f.id === id ? { ...f, ...cambios } : f)) });
const circuito = (p: Project, id: string) => p.feeders.find((f) => f.id === id)!;
const tablero = (cambios: Partial<Board>, id = 'MEDIDOR', p: Project = viviendaEjemplo()): Project => ({ ...p, boards: p.boards.map((b) => (b.id === id ? { ...b, ...cambios } : b)) });
const deTomas = (p: Project) => p.feeders.find((f) => f.phase === 'Y')!;

describe('regulación de un proyecto', () => {
  it('el cable que sale de la caja del medidor es la acometida, y las caídas son las del motor', () => {
    const p = viviendaEjemplo(), f = deTomas(p), v = regulacionCircuito(p, f).valor!;
    expect(v.tramos.map((t) => t.tipo)).toEqual(['acometida', 'ramal']);
    expect(v.tramos[0].caida_pct).toBeCloseTo(vdRow(p, circuito(p, 'ACOMETIDA')).vdPct, 10);
    expect(v.tramos[1].caida_pct).toBeCloseTo(vdRow(p, f).vdPct, 10);
    expect(v.total_pct).toBeCloseTo(vdRow(p, f).totalPct, 10);
  });
  it('deja de ser la acometida si la caja reparte a otro tablero, si hay transformador propio o si el usuario lo dice', () => {
    const p = viviendaEjemplo(), f = circuito(p, 'ACOMETIDA');
    expect(tipoTramo(p, f)).toBe('acometida');
    expect(tipoTramo({ ...p, feeders: [...p.feeders, { ...f, id: 'OTRO', feedsBoardId: undefined }] }, f)).toBe('alimentador');
    expect(tipoTramo(tablero({ sourceKva: 75 }), f)).toBe('alimentador');
    expect(tipoTramo(p, { ...f, tramo: 'alimentador' })).toBe('alimentador');
    expect(tipoTramo(p, deTomas(p))).toBe('ramal');
  });
  it('el cable de la red escrito en el primer tablero es la acometida, y el siguiente pasa a ser alimentador', () => {
    const p = tablero({ supply: { faultKa: 10, incomer: { cableCsaMm2: mm2('2'), lengthM: 25 } } as Board['supply'] });
    const tramos = tramosDe(p, deTomas(p));
    expect(tramos.map((t) => t.tipo)).toEqual(['acometida', 'alimentador', 'ramal']);
    expect(tramos[0].caida_pct).toBeGreaterThan(0);
    expect(tramos.reduce((s, t) => s + t.caida_pct, 0)).toBeCloseTo(vdRow(p, deTomas(p)).totalPct, 10);
  });
  it('avisa si la acometida pasa del 3 %, aunque el total quepa en el límite del proyecto', () => {
    expect(regulacionPorRevisar(viviendaEjemplo())).toEqual([]);
    const p = con({ lengthM: 60, cableCsaMm2: mm2('6') }), mal = regulacionPorRevisar(p);
    expect(mal.map((c) => [c.id, c.f.id, c.limite_pct])).toEqual([['acometida', 'ACOMETIDA', 3]]);
    expect(mal[0].caida_pct).toBeGreaterThan(3);
    expect(buildDashboard(p).todo.some((t) => t.text.includes('la acometida cae') && t.text.includes('RETIE'))).toBe(true);
  });
  it('con un límite de proyecto mayor, avisa igual del 5 % del RETIE', () => {
    const f = deTomas(viviendaEjemplo()), largo = con({ lengthM: 120 }, f.id), p = { ...largo, vdLimitPct: 40 };
    expect(regulacionPorRevisar(p).map((c) => [c.id, c.f.id])).toEqual([['interior', f.id]]);
    expect(regulacionPorRevisar({ ...largo, vdLimitPct: 5 })).toEqual([]); // ya sale como circuito fuera del límite del proyecto
  });
  it('da el circuito más exigido en cada límite, y nada en un proyecto IEC', () => {
    const p = viviendaEjemplo(), peores = peoresCasos(p);
    expect(peores.map((c) => c.id)).toEqual(['acometida', 'interior', 'ramal']);
    const ramales = p.feeders.filter((f) => !f.feedsBoardId).map((f) => vdRow(p, f).vdPct);
    expect(peores[2].caida_pct).toBeCloseTo(Math.max(...ramales), 10);
    expect(regulacionPorRevisar({ ...con({ lengthM: 200 }), perfil: undefined })).toEqual([]);
  });
});
