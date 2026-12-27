import type { Con } from '../../norms/operadores';
import N from '../../norms/tables/ntc-2050-450.json';
import type { Estado, Paso, Ref, Resultado } from '../resultado';
import { INTERRUPTORES_A } from './ampacidad';
import { numeroEs } from '../numeroEs';

/** Transformador de distribución: capacidad según la demanda, pérdidas, regulación y protección en los dos lados. Sigue las
 * guías del operador de red (en EPM, GM-05 y GM-02, y la RA8-002 para el fusible limitador) y la Tabla 450.3(A) de la NTC 2050. */

type O = Con<'transformador'>;

export type FasesTransformador = 1 | 3;
export interface Placa { potencia_kVA: number; sinCarga_pct: number; nucleo_W: number; devanados_W: number; impedancia_pct: number }

const positivo = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n) && n > 0;
const es = (n: number, d = 2) => numeroEs(n, d);
const ref = ({ norma, edicion }: { norma: string; edicion: string }, numeral: string): Ref => ({ norma, numeral, edicion });
const NTC_450: Ref = { norma: N.norma, numeral: `Tabla ${N.tabla}`, edicion: N.edicion };

/** Hasta esta tensión sirven las tablas de 13,2 kV; por encima, las de 33 y 44 kV. */
const SERIE_15_KV = 15;
const tablaDe = (fases: FasesTransformador, primario_kV: number, { transformador: E }: O) => (fases === 1 ? (primario_kV <= SERIE_15_KV ? E.perdidas.monofasico15kV : E.perdidas.monofasico35kV) : primario_kV <= SERIE_15_KV ? E.perdidas.trifasico15kV : E.perdidas.trifasico46kV);

/** Las potencias comerciales con sus pérdidas y su impedancia máximas (NTC 818 y 819). */
export const placas = (fases: FasesTransformador, primario_kV: number, o: O): Placa[] =>
  tablaDe(fases, primario_kV, o).filas.map(([potencia_kVA, sinCarga_pct, nucleo_W, devanados_W, impedancia_pct]) => ({ potencia_kVA, sinCarga_pct, nucleo_W, devanados_W, impedancia_pct }));
/** Lo que aguanta de forma permanente un transformador de bajas pérdidas del operador. */
export const potenciaReal_kVA = (fases: FasesTransformador, potencia_kVA: number, { transformador: E }: O): number | undefined => E.potenciaReal[fases === 1 ? 'monofasico' : 'trifasico'].find(([n]) => n === potencia_kVA)?.[1];

// ---- Capacidad ----

export interface PedidoCapacidad {
  demanda_kVA: number;
  fases: FasesTransformador;
  primario_kV: number;
  /** 'crece': viviendas, con una tasa por año. 'reserva': comercio o industria, con un margen fijo. */
  futuro: { modo: 'crece'; tasa_pct: number; anios?: number } | { modo: 'reserva'; reserva_pct: number };
  /** Escoger por la potencia real de los transformadores de bajas pérdidas del operador. */
  bajasPerdidas?: boolean;
  /** Potencia que alguien ya escogió. Ausente: la más pequeña que alcanza. */
  potencia_kVA?: number;
}
export interface Capacidad { futura_kVA: number; placa: Placa; real_kVA?: number; carga_pct: number; cargaFutura_pct: number; estado: Estado }

