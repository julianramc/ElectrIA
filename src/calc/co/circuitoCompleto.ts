import type { Paso, Resultado } from '../resultado';
import { numeroEs } from '../numeroEs';
import { tierraEquipos } from './ampacidad';
import { calibreCircuito } from './calibre';
import { CONDUCTORES, conductor, type Material, type Tuberia } from './conductores';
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

export function circuitoCompleto(p: PedidoCircuito): Resultado<CircuitoCompleto | null> {
  const carga = corrienteDeCarga({ fases: p.fases, tension_V: p.tension_V, activa_kW: p.activa_kW, factorPotencia: p.factorPotencia });
  if (!carga.valor) return { ...carga, valor: null };
  if (!(p.longitud_m > 0) || !Number.isFinite(p.longitud_m)) return { valor: null, pasos: [], advertencias: ['Escribe la longitud del circuito.'], referencias: [] };
  const { corriente_A } = carga.valor, portadores = p.fases === 3 ? 3 : 2;
  const base = calibreCircuito({ continua_A: p.continua ? corriente_A : 0, noContinua_A: p.continua ? 0 : corriente_A, material: p.material, aislamiento_C: 90, ambiente_C: p.ambiente_C, portadores });
  if (!base.valor) return { ...base, valor: null };

  const caida = (calibre: string) => regulacionSuelta({
    material: p.material, tuberia: IMPEDANCIA[p.tipoTuberia], factorPotencia: p.factorPotencia,
    tramos: [{ tipo: p.tramo, conexion: { fases: p.fases, tension_V: p.tension_V }, corriente_A, longitud_m: p.longitud_m, calibre }]
  });
  const desde = CONDUCTORES.findIndex((c) => c.calibre === base.valor!.calibre);
  const escogido = CONDUCTORES.slice(desde).map((c) => ({ c, r: caida(c.calibre) })).find(({ r }) => r.valor?.estado === 'cumple');
  if (!escogido) {
    return { valor: null, pasos: [...carga.pasos, ...base.pasos], advertencias: [`Ni con el conductor más grueso de la tabla se cumple la caída a ${numeroEs(p.longitud_m, 1)} m. Reparte la carga, sube la tensión o acerca el tablero.`], referencias: base.referencias };
  }
  const { c, r } = escogido, sube = c.calibre !== base.valor.calibre;
  const tierra = tierraEquipos({ proteccion_A: base.valor.proteccion_A, seccionFase_mm2: c.seccion_mm2, seccionMinima_mm2: conductor(base.valor.calibre)!.seccion_mm2, material: p.material });
  // Trifásico: tres fases, neutro y tierra. Monofásico: dos conductores y tierra. La tierra se cuenta del calibre de las fases, que es lo más exigente.
  const conductores = p.fases === 3 ? 5 : 3, tubo = tuberiaMinima({ tipo: p.tipoTuberia, aislamiento: 'THHN', conductores: [{ calibre: c.calibre, cantidad: conductores }] });
  const nombre = (x: string) => `${x} ${conductor(x)!.unidad}`;
  const pasos: Paso[] = [...carga.pasos, ...base.pasos, ...r.pasos];
  return {
    valor: { corriente_A, proteccion_A: base.valor.proteccion_A, calibre: c.calibre, calibrePorCorriente: base.valor.calibre, tierra: tierra.valor.calibre, tuberia: tubo.valor, conductores, regulacion: r.valor! },
    pasos,
    advertencias: [
      ...(sube ? [`Por corriente bastaba ${nombre(base.valor.calibre)}: la caída de tensión obliga a subir a ${nombre(c.calibre)}.`] : []),
      ...base.advertencias, ...r.advertencias, ...(tubo.valor ? [] : tubo.advertencias)
    ],
    referencias: [...base.referencias, ...r.referencias, ...tierra.referencias, ...tubo.referencias].filter((x, i, todas) => todas.findIndex((y) => y.norma === x.norma && y.numeral === x.numeral) === i)
  };
}
