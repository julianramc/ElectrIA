import { beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { Feeder, Project } from '../../types';
import { buildBom } from '../bom';
import { cpcOf } from '../cableTable';
import { feederRating } from '../electrical';
import { setPerfil } from '../perfilActivo';
import { conductor } from './conductores';
import { vaEnTuberia } from './aislamientoCircuito';
import { tuberiaCircuito, tuberiasPorRevisar } from './tuberiaCircuito';

beforeEach(() => setPerfil('co'));
const mm2 = (c: string) => conductor(c)!.seccion_mm2;
const circuito = (cambios: Partial<Feeder> = {}, id = 'ACOMETIDA'): { p: Project; f: Feeder } => {
  const v = viviendaEjemplo(), p = { ...v, feeders: v.feeders.map((f) => (f.id === id ? { ...f, cpcMm2: undefined, ...cambios } : f)) };
  return { p, f: p.feeders.find((f) => f.id === id)! };
};

describe('tubería de un circuito', () => {
  it('un ramal de 12 AWG a 120 V: 3 × 8,581 mm² en PVC de 16 mm, al 14 %', () => {
    const { p, f } = circuito({ cableCsaMm2: mm2('12'), breakerRatingA: 20, cores: 2 }, viviendaEjemplo().feeders.find((x) => x.phase === 'R')!.id);
    const t = tuberiaCircuito(p, f)!;
    expect(t.conductores).toEqual([{ calibre: '12', cantidad: 2 }, { calibre: '12', cantidad: 1 }]);
    expect(t.resultado.valor).toMatchObject({ conductores: 3, limite_pct: 40 });
    expect(t.resultado.valor!.tamano.pulgadas).toBe('1/2');
    expect(t.resultado.valor!.llenado_pct).toBeCloseTo((3 * 8.581 * 100) / 183.85, 1);
  });
  it('dos corridas en una tubería o cada una en la suya', () => {
    // 4 × 4/0 y una tierra por corrida, con 400 A. Juntas llevan 416 A y en 3/0 no alcanzan (360 A): tierra 3 AWG de la tabla, 8 × 208,8 + 2 × 62,77 = 1.796 mm², 78 mm.
    // Separadas bastaría 3/0, así que la tierra crece 211,6 ÷ 167,8 y queda en 2 AWG: 4 × 208,8 + 74,71 = 910 mm², 63 mm.
    const base = { cableCsaMm2: mm2('4/0'), breakerRatingA: 400, cores: 4 as const, parallel: 2 }, una = circuito(base), dos = circuito({ ...base, tuberia: { separadas: true } });
    const a = tuberiaCircuito(una.p, una.f)!, b = tuberiaCircuito(dos.p, dos.f)!;
    expect([a.tubos, a.resultado.valor!.tamano.designacion_mm, Math.round(a.resultado.valor!.ocupada_mm2)]).toEqual([1, 78, 1796]);
    expect([b.tubos, b.resultado.valor!.tamano.designacion_mm, Math.round(b.resultado.valor!.ocupada_mm2)]).toEqual([2, 63, 910]);
  });
  it('separar las corridas quita el agrupamiento: 2 × 260 A × 0,8 pasa a 2 × 230 A, el tope de los terminales', () => {
    const base = { cableCsaMm2: mm2('4/0'), parallel: 2 }, una = circuito(base), dos = circuito({ ...base, tuberia: { separadas: true } });
    expect(feederRating(una.p, una.f).iz).toBeCloseTo(2 * 260 * 0.8, 6);
    expect(feederRating(dos.p, dos.f).iz).toBeCloseTo(2 * 230, 6);
  });
  it('avisa si el tamaño escogido no alcanza', () => {
    const { p, f } = circuito({ tuberia: { tipo: 'emt', designacion_mm: 16 } });
    expect(tuberiaCircuito(p, f)!.resultado.valor!.cumple).toBe(false);
    expect(tuberiasPorRevisar(p).map((x) => x.f.id)).toEqual(['ACOMETIDA']);
    expect(tuberiasPorRevisar(viviendaEjemplo())).toEqual([]);
  });
  it('solo para conductores sueltos del perfil Colombia', () => {
    const { p, f } = circuito();
    expect(vaEnTuberia(p, f)).toBe(true);
    expect(vaEnTuberia({ ...p, perfil: undefined }, f)).toBe(false);
    for (const x of [{ cableType: 'XLPE/PVC' }, { trayRoute: 'A' }, { busduct: { rMohmPerM: 1, xMohmPerM: 1 } }]) expect(vaEnTuberia(p, { ...f, ...x })).toBe(false);
  });
});

describe('tierra que crece con las fases', () => {
  const tierra = (cambios: Partial<Feeder>) => { const { p, f } = circuito(cambios); return cpcOf(f, p); };
  it('20 A en 10 AWG por caída de tensión: tierra 10 AWG', () => { expect(tierra({ breakerRatingA: 20, cableCsaMm2: mm2('10') })).toBe(mm2('10')); });
  it('no crece si la fase es la que pide la ampacidad', () => {
    expect(tierra({ breakerRatingA: 20, cableCsaMm2: mm2('12') })).toBe(mm2('12'));
    // Dos corridas en la misma tubería: 4/0 lleva 260 × 0,80 × 2 = 416 A y 3/0, 225 × 0,80 × 2 = 360 A. Para 400 A hace falta 4/0: no hay aumento.
    expect(tierra({ breakerRatingA: 400, cableCsaMm2: mm2('4/0'), parallel: 2 })).toBe(mm2('3'));
    // Para 350 A basta 3/0: de 167,8 a 211,6 kcmil la tierra sube de 3 a 2 AWG. Con THW, 200 × 0,80 × 2 = 320 A, y no sube.
    expect(tierra({ breakerRatingA: 350, cableCsaMm2: mm2('4/0'), parallel: 2 })).toBe(mm2('2'));
    expect(tierra({ breakerRatingA: 350, cableCsaMm2: mm2('4/0'), parallel: 2, tuberia: { aislamiento: 'THW' } })).toBe(mm2('3'));
  });
  it('respeta la que se escribe a mano', () => { expect(tierra({ breakerRatingA: 20, cableCsaMm2: mm2('10'), cpcMm2: mm2('12') })).toBe(mm2('12')); });
});

it('las cantidades suman la tubería de cada circuito', () => {
  const p = viviendaEjemplo(), conduit = buildBom(p).filter((x) => x.key.startsWith('conduit:'));
  expect(conduit.reduce((s, x) => s + x.qty, 0)).toBeCloseTo(p.feeders.reduce((s, f) => s + f.lengthM, 0), 6);
  expect(conduit.every((x) => x.section === 'H' && x.unit === 'm')).toBe(true);
  expect(conduit[0].description).toContain('PVC cédula 40');
});
