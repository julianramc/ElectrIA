import { PFC_CALC_DEFAULT } from '../../src/calc/pfcCalc';
import { CONTAINMENT_DEFAULT } from '../../src/calc/containment';
import { emptyTrayPlan } from '../../src/calc/cableTray';
import { PV_DEFAULTS } from '../../src/calc/solar';
import { UPS_DEFAULTS } from '../../src/calc/ups';
import { sampleProject } from '../../src/data/sampleProject';
import { cambiarPerfil, cambiarSistema } from '../../src/model/perfil';
import type { Project } from '../../src/types';

/** La torre de muestra en perfil Colombia, a 120/208 V, con algo escrito en cada estudio para que todos sus documentos se puedan sacar. */
export const torreColombia = (cambios: Partial<Project> = {}): Project => {
  const p = cambiarSistema(cambiarPerfil(sampleProject, 'co'), '3f4h-120-208');
  return {
    ...p, name: 'Torre', pfcCalc: PFC_CALC_DEFAULT, containmentCalc: CONTAINMENT_DEFAULT, pv: PV_DEFAULTS,
    upsSystems: [{ ...UPS_DEFAULTS, id: 'u', name: 'UPS-1', loads: [{ id: 'a', name: 'Servidores', qty: 10, w: 1000, pf: 0.9 }] }],
    substations: [{ id: 's', name: 'SS-1', type: 'conventional', transformers: 2 }],
    lightning: { lengthM: 30, widthM: 20, heightM: 24, method: 'sphere', lpsClass: 'II', sphereRadiusM: 30, rodHeightM: 2, downSpacingM: 10 },
    trays: { ...emptyTrayPlan(), routes: [{ id: 'r', name: 'A', lengthM: 20, cables: [{ id: 'c', cores: 4, csaMm2: 53.49, qty: 2 }] }] },
    building: { buildings: [{ id: 'b1', name: 'Torre A', levels: [{ id: 'g', name: 'Piso 1', kind: 'ground', grossAreaM2: 400 }] }], rooms: [] }, ...cambios
  } as unknown as Project;
};
