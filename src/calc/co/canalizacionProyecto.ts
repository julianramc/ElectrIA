import type { Feeder, Project } from '../../types';
import { cpcOf, tendidoDe } from '../cableTable';
import { feederFamily } from '../cableFamily';
import { evaluateFeeder } from '../electrical';
import type { Resultado } from '../resultado';
import { esTrifilar } from '../sistema';
import { aislamientoDe } from './aislamiento';
import { vaEnTuberia } from './aislamientoCircuito';
import { calibreDe } from './cables';
import { canalizacionCompartida, type Canalizacion } from './canalizacion';
import { nombreCircuito } from './tablero';
import { tuberia, type Tuberia } from './tuberia';
import { TIPO_BASE } from './tuberiaCircuito';
import { corridasDe, longitudCompartida_m, tuberiasCompartidas, type GrupoTuberia } from './tuberiaCompartida';

/** Las tuberías que comparten varios circuitos del proyecto, con el cálculo de cada una. La ampacidad que sale aquí es la misma
 * con la que el motor revisa cada circuito. */

export interface TuberiaRevisada extends GrupoTuberia {
  material: Tuberia;
  longitud_m: number;
  resultado: Resultado<Canalizacion | null>;
}

/** "Circuito 3, Tomas alcobas". */
export const nombreDeCircuito = (p: Project, f: Feeder): string => {
  const n = nombreCircuito(p, f.phase, f.way), que = f.room || f.name;
  return [n ? `Circuito ${n}` : f.feedsBoardId ? `Hacia ${f.feedsBoardId}` : f.id, que && que !== f.feedsBoardId ? que : ''].filter(Boolean).join(', ');
};
const calibre = (seccion_mm2: number) => calibreDe(seccion_mm2)?.calibre ?? `${seccion_mm2} mm²`;

export function revisarTuberia(p: Project, g: GrupoTuberia): TuberiaRevisada {
  const material = tuberia(g.tuberia.tipo ?? TIPO_BASE) ?? tuberia(TIPO_BASE)!, longitud_m = longitudCompartida_m(g);
  const resultado = canalizacionCompartida({
    tipo: material.id, designacion_mm: g.tuberia.designacion_mm, longitud_m, tierra: g.tuberia.tierra ?? 'una',
    circuitos: g.circuitos.map((f) => {
      const corridas = corridasDe(f), r = evaluateFeeder(p, f);
      return {
        nombre: nombreDeCircuito(p, f), calibre: calibre(f.cableCsaMm2), material: feederFamily(p, f).conductor === 'al' ? 'aluminio' as const : 'cobre' as const, activos: f.cores * corridas, corridas,
        conNeutroComun: f.cores === 4 || (f.cores === 3 && esTrifilar(p)), aislamiento: aislamientoDe(f), ambiente_C: tendidoDe(f, p).ambiente_C,
        requerida_A: Math.max(r.ib, f.breakerRatingA / (r.breakerRatio ?? 1)), tierra: calibre(cpcOf(f, p))
      };
    })
  });
  const especiales = g.circuitos.filter((f) => !vaEnTuberia(p, f)), larga = g.circuitos.every((f) => f.lengthM < longitud_m);
  const avisos = [
    ...especiales.map((f) => `${nombreDeCircuito(p, f)} pide cable resistente al fuego: sácalo de esta tubería.`),
    ...(larga ? ['El trecho compartido es más largo que todos sus circuitos. Revisa las longitudes.'] : [])
  ];
  return { ...g, material, longitud_m, resultado: avisos.length ? { ...resultado, advertencias: [...avisos, ...resultado.advertencias] } : resultado };
}

export const revisarTuberias = (p: Project): TuberiaRevisada[] => tuberiasCompartidas(p).map((g) => revisarTuberia(p, g));

/** 'T1: circuitos 1, 3 y 5'. */
export function circuitosTexto(p: Project, g: Pick<GrupoTuberia, 'circuitos'>): string {
  const n = g.circuitos.map((f) => nombreCircuito(p, f.phase, f.way) ?? f.feedsBoardId ?? f.id);
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : n.join('');
}
