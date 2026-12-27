// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { sampleProject } from '../../data/sampleProject';
import type { BuildingRoom, Project } from '../../types';
import RoomLightingPanel, { lightingOf, LUX_START } from './RoomLightingPanel';

/** Los lux de cada tipo de cuarto son valores de muestra (DEFAULT_ROOM_TYPES en src/calc/building.ts): en Colombia el panel lo dice. */
const cuarto: BuildingRoom = { id: 'R1', name: 'Oficina', type: 'office', buildingId: '', levelId: '', areaM2: 48, outline: [[0, 0], [8, 0], [8, 6], [0, 6]] } as unknown as BuildingRoom;
const panel = (p: Project) => renderToStaticMarkup(<RoomLightingPanel project={p} room={cuarto} lit={lightingOf(p, cuarto, LUX_START)} settings={LUX_START} onSettings={() => {}} circuits={[]} feederId="" onFeeder={() => {}} onPlace={() => {}} onCancel={() => {}} />);

describe('iluminación de un cuarto en el plano', () => {
  it('en perfil Colombia dice que los lux no son los del RETILAP', () => {
    expect(panel({ ...sampleProject, perfil: 'co' })).toMatch(/Valores típicos.*valores de muestra, no los del RETILAP/);
  });
  it('en perfil IEC no sale la etiqueta', () => {
    expect(panel(sampleProject)).not.toMatch(/ed-criterio|RETILAP/);
  });
  it('la etiqueta no cambia el cálculo: los mismos 500 lux y las mismas luminarias', () => {
    const co = lightingOf({ ...sampleProject, perfil: 'co' }, cuarto, LUX_START), iec = lightingOf(sampleProject, cuarto, LUX_START);
    expect(co.input.targetLux).toBe(500);
    expect(co.result).toEqual(iec.result);
  });
});
