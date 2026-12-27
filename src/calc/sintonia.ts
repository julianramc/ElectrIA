import { enColombia } from './perfilActivo';

/** Frecuencia a la que resuena un banco de condensadores con reactancias de `reactancia_pct`: f ÷ √p. Con 7 % da 189 Hz en una red de
 * 50 Hz y 227 Hz en la de Colombia, de 60 Hz. */
export const sintonia_Hz = (reactancia_pct: number, red_Hz: number = enColombia() ? 60 : 50): number => Math.round(red_Hz / Math.sqrt(reactancia_pct / 100));
