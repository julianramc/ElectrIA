import { recordedPQ } from '../../model/existing';
import { type Board, type Feeder, type LoadType, type PointType, type Project } from '../../types';
import { boardVoltageV } from '../boardVoltage';
import { boardPhasePQ, circuitWattsByType } from '../loadSchedule';
import { boardDiversity, boardOf, feedersOn, memoized } from '../network';
import type { Resultado } from '../resultado';
import { esTrifilar, factorPotencia } from '../sistema';
import { CLASES, demandaGeneral, demandaOpcional, type CargaDemanda, type ClaseDemanda, type Demanda } from './demanda';
import { operadorDe, sinDatos, tiene, type Operador } from '../../norms/operadores';
import { demandaDiversificada } from './demandaDiversificada';
import tabla from '../../norms/tables/ntc-2050-220.json';

/** La demanda de un tablero del proyecto con el método que eligió el usuario. El resultado se vuelve un factor sobre la
 * carga del tablero (`factorDemanda`), que boardDiversity aplica: así la acometida, el unifilar y el cuadro dicen lo mismo. */

/** 'epm' son las curvas del operador del proyecto: el nombre quedó de cuando solo había uno, y es como está en los archivos guardados. */
export type MetodoDemanda = 'general' | 'opcional' | 'epm';
export interface DemandaElegida {
  metodo: MetodoDemanda;
  /** NTC 2050. */
  uso?: string;
  area_m2?: number;
  /** Las curvas del operador de red. En EPM, la RA8-009. */
  curva?: string;
  viviendas?: number;
  locales?: number;
  locales_kVA?: number;
  comunes_kVA?: number;
}

const DE_PUNTO: Partial<Record<PointType, ClaseDemanda>> = {
  ltg: 'alumbrado', cfan: 'alumbrado', exfan: 'alumbrado', shaver: 'tomas', s13: 'tomas', s13t: 'tomas', s15: 'tomas', spur: 'tomas', wh: 'fijo', hd: 'fijo', cooker: 'estufa', wac: 'aire', sac: 'aire', fcu: 'aire', pump: 'motor'
};
const DE_TIPO: Partial<Record<LoadType, ClaseDemanda>> = { lighting: 'alumbrado', sockets: 'tomas', hvac: 'aire', motor: 'motor', 'fire-pump': 'motor', ev: 'vehiculo' };

/** El punto que más vatios pone en el circuito. */
function puntoMayor(f: Feeder, board: Board | undefined): PointType | undefined {
  const w = Object.entries(circuitWattsByType(f, board)).filter(([, x]) => (x ?? 0) > 0).sort((a, b) => b[1]! - a[1]!);
  return w[0]?.[0] as PointType | undefined;
}

/** El tipo de carga de un circuito: el que puso el usuario o el que sale de sus puntos. */
export function claseDe(f: Feeder, board: Board | undefined): ClaseDemanda {
  const punto = puntoMayor(f, board);
  return (f.claseDemanda && f.claseDemanda in CLASES ? f.claseDemanda : undefined) ?? (f.tierra?.carga === 'vehiculo' ? 'vehiculo' : undefined) ?? (punto && DE_PUNTO[punto]) ?? (f.loadType && DE_TIPO[f.loadType]) ?? 'otro';
}

/** Un circuito que alimenta un cargador de vehículo eléctrico, según lo que dijo el usuario o su tipo de carga. */
export const esVehiculo = (f: Pick<Feeder, 'loadType' | 'tierra' | 'claseDemanda' | 'feedsBoardId'>): boolean =>
  !f.feedsBoardId && (f.claseDemanda ? f.claseDemanda === 'vehiculo' : f.tierra?.carga ? f.tierra.carga === 'vehiculo' : f.loadType === 'ev');

/** Un tablero que solo tiene cargadores: su alimentador lleva carga continua. */
export const soloVehiculos = (project: Project, boardId: string): boolean => {
  const cargas = feedersOn(project, boardId).filter((f) => !f.generation && !f.kvar);
  return cargas.length > 0 && cargas.every(esVehiculo);
};

const cosFi = (f: Feeder) => Math.min(Math.max(f.powerFactor, 0.01), 1);
/** Los cargadores conectados a este tablero, en VA y en la corriente que piden al tiempo con las fases parejas. */
export function vehiculosDe(project: Project, boardId: string): { circuitos: Feeder[]; carga_VA: number; corriente_A: number } {
  const circuitos = feedersOn(project, boardId).filter(esVehiculo), carga_VA = circuitos.reduce((s, f) => s + (f.loadKw * 1000) / cosFi(f), 0);
  return { circuitos, carga_VA, corriente_A: carga_VA / (factorPotencia(project) * boardVoltageV(project, boardId)) };
}

