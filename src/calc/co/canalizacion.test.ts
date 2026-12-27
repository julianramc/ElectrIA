import { describe, expect, it } from 'vitest';
import { canalizacionCompartida, type CircuitoCompartido, type PedidoCanalizacion } from './canalizacion';

/** Ampacidades de la Tabla 310.15(B)(16), columnas de 60, 75 y 90 °C en cobre; factores de la Tabla 310.15(B)(3)(a), y áreas del
 * capítulo 9, Tablas 4 y 5: los valores de src/norms/tables, ya revisados contra la página. Las cuentas están hechas a mano. */

const ramal = (nombre: string, mas: Partial<CircuitoCompartido> = {}): CircuitoCompartido =>
  ({ nombre, calibre: '12', material: 'cobre', activos: 2, corridas: 1, conNeutroComun: false, aislamiento: 'THHN', ambiente_C: 30, requerida_A: 16, tierra: '12', ...mas });
const pedir = (circuitos: CircuitoCompartido[], mas: Partial<PedidoCanalizacion> = {}) => canalizacionCompartida({ tipo: 'pvc40', circuitos, tierra: 'una', ...mas });
const ramales = (n: number, mas: Partial<CircuitoCompartido> = {}) => Array.from({ length: n }, (_, i) => ramal(`C${i + 1}`, mas));

describe('ampacidad con varios circuitos en una tubería', () => {
  it('dos ramales de 120 V: 4 conductores, 30 × 0,80 = 24 A, con tope de 20 A en los terminales', () => {
    const v = pedir(ramales(2)).valor!;
    expect([v.portadores, v.factor, v.cumple]).toEqual([4, 0.8, true]);
    expect(v.circuitos.map((c) => c.junta_A)).toEqual([20, 20]);
  });
  it('cuatro ramales: 8 conductores, 30 × 0,70 = 21 A, y el tope sigue en 20 A', () => {
    const v = pedir(ramales(4)).valor!;
    expect([v.portadores, v.factor]).toEqual([8, 0.7]);
    expect(v.circuitos[0].junta_A).toBe(20);
    expect(v.cumple).toBe(true);
  });
  it('cinco ramales: 10 conductores, 30 × 0,50 = 15 A, y con 16 A ya no alcanza', () => {
    const r = pedir(ramales(5)), v = r.valor!;
    expect([v.portadores, v.factor, v.cumple]).toEqual([10, 0.5, false]);
    expect(v.circuitos[0]).toMatchObject({ solo_A: 20, junta_A: 15, requerida_A: 16, cumple: false });
    expect(r.advertencias.some((a) => a.includes('C1') && a.includes('baja a 15 A'))).toBe(true);
    // En 10 AWG: 40 × 0,50 = 20 A.
    const diez = pedir(ramales(5, { calibre: '10', tierra: '12' })).valor!;
    expect([diez.circuitos[0].junta_A, diez.cumple]).toEqual([20, true]);
  });
  it('con THW se corrige desde 75 °C: 25 × 0,50 = 12,5 A en 12 AWG; con XHHW-2, como con THHN', () => {
    expect(pedir(ramales(5, { aislamiento: 'THW' })).valor!.circuitos[0].junta_A).toBe(12.5);
    expect(pedir(ramales(5, { aislamiento: 'XHHW' })).valor!.circuitos[0].junta_A).toBe(15);
  });
  it('si van juntos aislamientos de 75 y de 90 °C, manda el de 75 para todos y lo dice', () => {
    const r = pedir([...ramales(4), ramal('C5', { aislamiento: 'THW' })]), aviso = (x: { advertencias: string[] }) => x.advertencias.some((a) => a.includes('todos se corrigen desde 75 °C'));
    expect(r.valor!.circuitos.map((c) => c.junta_A)).toEqual([12.5, 12.5, 12.5, 12.5, 12.5]);
    expect([aviso(r), aviso(pedir(ramales(5)))]).toEqual([true, false]);
  });
  it('el factor va a todos, también al circuito de calibre grande', () => {
    // 6 AWG a 40 A con tres ramales: 8 conductores. 75 × 0,70 = 52,5 A, por debajo de los 55 A de los terminales.
    const v = pedir([...ramales(3), ramal('Ducha', { calibre: '6', requerida_A: 40, tierra: '10' })]).valor!;
    expect([v.portadores, v.factor]).toEqual([8, 0.7]);
    expect(v.circuitos[3]).toMatchObject({ solo_A: 55, junta_A: 52.5, cumple: true });
  });
  it('las corridas en paralelo se cuentan todas y suman su ampacidad', () => {
    // 2 × (3 × 4/0) y un ramal: 8 conductores. 260 × 0,70 × 2 = 364 A.
    const v = pedir([ramal('Alimentador', { calibre: '4/0', activos: 6, corridas: 2, requerida_A: 300, tierra: '4' }), ramal('C1')]).valor!;
    expect([v.portadores, v.factor]).toEqual([8, 0.7]);
    expect(v.circuitos[0].junta_A).toBeCloseTo(364, 9);
    // Solo: 6 conductores, 260 × 0,80 × 2 = 416 A.
    expect(v.circuitos[0].solo_A).toBeCloseTo(416, 9);
  });
});

