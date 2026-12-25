import ampacidad from '../../norms/tables/ntc-2050-ampacidad.json';
import capitulo9 from '../../norms/tables/ntc-2050-cap9.json';
import { numeroEs } from '../numeroEs';
import type { Paso, Ref, Resultado } from '../resultado';
import { temperaturaAislamiento } from './aislamiento';
import { ampacidadConductor, factorAgrupamiento, type AislamientoC } from './ampacidad';
import { conductor, type Material } from './conductores';
import { llenadoTuberia, tuberiaMinima, type Aislamiento, type GrupoConductores, type Llenado, type TipoTuberia } from './tuberia';

/** Varios circuitos en una misma tubería: cuántos conductores llevan corriente, cuánto baja la ampacidad de todos y qué tubo
 * los recibe. Tabla 310.15(B)(3)(a) y capítulo 9 de la NTC 2050. */

export interface CircuitoCompartido {
  nombre: string;
  calibre: string;
  material: Material;
  /** Fases y neutro, de todas sus corridas. */
  activos: number;
  /** Conductores en paralelo por fase. */
  corridas: number;
  /** Lleva dos o más fases y neutro. El neutro puede no contar, según 310.15(B)(5). */
  conNeutroComun: boolean;
  aislamiento: Aislamiento;
  ambiente_C: number;
  /** Lo que debe soportar: la mayor entre su corriente y su protección. */
  requerida_A: number;
  /** Calibre de la tierra que le toca por su protección. */
  tierra: string;
}

export interface PedidoCanalizacion {
  tipo: TipoTuberia;
  /** Ausente: la más pequeña que cumple. */
  designacion_mm?: number;
  /** El trecho que van juntos. Hasta 0,6 m es un niple. */
  longitud_m?: number;
  circuitos: CircuitoCompartido[];
  /** Una sola tierra para todos, la más gruesa, o la de cada circuito. */
  tierra: 'una' | 'por-circuito';
}

export interface CircuitoRevisado {
  nombre: string;
  calibre: string;
  /** Si fuera solo en su tubería. null: falta un valor de la norma. */
  solo_A: number | null;
  junta_A: number | null;
  requerida_A: number;
  cumple: boolean;
}

export interface Canalizacion {
  /** Conductores que llevan corriente. Las tierras no cuentan. */
  portadores: number;
  factor: number;
  tierras: GrupoConductores[];
  /** Todos los que ocupan espacio, con las tierras. */
  conductores: GrupoConductores[];
  /** null: no hay tubería que sirva, o falta un área. */
  llenado: Llenado | null;
  circuitos: CircuitoRevisado[];
  /** El tubo no pasa de su llenado y todos los circuitos soportan lo suyo. */
  cumple: boolean;
}

const ref = (n: { norma: string; edicion: string }, numeral: string): Ref => ({ norma: n.norma, numeral, edicion: n.edicion });
const REFERENCIAS = [
  ref(ampacidad, `Tabla ${ampacidad.tablas.factorAgrupamiento.tabla}`), ref(ampacidad, `Tabla ${ampacidad.tablas.ampacidad.tabla}`), ref(ampacidad, 'Tabla 250.122'),
  ref(capitulo9, `Capítulo 9, Tabla ${capitulo9.tablas.ocupacion.tabla}`), ref(capitulo9, `Capítulo 9, Tabla ${capitulo9.tablas.tuberias.tabla}`), ref(capitulo9, `Capítulo 9, Tabla ${capitulo9.tablas.conductores.tabla}`)
];
const es = (n: number, d = 2) => numeroEs(n, d);
/** '12 AWG', '250 kcmil'. */
const conUnidad = (calibre: string) => { const c = conductor(calibre); return c ? `${c.calibre} ${c.unidad}` : calibre; };
const seccion = (calibre: string) => conductor(calibre)?.seccion_mm2 ?? 0;

/** Junta los iguales, para que la cuenta del llenado se lea corta. */
function agrupar(grupos: GrupoConductores[]): GrupoConductores[] {
  const out: GrupoConductores[] = [];
  for (const g of grupos) {
    const igual = out.find((x) => x.calibre === g.calibre && x.aislamiento === g.aislamiento);
    if (igual) igual.cantidad += g.cantidad; else out.push({ ...g });
  }
  return out;
}

