import iluminancias from '../../norms/tables/retilap-iluminancia.json';
import eficiencia from '../../norms/tables/retilap-veei.json';
import { numeroEs } from '../numeroEs';
import type { Estado, Paso, Ref, Resultado } from '../resultado';

/** El alumbrado interior frente al RETILAP: iluminancia promedio mantenida de la Tabla 3.2.2.6 a y eficiencia de la instalación (VEEI) de la
 * Tabla 3.2.5 a. Parte del promedio que da el método de los lúmenes: la uniformidad, el deslumbramiento y los valores verticales se demuestran
 * con un programa de iluminación, y aquí se dice cuáles son. */

const ref = (numeral: string): Ref => ({ norma: iluminancias.norma, numeral, edicion: iluminancias.edicion });
const TABLA_LUX = ref(`Tabla ${iluminancias.tabla}`), TABLA_VEEI = ref(`Tabla ${eficiencia.tabla}`), ECUACION = ref('3.2.5'), DETALLADO = ref(eficiencia.disenoDetallado.numeral), BASICO = ref('3.1.4.2');

export type Plano = 'trabajo' | 'suelo' | 'vertical';
export interface Lugar {
  /** El número de la fila en la tabla, o el nombre de uno de los que la tabla no trae. */
  ref: string;
  grupo: string;
  nombre: string;
  /** Sin número cuando la tabla no lo fija. */
  minima_lux: number | null;
  uniformidad: number | null;
  reproduccionCromatica: number | null;
  deslumbramientoUgrl: number | null;
  plano: Plano;
  /** La fila de VEEI que le toca según ElectrIA. 'especial': la tabla la deja por fuera. */
  uso: UsoVeei | 'especial' | null;
}

export const USOS_VEEI = eficiencia.usos as readonly { id: string; nombre: string; maximo: number }[];
export type UsoVeei = string;

type Fila = [string, string, string, number | null, number | null, number | null, number | null, Plano, string, number];
/** Lo que la Tabla 3.2.2.6 a no trae: el valor lo pone quien diseña. */
const SIN_FILA: Lugar[] = ([
  ['vivienda', 'Vivienda, áreas privadas', null], ['hotel', 'Habitación de hotel', 'hotelHabitacion'], ['otro', 'Otro lugar, con tu propio valor', 'otros']
] as const).map(([id, nombre, uso]) => ({ ref: id, grupo: 'otros', nombre, minima_lux: null, uniformidad: null, reproduccionCromatica: null, deslumbramientoUgrl: null, plano: 'trabajo', uso }));

export const LUGARES: readonly Lugar[] = [
  ...(iluminancias.filas as Fila[]).map(([id, grupo, nombre, minima_lux, uniformidad, reproduccionCromatica, deslumbramientoUgrl, plano, uso]) => ({ ref: id, grupo, nombre, minima_lux, uniformidad, reproduccionCromatica, deslumbramientoUgrl, plano, uso })),
  ...SIN_FILA
];
export const GRUPOS_LUGAR: readonly { id: string; nombre: string }[] = [...iluminancias.grupos, { id: 'otros', nombre: 'Lo que la tabla no trae' }];
export const lugar = (id: string): Lugar | undefined => LUGARES.find((x) => x.ref === id);
export const usoVeei = (id: string) => USOS_VEEI.find((x) => x.id === id);

/** Donde se trabaja sentado, a 0,75 m; de pie son 0,85 m y al caminar, el suelo (3.2.3). */
const SENTADO = new Set(['oficinas', 'educacion']), SENTADO_REF = new Set(['20.5', '29.6', '3.3', '33.2', '33.3', '34.6', '38.1', '28.4', '52.8']);
export function planoTrabajo_m(x: Lugar): number {
  const { circulacion_m, sentado_m, dePie_m } = eficiencia.planoTrabajo;
  return x.plano === 'suelo' ? circulacion_m : SENTADO.has(x.grupo) || SENTADO_REF.has(x.ref) ? sentado_m : dePie_m;
}

/** VEEI: los vatios por metro cuadrado que se gastan por cada 100 lux (3.2.5, ecuación 3). */
export const veei = (potencia_W: number, area_m2: number, iluminancia_lux: number): number => (potencia_W * 100) / (area_m2 * iluminancia_lux);

