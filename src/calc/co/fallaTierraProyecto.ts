import type { Feeder, Project } from '../../types';
import { feederVoltageV } from '../boardVoltage';
import { rcdOf } from '../earthing';
import { boardOf, memoized } from '../network';
import type { Resultado } from '../resultado';
import { entreFases, esTrifilar, faseNeutro_V } from '../sistema';
import { claseDe } from './demandaTablero';
import { proteccionTierra, type CargaTierra, type LugarTomas, type ProteccionTierra, type UsoInstalacion } from './fallaTierra';

/** La protección contra falla a tierra de cada circuito del proyecto. */

/** Lo que el usuario fija. Lo que falta se sugiere por el nombre del circuito. */
export interface TierraElegida { carga?: CargaTierra; lugares?: LugarTomas[]; /** GFCI en el tomacorriente. */ enToma?: boolean }

const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PALABRAS: [LugarTomas, RegExp][] = [
  ['bano', /\bbanos?\b/], ['cocina', /\bcocina\b/], ['lavaplatos', /\blavaplatos\b/], ['lavanderia', /\b(lavanderia|lavadora|(zona|patio) de ropas|ropas)\b/],
  ['exterior', /\b(exterior(es)?|patios?|jardin(es)?|antejardin|terrazas?|balcon(es)?|fachada|porton|bbq)\b/], ['azotea', /\b(azotea|cubierta)\b/], ['garaje', /\b(garajes?|parqueaderos?)\b/], ['sotano', /\bsotanos?\b/], ['vestidor', /\bvestidor(es)?\b|\bvestier\b/]
];
const APARATOS: [CargaTierra, RegExp][] = [['ducha', /\bduchas?\b/], ['lavavajillas', /\blavavajillas\b|\blavaplatos electrico\b/], ['vehiculo', /\bvehiculos?\b.*\belectricos?\b|\bcargador(es)?\b.*\b(carro|vehiculo|auto)s?\b/]];

const texto = (f: Feeder) => sinTildes([f.name, f.room, f.remarks, ...(f.loadItems ?? []).map((i) => i.name)].filter(Boolean).join(' · '));

export const usoDe = (project: Project): UsoInstalacion =>
  project.usoInstalacion ?? (project.boards.some((b) => b.demanda?.uso && b.demanda.uso !== 'vivienda') ? 'otro' : 'vivienda');

export interface DatosTierra { carga: CargaTierra; lugares: LugarTomas[]; /** Salió del nombre del circuito, no del usuario. */ sugerido: boolean }

export function datosTierra(project: Project, f: Feeder): DatosTierra {
  const t = texto(f), clase = claseDe(f, boardOf(project, f.boardId)), e = f.tierra ?? {};
  const carga = e.carga ?? APARATOS.find(([id, r]) => r.test(t) && (id !== 'ducha' || clase === 'fijo' || clase === 'otro'))?.[0] ?? (f.loadType === 'ev' || clase === 'vehiculo' ? 'vehiculo'
    : clase === 'tomas' || clase === 'cocina' || clase === 'lavanderia' ? 'tomas' : clase === 'alumbrado' ? 'alumbrado' : 'otra');
  const lugares = e.lugares ?? PALABRAS.filter(([id, r]) => r.test(t) || (id === 'cocina' && clase === 'cocina') || (id === 'lavanderia' && clase === 'lavanderia')).map(([id]) => id);
  return { carga, lugares, sugerido: !e.carga && !e.lugares };
}

/** undefined: no es un circuito de carga. */
export function tierraCircuito(project: Project, f: Feeder): { datos: DatosTierra; resultado: Resultado<ProteccionTierra> } | undefined {
  if (project.perfil !== 'co' || f.feedsBoardId || f.generation || f.kvar) return undefined;
  const datos = datosTierra(project, f), linea_V = feederVoltageV(project, f), tierra_V = faseNeutro_V(project, linea_V);
  const deLinea = esTrifilar(project) ? entreFases(project, f) : f.cores >= 3 || f.phase === 'RYB';
  return {
    datos,
    resultado: proteccionTierra({
      ...datos, uso: usoDe(project), fases: !esTrifilar(project) && f.cores >= 3 ? 3 : 1, tension_V: deLinea ? linea_V : tierra_V, tensionTierra_V: tierra_V,
      proteccion_A: f.breakerRatingA, enToma: f.tierra?.enToma, diferencial_mA: rcdOf(project, f)
    })
  };
}

/** Los circuitos que la exigen, primero los que no la tienen. */
export const tierraExigida = (project: Project): { f: Feeder; resultado: Resultado<ProteccionTierra> }[] => memoized(project, 'tierra:exigida', () => project.feeders
  .flatMap((f) => { const t = tierraCircuito(project, f); return t?.resultado.valor.exige ? [{ f, resultado: t.resultado }] : []; })
  .sort((a, b) => +(a.resultado.valor.estado === 'cumple') - +(b.resultado.valor.estado === 'cumple')));
