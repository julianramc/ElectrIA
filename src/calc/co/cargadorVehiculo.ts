import { numeroEs } from '../numeroEs';
import type { Paso, Ref, Resultado } from '../resultado';
import { ampacidadTabla_A, factorAgrupamiento, factorAmbiente } from './ampacidad';
import { calibreCircuito, type Calibre } from './calibre';
import { cerrarCircuito } from './circuitoCompleto';
import { CONDUCTORES, conductor, type Material } from './conductores';
import { PERSONAS_mA } from './fallaTierra';
import type { Regulacion } from './regulacion';
import type { Llenado, TipoTuberia } from './tuberia';

/** El circuito de un cargador de vehículo eléctrico, y el alimentador de varios. NTC 2050, artículo 625, y RETIE Libro 3, 3.17.7. */

const ntc = (numeral: string): Ref => ({ norma: 'NTC 2050', numeral, edicion: 'Segunda actualización, 2020' });
const retie = (libro: 3 | 4, numeral: string): Ref => ({ norma: `RETIE L${libro}`, numeral, edicion: 'Resolución 40284 del 23 de junio de 2026' });
const cargadores = (literal: string) => retie(3, `Artículo 3.17.7, literal ${literal}`);
const unidad = (calibre: string) => `${calibre} ${conductor(calibre)!.unidad}`;
const a = (x: number) => `${numeroEs(x, 1)} A`;

/** RETIE 3.17.7 b): el circuito de una vivienda. */
export const MINIMO_VIVIENDA_A = 20;
/** RETIE 3.17.7 a): el conductor no se calienta por encima de esta temperatura. */
export const CONDUCTOR_C = 60;
/** NTC 2050, 625, y RETIE 3.17.7 d): desde aquí hace falta un medio de desconexión que se pueda bloquear abierto. */
export const DESCONEXION = { corriente_A: 60, tensionTierra_V: 150 } as const;
/** RETIE 3.17.7 h) y NTC 2050, 625.50. */
export const ALTURA = { interior_m: 0.45, exterior_m: 0.6, maxima_m: 1.2 } as const;

export interface PedidoCargador {
  fases: 1 | 3;
  /** Entre los conductores que llegan al cargador. */
  tension_V: number;
  /** De una fase a tierra. */
  tensionTierra_V: number;
  /** La máxima del cargador, de su placa. */
  corriente_A: number;
  /** Cargadores iguales en el mismo alimentador. */
  cantidad: number;
  /** Lo más que deja pasar el sistema automático de gestión de carga, sumando todos. Ausente: no hay. */
  gestion_A?: number;
  vivienda: boolean;
  exterior: boolean;
  longitud_m: number;
  material: Material;
  tipoTuberia: TipoTuberia;
  ambiente_C: number;
}

export interface Alimentador {
  /** La que cuenta: la suma o la que limita la gestión de carga. */
  corriente_A: number;
  /** Los cargadores al tiempo, sin gestión. */
  suma_A: number;
  limitada: boolean;
  proteccion_A: number;
  calibre: string;
}

export interface CargadorVehiculo {
  /** El circuito de cada cargador. */
  proteccion_A: number;
  calibre: string;
  calibrePorCorriente: string;
  tierra: string | null;
  tuberia: Llenado | null;
  conductores: number;
  regulacion: Regulacion;
  potencia_kVA: number;
  /** Diferencial de cada punto; corta también el neutro. */
  diferencial_mA: number;
  /** Si le hace falta un medio de desconexión que se bloquee abierto. */
  desconexion: boolean;
  /** Solo con dos o más cargadores. */
  alimentador?: Alimentador;
  /** Lo demás que piden las normas y no sale de una cuenta. */
  requisitos: { texto: string; ref: Ref }[];
}

/** Protección y calibre de una carga continua, con el conductor a 60 °C o menos: los terminales por la columna de 60 °C y, con el
 * ambiente y el agrupamiento, la corriente real por debajo de lo que da esa misma columna. */
