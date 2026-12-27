import { describe, expect, it } from 'vitest';
import { sampleProject } from '../../data/sampleProject';
import type { LvPoint } from '../../model/cadDevices';
import { memoria } from '../../docs/memoria';
import type { BuildingRoom, Project } from '../../types';
import { roomLighting, roomLightingDefaults } from '../roomLighting';
import { alumbradoDeProyecto } from './alumbradoProyecto';
import { lugarDeCuarto, usoDeCuarto } from './lugarCuarto';

/** Cuartos dibujados en el plano, con sus luminarias, frente a las tablas 3.2.2.6 a y 3.2.5 a del RETILAP. Cuentas a mano. */

const cuarto = (id: string, type: string, x0: number, y0: number, x1: number, y1: number, mas: Partial<BuildingRoom> = {}): BuildingRoom =>
  ({ id, name: id, type, buildingId: 'B', levelId: 'N1', areaM2: (x1 - x0) * (y1 - y0), outline: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], ...mas });
const PANEL = { id: 'pnl36', label: 'Panel', watts: 36, lumens: 3600 };
const luz = (id: string, x: number, y: number, mas: Partial<LvPoint> = {}): LvPoint => ({ id, type: 'ltg', feederId: 'F', buildingId: 'B', levelId: 'N1', x, y, luminaire: PANEL, ...mas });
const proyecto = (rooms: BuildingRoom[], lvPoints: LvPoint[]): Project => ({
  ...sampleProject, perfil: 'co', lvPoints, building: { buildings: [{ id: 'B', name: 'Torre', levels: [{ id: 'N1', name: 'Piso 1', kind: 'ground', heightM: 3.6 }] }], rooms }
});

describe('qué fila del RETILAP le toca a un cuarto', () => {
  it('sale del tipo de cuarto y se puede cambiar', () => {
    expect(lugarDeCuarto(cuarto('R', 'office', 0, 0, 8, 6))).toMatchObject({ ref: '26.2', minima_lux: 500 });
    expect(lugarDeCuarto(cuarto('R', 'office', 0, 0, 8, 6, { alumbrado: { lugar: '36.1' } })).nombre).toBe('Aula');
    expect(lugarDeCuarto(cuarto('R', 'bedroom', 0, 0, 3, 3)).ref).toBe('vivienda');
    expect(lugarDeCuarto(cuarto('R', 'un-tipo-propio', 0, 0, 3, 3)).ref).toBe('otro');
  });
  it('las zonas comunes de un edificio con viviendas tienen su propio VEEI', () => {
    const hall = cuarto('Hall', 'lobby', 0, 0, 5, 5);
    expect(usoDeCuarto(proyecto([hall], []), hall)).toBe('comunes');
    expect(usoDeCuarto(proyecto([hall, cuarto('Alcoba', 'bedroom', 6, 0, 9, 3)], []), hall)).toBe('comunesResidencial');
    expect(usoDeCuarto(proyecto([cuarto('Local', 'retail', 6, 0, 9, 3)], []), cuarto('Local', 'retail', 6, 0, 9, 3))).toBe('tiendas');
  });
  it('los valores de partida son los del RETILAP en Colombia y los de siempre en IEC', () => {
    const r = cuarto('R', 'lobby', 0, 0, 8, 6), p = proyecto([r], []);
    expect(roomLightingDefaults(p, r)).toMatchObject({ targetLux: 100, workPlaneM: 0, reflectance: '753' });
    expect(roomLightingDefaults(p, cuarto('R', 'office', 0, 0, 8, 6))).toMatchObject({ targetLux: 500, workPlaneM: 0.75 });
    expect(roomLightingDefaults({ ...p, perfil: undefined }, r)).toMatchObject({ targetLux: 200, workPlaneM: 0, reflectance: '533' });
    expect(roomLightingDefaults({ ...p, perfil: undefined }, cuarto('R', 'office', 0, 0, 8, 6))).toMatchObject({ targetLux: 500, workPlaneM: 0.85, reflectance: '533' });
  });
});

