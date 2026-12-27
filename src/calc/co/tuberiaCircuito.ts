import { needsFireRated } from '../../model/cableTypes';
import type { Feeder, Project } from '../../types';
import { cpcOf } from '../cableTable';
import type { Resultado } from '../resultado';
import { calibreDe } from './cables';
import { grupoDe, tramoPropio_m } from './tuberiaCompartida';
import { AISLAMIENTOS, llenadoTuberia, tuberia, tuberiaMinima, type Aislamiento, type GrupoConductores, type Llenado, type TipoTuberia } from './tuberia';

/** La tubería propia de cada circuito. La que comparte con otros está en canalizacionProyecto. */

/** Lo que el usuario fija de la tubería. Lo que falta sale de los valores por defecto. */
export interface TuberiaElegida {
  tipo?: TipoTuberia;
  /** Ausente: el tamaño mínimo que cumple. */
  designacion_mm?: number;
  aislamiento?: Aislamiento;
  /** Con conductores en paralelo: cada corrida en su propia tubería. */
  separadas?: boolean;
  /** La tubería de su tablero que comparte con otros circuitos (Board.tuberias). */
  compartida?: string;
}

/** PVC cédula 40 y THHN/THWN-2, lo corriente en Colombia. La cédula 40 tiene menos espacio que el tipo A. */
export const TIPO_BASE: TipoTuberia = 'pvc40';
export const AISLAMIENTO_BASE: Aislamiento = 'THHN';

export interface TuberiaCircuito {
  tipo: TipoTuberia;
  nombre: string;
  aislamiento: Aislamiento;
  /** Tuberías iguales, una por corrida o una para todas. */
  tubos: number;
  /** Los de cada tubería: fases y neutro, y una tierra por corrida. */
  conductores: GrupoConductores[];
  /** El tamaño lo escogió el usuario. */
  elegida: boolean;
  resultado: Resultado<Llenado | null>;
}

/** Si el circuito son conductores sueltos en tubería: ni cable multiconductor, ni bandeja, ni electroducto. */
export const vaEnTuberia = (project: Project, f: Feeder): boolean =>
  project.perfil === 'co' && !f.busduct && !f.trayRoute && !f.cableType && !needsFireRated(project, f);

/** undefined: el circuito no va en tubería. */
export function tuberiaCircuito(project: Project, f: Feeder): TuberiaCircuito | undefined {
  if (!vaEnTuberia(project, f)) return undefined;
  const e = f.tuberia ?? {}, t = tuberia(e.tipo ?? TIPO_BASE) ?? tuberia(TIPO_BASE)!, corridas = Math.max(1, Math.round(f.parallel ?? 1));
  const aislamiento = AISLAMIENTOS.some((a) => a.id === e.aislamiento) ? e.aislamiento! : AISLAMIENTO_BASE;
  const separadas = !!e.separadas && corridas > 1, porTubo = separadas ? 1 : corridas;
  const nombre = (seccion_mm2: number) => calibreDe(seccion_mm2)?.calibre ?? `${seccion_mm2} mm²`;
  const conductores = [{ calibre: nombre(f.cableCsaMm2), cantidad: f.cores * porTubo }, { calibre: nombre(cpcOf(f, project)), cantidad: porTubo }];
  const pedido = { tipo: t.id, aislamiento, conductores };
  return {
    tipo: t.id, nombre: t.nombre, aislamiento, tubos: separadas ? corridas : 1, conductores, elegida: e.designacion_mm !== undefined,
    resultado: e.designacion_mm !== undefined ? llenadoTuberia({ ...pedido, designacion_mm: e.designacion_mm }) : tuberiaMinima(pedido)
  };
}

/** Circuitos con la tubería propia llena de más, o sin una que les sirva. El que va todo el camino con otros no tiene propia. */
export const tuberiasPorRevisar = (project: Project): { f: Feeder; t: TuberiaCircuito }[] => project.perfil !== 'co' ? [] : project.feeders.flatMap((f) => {
  const t = f.existing || (grupoDe(project, f) && !tramoPropio_m(project, f)) ? undefined : tuberiaCircuito(project, f);
  return t && !t.resultado.valor?.cumple ? [{ f, t }] : [];
});

