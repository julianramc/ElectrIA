import { lvSupplied, type Board, type Project } from '../../types';
import { boardVoltageV } from '../boardVoltage';
import { operadorDe, sinDatos, tiene, type Operador } from '../../norms/operadores';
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

/** Tensiones de la red del operador entre los dos bornes del primario. */
export const primariosDe = (o: Operador, fases: FasesTransformador): readonly number[] => o.transformador?.primarios_kV[fases === 1 ? 'monofasico' : 'trifasico'] ?? [];
const porDefecto = (fases: FasesTransformador, o: Operador): Omit<PedidoTransformador, 'demanda_kVA' | 'potencia_kVA' | 'thd_pct'> => ({
  fases, primario_kV: primariosDe(o, fases)[0] ?? NaN, secundario_V: fases === 1 ? 240 : 208, futuro: 'crece', tasa_pct: o.transformador?.ejemplo.tasa_pct ?? NaN, anios: 5, reserva_pct: 25, bajasPerdidas: false, factorPotencia: 0.95, factorCarga: o.transformador?.ejemplo.factorCarga ?? NaN, supervisado: false
});

const raizDe = (project: Project): Board | undefined => project.boards.find((b) => !b.upstreamId);

export function datosDelProyecto(project: Project): TransformadorElegido {
  const raiz = raizDe(project);
  if (!raiz) return {};
  const demanda_kVA = boardDemandKva(project, raiz.id);
  return { fases: esTrifilar(project) ? 1 : 3, secundario_V: boardVoltageV(project, raiz.id), futuro: project.usoInstalacion === 'otro' ? 'reserva' : 'crece', ...(demanda_kVA > 0 ? { demanda_kVA: Math.round(demanda_kVA * 100) / 100 } : {}) };
}

const definidos = (e: TransformadorElegido) => Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined)) as TransformadorElegido;
export function pedidoTransformador(e: TransformadorElegido, datos: TransformadorElegido, o: Operador): PedidoTransformador {
  const fases = e.fases ?? datos.fases ?? 3;
  // Al cambiar de monofásico a trifásico, la tensión del proyecto ya no dice nada.
  const { secundario_V, ...resto } = datos;
  return { demanda_kVA: NaN, ...porDefecto(fases, o), ...resto, ...(secundario_V && fases === datos.fases ? { secundario_V } : {}), ...definidos(e), fases };
}

export interface Transformador {
  capacidad: Resultado<Capacidad | null>;
  proteccion?: Resultado<Proteccion | null>;
  perdidas?: Resultado<Perdidas | null>;
  regulacion?: Resultado<{ caida_pct: number } | null>;
}
export function transformador(p: PedidoTransformador, o: Operador): Transformador {
  if (!tiene(o, 'transformador')) return { capacidad: { valor: null, pasos: [], advertencias: [sinDatos(o, 'transformador')], referencias: [] } };
  const futuro: PedidoCapacidad['futuro'] = p.futuro === 'crece' ? { modo: 'crece', tasa_pct: p.tasa_pct, anios: p.anios } : { modo: 'reserva', reserva_pct: p.reserva_pct };
  const capacidad = capacidadTransformador({ demanda_kVA: p.demanda_kVA, fases: p.fases, primario_kV: p.primario_kV, futuro, bajasPerdidas: p.bajasPerdidas, potencia_kVA: p.potencia_kVA }, o), placa = capacidad.valor?.placa;
  if (!placa) return { capacidad };
  return {
    capacidad, proteccion: proteccionTransformador({ placa, fases: p.fases, primario_kV: p.primario_kV, secundario_V: p.secundario_V, supervisado: p.supervisado }, o),
    perdidas: perdidasTransformador({ placa, demanda_kVA: p.demanda_kVA, factorPotencia: p.factorPotencia, factorCarga: p.factorCarga }, o), regulacion: regulacionTransformador(placa, p.demanda_kVA, p.factorPotencia, o)
  };
}

/** El que se escogió en la página de un proyecto, con el operador del proyecto. */
export const transformadorCalculado = (project: Project): Transformador => { const o = operadorDe(project); return transformador(pedidoTransformador(project.transformadorCo ?? {}, datosDelProyecto(project), o), o); };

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
