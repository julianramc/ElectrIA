import { lvSupplied, type Board, type Project } from '../../types';
import { boardVoltageV } from '../boardVoltage';
import type { Resultado } from '../resultado';
import { esTrifilar } from '../sistema';
import { boardDemandKva } from '../sizing';
import { capacidadTransformador, perdidasTransformador, proteccionTransformador, regulacionTransformador, type Capacidad, type FasesTransformador, type PedidoCapacidad, type Perdidas, type Placa, type Proteccion } from './transformador';

/** Lo que alguien escogió para el transformador de un proyecto. Lo que falta sale del mismo proyecto o de `porDefecto`. */
export interface TransformadorElegido {
  demanda_kVA?: number;
  fases?: FasesTransformador;
  primario_kV?: number;
  secundario_V?: number;
  potencia_kVA?: number;
  futuro?: 'crece' | 'reserva';
  tasa_pct?: number;
  anios?: number;
  reserva_pct?: number;
  bajasPerdidas?: boolean;
  factorPotencia?: number;
  factorCarga?: number;
  /** Distorsión de corriente de la carga, si se conoce. */
  thd_pct?: number;
  supervisado?: boolean;
}
export type PedidoTransformador = Required<Omit<TransformadorElegido, 'potencia_kVA' | 'thd_pct'>> & Pick<TransformadorElegido, 'potencia_kVA' | 'thd_pct'>;

/** Tensiones de la red de EPM entre los dos bornes del primario. */
export const PRIMARIOS_KV: Record<FasesTransformador, readonly number[]> = { 1: [7.62, 13.2], 3: [13.2, 33, 44] };
/** El crecimiento es el del ejemplo de la GM-05 y el factor de carga el de la GM-02: son un punto de partida, no un dato del sitio. */
export const EJEMPLO_EPM = { tasa_pct: 3.1, factorCarga: 0.636 } as const;
const porDefecto = (fases: FasesTransformador): Omit<PedidoTransformador, 'demanda_kVA' | 'potencia_kVA' | 'thd_pct'> => ({
  fases, primario_kV: PRIMARIOS_KV[fases][0], secundario_V: fases === 1 ? 240 : 208, futuro: 'crece', tasa_pct: EJEMPLO_EPM.tasa_pct, anios: 5, reserva_pct: 25, bajasPerdidas: false, factorPotencia: 0.95, factorCarga: EJEMPLO_EPM.factorCarga, supervisado: false
});

const raizDe = (project: Project): Board | undefined => project.boards.find((b) => !b.upstreamId);

export function datosDelProyecto(project: Project): TransformadorElegido {
  const raiz = raizDe(project);
  if (!raiz) return {};
  const demanda_kVA = boardDemandKva(project, raiz.id);
  return { fases: esTrifilar(project) ? 1 : 3, secundario_V: boardVoltageV(project, raiz.id), futuro: project.usoInstalacion === 'otro' ? 'reserva' : 'crece', ...(demanda_kVA > 0 ? { demanda_kVA: Math.round(demanda_kVA * 100) / 100 } : {}) };
}

const definidos = (e: TransformadorElegido) => Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined)) as TransformadorElegido;
export function pedidoTransformador(e: TransformadorElegido, datos: TransformadorElegido = {}): PedidoTransformador {
  const fases = e.fases ?? datos.fases ?? 3;
  // Al cambiar de monofásico a trifásico, la tensión del proyecto ya no dice nada.
  const { secundario_V, ...resto } = datos;
  return { demanda_kVA: NaN, ...porDefecto(fases), ...resto, ...(secundario_V && fases === datos.fases ? { secundario_V } : {}), ...definidos(e), fases };
}

export interface Transformador {
  capacidad: Resultado<Capacidad | null>;
  proteccion?: Resultado<Proteccion | null>;
  perdidas?: Resultado<Perdidas | null>;
  regulacion?: Resultado<{ caida_pct: number } | null>;
}
export function transformador(p: PedidoTransformador): Transformador {
  const futuro: PedidoCapacidad['futuro'] = p.futuro === 'crece' ? { modo: 'crece', tasa_pct: p.tasa_pct, anios: p.anios } : { modo: 'reserva', reserva_pct: p.reserva_pct };
  const capacidad = capacidadTransformador({ demanda_kVA: p.demanda_kVA, fases: p.fases, primario_kV: p.primario_kV, futuro, bajasPerdidas: p.bajasPerdidas, potencia_kVA: p.potencia_kVA }), placa = capacidad.valor?.placa;
  if (!placa) return { capacidad };
  return {
    capacidad, proteccion: proteccionTransformador({ placa, fases: p.fases, primario_kV: p.primario_kV, secundario_V: p.secundario_V, supervisado: p.supervisado }),
    perdidas: perdidasTransformador({ placa, demanda_kVA: p.demanda_kVA, factorPotencia: p.factorPotencia, factorCarga: p.factorCarga }), regulacion: regulacionTransformador(placa, p.demanda_kVA, p.factorPotencia)
  };
}

/** El transformador que ya trae el proyecto: propio, o el de la red que alimenta la entrega. */
export function transformadorDelProyecto(project: Project): { potencia_kVA: number; impedancia_pct?: number; propio: boolean } | undefined {
  const raiz = raizDe(project);
  if (raiz?.sourceKva) return { potencia_kVA: raiz.sourceKva, impedancia_pct: raiz.sourceImpedancePct, propio: true };
  return raiz?.supply?.trafoKva ? { potencia_kVA: raiz.supply.trafoKva, impedancia_pct: raiz.supply.trafoZPct, propio: false } : undefined;
}
/** Deja en el proyecto la potencia y la impedancia del calculado, para que el cortocircuito salga con ellas. */
export function ponerTransformador(project: Project, placa: Placa, primario_kV: number): Project {
  const raiz = raizDe(project);
  if (!raiz) return project;
  const nuevo: Board = lvSupplied(raiz)
    ? { ...raiz, supply: { ...raiz.supply, trafoKva: placa.potencia_kVA, trafoZPct: placa.impedancia_pct } }
    : { ...raiz, sourceKva: placa.potencia_kVA, sourceImpedancePct: placa.impedancia_pct, sourcePkKw: placa.devanados_W / 1000, sourcePrimaryKv: primario_kV };
  return { ...project, boards: project.boards.map((b) => (b === raiz ? nuevo : b)) };
}
