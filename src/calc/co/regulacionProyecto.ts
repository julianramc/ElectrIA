import { lvSupplied, supplyIncomerFeeder, type Feeder, type Project } from '../../types';
import { upstreamVoltageDropPct, voltageDropPct } from '../electrical';
import { vdPath, vdRow } from '../voltageDrop';
import { memoized } from '../network';
import type { Resultado } from '../resultado';
import { regulacion, type LimiteId, type LimiteVerificado, type Regulacion, type TipoTramo, type Tramo } from './regulacion';

/** Los tramos de un proyecto, con las caídas que ya calcula el motor (src/calc/voltageDrop.ts). */

/** El cable que llega de la red al primer tablero, si ese tablero lo tiene escrito. */
const acometidaDelSuministro = (project: Project, raizId: string): Feeder | undefined => {
  const b = project.boards.find((x) => x.id === raizId);
  return b && supplyIncomerFeeder(b);
};

/** Sin escogerlo: el único cable que sale del primer tablero, cuando ese tablero es solo la caja del medidor. Con
 * transformador propio la acometida es de media tensión, y si el tablero ya trae el cable de la red, ese es la acometida. */
function esAcometidaPorDefecto(project: Project, f: Feeder): boolean {
  const b = project.boards.find((x) => x.id === f.boardId);
  if (!b || b.upstreamId || !f.feedsBoardId || (b.sourceKva && !lvSupplied(b)) || acometidaDelSuministro(project, b.id)) return false;
  return project.feeders.every((x) => x === f || x.id === f.id || x.boardId !== b.id || x.generation);
}

export function tipoTramo(project: Project, f: Feeder): TipoTramo {
  if (!f.feedsBoardId) return 'ramal';
  return f.tramo ?? (esAcometidaPorDefecto(project, f) ? 'acometida' : 'alimentador');
}

/** De la red a la carga. Un electroducto entre dos cables se suma al que sale de él. */
export function tramosDe(project: Project, f: Feeder): Tramo[] {
  const camino = vdPath(project, f), raiz = camino[0].from.id, red = acometidaDelSuministro(project, raiz);
  const tramos: Tramo[] = red ? [{ tipo: 'acometida', nombre: `Red a ${raiz}`, caida_pct: voltageDropPct(red, project) }] : [];
  let previa_pct = upstreamVoltageDropPct(project, raiz);
  for (const r of camino) {
    tramos.push({ tipo: tipoTramo(project, r.feeder), nombre: `${r.from.id} a ${r.toName}`, caida_pct: r.totalPct - previa_pct });
    previa_pct = r.totalPct;
  }
  return tramos;
}

export const regulacionCircuito = (project: Project, f: Feeder): Resultado<Regulacion | null> => regulacion(tramosDe(project, f));

export interface PeorCaso extends LimiteVerificado { f: Feeder }

/** El circuito más exigido frente a cada límite. */
export const peoresCasos = (project: Project): PeorCaso[] => memoized(project, 'regulacion:peores', () => {
  const peores = new Map<LimiteId, PeorCaso>();
  for (const f of project.feeders) {
    if (f.generation) continue;
    for (const l of regulacionCircuito(project, f).valor?.limites ?? []) if (l.caida_pct > (peores.get(l.id)?.caida_pct ?? -Infinity)) peores.set(l.id, { ...l, f });
  }
  return (['acometida', 'interior', 'alimentador', 'ramal'] as const).flatMap((id) => peores.get(id) ?? []);
});

/** Circuitos que pasan de un máximo del RETIE que el límite del proyecto no muestra: la acometida siempre, porque su 3 % es
 * aparte, y lo de adentro solo si el proyecto usa un límite mayor que el del RETIE. */
export const regulacionPorRevisar = (project: Project): PeorCaso[] => (project.perfil !== 'co' ? [] : peoresCasos(project)
  .filter((c) => c.obligatorio && c.estado !== 'cumple' && (c.id === 'acometida' || vdRow(project, c.f).totalPct <= project.vdLimitPct)));
