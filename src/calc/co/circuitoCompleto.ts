import type { Ref, Resultado } from '../resultado';
import { numeroEs } from '../numeroEs';
import { tierraEquipos } from './ampacidad';
import { calibreCircuito } from './calibre';
import { CONDUCTORES, conductor, impedanciaConductor, type Material, type Tuberia } from './conductores';
import { corrienteDeCarga } from './herramientas';
import { regulacionSuelta, type Regulacion, type TipoTramo } from './regulacion';
import { tuberiaMinima, type Llenado, type TipoTuberia } from './tuberia';

/** Un circuito de punta a punta: corriente, protección, calibre por ampacidad y por caída de tensión, tierra y tubería. No trae fórmulas
 * propias: encadena los cálculos que ya existen y sube el calibre hasta que la caída cumple lo que pide el RETIE y lo que recomienda la NTC 2050. */

export interface PedidoCircuito {
  fases: 1 | 3;
  tension_V: number;
  activa_kW: number;
  factorPotencia: number;
  longitud_m: number;
  /** Si la carga dura tres horas o más. */
  continua: boolean;
  material: Material;
  tramo: TipoTramo;
  tipoTuberia: TipoTuberia;
  ambiente_C: number;
}

export interface CircuitoCompleto {
  corriente_A: number;
  proteccion_A: number;
  calibre: string;
  /** El que bastaría solo por corriente; distinto si la caída obligó a subir. */
  calibrePorCorriente: string;
  tierra: string | null;
  tuberia: Llenado | null;
  /** Cuántos conductores van en el tubo, con el neutro y la tierra. */
  conductores: number;
  regulacion: Regulacion;
}

/** Con qué material se busca la impedancia de la Tabla 9: las de PVC y las metálicas no dan lo mismo. */
const IMPEDANCIA: Record<TipoTuberia, Tuberia> = { pvc40: 'pvc', pvc80: 'pvc', pvcA: 'pvc', emt: 'acero', imc: 'acero', rmc: 'acero' };

interface PedidoCierre extends Pick<PedidoCircuito, 'fases' | 'tension_V' | 'longitud_m' | 'material' | 'tramo' | 'tipoTuberia'> {
  corriente_A: number;
  proteccion_A: number;
  /** El que ya cumple por corriente: desde ahí se sube. */
  calibre: string;
  /** Sin él, el que da la mayor caída en cada calibre: cos φ = R ÷ Z. */
  factorPotencia?: number;
  conductores: number;
  /** De dónde salieron la corriente y la protección. */
  previo: Pick<Resultado<unknown>, 'pasos' | 'advertencias' | 'referencias'>;
}
type Cierre = Pick<CircuitoCompleto, 'calibre' | 'calibrePorCorriente' | 'tierra' | 'tuberia' | 'conductores' | 'regulacion'>;

const sinRepetir = (refs: Ref[]) => refs.filter((x, i) => refs.findIndex((y) => y.norma === x.norma && y.numeral === x.numeral) === i);

/** El final de todo circuito: sube el calibre hasta que la caída cumple y le pone tierra y tubería. */
export function cerrarCircuito(p: PedidoCierre): Resultado<Cierre | null> {
  if (!(p.longitud_m > 0) || !Number.isFinite(p.longitud_m)) return { valor: null, pasos: [], advertencias: ['Escribe la longitud del circuito.'], referencias: [] };
  const peorFactor = (calibre: string) => {
    const { resistencia_ohm_km: r, reactancia_ohm_km: x } = impedanciaConductor({ calibre, material: p.material, tuberia: IMPEDANCIA[p.tipoTuberia], temperatura_C: 75 }).valor;
    return r !== null && x !== null ? r / Math.hypot(r, x) : 1;
  };
  const caida = (calibre: string) => regulacionSuelta({
    material: p.material, tuberia: IMPEDANCIA[p.tipoTuberia], factorPotencia: p.factorPotencia ?? peorFactor(calibre),
    tramos: [{ tipo: p.tramo, conexion: { fases: p.fases, tension_V: p.tension_V }, corriente_A: p.corriente_A, longitud_m: p.longitud_m, calibre }]
  });
  const desde = CONDUCTORES.findIndex((c) => c.calibre === p.calibre);
  const escogido = CONDUCTORES.slice(desde).map((c) => ({ c, r: caida(c.calibre) })).find(({ r }) => r.valor?.estado === 'cumple');
  if (!escogido) {
    return { valor: null, pasos: p.previo.pasos, advertencias: [`Ni con el conductor más grueso de la tabla se cumple la caída a ${numeroEs(p.longitud_m, 1)} m. Reparte la carga, sube la tensión o acerca el tablero.`], referencias: p.previo.referencias };
  }
  const { c, r } = escogido, sube = c.calibre !== p.calibre;
  const tierra = tierraEquipos({ proteccion_A: p.proteccion_A, seccionFase_mm2: c.seccion_mm2, seccionMinima_mm2: conductor(p.calibre)!.seccion_mm2, material: p.material });
  // La tierra se cuenta del calibre de las fases, que es lo más exigente.
  const tubo = tuberiaMinima({ tipo: p.tipoTuberia, aislamiento: 'THHN', conductores: [{ calibre: c.calibre, cantidad: p.conductores }] });
  const nombre = (x: string) => `${x} ${conductor(x)!.unidad}`;
  return {
    valor: { calibre: c.calibre, calibrePorCorriente: p.calibre, tierra: tierra.valor.calibre, tuberia: tubo.valor, conductores: p.conductores, regulacion: r.valor! },
    pasos: [...p.previo.pasos, ...r.pasos],
    advertencias: [
      ...(sube ? [`Por corriente bastaba ${nombre(p.calibre)}: la caída de tensión obliga a subir a ${nombre(c.calibre)}.`] : []),
      ...p.previo.advertencias, ...r.advertencias, ...(tubo.valor ? [] : tubo.advertencias)
    ],
    referencias: sinRepetir([...p.previo.referencias, ...r.referencias, ...tierra.referencias, ...tubo.referencias])
  };
}

export function circuitoCompleto(p: PedidoCircuito): Resultado<CircuitoCompleto | null> {
  const carga = corrienteDeCarga({ fases: p.fases, tension_V: p.tension_V, activa_kW: p.activa_kW, factorPotencia: p.factorPotencia });
  if (!carga.valor) return { ...carga, valor: null };
  if (!(p.longitud_m > 0) || !Number.isFinite(p.longitud_m)) return { valor: null, pasos: [], advertencias: ['Escribe la longitud del circuito.'], referencias: [] };
  const { corriente_A } = carga.valor, portadores = p.fases === 3 ? 3 : 2;
  const base = calibreCircuito({ continua_A: p.continua ? corriente_A : 0, noContinua_A: p.continua ? 0 : corriente_A, material: p.material, aislamiento_C: 90, ambiente_C: p.ambiente_C, portadores });
  if (!base.valor) return { ...base, valor: null };
  const { proteccion_A } = base.valor;
  // Trifásico: tres fases, neutro y tierra. Monofásico: dos conductores y tierra.
  const r = cerrarCircuito({ ...p, corriente_A, proteccion_A, calibre: base.valor.calibre, conductores: p.fases === 3 ? 5 : 3, previo: { ...base, pasos: [...carga.pasos, ...base.pasos] } });
  return { ...r, valor: r.valor && { corriente_A, proteccion_A, ...r.valor } };
}
