import tabla from '../../norms/tables/ntc-2050-ampacidad.json';
import protecciones from '../../norms/tables/ntc-2050-protecciones.json';
import type { Ref, Resultado } from '../resultado';
import { CONDUCTORES, conductor, type Conductor, type Material } from './conductores';

/** Ampacidad, interruptores normalizados y conductor de tierra de equipos según la NTC 2050. */

const ref = (norma: { norma: string; edicion: string }, numeral: string): Ref => ({ norma: norma.norma, numeral, edicion: norma.edicion });
const AMPACIDAD = ref(tabla, `Tabla ${tabla.tablas.ampacidad.tabla}`);
const AMBIENTE = ref(tabla, `Tabla ${tabla.tablas.factorAmbiente.tabla}`);
const AGRUPAMIENTO = ref(tabla, `Tabla ${tabla.tablas.factorAgrupamiento.tabla}`);
const TERMINALES = ref(tabla, '110.14(C)(1)');
const TIERRA = ref(protecciones, `Tabla ${protecciones.tablas.tierraEquipos.tabla}`);

export type ColumnaTemp = 60 | 75 | 90;
const columna = (t: ColumnaTemp) => tabla.columnas_C.indexOf(t);

/** Aislamiento con el que se calcula: 75 °C (THWN, THW). Con uno de 90 °C el resultado queda del lado seguro. */
export const AISLAMIENTO_C: ColumnaTemp = 75;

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
export function ampacidadConductor({ calibre, material, ambiente_C, portadores }: AmpacidadPedida): Resultado<Ampacidad> {
  const c = conductor(calibre), fa = factorAmbiente(ambiente_C), fg = factorAgrupamiento(portadores);
  const aislamiento_A = ampacidadTabla_A(calibre, material, AISLAMIENTO_C);
  const terminal_C = c && columnaTerminal(c);
  const terminal_A = terminal_C && ampacidadTabla_A(calibre, material, terminal_C);
  const referencias = [AMPACIDAD, AMBIENTE, AGRUPAMIENTO, TERMINALES];
  if (!c || !terminal_C || aislamiento_A === undefined || terminal_A === undefined || !Number.isFinite(fa) || !Number.isFinite(fg)) {
    const motivo = !c || aislamiento_A === undefined || terminal_A === undefined ? `La NTC 2050 no da la ampacidad de ${calibre} en ${material} a ${AISLAMIENTO_C} °C.`
      : !Number.isFinite(fa) ? `La temperatura ambiente debe ser un número de hasta 70 °C para conductores de ${AISLAMIENTO_C} °C.`
        : 'El número de conductores debe ser mayor que 0.';
    return { valor: { ampacidad_A: null, porTerminales: false, base_A: null, factorAmbiente: fa, factorAgrupamiento: fg }, pasos: [], advertencias: [motivo], referencias };
  }
  const corregida_A = aislamiento_A * fa * fg;
  const porTerminales = terminal_A < corregida_A;
  const es = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 });
  return {
    valor: { ampacidad_A: Math.min(corregida_A, terminal_A), porTerminales, base_A: porTerminales ? terminal_A : aislamiento_A, factorAmbiente: fa, factorAgrupamiento: fg },
    pasos: [
      { nombre: `Ampacidad a ${AISLAMIENTO_C} °C`, formula: 'I (tabla)', valor: aislamiento_A, unidad: 'A' },
      { nombre: 'Corregida por ambiente y agrupamiento', formula: 'I · Fa · Fg', sustitucion: `${es(aislamiento_A)} · ${es(fa)} · ${es(fg)}`, valor: corregida_A, unidad: 'A' },
      { nombre: `Tope de los terminales a ${terminal_C} °C`, formula: 'I (tabla)', valor: terminal_A, unidad: 'A' }
    ],
    advertencias: tabla.tablas.ampacidad.confirmado ? [] : ['Valores leídos de la imagen de la norma, pendientes de confirmar contra la copia impresa.'],
    referencias
  };
}

/** Valores nominales normalizados de interruptores y fusibles, A. */
export const INTERRUPTORES_A: number[] = protecciones.interruptores_A;

/** Conductor de tierra de equipos: sale de la protección del circuito y nunca se exige mayor que los conductores de fase.
 * No aplica el aumento proporcional de 250.122(B) cuando las fases se engrosan por caída de tensión. */
export function tierraEquipos({ proteccion_A, seccionFase_mm2, material }: { proteccion_A: number; seccionFase_mm2: number; material: Material }):
Resultado<{ calibre: string | null; seccion_mm2: number | null }> {
  const c = conductor(proteccion_A > 0 ? protecciones.tierraEquipos.find((f) => proteccion_A <= f.hasta_A)?.[material] ?? '' : '');
  if (!c) return { valor: { calibre: null, seccion_mm2: null }, pasos: [], advertencias: [`La tabla no da el conductor de tierra para una protección de ${proteccion_A} A en ${material}.`], referencias: [TIERRA] };
  const igualFase = c.seccion_mm2 > seccionFase_mm2;
  return {
    valor: igualFase ? { calibre: CONDUCTORES.find((x) => x.seccion_mm2 === seccionFase_mm2)?.calibre ?? null, seccion_mm2: seccionFase_mm2 } : { calibre: c.calibre, seccion_mm2: c.seccion_mm2 },
    pasos: [{ nombre: 'Sección mínima por la protección', formula: `Tabla ${protecciones.tablas.tierraEquipos.tabla}`, valor: c.seccion_mm2, unidad: 'mm²' }],
    advertencias: igualFase ? ['No se exige mayor que los conductores del circuito.'] : [],
    referencias: [TIERRA]
  };
}
