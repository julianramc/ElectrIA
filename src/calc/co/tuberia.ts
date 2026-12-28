import tabla from '../../norms/tables/ntc-2050-cap9.json';
import type { Paso, Ref, Resultado } from '../resultado';
import { numeroEs } from '../numeroEs';

/** Llenado de tubería según el capítulo 9 de la NTC 2050: Tabla 1 (porcentajes), Tabla 4 (tuberías) y Tabla 5 (conductores
 * con aislamiento). Los conductores de tierra también ocupan espacio y se cuentan (nota 3). */

export type TipoTuberia = 'pvc40' | 'pvc80' | 'pvcA' | 'emt' | 'imc' | 'rmc';
export type Aislamiento = 'THHN' | 'THW' | 'XHHW';
export interface TamanoTuberia { designacion_mm: number; pulgadas: string; diametro_mm: number }
export interface Tuberia { id: TipoTuberia; nombre: string; articulo: string; tamanos: TamanoTuberia[] }

export const TUBERIAS = tabla.tuberias as Tuberia[];
export const AISLAMIENTOS = tabla.aislamientos as { id: Aislamiento; nombre: string }[];
export const tuberia = (id: string): Tuberia | undefined => TUBERIAS.find((t) => t.id === id);

const ref = (n: { tabla: string }): Ref => ({ norma: tabla.norma, numeral: `Capítulo 9, Tabla ${n.tabla}`, edicion: tabla.edicion });
const REFERENCIAS = [ref(tabla.tablas.ocupacion), ref(tabla.tablas.tuberias), ref(tabla.tablas.conductores)];
const es = (n: number, d = 1) => numeroEs(n, d);

/** '21 mm (3/4")': la designación de la norma y la que se pide en la ferretería. */
export const nombreTamano = (t: Pick<TamanoTuberia, 'designacion_mm' | 'pulgadas'>): string => `${t.designacion_mm} mm (${t.pulgadas}")`;

/** Área de un conductor con su aislamiento. undefined: la tabla no trae ese calibre. */
export const areaConductor_mm2 = (calibre: string, aislamiento: Aislamiento): number | undefined =>
  tabla.conductores_mm2.find((c) => c.calibre === calibre)?.[aislamiento] ?? undefined;

/** Diámetro exterior de un conductor con su aislamiento, del área de la misma tabla. */
export const diametroConductor_mm = (calibre: string, aislamiento: Aislamiento): number | undefined => {
  const a = areaConductor_mm2(calibre, aislamiento);
  return a === undefined ? undefined : 2 * Math.sqrt(a / Math.PI);
};

export const areaTuberia_mm2 = (t: Pick<TamanoTuberia, 'diametro_mm'>): number => (Math.PI / 4) * t.diametro_mm ** 2;

/** Porcentaje de la sección que pueden ocupar n conductores. Un niple de hasta 0,6 m llega a 60 % (nota 4). */
export const ocupacionMaxima_pct = (conductores: number, niple = false): number =>
  niple ? tabla.ocupacion_pct.niple : conductores === 1 ? tabla.ocupacion_pct.uno : conductores === 2 ? tabla.ocupacion_pct.dos : tabla.ocupacion_pct.masDeDos;

export interface GrupoConductores { calibre: string; cantidad: number; /** Ausente: el de la tubería. */ aislamiento?: Aislamiento }
export interface PedidoLlenado {
  tipo: TipoTuberia;
  /** Los de una sola tubería: fases, neutro y tierra. */
  conductores: GrupoConductores[];
  aislamiento: Aislamiento;
  niple?: boolean;
}

export interface Llenado {
  tamano: TamanoTuberia;
  conductores: number;
  ocupada_mm2: number;
  permitida_mm2: number;
  llenado_pct: number;
  limite_pct: number;
  cumple: boolean;
}

type Medida = { n: number; ocupada_mm2: number; area_mm2?: number };

/** Suma de áreas. area_mm2: la de cada conductor cuando todos son iguales. Un texto si falta algo. */
function medir({ conductores, aislamiento }: PedidoLlenado): Medida | string {
  const grupos = conductores.filter((c) => c.cantidad !== 0);
  if (!grupos.length || grupos.some((c) => !Number.isInteger(c.cantidad) || c.cantidad < 0)) return 'La cantidad de conductores debe ser un número entero mayor que cero.';
  const areas = grupos.map((c) => areaConductor_mm2(c.calibre, c.aislamiento ?? aislamiento)), falta = areas.indexOf(undefined);
  if (falta >= 0) return `No está cargada el área del conductor ${grupos[falta].calibre} con aislamiento ${grupos[falta].aislamiento ?? aislamiento}.`;
  return {
    n: grupos.reduce((s, c) => s + c.cantidad, 0),
    ocupada_mm2: grupos.reduce((s, c, i) => s + c.cantidad * areas[i]!, 0),
    area_mm2: areas.every((a) => a === areas[0]) ? areas[0] : undefined
  };
}