describe('llenado conjunto', () => {
  it('tres ramales de 12 AWG y una tierra: 7 × 8,581 = 60,07 mm², 40 % de la sección', () => {
    const r = pedir(ramales(3)), l = r.valor!.llenado!;
    expect(r.valor!.conductores).toEqual([{ calibre: '12', cantidad: 6, aislamiento: 'THHN' }, { calibre: '12', cantidad: 1, aislamiento: 'THHN' }]);
    expect([l.conductores, l.limite_pct, l.cumple, l.tamano.pulgadas]).toEqual([7, 40, true, '1/2']);
    expect(l.ocupada_mm2).toBeCloseTo(7 * 8.581, 3);
  });
  it('una tierra por circuito ocupa más: 9 × 8,581 = 77,23 mm² ya no cabe en 1/2" (73,5 mm²) y pasa a 3/4"', () => {
    const l = pedir(ramales(3), { tierra: 'por-circuito' }).valor!.llenado!;
    expect([l.conductores, l.tamano.pulgadas]).toEqual([9, '3/4']);
    expect(l.ocupada_mm2).toBeCloseTo(77.229, 3);
  });
  it('calibres y aislamientos mezclados suman cada uno su área', () => {
    // 2 × 12 AWG THHN (8,581) + 2 × 10 AWG THW (15,68) + tierra 10 AWG THW (15,68) = 64,2 mm².
    const v = pedir([ramal('C1'), ramal('C2', { calibre: '10', aislamiento: 'THW', requerida_A: 25, tierra: '10' })]).valor!;
    expect(v.tierras).toEqual([{ calibre: '10', cantidad: 1, aislamiento: 'THW' }]);
    expect(v.llenado!.ocupada_mm2).toBeCloseTo(2 * 8.581 + 3 * 15.68, 2);
  });
  it('un tamaño escogido que no alcanza no cumple, y dice el porcentaje', () => {
    const v = pedir(ramales(5, { calibre: '10' }), { designacion_mm: 16 }).valor!;
    expect([v.llenado!.cumple, v.cumple]).toEqual([false, false]);
    expect(v.llenado!.llenado_pct).toBeGreaterThan(40);
  });
  it('un niple de hasta 0,6 m se puede llenar al 60 %, pero el factor se sigue aplicando', () => {
    const r = pedir(ramales(3), { longitud_m: 0.6 }), v = r.valor!;
    expect([v.llenado!.limite_pct, v.factor]).toEqual([60, 0.8]);
    expect(pedir(ramales(3), { longitud_m: 0.61 }).valor!.llenado!.limite_pct).toBe(40);
  });
});

describe('tierra común y avisos', () => {
  it('una sola tierra, la más gruesa de las que pide cada circuito', () => {
    const v = pedir([ramal('C1'), ramal('Ducha', { calibre: '8', requerida_A: 40, tierra: '10' })]).valor!;
    expect(v.tierras).toEqual([{ calibre: '10', cantidad: 1, aislamiento: 'THHN' }]);
  });
  it('el neutro común cuenta y lo dice; con ramales de dos hilos no hay duda', () => {
    const aviso = (r: { advertencias: string[] }) => r.advertencias.some((a) => a.includes('310.15(B)(5)'));
    expect(aviso(pedir([ramal('C1'), ramal('Subtablero', { activos: 3, conNeutroComun: true })]))).toBe(true);
    expect(aviso(pedir(ramales(3)))).toBe(false);
  });
  it('avisa si unos van enterrados y otros no', () => {
    expect(pedir([ramal('C1'), ramal('C2', { ambiente_C: 25 })]).advertencias.some((a) => a.includes('temperatura'))).toBe(true);
  });
  it('sin circuitos, o con un calibre que la norma no trae, no da número', () => {
    expect(pedir([]).valor).toBeNull();
    const r = pedir([ramal('C1'), ramal('C2', { calibre: '13' })]);
    expect(r.valor!.cumple).toBe(false);
    expect(r.valor!.circuitos[1].junta_A).toBeNull();
    expect(r.valor!.llenado).toBeNull();
  });
  it('muestra la cuenta y sus normas', () => {
    const r = pedir(ramales(5));
    expect(r.pasos.map((p) => p.nombre).slice(0, 2)).toEqual(['Conductores que llevan corriente', 'Factor por agrupamiento']);
    expect(r.pasos[0]).toMatchObject({ sustitucion: '2 + 2 + 2 + 2 + 2', valor: 10 });
    expect(r.referencias.map((x) => x.numeral)).toEqual(expect.arrayContaining(['Tabla 310.15(B)(3)(a)', 'Tabla 310.15(B)(16)', 'Capítulo 9, Tabla 1']));
  });
});
