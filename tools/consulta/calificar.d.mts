export interface Pregunta { pregunta: string; numerales: string[]; respuesta?: string; comprobar?: string }
export interface Banco { que_es: string; preguntas: Pregunta[]; fuera?: string[] }
export interface Nota {
  filas: (Pregunta & { citados: string[]; seguro: boolean; muestra: boolean; puesto: number })[];
  fuera: { pregunta: string; citados: string[]; seguro: boolean }[];
  total: number; primero: number; tres: number; dudas: number; muestra: number; bienFuera: number;
}
export function revisarBanco(banco: Banco, textoDe: (numeral: string) => string | null): string[];
export function calificar(banco: Banco, citar: (pregunta: string) => { numerales: string[]; seguro: boolean; pasaje?: string }): Nota;
export function resumen(nota: Nota, todo?: boolean): string;
