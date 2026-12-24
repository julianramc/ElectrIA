import ramales from '../norms/tables/ntc-2050-210-24.json';
import type { Ref } from '../calc/resultado';
import type { PasoGuia } from './tipos';

/** Lo que se repite en las guías: cómo dejar el circuito sin corriente, y las citas. */

const RETIE = 'Resolución 40284 de 2026';
export const retie = (numeral: string): Ref => ({ norma: 'RETIE L3', numeral, edicion: RETIE });
export const NTC_RAMALES: Ref = { norma: ramales.norma, numeral: `Tabla ${ramales.tabla}`, edicion: ramales.edicion };

/** "12 AWG si el breaker es de 20 A", con los valores de la NTC 2050. */
export function cableDeCobre(proteccion_A: number): string {
  const r = ramales.circuitos.find((c) => c.proteccion_A === proteccion_A);
  if (!r) throw new Error(`La tabla ${ramales.tabla} no tiene ramales de ${proteccion_A} A`);
  return `${r.calibreMinimo} AWG si el breaker es de ${proteccion_A} A`;
}

export const QUIEN = 'El RETIE pide que una persona con matrícula profesional haga o dirija toda instalación eléctrica (Libro 3, artículo 3.2.1). '
  + 'Esta guía es para entenderla y acompañarla. No la reemplaza.';
export const EMERGENCIA = 'Si alguien queda pegado a la corriente, no lo toques: baja el breaker y llama al 123.';

/** Los tres pasos que van antes de tocar un cable. `entre`: los puntos donde se mide. */
export function dejarSinCorriente(breaker: string, entre: string): PasoGuia[] {
  return [
    { id: 'probador', titulo: 'Comprueba que el probador sirve', detalle: 'Mide en un toma que sí tenga corriente, de otro circuito. Debe marcar cerca de 120 V. Si no marca, no lo uses.' },
    { id: 'cortar', titulo: 'Baja el breaker y bloquéalo', detalle: `${breaker} Ponle cinta o candado y un aviso: "No energizar". Que nadie lo suba mientras trabajas.` },
    { id: 'medir', titulo: 'Mide que no haya corriente', detalle: `Mide ${entre}. Todo debe dar cero. Después vuelve al toma de prueba y confirma que el probador sigue marcando.`, cuidado: 'Un cable que no has medido tiene corriente hasta que demuestres lo contrario.' }
  ];
}