export function capacidadTransformador(p: PedidoCapacidad, o: O): Resultado<Capacidad | null> {
  const E = o.transformador, referencias = [ref(E.crecimiento, p.futuro.modo === 'crece' ? E.crecimiento.numeralCrece : E.crecimiento.numeralReserva), ref(E.perdidas, tablaDe(p.fases, p.primario_kV, o).tabla)], sinValor = (texto: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [texto], referencias });
  if (!positivo(p.demanda_kVA)) return sinValor('Escribe la demanda, mayor que cero.');
  const crece = p.futuro.modo === 'crece' ? p.futuro : undefined, reserva_pct = p.futuro.modo === 'reserva' ? p.futuro.reserva_pct : 0, anios = crece?.anios ?? E.crecimiento.anios, factor = crece ? (1 + crece.tasa_pct / 100) ** anios : 1 + reserva_pct / 100;
  if (!(factor >= 1) || !Number.isFinite(factor)) return sinValor(crece ? 'Escribe el crecimiento de cada año, de cero en adelante.' : 'Escribe la reserva, de cero en adelante.');
  const futura_kVA = p.demanda_kVA * factor, util = (x: Placa) => (p.bajasPerdidas ? potenciaReal_kVA(p.fases, x.potencia_kVA, o) : undefined) ?? x.potencia_kVA, lista = placas(p.fases, p.primario_kV, o), placa = lista.find((x) => (p.potencia_kVA ? x.potencia_kVA === p.potencia_kVA : util(x) >= futura_kVA - 1e-9));
  const pasos: Paso[] = [crece
    ? { nombre: `Demanda en ${anios} ${anios === 1 ? 'año' : 'años'}`, formula: 'D · (1 + r)ⁿ', sustitucion: `${es(p.demanda_kVA)} · (1 + ${es(crece.tasa_pct)} %)^${anios}`, valor: futura_kVA, unidad: 'kVA' }
    : { nombre: 'Demanda con la reserva', formula: 'D · (1 + reserva)', sustitucion: `${es(p.demanda_kVA)} · (1 + ${es(reserva_pct)} %)`, valor: futura_kVA, unidad: 'kVA' }];
  if (!placa && p.potencia_kVA) return { valor: null, pasos, advertencias: [`La tabla no trae uno ${p.fases === 1 ? 'monofásico' : 'trifásico'} de ${es(p.potencia_kVA, 1)} kVA para esa tensión.`], referencias };
  if (!placa) return { valor: null, pasos, advertencias: [`Hacen falta ${es(futura_kVA, 1)} kVA y el más grande de la tabla es de ${es(util(lista[lista.length - 1]), 1)} kVA. Reparte la carga en varios${p.fases === 1 ? ' o pasa a uno trifásico' : ''}.`], referencias };
  const real_kVA = p.bajasPerdidas ? potenciaReal_kVA(p.fases, placa.potencia_kVA, o) : undefined, base_kVA = real_kVA ?? placa.potencia_kVA, advertencias: string[] = [];
  pasos.push({ nombre: 'Potencia nominal', formula: p.potencia_kVA ? 'la que escogiste' : 'la comercial que la cubre', valor: placa.potencia_kVA, unidad: 'kVA' });
  if (real_kVA) { pasos.push({ nombre: 'Potencia real', formula: 'la de la placa, en bajas pérdidas', valor: real_kVA, unidad: 'kVA' }); referencias.push(ref(E.potenciaReal, E.potenciaReal.tabla)); }
  if (p.bajasPerdidas && !real_kVA) advertencias.push(`Para esa potencia ${o.nombre} no publica la potencia real. Se tomó la nominal.`);
  if (real_kVA && futura_kVA > placa.potencia_kVA && futura_kVA <= real_kVA) advertencias.push(`Trabaja por encima de sus ${es(placa.potencia_kVA, 1)} kVA nominales. Solo sirve si la placa dice ${es(real_kVA, 1)} kVA de potencia real.`);
  if (p.futuro.modo === 'reserva' && (reserva_pct < E.crecimiento.reservaMinima_pct || reserva_pct > E.crecimiento.reservaMaxima_pct)) advertencias.push(`${o.nombre} recomienda una reserva entre ${E.crecimiento.reservaMinima_pct} % y ${E.crecimiento.reservaMaxima_pct} %.`);
  const carga_pct = (100 * p.demanda_kVA) / base_kVA, cargaFutura_pct = (100 * futura_kVA) / base_kVA;
  pasos.push({ nombre: 'Carga al comienzo', formula: '100 · D / S', sustitucion: `100 · ${es(p.demanda_kVA)} / ${es(base_kVA)}`, valor: carga_pct, unidad: '%' });
  const estado: Estado = carga_pct > 100 ? 'no-cumple' : cargaFutura_pct > 100 ? 'revisar' : 'cumple';
  if (estado === 'no-cumple') advertencias.push('Con la demanda de hoy ya queda sobrecargado.');
  if (estado === 'revisar') advertencias.push(crece ? `Alcanza hoy, pero en ${anios} ${anios === 1 ? 'año' : 'años'} queda sobrecargado.` : 'Alcanza hoy, pero no queda la reserva que escogiste.');
  return { valor: { futura_kVA, placa, ...(real_kVA ? { real_kVA } : {}), carga_pct, cargaFutura_pct, estado }, pasos, advertencias, referencias };
}

