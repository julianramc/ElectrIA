import { cajaConexiones, empalme } from './conexion';
import { bombillo, fotocelda, luminaria, luminariaVial } from './iluminacion';
import { ducha, guardamotor, motor } from './maquinas';
import { marca, muro, suiche, toma } from './pared';
import { bateria, cajaBateria, cajaContinua, cajaTroncal, corteBateria, inversor, medidor, microinversor, panel, pozo, regulador, seccionador, tanque, techo, tubo, varilla } from './solar';
import { breaker, tablero } from './tablero';
import type { Fabrica } from './tipos';

/** La biblioteca de equipos. Para sumar uno: una fábrica que devuelva su grupo y sus bornes, y una línea aquí. */
export const PIEZAS: Record<string, Fabrica> = {
  breaker, tablero, cajaConexiones, empalme, fotocelda, luminaria, luminariaVial, bombillo, toma, suiche, ducha, guardamotor, motor, muro, marca,
  panel, techo, seccionador, cajaContinua, cajaBateria, corteBateria, inversor, regulador, bateria, medidor, varilla, microinversor, cajaTroncal, pozo, tanque, tubo
};

export type { CableMontado, EstadoMontaje, Montaje, PiezaMontada } from './tipos';
