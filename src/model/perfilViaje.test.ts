import { afterEach, expect, it } from 'vitest';
import { cables } from '../calc/cableTable';
import { setPerfil } from '../calc/perfilActivo';
import { sampleProject } from '../data/sampleProject';
import type { Project } from '../types';
import { cambiarPerfil, cambiarSistema } from './perfil';
import { refreshBoard } from './schedule';
import { startSamples } from './startSamples';

afterEach(() => setPerfil(undefined));

/** Lo que hace la app al guardar los ajustes: vuelve a dimensionar los circuitos automáticos. */
const guardar = (p: Project) => { setPerfil(p.perfil); return p.boards.reduce((q, b) => refreshBoard(q, b.id), p); };

it('los circuitos automáticos pasan a AWG y al volver a IEC recuperan exactamente sus tamaños', () => {
  let cambiados = 0;
  for (const p of [sampleProject, ...startSamples().map((s) => s.project)]) for (const id of ['1f3h-120-240', '3f4h-120-208'] as const) {
    const iec = guardar(p);
    const co = guardar(cambiarSistema(cambiarPerfil(iec, 'co'), id));
    const nuevos = co.feeders.filter((f, i) => f.cableCsaMm2 !== iec.feeders[i].cableCsaMm2);
    expect(nuevos.every((f) => cables().some((c) => c.csaMm2 === f.cableCsaMm2))).toBe(true);
    cambiados += nuevos.length;
    expect(guardar(cambiarPerfil(co, 'iec')).feeders).toEqual(iec.feeders);
  }
  expect(cambiados).toBeGreaterThan(0);
});
