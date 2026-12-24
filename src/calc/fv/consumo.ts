/** El consumo hora por hora de un usuario, a partir de lo que trae su factura y de la forma de su día. */

export interface ConsumoFv {
  /** Promedio de la factura. */
  mensual_kWh: number;
  /** La forma del día: 24 valores, de la hora 0 a la 23 en hora legal. Solo importa la proporción entre ellos. Ausente: la residencial. */
  curva?: number[];
}

/** Potencia media por hora de 19 casas de estrato 4 en Bogotá, medidas entre semana. Hernández y Carrillo (2017), Universidad
 * Distrital Francisco José de Caldas, tabla IV. Es una ciudad, un estrato y pocas casas: sirve de partida, no representa a todos. */
export const CURVA_RESIDENCIAL_W = [
  155.604, 129.574, 118.284, 126.935, 164.847, 260.955, 276.258, 316.008, 270.452, 264.971, 275.245, 226.382,
  249.017, 227.338, 218.865, 215.805, 216.064, 239.649, 310.747, 329.949, 305.331, 297.983, 246.101, 180.779
] as const;
export const CURVA_PAREJA: readonly number[] = new Array<number>(24).fill(1);

export const curvaDe = (c: ConsumoFv): readonly number[] => c.curva ?? CURVA_RESIDENCIAL_W;

/** Qué le falta al consumo para poder calcular; ausente si sirve. */
export function consumoMalo(c: ConsumoFv): string | undefined {
  if (!(Number.isFinite(c.mensual_kWh) && c.mensual_kWh > 0)) return 'Escribe el consumo del mes, como sale en la factura.';
  const curva = curvaDe(c);
  if (curva.length !== 24 || !curva.every((x) => Number.isFinite(x) && x >= 0) || !(curva.reduce((a, b) => a + b, 0) > 0)) return 'La curva del día necesita 24 valores de cero en adelante, y al menos uno mayor.';
  return undefined;
}

/** La potencia que consume en cada dato de la serie. Todos los días son iguales: ni fines de semana ni temporadas. */
export function consumoHorario_W(c: ConsumoFv, serie: { n: number; inicio_ms: number; paso_ms: number }, zona_h: number): Float64Array {
  const curva = curvaDe(c), suma = curva.reduce((a, b) => a + b, 0), dia_Wh = (c.mensual_kWh * 12 * 1000) / 365;
  return Float64Array.from({ length: serie.n }, (_, i) => {
    const hora = Math.floor((serie.inicio_ms + i * serie.paso_ms) / 3600000 + zona_h) % 24;
    return (dia_Wh * curva[hora]) / suma;
  });
}