export function canalizacionCompartida(p: PedidoCanalizacion): Resultado<Canalizacion | null> {
  if (!p.circuitos.length || p.circuitos.some((c) => !(c.activos > 0 && c.corridas > 0))) return { valor: null, pasos: [], advertencias: ['Escoge los circuitos que van en la tubería.'], referencias: REFERENCIAS };
  const portadores = p.circuitos.reduce((s, c) => s + c.activos, 0), factor = factorAgrupamiento(portadores);
  // Juntos manda el aislamiento más bajo: el calor de un conductor lo reciben todos.
  const temperaturas = p.circuitos.map((c) => temperaturaAislamiento(c.aislamiento)), juntos_C: AislamientoC = temperaturas.every((t) => t === 90) ? 90 : 75;
  const ampacidad_A = (c: CircuitoCompartido, n: number, aislamiento_C: AislamientoC) => {
    const x = ampacidadConductor({ calibre: c.calibre, material: c.material, ambiente_C: c.ambiente_C, portadores: n, aislamiento_C }).valor.ampacidad_A;
    return x === null ? null : x * c.corridas;
  };
  const circuitos = p.circuitos.map((c): CircuitoRevisado => {
    const junta_A = ampacidad_A(c, portadores, juntos_C);
    // Solo, como lo calcula la app: tres conductores activos por corrida.
    return { nombre: c.nombre, calibre: c.calibre, solo_A: ampacidad_A(c, 3 * c.corridas, temperaturaAislamiento(c.aislamiento)), junta_A, requerida_A: c.requerida_A, cumple: junta_A !== null && junta_A >= c.requerida_A - 1e-9 };
  });

  const propias = p.circuitos.map((c) => ({ calibre: c.tierra, cantidad: 1, aislamiento: c.aislamiento }));
  const tierras = p.tierra === 'una' ? [propias.reduce((a, b) => (seccion(b.calibre) > seccion(a.calibre) ? b : a))] : agrupar(propias);
  const conductores = [...agrupar(p.circuitos.map((c) => ({ calibre: c.calibre, cantidad: c.activos, aislamiento: c.aislamiento }))), ...tierras];
  const niple = p.longitud_m !== undefined && p.longitud_m > 0 && p.longitud_m <= capitulo9.niple_m;
  const pedido = { tipo: p.tipo, conductores, aislamiento: p.circuitos[0].aislamiento, niple };
  const tubo = p.designacion_mm !== undefined ? llenadoTuberia({ ...pedido, designacion_mm: p.designacion_mm }) : tuberiaMinima(pedido);

  const cortos = circuitos.filter((c) => !c.cumple), peor = [...circuitos].sort((a, b) => (a.junta_A ?? 0) / a.requerida_A - (b.junta_A ?? 0) / b.requerida_A)[0], delPeor = p.circuitos[circuitos.indexOf(peor)];
  const advertencias = [
    ...cortos.map((c) => (c.junta_A === null ? `${c.nombre}: la norma no da la ampacidad del ${conUnidad(c.calibre)} en ese material.` : `${c.nombre}: el ${conUnidad(c.calibre)} baja a ${es(c.junta_A, 1)} A y necesita ${es(c.requerida_A, 1)} A. Sube el calibre o pásalo a otra tubería.`)),
    ...(tubo.valor && !tubo.valor.cumple ? [`El tubo queda lleno al ${es(tubo.valor.llenado_pct, 1)} % y el máximo es ${tubo.valor.limite_pct} %.`] : []),
    ...tubo.advertencias,
    ...(p.circuitos.some((c) => c.ambiente_C !== p.circuitos[0].ambiente_C) ? ['Unos circuitos van enterrados y otros no: cada uno se calcula con su temperatura. Revisa el método de instalación.'] : []),
    ...(new Set(temperaturas).size > 1 ? ['Van juntos conductores de 75 y de 90 °C: todos se corrigen desde 75 °C.'] : []),
    ...(p.circuitos.some((c) => c.conNeutroComun) ? ['El neutro de los circuitos de dos o tres fases se cuenta como si llevara corriente, del lado seguro. Falta confirmar en 310.15(B)(5) cuándo se puede dejar de contar.'] : []),
    ...(niple ? ['Por ser un niple se llena hasta el 60 %. El factor por agrupamiento se aplica igual, del lado seguro.'] : [])
  ];
  const pasos: Paso[] = [
    { nombre: 'Conductores que llevan corriente', formula: 'Σ fases y neutro de cada circuito', sustitucion: p.circuitos.map((c) => c.activos).join(' + '), valor: portadores, unidad: 'conductores' },
    { nombre: 'Factor por agrupamiento', formula: `Tabla ${ampacidad.tablas.factorAgrupamiento.tabla}`, valor: factor, unidad: '' },
    ...(peor.junta_A === null ? [] : ampacidadConductor({ calibre: delPeor.calibre, material: delPeor.material, ambiente_C: delPeor.ambiente_C, portadores, aislamiento_C: juntos_C }).pasos.map((x) => ({ ...x, nombre: `${x.nombre}, ${peor.nombre} en ${conUnidad(peor.calibre)}` }))),
    { nombre: p.tierra === 'una' ? 'Tierra común, la mayor' : 'Tierras, una por circuito', formula: 'Tabla 250.122', valor: p.tierra === 'una' ? seccion(tierras[0].calibre) : propias.length, unidad: p.tierra === 'una' ? 'mm²' : 'conductores' },
    ...tubo.pasos
  ];
  return { valor: { portadores, factor, tierras, conductores, llenado: tubo.valor, circuitos, cumple: !cortos.length && !!tubo.valor?.cumple }, pasos, advertencias, referencias: REFERENCIAS };
}
