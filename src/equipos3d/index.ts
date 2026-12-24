import { cajaConexiones, empalme } from './conexion';
import { bombillo, fotocelda, luminaria } from './iluminacion';
import { marca, suiche, toma } from './pared';
import { breaker, tablero } from './tablero';
import type { Fabrica } from './tipos';

/** La biblioteca de equipos. Para sumar uno: una fábrica que devuelva su grupo y sus bornes, y una línea aquí. */
export const PIEZAS: Record<string, Fabrica> = { breaker, tablero, cajaConexiones, empalme, fotocelda, luminaria, bombillo, toma, suiche, marca };

export type { CableMontado, EstadoMontaje, Montaje, PiezaMontada } from './tipos';