function a60C(corriente_A: number, minima_A: number, { material, ambiente_C, portadores }: { material: Material; ambiente_C: number; portadores: number }): Resultado<Calibre | null> {
  const pedido = { material, ambiente_C, portadores, aislamiento_C: 90, terminales_C: 60 } as const;
  // La protección mínima se pide como una carga no continua de ese valor.
  const r = 1.25 * corriente_A < minima_A ? calibreCircuito({ ...pedido, continua_A: 0, noContinua_A: minima_A }) : calibreCircuito({ ...pedido, continua_A: corriente_A, noContinua_A: 0 });
  const fa = factorAmbiente(ambiente_C, CONDUCTOR_C), fg = factorAgrupamiento(portadores);
  if (!r.valor) return r;
  if (!Number.isFinite(fa)) return { ...r, valor: null, advertencias: [`A ${numeroEs(ambiente_C, 0)} °C de ambiente ningún conductor se queda en ${CONDUCTOR_C} °C.`] };
  const sirve = (c: string) => (ampacidadTabla_A(c, material, CONDUCTOR_C) ?? 0) * fa * fg >= corriente_A - 1e-9;
  const c = CONDUCTORES.slice(CONDUCTORES.findIndex((x) => x.calibre === r.valor!.calibre)).find((x) => sirve(x.calibre));
  if (!c) return { ...r, valor: null, advertencias: ['Ningún conductor de la tabla alcanza a 60 °C. Reparte los cargadores en varios alimentadores.'] };
  const base_A = ampacidadTabla_A(c.calibre, material, CONDUCTOR_C)!, es = (x: number) => numeroEs(x, 2);
  return {
    valor: { ...r.valor, calibre: c.calibre, seccion_mm2: c.seccion_mm2 },
    pasos: [...r.pasos.slice(0, 2), { nombre: `Lo que lleva ${unidad(c.calibre)} sin pasar de ${CONDUCTOR_C} °C`, formula: `I a ${CONDUCTOR_C} °C × Fa × Fg`, sustitucion: `${es(base_A)} × ${es(fa)} × ${es(fg)}`, valor: base_A * fa * fg, unidad: 'A' }],
    advertencias: [], referencias: r.referencias
  };
}

function requisitos(p: PedidoCargador, desconexion: boolean): CargadorVehiculo['requisitos'] {
  const neutro = p.fases === 3 ? 'las tres fases y el neutro' : 'los dos conductores';
  return [
    { texto: `Cada cargador lleva su propio circuito, sin nada más conectado, y un diferencial de ${PERSONAS_mA} mA que corte ${neutro}.`, ref: cargadores('l') },
    ...(desconexion ? [{ texto: 'Lleva un medio de desconexión fácil de alcanzar que se pueda bloquear en posición abierta.', ref: cargadores('d') }] : []),
    { texto: `El equipo va a ${numeroEs(p.exterior ? ALTURA.exterior_m : ALTURA.interior_m, 2)} m o más del ${p.exterior ? 'terreno' : 'piso'}, y no pasa de ${numeroEs(ALTURA.maxima_m, 2)} m.`, ref: cargadores('h') },
    ...(p.exterior
      ? [{ texto: 'Al aire libre, el equipo aguanta el agua y el polvo: IPX4 e IP4X, o más.', ref: cargadores('k') }]
      : [{ texto: 'En un lugar cerrado sin ventilación, el equipo debe decir que sirve para eso. Si su marca pide ventilación, se pone mecánica y se calcula.', ref: ntc('625.52') }]),
    { texto: 'El cable hasta el vehículo no pasa de 7,5 m, salvo que el equipo traiga cómo recogerlo.', ref: cargadores('l') },
    { texto: 'La instalación necesita dictamen de inspección, sin importar la potencia del cargador.', ref: retie(4, 'Artículo 4.3.2.1, literal f') }
  ];
}

