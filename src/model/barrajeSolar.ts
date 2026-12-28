import { boardVoltageV } from '../calc/boardVoltage';
import { barrajeSolar, type BarrajeSolar } from '../calc/co/barrajeSolar';
import { designCurrentA } from '../calc/electrical';
import { disenoFv } from '../calc/fv/proyecto';
import { boardOf, feedersOn } from '../calc/network';
import type { Resultado } from '../calc/resultado';
import { fasesDe, faseUnica, type Fase } from '../calc/sistema';
import { boardDemandA, boardsInSupplyOrder } from '../calc/summary';
import type { Board, Feeder, Project } from '../types';
import { pvToSld } from './pvFeeder';

/** Los barrajes por los que pasa la energía de las fuentes del proyecto, del tablero donde entran hasta el primero: la NTC 2050
 * pide revisar cada equipo que quede alimentado por la red y por la fuente. Aquí solo se juntan los datos; la cuenta está en calc/co/barrajeSolar. */
export interface BarrajeDeTablero {
  board: Board;
  resultado: Resultado<BarrajeSolar | null>;
  principal_A?: number;
  /** El circuito que alimenta el tablero, cuando es su interruptor el que protege el barraje. */
  alimentador?: Feeder;
  /** Por dónde entra la fuente a este barraje: su propio interruptor o el de un tablero de más abajo. */
  entradas: string[];
  /** Un tablero de una sola salida, como la caja de un medidor, sin barraje escrito: 705.12(B) habla de equipos que alimentan varios circuitos. */
  soloPaso: boolean;
}

/** El proyecto con la conexión solar que muestra la página Solar, esté o no en el unifilar. */
function conDisenoSolar(p: Project): Project {
  if (!p.pv) return p;
  const { pv, r } = disenoFv(p), destino = pv.boardId ?? boardsInSupplyOrder(p)[0]?.id;
  const x = destino ? pvToSld(p, pv, r, destino) : null;
  return x && !x.unresolved ? x.project : p;
}

const menor = (xs: (number | undefined)[]) => { const v = xs.filter((x): x is number => !!x && x > 0); return v.length ? Math.min(...v) : undefined; };
const calculados = new WeakMap<Project, BarrajeDeTablero[]>();

export function barrajesConFuente(proyecto: Project): BarrajeDeTablero[] {
  const hecho = calculados.get(proyecto);
  if (hecho) return hecho;
  const p = conDisenoSolar(proyecto), fases = fasesDe(p), suma = new Map<string, { fase: Record<Fase, number>; entradas: Set<string> }>();
  for (const f of p.feeders) {
    if (!f.generation || f.feedsBoardId) continue;
    const i_A = designCurrentA({ ...f, demandFactor: 1 }, p), unica = faseUnica(p, f), vistos = new Set<string>();
    // Sin fase escrita se cuenta en todas: es lo más exigente.
    let corriente = Object.fromEntries((['R', 'Y', 'B'] as const).map((x) => [x, fases.includes(x) && (!unica || unica === x) ? i_A : 0])) as Record<Fase, number>, entrada = f.id;
    for (let b = boardOf(p, f.boardId); b && !vistos.has(b.id); ) {
      vistos.add(b.id);
      const s = suma.get(b.id) ?? { fase: { R: 0, Y: 0, B: 0 }, entradas: new Set<string>() };
      for (const x of fases) s.fase[x] += corriente[x];
      s.entradas.add(entrada); suma.set(b.id, s);
      const arriba = b.upstreamId ? boardOf(p, b.upstreamId) : undefined;
      if (!arriba) break;
      const v = boardVoltageV(p, b.id), va = boardVoltageV(p, arriba.id);
      // Al pasar por un transformador la corriente cambia con la tensión y se reparte de otra forma: se toma la mayor en todas las fases.
      if (Math.abs(v - va) > 1) { const m = Math.max(corriente.R, corriente.Y, corriente.B) * v / va; corriente = { R: m, Y: m, B: m }; }
      const abajo = b.id;
      entrada = feedersOn(p, arriba.id).find((x) => x.feedsBoardId === abajo)?.id ?? abajo; b = arriba;
    }
  }
  const lista = boardsInSupplyOrder(p).filter((b) => suma.has(b.id)).reverse().map((b): BarrajeDeTablero => {
    const { fase, entradas } = suma.get(b.id)!, circuitos = feedersOn(p, b.id), alimentador = p.feeders.find((f) => f.feedsBoardId === b.id && f.boardId === b.upstreamId);
    const propio = menor([b.ratedCurrentA, b.upstreamId ? undefined : b.supply?.ratingA]), principal_A = menor([propio, alimentador?.breakerRatingA]);
    const demanda = boardDemandA(p, b.id);
    return {
      board: b, principal_A, entradas: [...entradas], soloPaso: circuitos.length === 1 && !b.barraje?.corriente_A,
      ...(alimentador && principal_A === alimentador.breakerRatingA ? { alimentador } : {}),
      resultado: barrajeSolar({
        barraje_A: b.barraje?.corriente_A ?? NaN, principal_A: principal_A ?? NaN, salida_A: Math.max(fase.R, fase.Y, fase.B), lugar: b.barraje?.lugarFuente,
        interruptores_A: circuitos.map((f) => f.breakerRatingA), ...(demanda > 0 ? { demanda_A: demanda } : {})
      })
    };
  });
  calculados.set(proyecto, lista);
  return lista;
}

/** Guarda lo que se sabe del barraje de un tablero, sin dejar un campo vacío en el archivo. */
export function cambiarBarraje(p: Project, id: string, cambio: Partial<NonNullable<Board['barraje']>>): Project {
  return {
    ...p, boards: p.boards.map((b) => {
      if (b.id !== id) return b;
      const { barraje, ...resto } = b, x = Object.fromEntries(Object.entries({ ...barraje, ...cambio }).filter(([, v]) => v !== undefined));
      return Object.keys(x).length ? { ...resto, barraje: x } : resto;
    })
  };
}
