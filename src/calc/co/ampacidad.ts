import tabla from '../../norms/tables/ntc-2050-ampacidad.json';
import protecciones from '../../norms/tables/ntc-2050-protecciones.json';
import type { Ref, Resultado } from '../resultado';
import { CONDUCTORES, conductor, type Conductor, type Material } from './conductores';
import { numeroEs } from '../numeroEs';

/** Ampacidad, interruptores normalizados y conductor de tierra de equipos según la NTC 2050. */

const ref = (norma: { norma: string; edicion: string }, numeral: string): Ref => ({ norma: norma.norma, numeral, edicion: norma.edicion });
const AMPACIDAD = ref(tabla, `Tabla ${tabla.tablas.ampacidad.tabla}`);
const AMBIENTE = ref(tabla, `Tabla ${tabla.tablas.factorAmbiente.tabla}`);
const AGRUPAMIENTO = ref(tabla, `Tabla ${tabla.tablas.factorAgrupamiento.tabla}`);
const TERMINALES = ref(tabla, '110.14(C)(1)');
const TIERRA = ref(protecciones, `Tabla ${protecciones.tablas.tierraEquipos.tabla}`);
const AUMENTO_TIERRA = ref(protecciones, '250.122(B)');

export type ColumnaTemp = 60 | 75 | 90;
const columna = (t: ColumnaTemp) => tabla.columnas_C.indexOf(t);

/** Temperatura del aislamiento con la que se corrige por ambiente y agrupamiento. */
export type AislamientoC = 75 | 90;
/** La que se usa cuando no se sabe el aislamiento. Con uno de 90 °C el resultado queda del lado seguro. */
export const AISLAMIENTO_C: AislamientoC = 75;

/** Ampacidad de la tabla, sin corregir. undefined: la norma no trae ese valor. */
export const ampacidadTabla_A = (calibre: string, material: Material, temperatura_C: ColumnaTemp): number | undefined =>
  tabla.ampacidad_A.find((f) => f.calibre === calibre)?.[material][columna(temperatura_C)] ?? undefined;

/** Factor por temperatura ambiente; NaN fuera de la tabla o sin temperatura. */
export function factorAmbiente(ambiente_C: number, temperatura_C: ColumnaTemp = AISLAMIENTO_C): number {
  if (!Number.isFinite(ambiente_C)) return NaN;
  return tabla.factorAmbiente.find((f) => ambiente_C <= f.hasta_C)?.factor[columna(temperatura_C)] ?? NaN;
}

/** Factor por número de conductores portadores de corriente en la misma canalización. */
export const factorAgrupamiento = (portadores: number): number =>
  Number.isFinite(portadores) && portadores > 0 ? tabla.factorAgrupamiento.find((f) => f.hasta === null || portadores <= f.hasta)!.factor : NaN;

/** Columna que manda en los terminales del equipo cuando no está marcado para otra: 60 °C hasta 1 AWG y 75 °C de 1/0 en
 * adelante. La norma permite 75 °C en circuitos de más de 100 A con calibres menores; aquí no se usa, del lado seguro. */
export const columnaTerminal = (c: Pick<Conductor, 'seccion_mm2'>): ColumnaTemp => (c.seccion_mm2 <= conductor('1')!.seccion_mm2 ? 60 : 75);

export interface AmpacidadPedida {
  calibre: string;
  material: Material;
  ambiente_C: number;
  /** Conductores portadores de corriente en la canalización, contando los de todos los circuitos. */
  portadores: number;
  /** Ausente: 75 °C. */
  aislamiento_C?: AislamientoC;
}

export interface Ampacidad {
  /** Por conductor. null: falta un valor de la norma. */
  ampacidad_A: number | null;
  /** Mandan los terminales y no el aislamiento corregido. */
  porTerminales: boolean;
  base_A: number | null;
  factorAmbiente: number;
  factorAgrupamiento: number;
}

/** Ampacidad de un conductor: la del aislamiento, corregida por ambiente y agrupamiento, sin pasar de la de los
 * terminales. Hasta 10 AWG el tope de los terminales coincide con la protección máxima de 240.4(D). */