export function cargadorVehiculo(p: PedidoCargador): Resultado<CargadorVehiculo | null> {
  const base = [ntc('625.40'), ntc('625.41'), ntc('625.42'), cargadores('a')], mal = (texto: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [texto], referencias: base });
  if (!(p.corriente_A > 0) || !(p.tension_V > 0)) return mal('Escribe la corriente máxima del cargador. Está en su placa.');
  if (!Number.isInteger(p.cantidad) || p.cantidad < 1) return mal('La cantidad de cargadores es un número entero, desde 1.');
  if (p.gestion_A !== undefined && !(p.gestion_A > 0)) return mal('Escribe la corriente a la que limita el sistema de gestión de carga.');

  const { corriente_A, cantidad } = p, portadores = p.fases === 3 ? 3 : 2, minima_A = p.vivienda ? MINIMO_VIVIENDA_A : 0;
  const c = a60C(corriente_A, minima_A, { ...p, portadores });
  if (!c.valor) return { ...c, valor: null, referencias: base };
  const { proteccion_A } = c.valor;
  const r = cerrarCircuito({ ...p, tramo: 'ramal', corriente_A, proteccion_A, calibre: c.valor.calibre, factorPotencia: 1, conductores: p.fases === 3 ? 5 : 3, previo: { pasos: c.pasos, advertencias: [], referencias: [] } });
  if (!r.valor) return { ...r, valor: null, referencias: base };

  const desconexion = corriente_A > DESCONEXION.corriente_A || p.tensionTierra_V > DESCONEXION.tensionTierra_V;
  const advertencias = [...r.advertencias], pasos: Paso[] = [...r.pasos], vivienda = minima_A > 1.25 * corriente_A;
  if (vivienda) advertencias.push(`Con ${a(corriente_A)} bastaría un circuito menor, pero en una vivienda el mínimo es ${MINIMO_VIVIENDA_A} A.`);
  let alimentador: Alimentador | undefined;
  if (cantidad > 1) {
    const suma_A = cantidad * corriente_A, limitada = p.gestion_A !== undefined && p.gestion_A < suma_A, total_A = limitada ? p.gestion_A! : suma_A;
    const f = a60C(total_A, 0, { ...p, portadores });
    if (!f.valor) return { ...f, valor: null, referencias: base };
    alimentador = { corriente_A: total_A, suma_A, limitada, proteccion_A: f.valor.proteccion_A, calibre: f.valor.calibre };
    pasos.push(
      { nombre: 'Todos los cargadores al tiempo', formula: 'cantidad × corriente', sustitucion: `${cantidad} × ${numeroEs(corriente_A, 2)}`, valor: suma_A, unidad: 'A' },
      ...(limitada ? [{ nombre: 'La que deja pasar la gestión de carga', formula: 'el límite del sistema, 625.42', valor: total_A, unidad: 'A' }] : []),
      ...f.pasos.map((x) => ({ ...x, nombre: `Alimentador: ${x.nombre.charAt(0).toLowerCase()}${x.nombre.slice(1)}` }))
    );
    if (p.gestion_A !== undefined && !limitada) advertencias.push(`El límite de ${a(p.gestion_A)} no cambia nada: los cargadores juntos piden ${a(suma_A)}.`);
    if (limitada && p.gestion_A! < corriente_A) advertencias.push(`Con ${a(p.gestion_A!)} para todos, ningún cargador llega a sus ${a(corriente_A)}.`);
    if (limitada) advertencias.push('El límite debe quedar fijo en el sistema automático y escrito en la memoria: si alguien lo sube, el alimentador ya no alcanza.');
  }
  return {
    valor: {
      proteccion_A, calibre: r.valor.calibre, calibrePorCorriente: r.valor.calibrePorCorriente, tierra: r.valor.tierra, tuberia: r.valor.tuberia, conductores: r.valor.conductores, regulacion: r.valor.regulacion,
      potencia_kVA: (corriente_A * p.tension_V * (p.fases === 3 ? Math.sqrt(3) : 1)) / 1000, diferencial_mA: PERSONAS_mA, desconexion, ...(alimentador ? { alimentador } : {}), requisitos: requisitos(p, desconexion)
    },
    pasos, advertencias,
    referencias: [...base, ...(vivienda ? [cargadores('b')] : []), ...(desconexion ? [cargadores('d')] : []), cargadores('l'), ...r.referencias]
  };
}
