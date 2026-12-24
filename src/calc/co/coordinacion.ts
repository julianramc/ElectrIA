import type { Estado, Paso, Ref, Resultado } from '../resultado';

/** Coordinación básica por corriente entre dos interruptores en serie. En sobrecarga, por la razón entre corrientes nominales.
 * En cortocircuito, hasta la corriente en que el de arriba puede empezar a disparar al instante. No reemplaza las tablas de
 * selectividad del fabricante, que pueden dar un valor mayor. */

const RETIE: Ref = { norma: 'RETIE L3', numeral: 'Artículo 3.8.1, literal a', edicion: 'Resolución 40284 del 23 de junio de 2026' };
/** Ninguna norma colombiana fija la razón. 1,6 es la condición de los fabricantes para sobrecarga. */
const FABRICANTE: Ref = { norma: 'Schneider Electric', numeral: 'Selectivity, reglas básicas, página A-7', edicion: 'LVPED318033EN, 2019' };
export const RAZON_SOBRECARGA = 1.6;

export interface PedidoCoordinacion {
  arriba_A: number;
  abajo_A: number;
  /** Mayor corriente a la que el de arriba seguro no dispara al instante. */
  sinDisparo_A?: number;
  /** Mayor cortocircuito donde está el de abajo. */
  falla_A?: number;
}

export interface Coordinacion {
  razon: number;
  sobrecarga: Estado;
  /** Hasta aquí solo dispara el de abajo. */
  limite_A?: number;
  cortocircuito: 'total' | 'parcial' | 'sin-dato';
  estado: Estado;
}

export function coordinar({ arriba_A, abajo_A, sinDisparo_A, falla_A }: PedidoCoordinacion): Resultado<Coordinacion | null> {
  const referencias = [RETIE, FABRICANTE], es = (n: number, d = 2) => n.toLocaleString('es-CO', { maximumFractionDigits: d });
  if (!(arriba_A > 0 && abajo_A > 0) || !Number.isFinite(arriba_A + abajo_A)) return { valor: null, pasos: [], advertencias: ['Escribe la corriente nominal de los dos interruptores.'], referencias };
  const razon = arriba_A / abajo_A, sobrecarga: Estado = razon >= RAZON_SOBRECARGA - 1e-9 ? 'cumple' : razon > 1 ? 'revisar' : 'no-cumple';
  const limite_A = sinDisparo_A !== undefined && sinDisparo_A > 0 ? sinDisparo_A : undefined;
  const cortocircuito = limite_A === undefined || falla_A === undefined || !(falla_A > 0) ? 'sin-dato' : falla_A <= limite_A ? 'total' : 'parcial';
  const pasos: Paso[] = [{ nombre: 'Razón entre corrientes nominales', formula: 'In arriba / In abajo', sustitucion: `${es(arriba_A)} / ${es(abajo_A)}`, valor: razon, unidad: '' }];
  if (limite_A !== undefined) pasos.push({ nombre: 'Límite en cortocircuito', formula: 'corriente en que el de arriba aún no dispara al instante', valor: limite_A, unidad: 'A' });
  const advertencias: string[] = [];
  if (sobrecarga === 'no-cumple') advertencias.push('El de arriba no es mayor que el de abajo: en una sobrecarga puede disparar primero y dejar sin servicio a los demás circuitos.');
  else if (sobrecarga === 'revisar') advertencias.push(`La razón es ${es(razon)} y se busca ${es(RAZON_SOBRECARGA)} o más. Compara las curvas del fabricante.`);
  if (cortocircuito === 'parcial') advertencias.push(`Con cortocircuitos de más de ${es(limite_A!, 0)} A pueden disparar los dos. El fabricante puede garantizar más en sus tablas de selectividad.`);
  return {
    valor: { razon, sobrecarga, limite_A, cortocircuito, estado: sobrecarga !== 'cumple' ? sobrecarga : cortocircuito === 'total' ? 'cumple' : 'revisar' },
    pasos, advertencias, referencias
  };
}
