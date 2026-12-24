import type { Board, Feeder, Project } from '../../types';
import { supplyIncomerFeeder } from '../../types';
import { boardVoltageV } from '../boardVoltage';
import { busductZ } from '../busduct';
import { feederFamily } from '../cableFamily';
import { cableImpedance, evaluateFeeder, faultWithUnits, gridSourceOf, impedanceToBoard, mvNetworkImpedance, runsOf, sourceAssumed, supplySourceLevel, transformerZ, type Impedance } from '../electrical';
import { cableLoop } from '../earthing';
import { minCableImpedance, minFaultAtBoardKa } from '../minFault';
import { boardOf, feedersOn, memoized } from '../network';
import { phaseNeutralFault } from '../phaseNeutral';
import type { Estado, Resultado } from '../resultado';
import { entreFases, esTrifilar } from '../sistema';
import { C, cortocircuito, filaMonofasico, GM_10, IEC_60909, modulo, NTC_110_9, type Corto, type FuenteCorto, type Impedancia, type Modo, type TramoCorto } from './cortocircuito';

/** El cortocircuito de los tableros y circuitos de un proyecto.
 *
 * En la red 120/240 V arma el camino desde el transformador y llama al cálculo de cortocircuito.ts; los motores heredados
 * (electrical.ts, minFault.ts, earthing.ts, phaseNeutral.ts) piden aquí sus corrientes. En la trifásica es al revés: los
 * números salen del motor heredado y aquí solo se escriben los pasos. */

const co = (z: Impedance): Impedancia => ({ r_ohm: z.r, x_ohm: z.x });

/** De dónde viene la energía del primer tablero. `falta`: por qué no se puede calcular. */
export type FuenteProyecto = { fuente: FuenteCorto; falta?: undefined } | { fuente?: undefined; falta: string };

export function fuenteDe(project: Project, b: Board, modo: Modo): FuenteProyecto {
  const U = boardVoltageV(project, b.id), m = modo === 'maxima' ? 'max' : 'min', s = b.supply;
  if (b.supplyOff) return { falta: `La alimentación de ${b.id} está apagada.` };
  if (b.sourceKva && b.sourceImpedancePct) {
    const red = mvNetworkImpedance(project, gridSourceOf(project, b), U, m);
    const xr = b.sourceXr ?? filaMonofasico(b.sourceKva).xr;
    return { fuente: { tipo: 'transformador', potencia_kVA: b.sourceKva, impedancia_pct: b.sourceImpedancePct, xr, propia: co(transformerZ(b.sourceKva, b.sourceImpedancePct, U, xr, b.sourcePkKw, m)), ...(red ? { red: co(red) } : {}) } };
  }
  const maxima = s?.faultKa, minima = s?.faultKaMin, ka = modo === 'minima' && minima && minima > 0 ? minima : maxima;
  if (ka && ka > 0) {
    const fn = s?.faultKaFn && maxima && maxima > 0 ? (s.faultKaFn * ka) / maxima : undefined;
    return { fuente: { tipo: 'nivel', entreFases_kA: ka, ...(fn ? { faseNeutro_kA: fn } : {}), ...(s?.xr ? { xr: s.xr } : {}) } };
  }
  if (s?.trafoKva && s.trafoZPct) return { fuente: { tipo: 'transformador', potencia_kVA: s.trafoKva, impedancia_pct: s.trafoZPct, ...(s.xr ? { xr: s.xr } : {}) } };
  return { falta: `Falta la potencia y la impedancia del transformador que alimenta a ${b.id}, o el cortocircuito en el punto de entrega.` };
}

function tramoDe(project: Project, f: Feeder, nombre: string, modo: Modo, acometida = false): TramoCorto {
  const fase = co(modo === 'minima' ? minCableImpedance(project, f) : busductZ(f, 'max') ?? cableImpedance(f.cableCsaMm2, f.lengthM, runsOf(f), acometida ? undefined : feederFamily(project, f)));
  if (acometida) return { nombre, fase, neutro: fase, tierra: fase }; // el neutro de la acometida es también el retorno a tierra, hasta el puente del primer tablero
  const conNeutro = f.cores >= 3 || !entreFases(project, f), lazo = cableLoop(project, f);
  return { nombre, fase, ...(conNeutro ? { neutro: fase } : {}), tierra: { r_ohm: Math.max(0, lazo.r - fase.r_ohm), x_ohm: Math.max(0, lazo.x - fase.x_ohm) } };
}