/** La parte de la carga de los vehículos que deja pasar la gestión automática del tablero (NTC 2050, 625.42): 1 si no hay o no limita. */
function parteGestionada(project: Project, board: Board | undefined): number {
  const limite_A = project.perfil === 'co' ? board?.gestionVehiculos_A : undefined;
  if (!board || !limite_A || !(limite_A > 0)) return 1;
  const { corriente_A } = vehiculosDe(project, board.id);
  return corriente_A > limite_A ? limite_A / corriente_A : 1;
}

/** Lo que baja la carga total del tablero la gestión de sus cargadores, cuando no se escogió un método de demanda. Es un solo factor para
 * todas las fases, así que manda la que menos baja: ninguna queda por debajo de lo que de verdad lleva. */
export function factorGestion(project: Project, board: Board | undefined): number {
  const parte = parteGestionada(project, board);
  if (!board || parte === 1) return 1;
  return memoized(project, `gestion:${board.id}`, () => {
    // La carga de cada fase sin los factores de este tablero, con los cargadores completos y con los que deja pasar la gestión.
    const { gestionVehiculos_A: _g, demanda: _d, mdDemandFactor: _m, ...suelto } = board, boards = project.boards.map((b) => (b.id === board.id ? suelto : b));
    const fases = (feeders: Feeder[]) => { const x = boardPhasePQ({ ...project, boards, feeders }, board.id, new Set(), false, true); return [x.R, x.Y, x.B].map((f) => Math.hypot(f.p, f.q)); };
    const antes = fases(project.feeders), despues = fases(project.feeders.map((f) => (f.boardId === board.id && esVehiculo(f) ? { ...f, loadKw: f.loadKw * parte } : f)));
    return Math.max(...antes.map((x, i) => (x > 0 ? despues[i] / x : 0)));
  });
}

export interface CircuitoDemanda { feeder: Feeder; clase: ClaseDemanda; carga_VA: number; cantidad: number }

/** Circuitos de carga del tablero y de los que cuelgan de él. Uno de abajo con su propio método entra como una sola carga. */
function reunir(project: Project, boardId: string, vistos = new Set<string>()): { circuitos: CircuitoDemanda[]; aparte: CargaDemanda[]; registrada: boolean } {
  const circuitos: CircuitoDemanda[] = [], aparte: CargaDemanda[] = [], board = boardOf(project, boardId);
  let registrada = !!board && !!recordedPQ(project, board);
  if (vistos.has(boardId)) return { circuitos, aparte, registrada };
  vistos.add(boardId);
  const parte = parteGestionada(project, board);
  for (const f of feedersOn(project, boardId)) {
    if (f.feedsBoardId) {
      const sub = boardOf(project, f.feedsBoardId);
      if (sub?.demanda) { const { p, q } = potencia(project, sub.id); aparte.push({ clase: 'otro', carga_VA: Math.hypot(p, q) * boardDiversity(project, sub) * 1000 }); continue; }
      const r = reunir(project, f.feedsBoardId, vistos);
      circuitos.push(...r.circuitos); aparte.push(...r.aparte); registrada ||= r.registrada;
    } else if (!f.generation && !f.kvar) {
      const punto = puntoMayor(f, board), n = punto ? f.points?.[punto] : undefined;
      circuitos.push({ feeder: f, clase: claseDe(f, board), carga_VA: ((f.loadKw * 1000) / cosFi(f)) * (esVehiculo(f) ? parte : 1), cantidad: Number.isInteger(n) && n! > 0 ? n! : 1 });
    }
  }
  return { circuitos, aparte, registrada };
}

/** kW y kvar del tablero como los suma el motor, antes del factor de este tablero. */
function potencia(project: Project, boardId: string, vistos = new Set<string>()): { p: number; q: number } {
  const t = { p: 0, q: 0 };
  if (vistos.has(boardId)) return t;
  vistos.add(boardId);
  for (const f of feedersOn(project, boardId)) {
    if (f.feedsBoardId) {
      const s = potencia(project, f.feedsBoardId, vistos), d = boardDiversity(project, boardOf(project, f.feedsBoardId));
      t.p += s.p * d; t.q += s.q * d;
    } else if (!f.generation && !f.kvar) {
      const kw = f.loadKw * f.demandFactor;
      t.p += kw; t.q += kw * Math.tan(Math.acos(Math.min(Math.max(f.powerFactor, 0.01), 1)));
    }
  }
  return t;
}

