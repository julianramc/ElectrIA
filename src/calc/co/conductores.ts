import tabla from '../../norms/tables/ntc-2050-conductores.json';
import type { Ref, Resultado } from '../resultado';

/** Conductores AWG y kcmil de la NTC 2050. Los valores están en src/norms/tables/ntc-2050-conductores.json. */

export type Material = 'cobre' | 'aluminio';
export type Tuberia = 'pvc' | 'aluminio' | 'acero';
type PorTuberia = Record<Tuberia, number>;

export interface Conductor {
  calibre: string;
  unidad: string;
  /** De la tabla 8. La sección de la tabla 9 trae una errata en 12 AWG (3,03 por 3,31) y no se usa. */
  seccion_mm2: number;
  area_kcmil: number;
  /** Resistencia en corriente continua a 75 °C, ohm/km. Hasta 8 AWG hay fila de alambre (1 hilo) y de cable (7 hilos). */
  cc: { hilos: number; cobre: number; cobreRecubierto: number; aluminio: number }[];
  /** Corriente alterna, 60 Hz, 75 °C, tres conductores en un tubo, ohm/km. null: la tabla 9 no trae ese calibre o material. */
  ca: { x: PorTuberia; rCobre: PorTuberia; rAluminio: PorTuberia | null; zCobre: PorTuberia; zAluminio: PorTuberia | null } | null;
}

export const CONDUCTORES: readonly Conductor[] = tabla.calibres;
export const conductor = (calibre: string): Conductor | undefined => CONDUCTORES.find((c) => c.calibre === calibre);

const TABLA_8: Ref = { norma: tabla.norma, numeral: 'Capítulo 9, Tabla 8', edicion: tabla.edicion };
const TABLA_9: Ref = { norma: tabla.norma, numeral: 'Capítulo 9, Tabla 9', edicion: tabla.edicion };

export interface ImpedanciaPedida {
  calibre: string;
  material: Material;
  tuberia: Tuberia;
  /** Del conductor en servicio. */
  temperatura_C: number;
}

/** Resistencia y reactancia por kilómetro de un conductor en tubería, en corriente alterna a 60 Hz.
 * null si la norma no trae el valor o la temperatura no es válida: nunca se estima. */
export function impedanciaConductor({ calibre, material, tuberia, temperatura_C }: ImpedanciaPedida):
Resultado<{ resistencia_ohm_km: number | null; reactancia_ohm_km: number | null }> {
  const sinValor = (motivo: string) => ({
    valor: { resistencia_ohm_km: null, reactancia_ohm_km: null }, pasos: [], advertencias: [motivo], referencias: [TABLA_9]
  });
  const c = conductor(calibre);
  if (!c) return sinValor(`El calibre ${calibre} no está en la tabla.`);
  const r75 = (material === 'cobre' ? c.ca?.rCobre : c.ca?.rAluminio)?.[tuberia];
  const x = c.ca?.x[tuberia];
  if (r75 === undefined || x === undefined) return sinValor(`La NTC 2050 no da la resistencia en corriente alterna de ${calibre} ${c.unidad} en ${material}.`);
  if (!Number.isFinite(temperatura_C) || temperatura_C < 0 || temperatura_C > 90) return sinValor('La temperatura del conductor debe estar entre 0 y 90 °C.');

  const alfa = tabla.alfa75[material];
  const r = r75 * (1 + alfa * (temperatura_C - tabla.temperatura_C));
  const rcc = c.cc[c.cc.length - 1][material];
  const es = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 5 });
  const advertencias: string[] = [];
  if (r75 < rcc) advertencias.push(`La Tabla 9 redondea ${calibre} ${c.unidad} a ${es(r75)} Ω/km, por debajo de su resistencia en continua (${es(rcc)} Ω/km). La caída real puede ser un ${Math.ceil((rcc / r75 - 1) * 100)} % mayor.`);
  if (!tabla.tablas.ca.confirmado) advertencias.push('Valores leídos de la imagen de la norma, pendientes de confirmar contra la copia impresa.');
  return {
    valor: { resistencia_ohm_km: r, reactancia_ohm_km: x },
    pasos: [
      { nombre: 'Resistencia a 75 °C', formula: 'R₇₅ (Tabla 9)', valor: r75, unidad: 'Ω/km' },
      { nombre: `Resistencia a ${es(temperatura_C)} °C`, formula: 'R = R₇₅ · [1 + α · (T − 75)]', sustitucion: `${es(r75)} · [1 + ${es(alfa)} · (${es(temperatura_C)} − 75)]`, valor: r, unidad: 'Ω/km' },
      { nombre: 'Reactancia a 60 Hz', formula: 'X (Tabla 9)', valor: x, unidad: 'Ω/km' }
    ],
    advertencias,
    referencias: [TABLA_9, TABLA_8]
  };
}