type Camino = { fuente: FuenteCorto; tramos: TramoCorto[]; falta?: undefined } | { fuente?: undefined; tramos?: undefined; falta: string };

function camino(project: Project, boardId: string, modo: Modo, vistos = new Set<string>()): Camino {
  const b = boardOf(project, boardId);
  if (!b) return { falta: `No existe el tablero ${boardId}.` };
  if (vistos.has(boardId)) return { falta: `Los tableros se alimentan en círculo desde ${boardId}.` };
  vistos.add(boardId);
  if (!b.upstreamId) {
    const { fuente, falta } = fuenteDe(project, b, modo), acometida = supplyIncomerFeeder(b);
    return fuente ? { fuente, tramos: acometida ? [tramoDe(project, acometida, 'Acometida', modo, true)] : [] } : { falta: falta! };
  }
  const arriba = camino(project, b.upstreamId, modo, vistos);
  if (!arriba.fuente) return arriba;
  const f = feedersOn(project, b.upstreamId).find((x) => x.feedsBoardId === b.id);
  if (!f) return { falta: `No hay un circuito de ${b.upstreamId} a ${b.id}.` };
  if (f.inlineTx) return { falta: `El transformador intermedio de ${f.id} todavía no se calcula en una red 120/240 V.` };
  if (!(f.lengthM > 0)) return { falta: `Falta la longitud de ${f.id}.` };
  return { fuente: arriba.fuente, tramos: [...arriba.tramos, tramoDe(project, f, `Alimentador ${f.id}`, modo)] };
}

const correr = (project: Project, boardId: string, modo: Modo, final?: Feeder): Resultado<Corto | null> => {
  const c = camino(project, boardId, modo);
  if (!c.fuente) return { valor: null, pasos: [], advertencias: [c.falta], referencias: [IEC_60909, GM_10] };
  const tramos = final ? [...c.tramos, tramoDe(project, final, `Circuito ${final.id}`, modo)] : c.tramos;
  return cortocircuito({ sistema: '1f3h', tension_V: boardVoltageV(project, boardId), fuente: c.fuente, tramos, modo });
};

/** El cortocircuito en el barraje de un tablero de una red 120/240 V. */
export const cortoTrifilar = (project: Project, boardId: string, modo: Modo = 'maxima'): Resultado<Corto | null> =>
  memoized(project, `corto3h:${modo}:${boardId}`, () => correr(project, boardId, modo));

/** Al final de un circuito de una red 120/240 V. Un circuito de fase y neutro no tiene falla entre fases. */
export function cortoFinal(project: Project, f: Feeder, modo: Modo = 'maxima'): Corto | null {
  const r = f.lengthM > 0 ? correr(project, f.boardId, modo, f).valor : null;
  if (!r || entreFases(project, f)) return r;
  return { ...r, entreFases_A: 0, mayor_A: r.faseNeutro_A ?? 0 };
}

export interface CortoTablero {
  /** Trifásica, o entre fases en la red 120/240 V. */
  maxima_kA: number;
  faseNeutro_kA?: number;
  /** La que se compara con los interruptores: la mayor, con el aporte de motores, plantas e inversores. */
  mayor_kA: number;
  /** La menor corriente de falla en el barraje. */
  minima_kA?: number;
}

const positivo = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n) && n > 0;
const es = (n: number, decimales = 2) => n.toLocaleString('es-CO', { maximumFractionDigits: decimales });

