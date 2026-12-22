/** Lo que devuelve todo cálculo nuevo de ElectrIA (AGENTS.md, "Reglas de cálculo").
 * Las pantallas, las exportaciones y la IA solo muestran esto: nunca calculan. */

export interface Ref {
  /** Con el libro si lo tiene: 'RETIE L3', 'NTC 2050'. */
  norma: string;
  numeral: string;
  edicion: string;
}

export interface Paso {
  nombre: string;
  formula: string;
  /** La fórmula con los números puestos. */
  sustitucion?: string;
  valor: number;
  unidad: string;
}

export interface Resultado<T> {
  /** Los números calculados, con la unidad en el nombre: corriente_A, caida_pct. */
  valor: T;
  pasos: Paso[];
  /** Lo que no cumple o no se pudo verificar. */
  advertencias: string[];
  referencias: Ref[];
}

/** El veredicto frente a la norma. Lo decide el cálculo, no la pantalla. */
export type Estado = 'cumple' | 'revisar' | 'no-cumple';
