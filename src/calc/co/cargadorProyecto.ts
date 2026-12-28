import type { Feeder, Project } from '../../types';
import { feederVoltageV } from '../boardVoltage';
import { feederFamily } from '../cableFamily';
import { designCurrentA } from '../electrical';
import type { Estado, Resultado } from '../resultado';
import { entreFases, esTrifilar, faseNeutro_V } from '../sistema';
import { cargadorVehiculo, type CargadorVehiculo } from './cargadorVehiculo';
import { conductor, type Material } from './conductores';
import { esVehiculo } from './demandaTablero';
import { usoDe } from './fallaTierraProyecto';
import { TIPO_BASE } from './tuberiaCircuito';

/** Los cargadores de vehículo del proyecto: lo que pide la norma para cada uno frente a lo que tiene el circuito. */
export interface CargadorDeProyecto {
  f: Feeder;
  corriente_A: number;
  resultado: Resultado<CargadorVehiculo | null>;
  estado: Estado;
  /** Lo que hay que cambiar en el circuito. */
  faltas: string[];
}

export function cargadoresDeProyecto(p: Project): CargadorDeProyecto[] {
  if (p.perfil !== 'co') return [];
  return p.feeders.filter((f) => esVehiculo(f) && !f.generation && f.loadKw > 0).map((f) => {
    const linea_V = feederVoltageV(p, f), tierra_V = faseNeutro_V(p, linea_V), fases = f.cores >= 3 && !esTrifilar(p) ? 3 : 1, corriente_A = designCurrentA({ ...f, demandFactor: 1 }, p);
    const material: Material = feederFamily(p, f).conductor === 'al' ? 'aluminio' : 'cobre';
    const resultado = cargadorVehiculo({
      fases, tension_V: fases === 3 || entreFases(p, f) ? linea_V : tierra_V, tensionTierra_V: tierra_V, corriente_A, cantidad: 1, vivienda: usoDe(p) === 'vivienda', exterior: false,
      longitud_m: f.lengthM, material, tipoTuberia: f.tuberia?.tipo ?? TIPO_BASE, ambiente_C: p.ambientC
    });
    const v = resultado.valor, faltas: string[] = [];
    if (v) {
      const minimo = conductor(v.calibrePorCorriente)!;
      if (f.breakerRatingA < v.proteccion_A) faltas.push(`El interruptor es de ${f.breakerRatingA} A y necesita ${v.proteccion_A} A.`);
      if (f.cableCsaMm2 * (f.parallel ?? 1) < minimo.seccion_mm2 - 0.1) faltas.push(`El cable queda corto: necesita ${minimo.calibre} ${minimo.unidad} para no pasar de 60 °C.`);
    }
    return { f, corriente_A, resultado, faltas, estado: !v ? 'revisar' : faltas.length ? 'no-cumple' : 'cumple' };
  });
}
