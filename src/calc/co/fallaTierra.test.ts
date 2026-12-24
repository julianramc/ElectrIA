import { describe, expect, it } from 'vitest';
import { lugaresDe, proteccionTierra, type PedidoTierra } from './fallaTierra';

const casa: PedidoTierra = { uso: 'vivienda', carga: 'tomas', lugares: ['bano'], fases: 1, tension_V: 120, tensionTierra_V: 120, proteccion_A: 20 };
const exige = (p: Partial<PedidoTierra>) => proteccionTierra({ ...casa, ...p }).valor.exige;
const numerales = (p: Partial<PedidoTierra>) => proteccionTierra({ ...casa, ...p }).valor.motivos.map((m) => m.ref.numeral);

describe('dónde se exige protección contra falla a tierra', () => {
  it('vivienda: los diez numerales de 210.8(A), con la azotea como exterior', () => {
    expect(lugaresDe('vivienda').map((l) => l.vivienda)).toEqual(['(A)(1)', '(A)(6)', '(A)(7)', '(A)(10)', '(A)(9)', '(A)(3)', '(A)(3)', '(A)(2)', '(A)(5)', '(A)(4)', '(A)(8)']);
    expect(numerales({ lugares: ['cocina', 'lavanderia'] })).toEqual(['210.8(A)(6)', '210.8(A)(10)']);
    expect(exige({ lugares: [] })).toBe(false); // sala o alcoba
  });
  it('otros usos: los diez numerales de 210.8(B)', () => {
    expect(lugaresDe('otro').map((l) => l.otro).sort()).toEqual(['(B)(1)', '(B)(10)', '(B)(2)', '(B)(3)', '(B)(4)', '(B)(5)', '(B)(6)', '(B)(7)', '(B)(8)', '(B)(9)']);
    expect(exige({ uso: 'otro', lugares: ['lavanderia'] })).toBe(false);
  });
  it('los límites de corriente y tensión de cada uso', () => {
    // Vivienda: 125 V, 15 y 20 A. Otros: hasta 150 V a tierra, 50 A monofásico y 100 A trifásico.
    expect(exige({ proteccion_A: 30 })).toBe(false);
    expect(exige({ tension_V: 240 })).toBe(false);
    expect(exige({ uso: 'otro', proteccion_A: 50 })).toBe(true);
    expect(exige({ uso: 'otro', proteccion_A: 60 })).toBe(false);
    expect(exige({ uso: 'otro', fases: 3, tension_V: 208, proteccion_A: 100 })).toBe(true);
    expect(exige({ uso: 'otro', fases: 3, tension_V: 480, tensionTierra_V: 277, proteccion_A: 60 })).toBe(false);
  });
  it('aparatos con regla propia', () => {
    expect(numerales({ carga: 'ducha', lugares: [], tension_V: 240, proteccion_A: 30 })).toEqual(['Artículo 3.17.15, literal c']);
    expect(numerales({ carga: 'vehiculo', lugares: [], tension_V: 240, proteccion_A: 40 })).toEqual(['Artículo 3.17.7, literal l']);
    expect(numerales({ carga: 'lavavajillas', lugares: [] })).toEqual(['210.8(D)']);
    expect(exige({ carga: 'lavavajillas', uso: 'otro', lugares: [] })).toBe(false);
    expect(exige({ carga: 'alumbrado' })).toBe(false);
    expect(exige({ carga: 'alumbrado', lugares: ['gatera'] })).toBe(true);
  });
});

describe('si la protección que hay sirve', () => {
  const con = (p: Partial<PedidoTierra>) => proteccionTierra({ ...casa, ...p });
  it('sin nada no cumple; con GFCI en la toma sí', () => {
    expect(con({}).valor.estado).toBe('no-cumple');
    expect(con({ enToma: true })).toMatchObject({ valor: { estado: 'cumple' }, advertencias: [] });
  });
  it('un diferencial protege personas hasta 30 mA, y avisa que el GFCI de la NTC es de 6 mA', () => {
    expect(con({ diferencial_mA: 6 })).toMatchObject({ valor: { estado: 'cumple' }, advertencias: [] });
    expect(con({ diferencial_mA: 30 }).valor.estado).toBe('cumple');
    expect(con({ diferencial_mA: 30 }).advertencias[0]).toContain('6 mA');
    expect(con({ diferencial_mA: 100 }).valor.estado).toBe('no-cumple');
    expect(con({ diferencial_mA: 100 }).advertencias[0]).toContain('protege equipos');
  });
  it('donde no se exige, no hay veredicto', () => expect(con({ lugares: [] }).valor).toEqual({ exige: false, motivos: [], estado: undefined }));
});