describe('alumbrado de los cuartos del plano', () => {
  // Oficina de 8 × 6 m, luminarias a 3 m: Hm = 2,25; K = 96 ÷ (2,25 × 28) = 1,524; FU = 0,70 + 0,0476 × 0,05 = 0,7024.
  const oficina = cuarto('Oficina', 'office', 0, 0, 8, 6), puntos = (n: number) => Array.from({ length: n }, (_, i) => luz(`L${i}`, 1 + (i % 4) * 2, 1 + Math.floor(i / 4) * 2));

  it('12 paneles en una oficina de 48 m²: 506 lux y VEEI de 1,78', () => {
    const [x] = alumbradoDeProyecto(proyecto([oficina], puntos(12))).cuartos, v = x.resultado.valor!;
    expect(x).toMatchObject({ luminarias: 12, area_m2: 48, utilizacionEstimada: true });
    expect(v.iluminancia_lux).toBeCloseTo((43200 * 0.70238 * 0.8) / 48, 1); // 505,7
    expect(v.veei).toBeCloseTo(1.78, 2); // 432 × 100 ÷ (48 × 505,7)
    expect(v).toMatchObject({ estado: 'cumple', diseno: 'basico' });
  });
  it('da lo mismo que la herramienta del plano al iluminar el cuarto', () => {
    const p = proyecto([oficina], []), r = roomLighting(oficina.outline!, { ...roomLightingDefaults(p, oficina), lumens: 3600, watts: 36 });
    const v = alumbradoDeProyecto(proyecto([oficina], r.points.map(([x, y], i) => luz(`P${i}`, x, y)))).cuartos[0].resultado.valor!;
    expect(v.iluminancia_lux).toBeCloseTo(r.achievedLux, 9);
  });
  it('si se borran dos, dice cuántos lux faltan', () => {
    const v = alumbradoDeProyecto(proyecto([oficina], puntos(10))).cuartos[0].resultado;
    expect(v.valor).toMatchObject({ estado: 'no-cumple', cumpleIluminancia: false });
    expect(v.advertencias[0]).toBe('No cumple la iluminancia mínima: da 421 lux y se piden 500. Faltan 79.');
  });
  it('usa lo que quedó guardado al iluminarlo: factor del fabricante, mantenimiento y lugar', () => {
    const r = { ...oficina, alumbrado: { lugar: '26.6', utilizacion: 0.6, mantenimiento: 0.7 } };
    const x = alumbradoDeProyecto(proyecto([r], puntos(12))).cuartos[0];
    expect(x).toMatchObject({ utilizacionEstimada: false, lugar: { nombre: 'Recepción' } });
    expect(x.resultado.valor!.iluminancia_lux).toBeCloseTo(378, 9); // 43.200 × 0,42 ÷ 48
  });
  it('una luz dentro de dos contornos es del más pequeño, y las de emergencia no cuentan', () => {
    const bano = cuarto('Baño', 'toilet', 0, 0, 2, 2), a = alumbradoDeProyecto(proyecto([oficina, bano], [luz('A', 1, 1), luz('B', 5, 5), luz('E', 5, 4, { emergency: 'fitting' }), luz('Otro piso', 5, 3, { levelId: 'N2' })]));
    expect(a.cuartos.map((x) => [x.cuarto.name, x.luminarias])).toEqual([['Oficina', 1], ['Baño', 1]]);
  });
  it('un cuarto con una luz sin lúmenes no se revisa, y se dice', () => {
    const a = alumbradoDeProyecto(proyecto([oficina], [...puntos(3), luz('X', 4, 5, { luminaire: undefined })]));
    expect(a.cuartos).toEqual([]);
    expect(a.sinFicha.map((r) => r.name)).toEqual(['Oficina']);
  });
  it('si la obra completa llega a 100 m², cada recinto pide diseño detallado', () => {
    const v = alumbradoDeProyecto(proyecto([oficina, cuarto('Local', 'retail', 10, 0, 20, 6)], puntos(12))).cuartos[0].resultado;
    expect(v.valor!.diseno).toBe('detallado');
    expect(v.advertencias.join(' ')).toContain('porque la obra tiene 100 m² o más');
  });
});

describe('capítulo de alumbrado en la memoria', () => {
  const oficina = cuarto('Oficina', 'office', 0, 0, 8, 6), alcoba = cuarto('Alcoba', 'bedroom', 20, 0, 23, 3);
  it('sale solo si hay luces en algún cuarto', () => {
    expect(memoria(proyecto([oficina], [])).capitulos.some((c) => c.id === 'alumbrado')).toBe(false);
  });
  it('trae una fila por recinto, los pasos del más exigido, las normas y lo que no cumple', () => {
    const m = memoria(proyecto([oficina, alcoba], [luz('A', 2, 2), luz('B', 6, 2), luz('C', 21, 1)]), { capitulos: ['alumbrado'] }), c = m.capitulos[0];
    expect(c.titulo).toBe('Alumbrado interior');
    expect(c.tablas[0].filas.map((f) => f[0])).toEqual(['Oficina, 48 m²', 'Alcoba, 9 m²']);
    expect(c.tablas[0].filas[0].slice(1, 3)).toEqual(['Oficina: lectura, escritura y computador. Uso: Administrativa en general', '2']);
    expect(c.tablas[0].filas[0][7]).toEqual({ texto: 'No cumple', estado: 'no-cumple' });
    expect(c.tablas[0].filas[1].slice(4)).toEqual(['Sin valor', expect.any(String), 'Sin valor', 'Sin exigencia']);
    expect(c.calculos.map((x) => x.titulo)).toEqual(['Alumbrado de Oficina']);
    expect(m.normas).toEqual([{ norma: 'RETILAP L3', edicion: 'Resolución 40286 de 2026', numerales: ['Tabla 3.2.2.6 a', '3.2.5', 'Tabla 3.2.5 a', '3.1.4.2'] }]);
    expect(m.pendientes[0]).toMatchObject({ donde: 'Alumbrado interior' });
    expect(m.pendientes.some((x) => x.texto.startsWith('No cumple la iluminancia mínima'))).toBe(true);
  });
});