/** Factor K que debe pedir la especificación según la distorsión de corriente. */
export const factorK = (thd_pct: number, o: O): number | undefined => (thd_pct >= 0 ? o.transformador.factorK.filas.find((f) => thd_pct < f.menorDe_pct)?.k : undefined);

// ---- Pérdidas y regulación ----

/** Factor de pérdidas de Buller y Woodrow, a partir del factor de carga. */
export const factorPerdidas = (factorCarga: number): number => 0.7 * factorCarga ** 2 + 0.3 * factorCarga;

export interface PedidoPerdidas { placa: Placa; demanda_kVA: number; factorPotencia: number; factorCarga: number }
export interface Perdidas { nucleo_W: number; devanados_W: number; total_W: number; perdidas_pct: number; energia_kWh: number; estado: Estado }

export function perdidasTransformador({ placa, demanda_kVA, factorPotencia, factorCarga }: PedidoPerdidas, o: O): Resultado<Perdidas | null> {
  const E = o.transformador, maxima_pct = E.maximaPerdida_pct.valor, referencias = [ref(E.perdidas, E.perdidas.numeral)];
  if (![demanda_kVA, factorPotencia, factorCarga].every(positivo) || factorPotencia > 1 || factorCarga > 1) return { valor: null, pasos: [], advertencias: ['El factor de potencia y el de carga van de 0 a 1.'], referencias };
  const fp = factorPerdidas(factorCarga), u = demanda_kVA / placa.potencia_kVA, devanados_W = u ** 2 * placa.devanados_W * fp, total_W = placa.nucleo_W + devanados_W, media_kW = demanda_kVA * factorPotencia * factorCarga;
  const perdidas_pct = (100 * total_W) / 1000 / media_kW, energia_kWh = (8760 * total_W) / 1000, estado: Estado = perdidas_pct <= maxima_pct ? 'cumple' : 'revisar';
  return {
    valor: { nucleo_W: placa.nucleo_W, devanados_W, total_W, perdidas_pct, energia_kWh, estado },
    pasos: [
      { nombre: 'Factor de pérdidas', formula: '0,7 · Fc² + 0,3 · Fc', sustitucion: `0,7 · ${es(factorCarga, 3)}² + 0,3 · ${es(factorCarga, 3)}`, valor: fp, unidad: '' },
      { nombre: 'Pérdidas en los devanados', formula: '(S / Sn)² · Pc · Fp', sustitucion: `(${es(demanda_kVA)} / ${es(placa.potencia_kVA)})² · ${es(placa.devanados_W)} · ${es(fp, 4)}`, valor: devanados_W, unidad: 'W' },
      { nombre: 'Pérdidas totales', formula: 'Po + devanados', sustitucion: `${es(placa.nucleo_W)} + ${es(devanados_W, 1)}`, valor: total_W, unidad: 'W' },
      { nombre: 'Porcentaje de pérdidas', formula: '100 · P / (S · fp · Fc)', sustitucion: `100 · ${es(total_W / 1000, 4)} / (${es(demanda_kVA)} · ${es(factorPotencia)} · ${es(factorCarga, 3)})`, valor: perdidas_pct, unidad: '%' },
      { nombre: 'Energía en un año', formula: '8.760 · P', valor: energia_kWh, unidad: 'kWh' }
    ],
    advertencias: estado === 'cumple' ? [] : [`Pasan del ${es(maxima_pct)} % que reconoce la CREG para transformadores de distribución. Casi siempre es porque queda grande para la carga.`],
    referencias
  };
}