export function ampacidadConductor({ calibre, material, ambiente_C, portadores, aislamiento_C = AISLAMIENTO_C }: AmpacidadPedida): Resultado<Ampacidad> {
  const c = conductor(calibre), fa = factorAmbiente(ambiente_C, aislamiento_C), fg = factorAgrupamiento(portadores);
  const aislamiento_A = ampacidadTabla_A(calibre, material, aislamiento_C);
  const terminal_C = c && columnaTerminal(c);
  const terminal_A = terminal_C && ampacidadTabla_A(calibre, material, terminal_C);
  const referencias = [AMPACIDAD, AMBIENTE, AGRUPAMIENTO, TERMINALES];
  if (!c || !terminal_C || aislamiento_A === undefined || terminal_A === undefined || !Number.isFinite(fa) || !Number.isFinite(fg)) {
    const motivo = !c || aislamiento_A === undefined || terminal_A === undefined ? `La NTC 2050 no da la ampacidad de ${calibre} en ${material} a ${aislamiento_C} °C.`
      : !Number.isFinite(fa) ? `La temperatura ambiente debe ser un número de hasta ${aislamiento_C - 5} °C para conductores de ${aislamiento_C} °C.`
        : 'El número de conductores debe ser mayor que 0.';
    return { valor: { ampacidad_A: null, porTerminales: false, base_A: null, factorAmbiente: fa, factorAgrupamiento: fg }, pasos: [], advertencias: [motivo], referencias };
  }
  const corregida_A = aislamiento_A * fa * fg;
  const porTerminales = terminal_A < corregida_A;
  const es = (n: number) => numeroEs(n, 2);
  return {
    valor: { ampacidad_A: Math.min(corregida_A, terminal_A), porTerminales, base_A: porTerminales ? terminal_A : aislamiento_A, factorAmbiente: fa, factorAgrupamiento: fg },
    pasos: [
      { nombre: `Ampacidad a ${aislamiento_C} °C`, formula: 'I (tabla)', valor: aislamiento_A, unidad: 'A' },
      { nombre: 'Corregida por ambiente y agrupamiento', formula: 'I · Fa · Fg', sustitucion: `${es(aislamiento_A)} · ${es(fa)} · ${es(fg)}`, valor: corregida_A, unidad: 'A' },
      { nombre: `Tope de los terminales a ${terminal_C} °C`, formula: 'I (tabla)', valor: terminal_A, unidad: 'A' }
    ],
    advertencias: tabla.tablas.ampacidad.confirmado ? [] : ['Valores leídos de la imagen de la norma, pendientes de confirmar contra la copia impresa.'],
    referencias
  };
}

/** Valores nominales normalizados de interruptores y fusibles, A. */
export const INTERRUPTORES_A: number[] = protecciones.interruptores_A;

const MM2_POR_KCMIL = 0.506707;

export interface PedidoTierra {
  proteccion_A: number;
  /** De cada corrida, si hay varias en paralelo. */
  seccionFase_mm2: number;
  material: Material;
  /** La fase más pequeña con ampacidad suficiente. Si la instalada es mayor, la tierra crece en la misma proporción, 250.122(B). */
  seccionMinima_mm2?: number;
  corridas?: number;
}

/** Conductor de tierra de equipos: sale de la protección del circuito, crece con las fases cuando estas se engrosan (por
 * caída de tensión, por ejemplo) y nunca se exige mayor que los conductores del circuito. */
export function tierraEquipos({ proteccion_A, seccionFase_mm2, material, seccionMinima_mm2, corridas = 1 }: PedidoTierra): Resultado<{ calibre: string | null; seccion_mm2: number | null }> {
  const base = conductor(proteccion_A > 0 ? protecciones.tierraEquipos.find((f) => proteccion_A <= f.hasta_A)?.[material] ?? '' : '');
  if (!base) return { valor: { calibre: null, seccion_mm2: null }, pasos: [], advertencias: [`La tabla no da el conductor de tierra para una protección de ${proteccion_A} A en ${material}.`], referencias: [TIERRA] };
  // La proporción se hace con el área en kcmil: los mm² de la tabla vienen redondeados y a veces suben un calibre de más.
  const area_kcmil = (seccion_mm2: number) => CONDUCTORES.find((x) => x.seccion_mm2 === seccion_mm2)?.area_kcmil ?? seccion_mm2 / MM2_POR_KCMIL;
  const crece = seccionMinima_mm2 !== undefined && seccionMinima_mm2 > 0 && seccionFase_mm2 > seccionMinima_mm2 ? area_kcmil(seccionFase_mm2) / area_kcmil(seccionMinima_mm2) : 1;
  const pedida_kcmil = base.area_kcmil * crece;
  const c = crece === 1 ? base : CONDUCTORES.find((x) => x.area_kcmil >= pedida_kcmil * (1 - 1e-6)) ?? CONDUCTORES[CONDUCTORES.length - 1];
  const tope_mm2 = seccionFase_mm2 * corridas, pasaTope = c.seccion_mm2 > tope_mm2;
  const es = (n: number) => numeroEs(n, 2);
  const igual = pasaTope ? CONDUCTORES.filter((x) => x.seccion_mm2 <= tope_mm2).pop() : undefined;
  return {
    valor: !pasaTope ? { calibre: c.calibre, seccion_mm2: c.seccion_mm2 } : corridas === 1 || !igual ? { calibre: igual?.seccion_mm2 === tope_mm2 ? igual.calibre : null, seccion_mm2: tope_mm2 } : { calibre: igual.calibre, seccion_mm2: igual.seccion_mm2 },
    pasos: [
      { nombre: 'Sección mínima por la protección', formula: `Tabla ${protecciones.tablas.tierraEquipos.tabla}`, valor: base.seccion_mm2, unidad: 'mm²' },
      ...(crece > 1 ? [{ nombre: 'Aumento igual al de las fases', formula: 'área × fase ÷ fase mínima', sustitucion: `${es(base.area_kcmil)} × ${es(area_kcmil(seccionFase_mm2))} ÷ ${es(area_kcmil(seccionMinima_mm2!))}`, valor: pedida_kcmil, unidad: 'kcmil' }] : [])
    ],
    advertencias: pasaTope ? ['No se exige mayor que los conductores del circuito.'] : [],
    referencias: crece > 1 ? [TIERRA, AUMENTO_TIERRA] : [TIERRA]
  };
}