export interface PedidoAlumbrado {
  /** La fila de la tabla, por su número. */
  lugar: string;
  /** Para escoger otra fila de VEEI que la propuesta. */
  uso?: UsoVeei;
  area_m2: number;
  /** De todas las luminarias juntas. */
  flujo_lm: number;
  /** De todas las luminarias juntas, con sus equipos auxiliares. */
  potencia_W: number;
  /** Factor de utilización, entre 0 y 1. */
  utilizacion: number;
  /** Factor de mantenimiento, entre 0 y 1. */
  mantenimiento: number;
  /** Solo donde la tabla no fija un valor. */
  propia_lux?: number;
  /** Cuántas personas caben, si se sabe. */
  personas?: number;
  /** El área de toda la obra, si se sabe: con 100 m² o más pide diseño detallado aunque el recinto sea pequeño. */
  areaObra_m2?: number;
}

export type EstadoAlumbrado = Estado | 'sin-exigencia';
export interface Alumbrado {
  iluminancia_lux: number;
  minima_lux: number | null;
  /** Lo que falta para llegar a la mínima; 0 si llega. */
  falta_lux: number;
  veei: number;
  veeiMaximo: number | null;
  densidad_Wm2: number;
  /** Con este promedio, los vatios que deja el VEEI. */
  potenciaMaxima_W: number | null;
  cumpleIluminancia: boolean | null;
  cumpleVeei: boolean | null;
  diseno: 'basico' | 'detallado' | 'no-aplica';
  estado: EstadoAlumbrado;
}

const es = (x: number, d = 0) => numeroEs(x, d);
/** Los lux en enteros, sin subir: 499,7 no se lee como 500. */
export const luxEnteros = (iluminancia_lux: number): number => Math.floor(iluminancia_lux + 1e-9);
const INDUSTRIAL = new Set(['talleres', 'campo']);