/** Caída de tensión en el transformador con esa carga, con R y X de su placa. */
export function regulacionTransformador(placa: Placa, demanda_kVA: number, factorPotencia: number, { transformador: { regulacion } }: O): Resultado<{ caida_pct: number } | null> {
  const referencias: Ref[] = [ref(regulacion, regulacion.numeral)], r_pct = placa.devanados_W / (10 * placa.potencia_kVA), x_pct = Math.sqrt(Math.max(0, placa.impedancia_pct ** 2 - r_pct ** 2));
  if (!positivo(demanda_kVA) || !positivo(factorPotencia) || factorPotencia > 1) return { valor: null, pasos: [], advertencias: ['Escribe la demanda y un factor de potencia de 0 a 1.'], referencias };
  const caida_pct = (demanda_kVA / placa.potencia_kVA) * (r_pct * factorPotencia + x_pct * Math.sqrt(1 - factorPotencia ** 2));
  return {
    valor: { caida_pct }, advertencias: [], referencias,
    pasos: [
      { nombre: 'Resistencia', formula: 'Pc / (10 · S)', sustitucion: `${es(placa.devanados_W)} / (10 · ${es(placa.potencia_kVA)})`, valor: r_pct, unidad: '%' }, { nombre: 'Reactancia', formula: '√(Uz² − R²)', sustitucion: `√(${es(placa.impedancia_pct)}² − ${es(r_pct, 3)}²)`, valor: x_pct, unidad: '%' },
      { nombre: 'Caída en el transformador', formula: '(S / Sn) · (R · cos φ + X · sen φ)', sustitucion: `(${es(demanda_kVA)} / ${es(placa.potencia_kVA)}) · (${es(r_pct, 3)} · ${es(factorPotencia)} + ${es(x_pct, 3)} · ${es(Math.sqrt(1 - factorPotencia ** 2), 3)})`, valor: caida_pct, unidad: '%' }
    ]
  };
}

// ---- Protección ----

/** Tamaños de los fusibles de expulsión tipo K y T (ANSI C37.42), en amperios. */
export const FUSIBLES_EXPULSION_A = [6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 65, 80, 100, 140, 200] as const;

export interface PedidoProteccion {
  placa: Placa;
  fases: FasesTransformador;
  /** Tensión entre los dos bornes del primario si es monofásico (7,62 o 13,2 kV), o entre fases si es trifásico. */
  primario_kV: number;
  /** Entre fases, o entre los dos extremos en 120/240 V. */
  secundario_V: number;
  /** Solo entra personal calificado que vigila el transformador (NTC 2050, nota 3). */
  supervisado?: boolean;
}
export interface Proteccion {
  primaria_A: number;
  secundaria_A: number;
  /** El fusible de expulsión más grande que se permite en el primario. */
  fusibleMaximo_A: number | null;
  interruptorPrimarioMaximo_A: number;
  /** Protección general en baja tensión. */
  interruptorBt_A: number | null;
  /** Fusible limitador para celda, si el operador lo tiene normalizado para esa potencia. */
  limitador_A?: number;
  corto_kA: number;
}

