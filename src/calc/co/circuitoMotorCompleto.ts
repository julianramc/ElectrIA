import type { Resultado } from '../resultado';
import { ampacidadTabla_A, columnaTerminal, factorAmbiente } from './ampacidad';
import { cerrarCircuito, type CircuitoCompleto } from './circuitoCompleto';
import { CONDUCTORES, type Material } from './conductores';
import { circuitoMotor, tamanoMotor, type CircuitoMotor, type DispositivoMotor } from './motor';
import type { TipoTramo } from './regulacion';
import type { TipoTuberia } from './tuberia';

/** El circuito de un motor de punta a punta: lo que pide la sección 430 (src/calc/co/motor.ts) y, desde ahí, el calibre que cumple la caída,
 * la tierra y la tubería. No trae fórmulas propias. Mira la caída con el motor ya andando; la del arranque es otro estudio. */

export interface PedidoMotorCompleto {
  fases: 1 | 3;
  /** La de la red, entre fases si es trifásico. */
  tension_V: number;
  potencia: number;
  unidad: 'hp' | 'kw';
  longitud_m: number;
  dispositivo: DispositivoMotor;
  material: Material;
  /** De la placa, para la sobrecarga. */
  placa_A?: number;
  factorServicio: boolean;
  /** De la placa. Sin él se usa el que da la mayor caída. */
  factorPotencia?: number;
  tramo: TipoTramo;
  tipoTuberia: TipoTuberia;
  ambiente_C: number;
}

export interface CircuitoMotorCompleto extends Omit<CircuitoMotor, 'calibre' | 'seccion_mm2'>, Omit<CircuitoCompleto, 'corriente_A' | 'proteccion_A'> {
  /** El tamaño de la tabla con que se calculó. */
  nombre_hp: string;
  /** Donde se pone el dial de un guardamotor: la corriente de la placa. */
  ajuste_A: number;
  /** La protección pasa de lo que aguanta el cable, 430.52: solo corta cortos, y la sobrecarga queda en manos del guardamotor. */
  soloCortos: boolean;
}

export function circuitoMotorCompleto(p: PedidoMotorCompleto): Resultado<CircuitoMotorCompleto | null> {
  const tamano = tamanoMotor(p);
  if (!tamano.valor) return { ...tamano, valor: null };
  const m = circuitoMotor({ ...p, potencia_hp: tamano.valor.potencia_hp });
  if (!m.valor) return { ...m, valor: null };
  const { conductor_A, corriente_A, proteccion_A, calibre: porTerminales } = m.valor;
  // Tres portadores o menos en el tubo: solo corrige el ambiente, desde los 90 °C del aislamiento.
  const fa = factorAmbiente(p.ambiente_C, 90);
  if (!Number.isFinite(fa)) return { valor: null, pasos: [], advertencias: [`La norma no da factor para ${p.ambiente_C} °C con aislamiento de 90 °C.`], referencias: m.referencias };
  const base = CONDUCTORES.slice(CONDUCTORES.findIndex((c) => c.calibre === porTerminales)).find((c) => (ampacidadTabla_A(c.calibre, p.material, 90) ?? 0) * fa >= conductor_A - 1e-9);
  if (!base) return { valor: null, pasos: [], advertencias: ['El motor pasa de lo que cubren las tablas.'], referencias: m.referencias };
  const alta = p.placa_A !== undefined && p.placa_A > conductor_A;
  const r = cerrarCircuito({
    ...p, corriente_A, proteccion_A, calibre: base.calibre, conductores: p.fases === 3 ? 4 : 3,
    previo: {
      pasos: [...tamano.pasos, ...m.pasos], referencias: m.referencias,
      advertencias: [...tamano.advertencias, ...(alta ? ['La placa pide mucha más corriente que la tabla para ese tamaño. Revisa que la potencia y la corriente sean las del voltaje de tu red.'] : []), ...m.advertencias]
    }
  });
  const c = r.valor && CONDUCTORES.find((x) => x.calibre === r.valor!.calibre)!;
  return {
    ...r, valor: r.valor && {
      ...m.valor, ...r.valor, nombre_hp: tamano.valor.nombre, ajuste_A: p.placa_A ?? corriente_A,
      soloCortos: proteccion_A > (ampacidadTabla_A(c!.calibre, p.material, columnaTerminal(c!)) ?? 0)
    }
  };
}
