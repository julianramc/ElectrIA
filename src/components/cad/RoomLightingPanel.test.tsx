// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { sampleProject } from '../../data/sampleProject';
import type { BuildingRoom, Project } from '../../types';
import RoomLightingPanel, { alumbradoGuardado, lightingOf, LUX_START, type LuxSettings } from './RoomLightingPanel';

/** En Colombia los lux y el VEEI salen del RETILAP (Resolución 40286 de 2026, Libro 3); en perfil IEC, de los tipos de cuarto de siempre. */
const cuarto: BuildingRoom = { id: 'R1', name: 'Oficina', type: 'office', buildingId: '', levelId: '', areaM2: 48, outline: [[0, 0], [8, 0], [8, 6], [0, 6]] };
const co: Project = { ...sampleProject, perfil: 'co' }, panel36: LuxSettings = { ...LUX_START, lum: 'pnl36' };
const panel = (p: Project, s = panel36) => renderToStaticMarkup(<RoomLightingPanel project={p} room={cuarto} lit={lightingOf(p, cuarto, s)} settings={s} onSettings={() => {}} circuits={[]} feederId="" onFeeder={() => {}} onPlace={() => {}} onCancel={() => {}} />);

describe('iluminación de un cuarto en el plano', () => {
  it('en perfil Colombia compara los lux y el VEEI con el RETILAP', () => {
    const t = panel(co);
    expect(t).toContain('Lux que buscas (mínimo 500)');
    expect(t).toMatch(/Mínimo 500 lux.*Máximo 3/);
    expect(t).toMatch(/ed-sello[^>]*>.*Cumple/);
    expect(t).toContain('Falta el diseño básico');
    expect(t).not.toContain('Valores típicos');
  });
  it('un aula, una sala con otro uso y un valor más bajo que el mínimo', () => {
    expect(lightingOf(co, cuarto, { ...panel36, lugar: '35.1' }).input).toMatchObject({ targetLux: 300, workPlaneM: 0.75, reflectance: '753' });
    expect(panel(co, { ...panel36, lugar: '26.5.1' })).toContain('Máximo 8');
    expect(panel(co, { ...panel36, lux: '300' })).toContain('No cumple la iluminancia mínima');
  });
  it('en la vivienda no dice que cumple ni que no: no hay exigencia', () => {
    const t = panel(co, { ...panel36, lugar: 'vivienda' });
    expect(t).not.toMatch(/ed-sello|Falta el diseño|Uso, para el máximo/);
  });
  it('guarda en el cuarto lo que se usó para ponerlas', () => {
    expect(alumbradoGuardado(co, cuarto, panel36)).toEqual({ lugar: '26.2', altura_m: 2.8, plano_m: 0.75, reflectancias: '753', mantenimiento: 0.8 });
    expect(alumbradoGuardado(co, cuarto, { ...panel36, lugar: '29.3', uso: 'salones', lux: '250', uf: '0.6', mf: '0.7' })).toMatchObject({ lugar: '29.3', uso: 'salones', propia_lux: 250, utilizacion: 0.6, mantenimiento: 0.7 });
  });
  it('en perfil IEC nada cambia: 500 lux, plano a 0,85 m y reflectancias 0,5, 0,3 y 0,2', () => {
    expect(panel(sampleProject)).not.toMatch(/RETILAP|VEEI|ed-/);
    const { input, result } = lightingOf(sampleProject, cuarto, panel36);
    expect(input).toMatchObject({ targetLux: 500, workPlaneM: 0.85, reflectance: '533' });
    expect(result).toEqual(lightingOf(sampleProject, cuarto, { ...panel36, refl: '533' }).result);
  });
});
