import { supplyIncomerFeeder, type Feeder, type Project } from '../../types';
import { feederFamily } from '../cableFamily';
import type { Resultado } from '../resultado';
import { CONDUCTORES, conductor } from './conductores';
import { conductorElectrodo, conductorMalla, malla, resistividadDiseno, varillas, type Disposicion, type Malla, type Varillas } from './puestaTierra';
import { tipoTramo } from './regulacionProyecto';

/** La puesta a tierra escogida para un proyecto. Lo que falta toma los valores de POR_DEFECTO, salvo los que solo puede dar una
 * medida o el operador: la resistividad del terreno y la corriente de falla. */
export interface PuestaTierraElegida {
  tipo?: 'varillas' | 'malla';
  resistividad_ohm_m?: number;
  /** Medidas de campo: si las hay, la resistividad sale de ellas. */
  medidas_ohm_m?: number[];
  uso?: string;
  cantidad?: number;
  longitud_m?: number;
  diametro_mm?: number;
  separacion_m?: number;
  disposicion?: Disposicion;
  largo_m?: number;
  ancho_m?: number;
  cuadro_m?: number;
  profundidad_m?: number;
  calibre?: string;
  varillasMalla?: number;
  varillasEnBorde?: boolean;
  corriente_A?: number;
  tiempo_s?: number;
  capa_ohm_m?: number;
  capa_m?: number;
  /** Con acceso del público se usa una persona de 50 kg; en un sitio cerrado, para personal, una de 70 kg. */
  publico?: boolean;
}

export const POR_DEFECTO = {
  tipo: 'varillas', cantidad: 1, longitud_m: 2.4, diametro_mm: 15.9, separacion_m: 5, disposicion: 'linea',
  largo_m: 10, ancho_m: 10, cuadro_m: 5, profundidad_m: 0.5, calibre: '2/0', varillasMalla: 4, varillasEnBorde: false, tiempo_s: 0.5, publico: true
} as const satisfies PuestaTierraElegida;

export interface TierraCalculada {
  tipo: 'varillas' | 'malla';
  resistividad: Resultado<{ resistividad_ohm_m: number } | null>;
  varillas?: Resultado<Varillas | null>;
  malla?: Resultado<Malla | null>;
  /** En baja tensión, el conductor hasta el electrodo; en media, el de la malla. */
  conductor?: Resultado<{ calibre: string | null } | null>;
}

export interface FaseAcometida { calibre: string; material: 'cobre' | 'aluminio'; porFase: number }

export function calcularTierra(e: PuestaTierraElegida, acometida?: FaseAcometida): TierraCalculada {
  const d = { ...POR_DEFECTO, ...e }, medidas = e.medidas_ohm_m ?? [];
  const resistividad = resistividadDiseno(medidas.length ? medidas : e.resistividad_ohm_m ? [e.resistividad_ohm_m] : []), ro = resistividad.valor?.resistividad_ohm_m ?? NaN;
  const una: typeof resistividad = medidas.length === 0 && resistividad.valor ? { ...resistividad, pasos: [], advertencias: [] } : resistividad;
  if (d.tipo === 'varillas') return {
    tipo: 'varillas', resistividad: una,
    varillas: varillas({ resistividad_ohm_m: ro, cantidad: d.cantidad, longitud_m: d.longitud_m, diametro_m: d.diametro_mm / 1000, separacion_m: d.separacion_m, disposicion: d.disposicion, uso: d.uso ?? 'bt' }),
    ...(acometida ? { conductor: conductorElectrodo({ calibreFase: acometida.calibre, material: acometida.material, conductoresPorFase: acometida.porFase, soloVarillas: true }) } : {})
  };
  // El diámetro del cobre macizo de esa sección, como en el ejemplo de la GM-04 (9,3 mm para 2/0 AWG).
  const cable = conductor(d.calibre) ?? conductor(POR_DEFECTO.calibre)!, corriente_A = e.corriente_A ?? NaN;
  return {
    tipo: 'malla', resistividad: una,
    malla: malla({
      resistividad_ohm_m: ro, largo_m: d.largo_m, ancho_m: d.ancho_m, separacion_m: d.cuadro_m, profundidad_m: d.profundidad_m, diametro_m: Math.sqrt((4 * cable.seccion_mm2) / Math.PI) / 1000,
      varillas: d.varillasMalla, longitudVarilla_m: d.longitud_m, varillasEnBorde: d.varillasEnBorde, corriente_A, tiempo_s: d.tiempo_s,
      ...(e.capa_ohm_m && e.capa_m ? { capa: { resistividad_ohm_m: e.capa_ohm_m, espesor_m: e.capa_m } } : {}), peso_kg: d.publico ? 50 : 70, publico: d.publico, uso: d.uso ?? 'mt'
    }),
    conductor: conductorMalla({ corriente_A, tiempo_s: d.tiempo_s, material: 'cobre-exotermica' })
  };
}

/** El calibre de fase con el que entra la red al primer tablero. */
export function faseAcometida(project: Project): FaseAcometida | undefined {
  const raiz = project.boards.find((b) => !b.upstreamId), f: Feeder | undefined = (raiz && supplyIncomerFeeder(raiz)) ?? project.feeders.find((x) => tipoTramo(project, x) === 'acometida');
  const c = f && CONDUCTORES.find((x) => Math.abs(x.seccion_mm2 - f.cableCsaMm2) < 0.1);
  return c && { calibre: c.calibre, material: feederFamily(project, f).conductor === 'al' ? 'aluminio' : 'cobre', porFase: Math.max(1, Math.round(f.parallel ?? 1)) };
}

/** La puesta a tierra de un proyecto. Undefined mientras nadie la haya escogido. */
export const tierraDeProyecto = (project: Project): TierraCalculada | undefined => (project.puestaTierra ? calcularTierra(project.puestaTierra, faseAcometida(project)) : undefined);
