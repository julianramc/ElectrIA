import { tr } from '../idioma';
import type { Board, Project } from '../types';
import { boardVoltageV } from './boardVoltage';
import { gridSourceOf } from './electrical';

/** Transformer voltages, tap and the usual pick-list values (the board form and Project settings suggest them). */
export const MV_VOLTAGES_KV = [3.3, 6.6, 11, 13.8, 22, 33];
/** Tensiones de la red de media de EPM: con ellas empieza y elige un proyecto en perfil Colombia. */
export const MT_COLOMBIA_KV = [13.2, 33, 44];
export const LV_VOLTAGES_V = [208, 380, 400, 415, 433, 480, 690];
export const TAP_STEPS_PCT = [-5, -2.5, 0, 2.5, 5];
export const VECTOR_GROUPS = ['Dyn11', tr('Dyn5'), 'YNd11', tr('Yyn0'), tr('Dzn0')];

/** Media tensión de partida: 11 kV, y 13,2 kV en Colombia. */
export const mvDefaultKv = (project: Pick<Project, 'perfil'>): number => (project.perfil === 'co' ? MT_COLOMBIA_KV[0] : 11);
/** The MV voltages a pick list offers. */
export const mvVoltagesKv = (project: Pick<Project, 'perfil'>): number[] => (project.perfil === 'co' ? MT_COLOMBIA_KV : MV_VOLTAGES_KV);

/** Primary voltage of a main board's transformer, kV: its own value, else its grid source's, else mvDefaultKv. */
export function transformerPrimaryKv(project: Project, board: Board): number {
  const own = board.sourcePrimaryKv;
  if (own !== undefined && Number.isFinite(own) && own > 0) return own;
  const kv = gridSourceOf(project, board)?.kv;
  return kv && kv > 0 ? kv : mvDefaultKv(project);
}

/** No-load secondary voltage on the set tap as a % above (+) or below (−) nominal: (1 / (1 + tap/100) − 1) × 100.
 * Tap −2.5 % → +2.56 %; 0 → 0. */
export function tapBoostPct(board: Pick<Board, 'sourceTapPct'>): number {
  const t = board.sourceTapPct;
  return t !== undefined && Number.isFinite(t) && t !== 0 && t > -100 ? (1 / (1 + t / 100) - 1) * 100 : 0;
}

/** 'step-down' when the primary voltage is above the secondary (the project's LV voltage), 'step-up' when below. */
export function transformerKind(project: Project, board: Board): 'step-down' | 'step-up' {
  return transformerPrimaryKv(project, board) * 1000 >= boardVoltageV(project, board.id) ? 'step-down' : 'step-up';
}