export interface DemandaDeTablero {
  resultado: Resultado<Demanda | null>;
  circuitos: CircuitoDemanda[];
  /** Con las fases parejas. */
  corriente_A?: number;
  /** Lo que multiplica a la carga del tablero. Ausente: el método no se aplica y la app sigue con los factores de cada circuito. */
  factor?: number;
}

/** La demanda del tablero, o undefined si no eligió un método o el proyecto no es de Colombia. */
export function demandaTablero(project: Project, board: Board | undefined): DemandaDeTablero | undefined {
  if (!board?.demanda || project.perfil !== 'co') return undefined;
  return memoized(project, `demanda:${board.id}`, () => calcular(project, board, board.demanda!));
}

/** La curva escogida, o la primera si este operador no tiene esa. */
export const curvaDe = (d: DemandaElegida, o: Operador): string => { const curvas = o.demanda?.curvas ?? []; return (curvas.find((c) => c.id === d.curva) ?? curvas[0])?.id ?? ''; };

function calcular(project: Project, board: Board, d: DemandaElegida): DemandaDeTablero {
  const { circuitos, aparte, registrada } = reunir(project, board.id);
  const cargas = [...circuitos.map((c) => ({ clase: c.clase, carga_VA: c.carga_VA, cantidad: c.cantidad })), ...aparte];
  const pedido = { uso: d.uso ?? 'vivienda', area_m2: d.area_m2, cargas };
  const operador = operadorDe(project);
  const base: Resultado<Demanda | null> = d.metodo === 'epm'
    ? tiene(operador, 'demanda') ? demandaDiversificada({ curva: curvaDe(d, operador), viviendas: d.viviendas ?? 0, locales: d.locales, locales_kVA: d.locales_kVA, comunes_kVA: d.comunes_kVA }, operador) : { valor: null, pasos: [], advertencias: [`${sinDatos(operador, 'demanda')} El tablero sigue con el factor de cada circuito.`], referencias: [] }
    : d.metodo === 'opcional' ? demandaOpcional(pedido) : demandaGeneral(pedido);
  const v = base.valor;
  if (!v) return { resultado: base, circuitos };
  const tension_V = boardVoltageV(project, board.id), k = factorPotencia(project), corriente_A = v.demanda_VA / (k * tension_V);
  const { p, q } = potencia(project, board.id), carga_kVA = Math.hypot(p, q), advertencias = [...base.advertencias];
  let aplica = true;
  const no = (texto: string) => { aplica = false; advertencias.push(texto); };
  if (registrada) no('Este tablero tiene una demanda medida: la app sigue usando esa y no cambia la acometida.');
  else if (!(carga_kVA > 0)) no('El tablero no tiene cargas dibujadas: la demanda se calcula, pero todavía no cambia la acometida.');
  if (d.metodo === 'opcional') {
    const entrada = project.feeders.find((f) => f.feedsBoardId === board.id && f.boardId === board.upstreamId), minimo = tabla.opcionalVivienda.acometidaMinima_A;
    if (!esTrifilar(project)) no('El método opcional es para acometidas de tres hilos (220.82(A)). En esta red usa el método general.');
    else if (entrada && entrada.breakerRatingA < minimo) no(`El método opcional pide una acometida de ${minimo} A o más (220.82(A)) y esta es de ${entrada.breakerRatingA} A. No se aplica al diseño.`);
  }
  const paso = { nombre: 'Corriente, con las fases parejas', formula: esTrifilar(project) ? 'I = S ÷ U' : 'I = S ÷ (√3 · U)', sustitucion: `${Math.round(v.demanda_VA).toLocaleString('es-CO')} ÷ ${esTrifilar(project) ? '' : '(√3 × '}${tension_V}${esTrifilar(project) ? '' : ')'}`, valor: corriente_A, unidad: 'A' };
  return { resultado: { ...base, pasos: [...base.pasos, paso], advertencias }, circuitos, corriente_A, factor: aplica ? v.demanda_VA / 1000 / carga_kVA : undefined };
}

export const factorDemanda = (project: Project, board: Board | undefined): number | undefined => demandaTablero(project, board)?.factor;

export const nombreMetodo = (m: MetodoDemanda, o: Operador): string => ({ general: 'NTC 2050, método general', opcional: 'NTC 2050, método opcional para vivienda', epm: `${o.demanda?.norma ?? o.nombre}, demanda diversificada` })[m];
