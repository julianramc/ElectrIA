import type { ClaseDemanda } from '../calc/co/demanda';
import { setPerfil } from '../calc/perfilActivo';
import { applyRecommendation, recommend } from '../calc/sizing';
import { nuevoEnColombia } from '../model/perfil';
import { addCircuit, updateCircuit } from '../model/schedule';
import { newProject, type Feeder, type PointType, type Project } from '../types';

/** Vivienda de ejemplo a 120/240 V con ocho circuitos. Las cargas y longitudes son datos de muestra; interruptores, calibres
 * y caídas los calcula el motor. El archivo ejemplos/vivienda-120-240.lvds es este mismo proyecto. */

type Circuito = { fase: 'R' | 'Y' | 'RYB'; via: number; uso: string; punto: PointType; cantidad: number; vatios: number; longitud_m: number; fp?: number; sinNeutro?: boolean; clase?: ClaseDemanda; gfci?: boolean };

const CIRCUITOS: Circuito[] = [
  { fase: 'R', via: 1, uso: 'Alumbrado zona social', punto: 'ltg', cantidad: 8, vatios: 100, longitud_m: 18 },
  { fase: 'R', via: 2, uso: 'Alumbrado alcobas', punto: 'ltg', cantidad: 7, vatios: 100, longitud_m: 22 },
  { fase: 'Y', via: 1, uso: 'Tomas sala y comedor', punto: 's15', cantidad: 8, vatios: 180, longitud_m: 20 },
  { fase: 'Y', via: 2, uso: 'Tomas alcobas', punto: 's15', cantidad: 8, vatios: 180, longitud_m: 24 },
  { fase: 'R', via: 3, uso: 'Tomas cocina', punto: 's15', cantidad: 3, vatios: 500, longitud_m: 10, clase: 'cocina', gfci: true },
  { fase: 'R', via: 4, uso: 'Lavadora y plancha', punto: 's15', cantidad: 1, vatios: 1500, longitud_m: 12, clase: 'lavanderia', gfci: true },
  { fase: 'RYB', via: 5, uso: 'Calentador de agua', punto: 'wh', cantidad: 1, vatios: 3500, longitud_m: 14, fp: 1, sinNeutro: true },
  { fase: 'RYB', via: 6, uso: 'Aire acondicionado', punto: 'sac', cantidad: 1, vatios: 1400, longitud_m: 16, fp: 0.85, sinNeutro: true }
];

export function viviendaEjemplo(): Project {
  setPerfil('co');
  const base = nuevoEnColombia(newProject('Vivienda de ejemplo'), '1f3h-120-240');
  let p: Project = {
    ...base,
    boards: [
      { id: 'MEDIDOR', name: 'Caja del medidor', kind: 'MDB', ratedCurrentA: 100, busbarMaterial: 'copper', location: 'Fachada', supply: { trafoKva: 25, trafoZPct: 3 } },
      { id: 'TD-1', name: 'Tablero de distribución', kind: 'DB', upstreamId: 'MEDIDOR', ratedCurrentA: 125, busbarMaterial: 'copper', location: 'Cocina' }
    ],
    feeders: []
  };
  for (const c of CIRCUITOS) {
    const r = addCircuit(p, 'TD-1', c.fase, c.via);
    p = c.sinNeutro ? { ...r.project, feeders: r.project.feeders.map((f) => (f.id === r.id ? { ...f, cores: 2 } : f)) } : r.project;
    p = updateCircuit(p, r.id, { room: c.uso, lengthM: c.longitud_m, powerFactor: c.fp ?? 0.95, loadItems: [{ name: c.uso, pointType: c.punto, quantity: c.cantidad, unitWatts: c.vatios }], ...(c.clase && { claseDemanda: c.clase }), ...(c.gfci && { tierra: { enToma: true } }) });
  }
  const acometida: Feeder = { id: 'ACOMETIDA', boardId: 'MEDIDOR', feedsBoardId: 'TD-1', name: 'Tablero de distribución', loadKw: 0, demandFactor: 1, powerFactor: 0.95, lengthM: 12, cableCsaMm2: 33.62, cores: 3, breakerRatingA: 70, breakerIcuKa: 10, breakerType: 'C' };
  p = { ...p, feeders: [acometida, ...p.feeders] };
  return { ...p, feeders: p.feeders.map((f) => (f === acometida ? applyRecommendation(f, recommend(p, f, 'optimise')) : f)) };
}
