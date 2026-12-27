import ramales from '../norms/tables/ntc-2050-210-24.json';
import { conductor } from '../calc/co/conductores';
import type { Limite } from '../ui/design';
import type { LimiteVerificado, Regulacion } from '../calc/co/regulacion';
import { leerNumero, numeroEs } from '../calc/numeroEs';
import type { Ref } from '../calc/resultado';
import type { CalculoGuia, Elegido, NumeroGuia, PasoGuia } from './tipos';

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

/** Lo escrito, ya como número. `falta`: qué hay que escribir o corregir antes de calcular; vacío si se puede calcular. */
export function leerNumeros(numeros: NumeroGuia[], elegido: Elegido): { valores: Record<string, number | undefined>; falta: string[] } {
  const valores: Record<string, number | undefined> = {}, falta: string[] = [];
  for (const n of numeros) {
    const escrito = (elegido[n.id] ?? n.porDefecto ?? '').trim(), x = leerNumero(escrito);
    if (!escrito) { if (!n.opcional) falta.push(''); continue; }
    if (Number.isNaN(x) || x < n.min || x > n.max) falta.push(`${n.pregunta}: escribe un número entre ${numeroEs(n.min, 1)} y ${numeroEs(n.max, 1)} ${n.unidad}.`);
    else valores[n.id] = x;
  }
  return { valores, falta };
}

/** Todavía no hay con qué calcular. */
export const sinCalcular = (etiqueta: string, falta: string[]): CalculoGuia =>
  ({ principal: { etiqueta, valor: null, unidad: '' }, partes: [], pasos: [], advertencias: falta.filter(Boolean), referencias: [] });

export const awg = (calibre: string): string => `${calibre} ${conductor(calibre)!.unidad}`;

/** La caída del ramal contra lo que recomienda la norma. */
export function limiteDeCaida(r: Regulacion): Limite {
  const l = r.limites.find((x): x is LimiteVerificado => x.id === 'ramal')!;
  return { etiqueta: 'Caída de tensión', valor: l.caida_pct, limite: l.limite_pct, unidad: '%', estado: l.estado };
}

/** El sitio donde se calculan las guías: tubo PVC pesado, cable de cobre con aislamiento de 90 °C y hasta 40 °C de ambiente, para que sirva también en tierra caliente. */
export const SITIO = { material: 'cobre', tramo: 'ramal', tipoTuberia: 'pvc40', ambiente_C: 40 } as const;
export const TUBO = 'PVC pesado (SCH 40)';
export const CABLE = 'Cable de cobre con aislamiento de 90 °C (THHN/THWN-2)';
export const DISTANCIA: NumeroGuia = { id: 'distancia', pregunta: 'Distancia', unidad: 'm', ayuda: 'Siguiendo el tubo, solo de ida: del tablero hasta el aparato, con subidas y bajadas.', min: 1, max: 500 };
