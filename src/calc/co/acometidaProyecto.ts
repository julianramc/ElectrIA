import { supplyIncomerFeeder, type Board, type Feeder, type Project } from '../../types';
import { boardVoltageV } from '../boardVoltage';
import { feederFamily } from '../cableFamily';
import { connectedPhaseKw } from '../panelDemand';
import type { Estado, Resultado } from '../resultado';
import { boardDemandKva } from '../sizing';
import { boardPhasePQ } from '../loadSchedule';
import { esTrifilar, faseNeutro_V } from '../sistema';
import { operadorDe, sinDatos, tiene, type Operador } from '../../norms/operadores';
import { acometida, type Acometida, type PedidoAcometida, type ServicioId } from './acometida';
import { CONDUCTORES } from './conductores';
import { cortoTablero } from './cortocircuitoProyecto';
import { tipoTramo } from './regulacionProyecto';

/** Lo que alguien escogió para la acometida de un proyecto. Lo que falta sale del mismo proyecto o de POR_DEFECTO. */
export type AcometidaElegida = Partial<PedidoAcometida>;

export const POR_DEFECTO = {
  servicio: '1f3h', uso: 'residencial', factorPotencia: 0.95, material: 'cobre', terminales_C: 60, tendido: 'aerea', medidores: 1, zona: 'urbana'
} as const satisfies AcometidaElegida;

export interface CableProyecto { calibre: string; seccion_mm2: number; material: 'cobre' | 'aluminio'; longitud_m: number; interruptor_A: number }

const raizDe = (project: Project): Board | undefined => project.boards.find((b) => !b.upstreamId);

/** El cable que trae el proyecto desde la red hasta el primer tablero. */
export function cableDeAcometida(project: Project): CableProyecto | undefined {
  const raiz = raizDe(project), f: Feeder | undefined = (raiz && supplyIncomerFeeder(raiz)) ?? project.feeders.find((x) => tipoTramo(project, x) === 'acometida');
  const c = f && CONDUCTORES.find((x) => Math.abs(x.seccion_mm2 - f.cableCsaMm2) < 0.1);
  return c && (f.parallel ?? 1) <= 1 ? { calibre: c.calibre, seccion_mm2: c.seccion_mm2, material: feederFamily(project, f).conductor === 'al' ? 'aluminio' : 'cobre', longitud_m: f.lengthM, interruptor_A: f.breakerRatingA } : undefined;
}

/** Los datos que ya tiene el proyecto. */
export function datosDeProyecto(project: Project): AcometidaElegida {
  const raiz = raizDe(project);
  if (!raiz) return {};
  const demanda_kVA = boardDemandKva(project, raiz.id), kw = connectedPhaseKw(project, raiz.id), instalada_kW = kw.R + kw.Y + kw.B, cable = cableDeAcometida(project), corto_kA = cortoTablero(project, raiz.id).valor?.mayor_kA;
  // La carga instalada se pasa a kVA con el factor de potencia de la vivienda corriente: en el cuadro cada circuito trae el suyo.
  const fases = boardPhasePQ(project, raiz.id, new Set(), false, true), mayor_kVA = Math.max(...[fases.R, fases.Y, fases.B].map((f) => Math.hypot(f.p, f.q)));
  const servicio: ServicioId = esTrifilar(project) ? '1f3h' : '3f4h', redondo = (n: number) => Math.round(n * 100) / 100;
  return {
    servicio, ambiente_C: project.ambientC,
    ...(demanda_kVA > 0 ? { demanda_kVA: redondo(demanda_kVA) } : {}), ...(instalada_kW > 0 ? { instalada_kVA: redondo(Math.max(instalada_kW / POR_DEFECTO.factorPotencia, demanda_kVA)) } : {}),
    ...(mayor_kVA > 0 ? { faseMayor_A: redondo((mayor_kVA * 1000) / faseNeutro_V(project, boardVoltageV(project, raiz.id))) } : {}),
    ...(cable ? { longitud_m: cable.longitud_m, material: cable.material } : {}), ...(corto_kA ? { corto_kA: redondo(corto_kA) } : {}), ...(raiz.sourceKva ? { transformadorPropio_kVA: raiz.sourceKva } : {})
  };
}

/** Con otra demanda o con otro servicio, la fase más cargada del proyecto ya no dice nada. */
export const pedidoDe = (e: AcometidaElegida, { faseMayor_A, ...datos }: AcometidaElegida = {}): PedidoAcometida =>
  ({ instalada_kVA: NaN, demanda_kVA: NaN, longitud_m: NaN, ...POR_DEFECTO, ...(e.demanda_kVA === undefined && e.servicio === undefined ? { faseMayor_A } : {}), ...datos, ...Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined)) });

export interface AcometidaDeProyecto {
  operador: Operador;
  resultado: Resultado<Acometida | null>;
  /** El cable del proyecto frente al que pide el operador. */
  cable?: CableProyecto & { estado: Estado };
  /** El proyecto trabaja con una tensión que no se entrega en baja tensión. */
  otraTension_V?: number;
}
export function acometidaDeProyecto(project: Project): AcometidaDeProyecto {
  const operador = operadorDe(project), p = pedidoDe(project.acometidaEpm ?? {}, datosDeProyecto(project));
  const resultado: Resultado<Acometida | null> = tiene(operador, 'acometida') ? acometida(p, operador) : { valor: null, pasos: [], advertencias: [sinDatos(operador, 'acometida')], referencias: [] }, cable = cableDeAcometida(project), raiz = raizDe(project), v = resultado.valor;
  const tension_V = raiz ? boardVoltageV(project, raiz.id) : project.voltageV;
  return {
    operador, resultado,
    ...(cable && v && p.medidores <= 1 ? { cable: { ...cable, estado: cable.material === p.material && cable.seccion_mm2 >= v.cable.seccion_mm2 - 0.1 ? 'cumple' : 'revisar' } } : {}),
    ...(!esTrifilar(project) && Math.abs(tension_V - 208) > 12 ? { otraTension_V: tension_V } : {})
  };
}