export function alumbrado(p: PedidoAlumbrado): Resultado<Alumbrado | null> {
  const x = lugar(p.lugar), vacio = (aviso: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [aviso], referencias: [TABLA_LUX, TABLA_VEEI] });
  if (!x) return vacio('Escoge el lugar.');
  const positivos: [number, string][] = [[p.area_m2, 'el área'], [p.flujo_lm, 'los lúmenes'], [p.potencia_W, 'los vatios'], [p.utilizacion, 'el factor de utilización'], [p.mantenimiento, 'el factor de mantenimiento']];
  const falta = positivos.find(([v]) => !Number.isFinite(v) || v <= 0);
  if (falta) return vacio(`Escribe ${falta[1]}, mayor que cero.`);
  if (p.utilizacion > 1.2 || p.mantenimiento > 1) return vacio('Revisa los factores: el de mantenimiento no pasa de 1 y el de utilización rara vez pasa de 1.');

  const advertencias: string[] = [], vivienda = x.ref === 'vivienda', vertical = x.plano === 'vertical';
  const iluminancia_lux = (p.flujo_lm * p.utilizacion * p.mantenimiento) / p.area_m2;
  const propia = p.propia_lux !== undefined && p.propia_lux > 0 ? p.propia_lux : null, minima_lux = x.minima_lux ?? propia;
  const cumpleIluminancia = minima_lux === null || vertical ? null : iluminancia_lux >= minima_lux - 1e-9;
  const falta_lux = minima_lux === null ? 0 : Math.max(0, minima_lux - iluminancia_lux);

  const uso = p.uso && usoVeei(p.uso) ? p.uso : x.uso, base = uso && uso !== 'especial' ? usoVeei(uso)! : null, alto = iluminancia_lux > eficiencia.masDe600lux.iluminancia_lux;
  const veeiMaximo = base ? (alto ? Math.min(base.maximo, eficiencia.masDe600lux.maximo) : base.maximo) : null;
  const v = veei(p.potencia_W, p.area_m2, iluminancia_lux), cumpleVeei = veeiMaximo === null ? null : v <= veeiMaximo + 1e-9;
  const potenciaMaxima_W = veeiMaximo === null ? null : (veeiMaximo * p.area_m2 * iluminancia_lux) / 100;

  const { area_m2: limiteArea_m2, personas: limitePersonas } = eficiencia.disenoDetallado;
  const porque = p.area_m2 >= limiteArea_m2 ? `tiene ${es(limiteArea_m2)} m² o más` : (p.areaObra_m2 ?? 0) >= limiteArea_m2 ? `la obra tiene ${es(limiteArea_m2)} m² o más` : p.personas !== undefined && p.personas >= limitePersonas ? `caben ${es(limitePersonas)} personas o más` : INDUSTRIAL.has(x.grupo) ? 'es una instalación industrial' : base?.id === 'deportivos' ? 'es una instalación deportiva' : undefined;
  const diseno = vivienda ? 'no-aplica' : porque ? 'detallado' : 'basico';

  if (cumpleIluminancia === false) advertencias.push(`${vivienda || x.minima_lux === null ? 'No llega a tu valor' : 'No cumple la iluminancia mínima'}: da ${es(luxEnteros(iluminancia_lux))} lux y se piden ${es(minima_lux!)}. Faltan ${es(Math.ceil(falta_lux - 1e-9))}.`);
  if (vertical) advertencias.push(`La tabla pide ${es(x.minima_lux!)} lux en vertical, y este método solo da el promedio horizontal. Se verifica con un programa de iluminación.`);
  if (cumpleVeei === false) advertencias.push(`No cumple la eficiencia: gasta ${es(v, 2)} W/m² por cada 100 lux y el máximo es ${es(veeiMaximo!, 1)}. Con este promedio, el alumbrado puede consumir hasta ${es(potenciaMaxima_W!)} W y tiene ${es(p.potencia_W)}.`);
  if (base && alto && base.maximo > veeiMaximo!) advertencias.push(`El promedio pasa de ${es(eficiencia.masDe600lux.iluminancia_lux)} lux, y ahí el VEEI máximo baja de ${es(base.maximo, 1)} a ${es(veeiMaximo!, 1)}.`);
  if (uso === 'especial') advertencias.push('La tabla de VEEI deja por fuera este lugar: quien diseña escoge otro criterio de eficiencia y lo demuestra.');
  if (minima_lux === null && !vivienda) advertencias.push('El RETILAP no fija los lux de este lugar. Escribe el valor de tu diseño y deja la fuente en la memoria.');
  else if (x.minima_lux === null && !vivienda) advertencias.push(`Los ${es(minima_lux!)} lux los pusiste tú: el RETILAP no los fija y pide dejar la fuente en la memoria.`);
  if (!vivienda) {
    const demostrar = [x.uniformidad !== null && `uniformidad de ${es(x.uniformidad, 2)} o más`, x.deslumbramientoUgrl !== null && `UGR de ${es(x.deslumbramientoUgrl)} o menos`, x.reproduccionCromatica !== null && `reproducción cromática de ${es(x.reproduccionCromatica)} o más`].filter(Boolean);
    const lista = demostrar.length > 1 ? `${demostrar.slice(0, -1).join(', ')} y ${demostrar[demostrar.length - 1]}` : demostrar[0];
    advertencias.push(`Falta el diseño ${diseno === 'detallado' ? `detallado, porque ${porque}` : `básico, o el detallado si la obra completa llega a ${es(limiteArea_m2)} m²`}. Se hace con un programa de iluminación${lista ? ` y demuestra ${lista}` : ''}.`);
  }

  const pasos: Paso[] = [
    { nombre: 'Iluminancia promedio mantenida', formula: 'E = Φ × FU × FM ÷ S', sustitucion: `${es(p.flujo_lm)} × ${es(p.utilizacion, 2)} × ${es(p.mantenimiento, 2)} ÷ ${es(p.area_m2, 2)}`, valor: iluminancia_lux, unidad: 'lux' },
    { nombre: 'Densidad de potencia', formula: 'P ÷ S', sustitucion: `${es(p.potencia_W)} ÷ ${es(p.area_m2, 2)}`, valor: p.potencia_W / p.area_m2, unidad: 'W/m²' },
    { nombre: 'Eficiencia, VEEI', formula: 'P × 100 ÷ (S × E)', sustitucion: `${es(p.potencia_W)} × 100 ÷ (${es(p.area_m2, 2)} × ${es(iluminancia_lux, 1)})`, valor: v, unidad: 'W/m² por 100 lux' },
    ...(potenciaMaxima_W === null ? [] : [{ nombre: 'Potencia que deja el VEEI', formula: 'VEEI máximo × S × E ÷ 100', sustitucion: `${es(veeiMaximo!, 1)} × ${es(p.area_m2, 2)} × ${es(iluminancia_lux, 1)} ÷ 100`, valor: potenciaMaxima_W, unidad: 'W' }])
  ];
  const estado: EstadoAlumbrado = vivienda ? 'sin-exigencia' : cumpleIluminancia === false || cumpleVeei === false ? 'no-cumple' : cumpleIluminancia === null || cumpleVeei === null ? 'revisar' : 'cumple';
  return {
    valor: { iluminancia_lux, minima_lux, falta_lux, veei: v, veeiMaximo, densidad_Wm2: p.potencia_W / p.area_m2, potenciaMaxima_W, cumpleIluminancia, cumpleVeei, diseno, estado },
    pasos, advertencias,
    referencias: vivienda ? [BASICO] : [...(x.minima_lux === null ? [ref('3.2.2.6, parágrafo 1')] : [TABLA_LUX]), ECUACION, TABLA_VEEI, diseno === 'detallado' ? DETALLADO : BASICO]
  };
}
