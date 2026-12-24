import type { Feeder, Project } from '../../types';
import { evaluateFeeder } from '../electrical';
import { memoized } from '../network';
import { instantaneousNoTripA, upstreamBreakers } from '../protection';
import type { Resultado } from '../resultado';
import { coordinar, type Coordinacion } from './coordinacion';

export interface ParCoordinado { arriba: Feeder; abajo: Feeder; resultado: Resultado<Coordinacion | null> }

/** Cada interruptor del proyecto con el que tiene encima. */
export const paresCoordinados = (project: Project): ParCoordinado[] => memoized(project, 'coordinacion:pares', () => project.feeders.flatMap((abajo) => {
  const arriba = abajo.generation ? undefined : upstreamBreakers(project, abajo)[0];
  if (!arriba) return [];
  return [{ arriba, abajo, resultado: coordinar({ arriba_A: arriba.breakerRatingA, abajo_A: abajo.breakerRatingA, sinDisparo_A: instantaneousNoTripA(arriba), falla_A: evaluateFeeder(project, abajo).breakerFaultKA * 1000 }) }];
}));
