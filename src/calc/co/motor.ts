import tabla from '../../norms/tables/ntc-2050-430.json';
import type { Paso, Ref, Resultado } from '../resultado';
import { ampacidadTabla_A, columnaTerminal, INTERRUPTORES_A } from './ampacidad';
import { CONDUCTORES, type Material } from './conductores';

/** El circuito de un motor según la sección 430 de la NTC 2050: corriente de tabla, conductor, protección contra
 * cortocircuito y relé de sobrecarga. Los conductores y la protección salen de la tabla; el relé, de la placa. */

const ref = (numeral: string): Ref => ({ norma: tabla.norma, numeral, edicion: tabla.edicion });
/** 240.6(A): los fusibles tienen además estos valores. */
export const FUSIBLES_A: readonly number[] = [1, 3, 6, 10, ...INTERRUPTORES_A, 601].sort((a, b) => a - b);

export type DispositivoMotor = 'interruptor' | 'fusible-retardo' | 'fusible-rapido';
export const DISPOSITIVOS = tabla.proteccion as readonly { id: DispositivoMotor; nombre: string; nominal_pct: number; tope_pct: number; topeMas100A_pct?: number }[];

interface Fila { nombre: string; potencia_hp: number; corriente_A: Partial<Record<string, number>>; pendiente?: boolean }
export const potencias = (fases: 1 | 3): readonly Fila[] => (fases === 3 ? tabla.trifasicos : tabla.monofasicos) as readonly Fila[];

export interface PedidoMotor {
  fases: 1 | 3;
  tension_V: number;
  potencia_hp: number;
  dispositivo: DispositivoMotor;
  material: Material;
  /** De la placa del motor. Sin ella se usa la de la tabla para el relé. */
  placa_A?: number;
  /** Factor de servicio de 1,15 o más, o elevación de temperatura de 40 °C o menos, en la placa. */
  factorServicio: boolean;
}

export interface CircuitoMotor {
  corriente_A: number;
  conductor_A: number;
  calibre: string;
  seccion_mm2: number;
  /** El valor normalizado siguiente al de la tabla 430.52. */
  proteccion_A: number;
  /** Hasta dónde se puede subir si el motor no arranca. */
  maximo_A: number;
  rele_A: number;
  releMaximo_A: number;
}

export function circuitoMotor(p: PedidoMotor): Resultado<CircuitoMotor | null> {
  const TABLA = ref(p.fases === 3 ? 'Tabla 430.250' : 'Tabla 430.248'), referencias = [TABLA, ref('430.22'), ref('430.52(C)(1) y su tabla'), ref('430.32(A)(1) y (C)'), ref('240.6(A)')];
  const sin = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias });
  const fila = potencias(p.fases).find((f) => Math.abs(f.potencia_hp - p.potencia_hp) < 1e-3), columna = tabla.columnas.find((c) => p.tension_V >= c.desde_V && p.tension_V <= c.hasta_V)?.columna;
  if (!fila) return sin('La norma no trae esa potencia.');
  const corriente_A = columna && fila.corriente_A[columna];
  if (!corriente_A) return sin(`La norma no da la corriente de un motor ${p.fases === 3 ? 'trifásico' : 'monofásico'} de ${fila.nombre} hp a ${p.tension_V} V.`);
  if (p.placa_A !== undefined && !(p.placa_A > 0)) return sin('La corriente de placa debe ser mayor que cero.');

  const d = DISPOSITIVOS.find((x) => x.id === p.dispositivo)!, valores = p.dispositivo === 'interruptor' ? INTERRUPTORES_A : FUSIBLES_A;
  const conductor_A = 1.25 * corriente_A, c = CONDUCTORES.find((x) => (ampacidadTabla_A(x.calibre, p.material, columnaTerminal(x)) ?? 0) >= conductor_A - 1e-9);
  const calculada_A = (d.nominal_pct * corriente_A) / 100, proteccion_A = valores.find((x) => x >= calculada_A - 1e-9);
  if (!c || !proteccion_A) return sin('El motor pasa de lo que cubren las tablas.');
  const tope_pct = d.topeMas100A_pct && corriente_A > 100 ? d.topeMas100A_pct : d.tope_pct;
  // El tope no obliga a bajar del valor siguiente que ya permite la excepción 1.
  const maximo_A = Math.max(proteccion_A, [...valores].reverse().find((x) => x <= (tope_pct * corriente_A) / 100 + 1e-9) ?? 0);
  const s = p.factorServicio ? tabla.sobrecarga.conFactor : tabla.sobrecarga.resto, placa_A = p.placa_A ?? corriente_A;
  const es = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 });
  const rele_A = (s.nominal_pct * placa_A) / 100, releMaximo_A = (s.tope_pct * placa_A) / 100;
  const pasos: Paso[] = [
    { nombre: 'Corriente a plena carga', formula: `${TABLA.numeral}, columna de ${columna} V`, valor: corriente_A, unidad: 'A' },
    { nombre: 'Conductor', formula: '1,25 × corriente de tabla', sustitucion: `1,25 × ${es(corriente_A)}`, valor: conductor_A, unidad: 'A' },
    { nombre: `${d.nombre}, según la tabla`, formula: `${es(d.nominal_pct / 100)} × corriente de tabla`, sustitucion: `${es(d.nominal_pct / 100)} × ${es(corriente_A)}`, valor: calculada_A, unidad: 'A' },
    { nombre: 'Valor normalizado siguiente', formula: '240.6(A)', valor: proteccion_A, unidad: 'A' },
    { nombre: 'Tope si no arranca', formula: `${es(tope_pct / 100)} × corriente de tabla, al normalizado de abajo`, sustitucion: `${es(tope_pct / 100)} × ${es(corriente_A)}`, valor: maximo_A, unidad: 'A' },
    { nombre: 'Relé de sobrecarga', formula: `${es(s.nominal_pct / 100)} × corriente de placa`, sustitucion: `${es(s.nominal_pct / 100)} × ${es(placa_A)}`, valor: rele_A, unidad: 'A' }
  ];
  const advertencias: string[] = [];
  if (p.placa_A === undefined) advertencias.push('El relé se ajusta con la corriente de la placa. Aquí se usó la de la tabla: escribe la de tu motor.');
  if (fila.pendiente) advertencias.push('Corriente de tabla pendiente de confirmar contra la página 424 de la norma.');
  return { valor: { corriente_A, conductor_A, calibre: c.calibre, seccion_mm2: c.seccion_mm2, proteccion_A, maximo_A, rele_A, releMaximo_A }, pasos, advertencias, referencias };
}