/** Con conductores iguales, un decimal de 0,8 o más sube al entero siguiente (nota 7). */
const cabe = (m: Medida, permitida_mm2: number) => m.ocupada_mm2 <= permitida_mm2
  || (m.area_mm2 !== undefined && permitida_mm2 / m.area_mm2 >= m.n - 1 + tabla.decimalQueSube - 1e-9);

function resultado(p: PedidoLlenado, m: Medida, tamano: TamanoTuberia): Resultado<Llenado> {
  const total = areaTuberia_mm2(tamano), limite_pct = ocupacionMaxima_pct(m.n, p.niple), permitida_mm2 = (total * limite_pct) / 100;
  const llenado_pct = (m.ocupada_mm2 / total) * 100, cumple = cabe(m, permitida_mm2);
  const advertencias: string[] = [];
  if (cumple && m.ocupada_mm2 > permitida_mm2) advertencias.push(`Pasa por la nota 7: con conductores iguales, un decimal de ${es(tabla.decimalQueSube)} o más permite uno más.`);
  if (m.n === 3 && m.area_mm2) {
    const relacion = tamano.diametro_mm / Math.sqrt((4 * m.area_mm2) / Math.PI);
    if (relacion >= 2.8 && relacion <= 3.2) advertencias.push(`Tres conductores iguales se pueden trabar al halarlos: el diámetro del tubo es ${es(relacion)} veces el del conductor. Prefiere el tamaño siguiente.`);
  }
  const pasos: Paso[] = [
    { nombre: 'Área que ocupan los conductores', formula: 'Σ n × a (Tabla 5)', sustitucion: p.conductores.filter((c) => c.cantidad).map((c) => `${c.cantidad} × ${es(areaConductor_mm2(c.calibre, c.aislamiento ?? p.aislamiento)!, 3)}`).join(' + '), valor: m.ocupada_mm2, unidad: 'mm²' },
    { nombre: `Área permitida en ${nombreTamano(tamano)}`, formula: `${limite_pct} % × área total (Tablas 1 y 4)`, sustitucion: `${es(limite_pct / 100, 2)} × ${es(total, 0)}`, valor: permitida_mm2, unidad: 'mm²' },
    { nombre: 'Llenado', formula: 'ocupada ÷ total', sustitucion: `${es(m.ocupada_mm2)} ÷ ${es(total, 0)}`, valor: llenado_pct, unidad: '%' }
  ];
  return { valor: { tamano, conductores: m.n, ocupada_mm2: m.ocupada_mm2, permitida_mm2, llenado_pct, limite_pct, cumple }, pasos, advertencias, referencias: REFERENCIAS };
}

const sinValor = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias: REFERENCIAS });

/** Revisa un tamaño de tubería. */
export function llenadoTuberia(p: PedidoLlenado & { designacion_mm: number }): Resultado<Llenado | null> {
  const t = tuberia(p.tipo), tamano = t?.tamanos.find((x) => x.designacion_mm === p.designacion_mm), m = medir(p);
  if (!t || !tamano) return sinValor(`La norma no trae ${t ? `${t.nombre} de ${p.designacion_mm} mm` : 'esa tubería'}.`);
  return typeof m === 'string' ? sinValor(m) : resultado(p, m, tamano);
}

/** El tamaño más pequeño que cumple. null si no cabe en ninguno. */
export function tuberiaMinima(p: PedidoLlenado): Resultado<Llenado | null> {
  const t = tuberia(p.tipo), m = medir(p);
  if (!t) return sinValor('La norma no trae esa tubería.');
  if (typeof m === 'string') return sinValor(m);
  const tamano = t.tamanos.find((x) => cabe(m, (areaTuberia_mm2(x) * ocupacionMaxima_pct(m.n, p.niple)) / 100));
  return tamano ? resultado(p, m, tamano) : sinValor(`No caben en ${t.nombre} de ${nombreTamano(t.tamanos[t.tamanos.length - 1])}, la más grande. Reparte los conductores en varias tuberías.`);
}
