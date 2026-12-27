import { polygonArea } from '../../model/cadBoundary';
import { inside } from '../../model/cadMeasure';
import type { AlumbradoCuarto, BuildingRoom, Project } from '../../types';
import { buildingInfoOf } from '../building';
import { estimateUf } from '../lighting';
import type { Resultado } from '../resultado';
import { roomIndexOf, roomLightingDefaults } from '../roomLighting';
import { alumbrado, type Alumbrado, type Lugar } from './iluminacion';
import { lugarDeCuarto, usoDeCuarto } from './lugarCuarto';

/** El alumbrado de los cuartos del plano frente al RETILAP: cuenta las luminarias que quedaron puestas dentro de cada cuarto, aunque se hayan movido o borrado
 * después de iluminarlo, con lo que se escogió al ponerlas. */

export interface CuartoIluminado { cuarto: BuildingRoom; lugar: Lugar; luminarias: number; area_m2: number; utilizacionEstimada: boolean; resultado: Resultado<Alumbrado | null> }
export interface AlumbradoProyecto {
  cuartos: CuartoIluminado[];
  /** Cuartos con luces puestas a mano, sin lúmenes ni vatios: no se pueden revisar. */
  sinFicha: BuildingRoom[];
}

const conContorno = (r: BuildingRoom): r is BuildingRoom & { outline: [number, number][] } => (r.outline?.length ?? 0) >= 3;
const perimetro_m = (o: [number, number][]) => o.reduce((s, q, i) => s + Math.hypot(o[(i + 1) % o.length][0] - q[0], o[(i + 1) % o.length][1] - q[1]), 0);

/** El factor de utilización del cuarto: el del fabricante, o el estimado con el índice del local y las reflectancias. */
function utilizacionDe(p: Project, r: BuildingRoom & { outline: [number, number][] }, area_m2: number): { valor: number; estimada: boolean } {
  const a: AlumbradoCuarto = r.alumbrado ?? {}, d = roomLightingDefaults(p, r);
  if (a.utilizacion) return { valor: a.utilizacion, estimada: false };
  const alto_m = (a.altura_m ?? d.ceilingM - d.suspensionM) - (a.plano_m ?? d.workPlaneM);
  return { valor: alto_m > 0 ? estimateUf(roomIndexOf(area_m2, perimetro_m(r.outline), alto_m), a.reflectancias ?? d.reflectance) : NaN, estimada: true };
}

export function alumbradoDeProyecto(p: Project): AlumbradoProyecto {
  const cuartos = buildingInfoOf(p).rooms.filter(conContorno).map((r) => ({ r, area_m2: Math.abs(polygonArea(r.outline)) })).sort((a, b) => a.area_m2 - b.area_m2);
  const luces = (p.lvPoints ?? []).filter((d) => d.type === 'ltg' && !d.emergency), por = new Map<string, typeof luces>();
  // Una luz dentro de dos contornos es del más pequeño: el baño y no la habitación que lo encierra.
  for (const d of luces) {
    const x = cuartos.find(({ r }) => r.buildingId === d.buildingId && r.levelId === d.levelId && inside([d.x, d.y], r.outline));
    if (x) por.set(x.r.id, [...(por.get(x.r.id) ?? []), d]);
  }
  const obra = new Map<string, number>();
  for (const { r, area_m2 } of cuartos) if (lugarDeCuarto(r).ref !== 'vivienda') obra.set(r.buildingId, (obra.get(r.buildingId) ?? 0) + area_m2 * (r.count ?? 1));
  const salida: AlumbradoProyecto = { cuartos: [], sinFicha: [] };
  for (const { r, area_m2 } of [...cuartos].sort((a, b) => buildingInfoOf(p).rooms.indexOf(a.r) - buildingInfoOf(p).rooms.indexOf(b.r))) {
    const suyas = por.get(r.id);
    if (!suyas) continue;
    if (suyas.some((d) => !d.luminaire || !(d.luminaire.lumens > 0) || !(d.luminaire.watts > 0))) { salida.sinFicha.push(r); continue; }
    const u = utilizacionDe(p, r, area_m2), suma = (de: 'lumens' | 'watts') => suyas.reduce((s, d) => s + d.luminaire![de], 0);
    salida.cuartos.push({
      cuarto: r, lugar: lugarDeCuarto(r), luminarias: suyas.length, area_m2, utilizacionEstimada: u.estimada,
      resultado: alumbrado({
        lugar: lugarDeCuarto(r).ref, uso: usoDeCuarto(p, r), area_m2, flujo_lm: suma('lumens'), potencia_W: suma('watts'), utilizacion: u.valor,
        mantenimiento: r.alumbrado?.mantenimiento ?? roomLightingDefaults(p, r).mf, propia_lux: r.alumbrado?.propia_lux, areaObra_m2: obra.get(r.buildingId)
      })
    });
  }
  return salida;
}
