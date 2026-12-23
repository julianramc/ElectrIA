import { tr } from '../idioma';
import type { Feeder, Project } from '../types';

/** Sistema de la red: trifásico (lo de siempre, campo ausente) o monofásico trifilar 120/240 V (`supplySystem: '1f3h'`).
 *
 * En el trifilar el neutro es el punto medio del transformador: la tensión fase-neutro es U / 2 y las dos fases, R e Y,
 * están a 180°. `voltageV` sigue siendo la tensión entre fases (240 V). Un circuito de 2 conductores con fase R o Y va a
 * 120 V; uno con fase RYB, o de 3 o 4 conductores, va entre las dos fases a 240 V. La fase B no existe. */

type ConSistema = Partial<Pick<Project, 'supplySystem'>>;
export type Fase = 'R' | 'Y' | 'B';

const SQRT3 = Math.sqrt(3);
const TRES: readonly Fase[] = ['R', 'Y', 'B'];
const DOS: readonly Fase[] = ['R', 'Y'];

export const esTrifilar = (p: ConSistema): boolean => p.supplySystem === '1f3h';
/** Las fases de la red como las escriben los reportes heredados. */
export const fasesTexto = (p: ConSistema, trifasico = tr('3-phase + N')): string => (esTrifilar(p) ? tr('1-phase, 3-wire') : trifasico);
export const fasesDe = (p: ConSistema): readonly Fase[] => (esTrifilar(p) ? DOS : TRES);

/** Polos de un interruptor que corta todas las fases de la red: bipolar en la trifilar. */
export const polosDeRed = (p: ConSistema): string => (esTrifilar(p) ? '2P' : 'TP');

/** Tensión fase-neutro a partir de la tensión entre fases. */
export const faseNeutro_V = (p: ConSistema, tension_V: number): number => (esTrifilar(p) ? tension_V / 2 : tension_V / SQRT3);

/** El factor k de S = k · U · I con carga equilibrada. */
export const factorPotencia = (p: ConSistema): number => (esTrifilar(p) ? 1 : SQRT3);

/** Un circuito trifilar conectado a las dos fases. Siempre falso en una red trifásica. */
export const entreFases = (p: ConSistema, f: Pick<Feeder, 'cores' | 'phase'>): boolean => esTrifilar(p) && (f.cores >= 3 || f.phase === 'RYB');

/** La única fase a la que carga un circuito, o undefined si se reparte entre todas. */
export const faseUnica = (p: ConSistema, f: Pick<Feeder, 'cores' | 'phase'>): Fase | undefined =>
  f.cores === 2 && f.phase && f.phase !== 'RYB' && fasesDe(p).includes(f.phase) ? f.phase : undefined;

/** Caída de tensión de un cable: ΔV = factor · I · L · (R cos φ + X sen φ), en % de `base_V`. */
export interface BaseCaida { factor: number; texto: string; base_V: number }

export function baseCaida(p: ConSistema, f: Pick<Feeder, 'cores' | 'phase' | 'feedsBoardId'>, tension_V: number): BaseCaida {
  if (!esTrifilar(p)) return f.cores >= 3 ? { factor: SQRT3, texto: '√3', base_V: tension_V } : { factor: 2, texto: '2', base_V: tension_V / SQRT3 };
  if (!entreFases(p, f)) return { factor: 2, texto: '2', base_V: tension_V / 2 };
  // Alimentador de un tablero: la corriente ya es la de fase más la de neutro (ver incomerBasis).
  return f.feedsBoardId ? { factor: 1, texto: '1', base_V: tension_V / 2 } : { factor: 2, texto: '2', base_V: tension_V };
}

/** Los estudios que aún suponen una red trifásica. En un proyecto trifilar no dan resultado, o no deben usarse. */
export const SIN_ADAPTAR = tr('cortocircuito, lazo de tierra, arranque de motores, flujo desbalanceado, plantas de emergencia, valores por unidad, corrección del factor de potencia, solar y OpenDSS');
export const FALTA_CORTO = tr('el cortocircuito en redes 120/240 V trifilares todavía no se calcula');
