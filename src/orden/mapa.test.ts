import { describe, expect, it } from 'vitest';
import { CRITERIO_VISTA, ocultaEn } from '../model/criterio';
import type { MainView } from '../views';
import { buscarHerramienta, conPasos, LUGARES, MAS, nombreDe, PASOS, rutaDe, SOLO_IEC } from './mapa';

const VISTAS = Object.keys(CRITERIO_VISTA) as MainView[];
const sitios: MainView[] = [...LUGARES.map((l) => l.vista), ...PASOS.flatMap((p) => p.pestanas.map((t) => t.vista)), ...MAS.flatMap((g) => g.herramientas.map((h) => h.vista)), ...SOLO_IEC, 'mas'];

describe('el orden de cinco pasos', () => {
  it('cada pantalla de la app está en un solo sitio', () => {
    expect([...sitios].sort()).toEqual([...VISTAS].sort());
  });
  it('lo que queda por fuera es lo que ya se oculta en Colombia', () => {
    expect(VISTAS.filter((v) => ocultaEn({ perfil: 'co' }, v))).toEqual(SOLO_IEC);
  });
  it('son cinco lugares y cinco pasos, numerados', () => {
    expect(LUGARES).toHaveLength(5);
    expect(PASOS.map((p) => p.numero)).toEqual([1, 2, 3, 4, 5]);
    for (const p of PASOS) expect(p.pestanas.length, p.nombre).toBeLessThanOrEqual(6);
  });
  it('dice cómo se llega a cada pantalla', () => {
    expect(rutaDe('acometida')).toBe('Paso 3, Unifilar › Acometida');
    expect(rutaDe('cargas')).toBe('Paso 2, Cargas');
    expect(rutaDe('ups')).toBe('Más herramientas › Otros estudios › UPS y baterías');
    expect(rutaDe('consulta')).toBe('RETIE, en la barra de la app');
    expect(rutaDe('substation-area')).toBeUndefined();
    for (const v of VISTAS.filter((x) => !SOLO_IEC.includes(x))) expect(nombreDe(v), v).not.toBe('');
  });
  it('busca por nombre, por uso y sin tildes', () => {
    const nombres = (t: string) => buscarHerramienta(t).flatMap((g) => g.herramientas.map((h) => h.vista));
    expect(nombres('pararrayos')).toEqual(['lightning']);
    expect(nombres('energia')).toEqual([]);
    expect(nombres('rotulo')).toContain('titleblock');
    expect(nombres('planta')).toContain('sizing');
    expect(nombres('')).toHaveLength(MAS.reduce((n, g) => n + g.herramientas.length, 0));
  });
  it('un proyecto IEC y un estudio suelto siguen con la cinta', () => {
    expect(conPasos({ perfil: 'co' })).toBe(true);
    expect(conPasos({})).toBe(false);
    expect(conPasos({ perfil: 'co', purpose: 'shortCircuit' })).toBe(false);
  });
});
