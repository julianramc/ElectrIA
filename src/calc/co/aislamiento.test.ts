import { beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import { cableTypeOf } from '../../model/cableTypes';
import type { Feeder, Project } from '../../types';
import { buildBom } from '../bom';
import { tendidoDe } from '../cableTable';
import { feederRating } from '../electrical';
import { setPerfil } from '../perfilActivo';
import { aislamientoDe, marcaAislamiento, nombreAislamiento, temperaturaAislamiento } from './aislamiento';
import { aislamientoCircuito_C, notaAislamientos } from './aislamientoCircuito';
import { calibreCircuito } from './calibre';
import { conductor } from './conductores';
import { AISLAMIENTOS } from './tuberia';

beforeEach(() => setPerfil('co'));
const circuito = (cambios: Partial<Feeder> = {}, id = 'TD-1-R3'): { p: Project; f: Feeder } => {
  const v = viviendaEjemplo(), p = { ...v, feeders: v.feeders.map((f) => (f.id === id ? { ...f, ...cambios } : f)) };
  return { p, f: p.feeders.find((f) => f.id === id)! };
};

describe('temperatura de cada aislamiento', () => {
  // Ficha técnica de Prysmian Colombia, THHN/THWN-2 (NTC 1332): 90 °C en lugares secos y mojados. XHHW-2 a 90 °C: NTC 2050, Anexo D, ejemplo D3(a).
  it('THHN/THWN-2 y XHHW-2, 90 °C; THW, 75 °C', () => { expect(AISLAMIENTOS.map((a) => [a.id, temperaturaAislamiento(a.id)])).toEqual([['THHN', 90], ['THW', 75], ['XHHW', 90]]); });
  it('dice qué marca debe tener el cable', () => {
    expect(AISLAMIENTOS.map((a) => marcaAislamiento(a.id))).toEqual(['THWN-2', 'THW', 'XHHW-2']);
    expect(nombreAislamiento('THHN')).toBe('THHN/THWN-2');
  });
  it('sin escoger, o con uno que no existe, es THHN/THWN-2', () => {
    expect([aislamientoDe({}), aislamientoDe({ tuberia: { aislamiento: 'XX' } }), aislamientoDe({ tuberia: { aislamiento: 'THW' } })]).toEqual(['THHN', 'THHN', 'THW']);
  });
});

describe('temperatura con la que se corrige un circuito', () => {
  const de = (cambios?: Partial<Feeder>) => { const { p, f } = circuito(cambios); return aislamientoCircuito_C(p, f); };
  it('conductores sueltos en tubería: la de su aislamiento', () => { expect([de(), de({ tuberia: { aislamiento: 'THW' } }), de({ tuberia: { aislamiento: 'XHHW' } })]).toEqual([90, 75, 90]); });
  it('un cable, una bandeja o un circuito resistente al fuego se quedan en 75 °C', () => {
    expect([de({ cableType: 'XLPE/PVC' }), de({ trayRoute: 'A' }), de({ loadType: 'fire-pump' })]).toEqual([75, 75, 75]);
  });
  it('sin saber qué circuito es, o fuera de Colombia, también 75 °C', () => {
    const { p, f } = circuito();
    expect([tendidoDe({ installMethod: 'B1' }, p).aislamiento_C, tendidoDe(f).aislamiento_C, aislamientoCircuito_C({ ...p, perfil: undefined }, f)]).toEqual([75, 75, 75]);
  });
  it('a 40 °C, 1/0 AWG: 170 × 0,91 = 154,7 A con tope de 150 A; con THW, 150 × 0,88 = 132 A', () => {
    const iz = (cambios: Partial<Feeder>) => { const { p, f } = circuito({ cableCsaMm2: conductor('1/0')!.seccion_mm2, ...cambios }); return feederRating({ ...p, ambientC: 40 }, f).iz; };
    expect(iz({})).toBe(150);
    expect(iz({ tuberia: { aislamiento: 'THW' } })).toBeCloseTo(132, 6);
  });
  it('el motor y la calculadora dan la misma ampacidad: dos corridas de 4/0 a 35 °C con 90 °C', () => {
    const { p, f } = circuito({ cableCsaMm2: conductor('4/0')!.seccion_mm2, parallel: 2, cores: 3 });
    // 260 × 0,96 × 0,80 = 199,7 A por conductor, con 6 en el tubo.
    const suelto = calibreCircuito({ continua_A: 0, noContinua_A: 199, material: 'cobre', aislamiento_C: 90, ambiente_C: 35, portadores: 6 }).valor!;
    expect(suelto).toMatchObject({ calibre: '4/0', ampacidad_A: expect.closeTo(199.68, 6) });
    expect(feederRating({ ...p, ambientC: 35 }, f).iz).toBeCloseTo(2 * suelto.ampacidad_A, 6);
  });
});

describe('qué cable se pide', () => {
  const renglones = (p: Project) => buildBom(p).filter((x) => x.key.startsWith('wire-conductor:3.31'));
  it('las cantidades y el tipo de cable dicen el aislamiento, y otro distinto va en su renglón', () => {
    const { p, f } = circuito();
    expect(renglones(p).map((x) => [x.key, x.description.includes('THHN/THWN-2')])).toEqual([['wire-conductor:3.31', true]]);
    expect(cableTypeOf(p, f)).toMatchObject({ code: 'Cu THWN-2' });
    const q = circuito({ tuberia: { aislamiento: 'THW' } }).p, total = (x: Project) => renglones(x).reduce((s, r) => s + r.qty, 0);
    expect(renglones(q).map((x) => x.key).sort()).toEqual(['wire-conductor:3.31', 'wire-conductor:3.31:THW']);
    expect(total(q)).toBeCloseTo(total(p), 6);
  });
  it('la nota pide THWN-2 en lugar mojado solo si se contó con 90 °C', () => {
    const a = circuito(), b = circuito({ tuberia: { aislamiento: 'THW' } });
    expect(notaAislamientos(a.p, [a.f])).toBe('Conductores THHN/THWN-2. En tubería enterrada o a la intemperie, el cable debe decir THWN-2.');
    expect(notaAislamientos(b.p, [b.f])).toBe('Conductores THW/THW-2.');
    expect(notaAislamientos(a.p, [{ ...a.f, cableType: 'XLPE/PVC' }])).toBeUndefined();
  });
});