export function proteccionTransformador({ placa, fases, primario_kV, secundario_V, supervisado = false }: PedidoProteccion, o: O): Resultado<Proteccion | null> {
  const { fusibleLimitador } = o.transformador, referencias = [NTC_450], fila = N.filas.find((f) => f.lugar === (supervisado ? 'supervisado' : 'cualquiera') && placa.impedancia_pct <= f.impedanciaHasta_pct + 1e-9);
  if (!positivo(primario_kV) || !positivo(secundario_V)) return { valor: null, pasos: [], advertencias: ['Escribe las dos tensiones del transformador.'], referencias };
  if (!fila) return { valor: null, pasos: [], advertencias: ['La Tabla 450.3(A) llega hasta 10 % de impedancia.'], referencias };
  const raiz = fases === 3 ? Math.sqrt(3) : 1, S = placa.potencia_kVA, primaria_A = S / (raiz * primario_kV), secundaria_A = (1000 * S) / (raiz * secundario_V), corto_kA = secundaria_A / (10 * placa.impedancia_pct);
  const raizTexto = fases === 3 ? '√3 · ' : '', tope_A = (primaria_A * fila.primarioFusible_pct) / 100, limiteBt_A = (secundaria_A * fila.secundarioBt_pct) / 100;
  // La nota 1 deja tomar el tamaño que sigue cuando el porcentaje no cae en uno comercial.
  const fusibleMaximo_A = FUSIBLES_EXPULSION_A.find((x) => x >= tope_A - 1e-9) ?? null;
  const siguiente = INTERRUPTORES_A.find((x) => x >= limiteBt_A - 1e-9) ?? null, interruptorBt_A = supervisado ? [...INTERRUPTORES_A].reverse().find((x) => x <= limiteBt_A + 1e-9) ?? null : siguiente;
  const limitador_A = fases === 3 && Math.abs(primario_kV - 13.2) < 0.7 ? fusibleLimitador.filas.find(([k]) => k === S)?.[1] : undefined, advertencias = [`El fusible de expulsión, tipo T, lo define ${o.nombre} para que coordine con su red. Aquí sale el más grande que permite la norma.`];
  if (!interruptorBt_A) advertencias.push(`En baja tensión hacen falta más de ${INTERRUPTORES_A[INTERRUPTORES_A.length - 1].toLocaleString('es-CO')} A: reparte la salida en varios interruptores, seis como máximo.`);
  if (supervisado) advertencias.push('El lugar supervisado pide personal calificado que lo vigile y lo mantenga.');
  return {
    valor: { primaria_A, secundaria_A, fusibleMaximo_A, interruptorPrimarioMaximo_A: (primaria_A * fila.primarioInterruptor_pct) / 100, interruptorBt_A, ...(limitador_A ? { limitador_A } : {}), corto_kA },
    pasos: [
      { nombre: 'Corriente en media tensión', formula: `S / (${raizTexto}U)`, sustitucion: `${es(S)} / (${raizTexto}${es(primario_kV)})`, valor: primaria_A, unidad: 'A' },
      { nombre: 'Tope del fusible', formula: `${fila.primarioFusible_pct} % de esa corriente`, sustitucion: `${es(primaria_A)} · ${fila.primarioFusible_pct} / 100`, valor: tope_A, unidad: 'A' },
      { nombre: 'Corriente en baja tensión', formula: `S / (${raizTexto}U)`, sustitucion: `${es(1000 * S)} / (${raizTexto}${es(secundario_V)})`, valor: secundaria_A, unidad: 'A' },
      { nombre: 'Tope en baja tensión', formula: `${fila.secundarioBt_pct} % de esa corriente`, sustitucion: `${es(secundaria_A)} · ${fila.secundarioBt_pct} / 100`, valor: limiteBt_A, unidad: 'A' },
      { nombre: 'Cortocircuito en los bornes', formula: '100 · I / Uz, sin contar la red', sustitucion: `100 · ${es(secundaria_A)} / ${es(placa.impedancia_pct)}`, valor: corto_kA, unidad: 'kA' }
    ],
    advertencias, referencias: limitador_A ? [...referencias, ref(fusibleLimitador, fusibleLimitador.numeral)] : referencias
  };
}