/** El cortocircuito de un tablero con sus pasos, en cualquiera de las dos redes. */
export function cortoTablero(project: Project, boardId: string): Resultado<CortoTablero | null> {
  const referencias = [NTC_110_9, IEC_60909, GM_10];
  if (esTrifilar(project)) {
    const r = cortoTrifilar(project, boardId), v = r.valor;
    if (!v) return { ...r, valor: null, referencias };
    const total = faultWithUnits(project, boardId, impedanceToBoard(project, boardId)), minima_kA = minFaultAtBoardKa(project, boardId);
    const pasos = [...r.pasos];
    if (total.sumKa > 0) pasos.push({ nombre: 'Aporte de los inversores', formula: 'La suma de lo que entrega cada uno en una falla', valor: total.sumKa * 1000, unidad: 'A' });
    return { valor: { maxima_kA: v.entreFases_A / 1000, faseNeutro_kA: v.faseNeutro_A! / 1000, mayor_kA: total.ikKa, minima_kA }, pasos, advertencias: r.advertencias, referencias: [NTC_110_9, ...r.referencias] };
  }
  const b = boardOf(project, boardId);
  if (!b || sourceAssumed(project, boardId)) {
    let raiz = b;
    for (const v = new Set<string>(); raiz?.upstreamId && !v.has(raiz.id);) { v.add(raiz.id); raiz = boardOf(project, raiz.upstreamId); }
    return { valor: null, pasos: [], advertencias: [`Falta la potencia y la impedancia del transformador que alimenta a ${raiz?.id ?? boardId}, o el cortocircuito en el punto de entrega.`], referencias };
  }
  const U = boardVoltageV(project, boardId), z = co(impedanceToBoard(project, boardId)), total = faultWithUnits(project, boardId, impedanceToBoard(project, boardId), U);
  const fn = phaseNeutralFault(project, boardId), minima_kA = minFaultAtBoardKa(project, boardId);
  const pasos = [
    { nombre: 'Impedancia hasta el tablero', formula: 'Red, transformador y cables, por fase', sustitucion: `${es(z.r_ohm * 1000)} + j${es(z.x_ohm * 1000)} mΩ`, valor: modulo(z) * 1000, unidad: 'mΩ' },
    { nombre: 'Falla trifásica', formula: 'I = c · V / (√3 · Z)', sustitucion: `${es(C.maxima)} · ${es(U)} / (√3 · ${es(modulo(z), 5)})`, valor: total.ikV * 1000, unidad: 'A' }
  ];
  if (total.sumKa > 0) pasos.push({ nombre: 'Aporte de los inversores', formula: 'La suma de lo que entrega cada uno en una falla', sustitucion: '', valor: total.sumKa * 1000, unidad: 'A' });
  if (fn) pasos.push({ nombre: 'Falla de fase a neutro', formula: 'I = c · Vn / Z del lazo', sustitucion: '', valor: fn.maxKa * 1000, unidad: 'A' });
  const nivel = b.upstreamId ? undefined : supplySourceLevel(project, b);
  return { valor: { maxima_kA: total.ikV, faseNeutro_kA: fn?.maxKa, mayor_kA: Math.max(total.ikKa, fn?.maxKa ?? 0), minima_kA }, pasos: pasos.map((p) => (p.sustitucion ? p : { ...p, sustitucion: undefined })), advertencias: nivel?.trafo ? ['No se descuenta la red de media tensión: la corriente real es un poco menor.'] : [], referencias };
}

export interface CapacidadInterruptor { f: Feeder; capacidad_kA: number; corto_kA: number; estado: Estado }

/** Cada interruptor frente al cortocircuito en el barraje del que sale (NTC 2050, 110.9). Vacío si no se conoce la red. */
export const capacidades = (project: Project): CapacidadInterruptor[] => memoized(project, 'corto:capacidades', () => project.feeders.flatMap((f) => {
  if (sourceAssumed(project, f.boardId)) return [];
  const corto_kA = evaluateFeeder(project, f).breakerFaultKA;
  if (!positivo(corto_kA)) return [];
  const capacidad_kA = f.breakerIcuKa;
  return [{ f, capacidad_kA, corto_kA, estado: !positivo(capacidad_kA) ? 'revisar' as const : capacidad_kA >= corto_kA ? 'cumple' as const : 'no-cumple' as const }];
}));
