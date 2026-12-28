import { numeroEs } from '../numeroEs';
import type { Estado, Paso, Ref, Resultado } from '../resultado';
import { INTERRUPTORES_A } from './ampacidad';

/** Si el barraje de un tablero aguanta que lo alimenten la red y una fuente propia, como un inversor solar.
 * NTC 2050, 705.12(B)(2)(3): cada literal es un camino distinto y basta con cumplir uno. El literal (e), barrajes de varias
 * capacidades con supervisión de ingeniería, no se calcula aquí. */

/** Dónde queda el interruptor de la fuente frente al principal. El 120 % solo vale en la punta opuesta, o en una vivienda con el principal en el centro. */
export type LugarFuente = 'opuesta' | 'centro' | 'otro';
export const LUGARES_FUENTE: Record<LugarFuente, string> = {
  opuesta: 'En la punta opuesta al principal', centro: 'En una punta, con el principal en el centro (vivienda)', otro: 'En otro puesto'
};

/** NTC 2050, 705.12(B)(2): la corriente de la fuente se cuenta al 125 %; el tope de los literales (b) y (d) es el 120 % del barraje. */
export const FACTOR_FUENTE = 1.25;
export const FACTOR_BARRAJE = 1.2;

const ref = (numeral: string): Ref => ({ norma: 'NTC 2050', numeral, edicion: 'Segunda actualización, 2020' });
const literal = (x: string) => ref(`705.12(B)(2)(3)(${x})`);
const a = (x: number) => `${numeroEs(x, 1)} A`;

export interface PedidoBarraje {
  /** Corriente nominal del barraje, de la placa del tablero. */
  barraje_A: number;
  /** El dispositivo que protege el barraje por el lado de la red. */
  principal_A: number;
  /** Corriente nominal de salida de todas las fuentes que entregan por este barraje. */
  salida_A: number;
  /** Ausente: nadie lo ha dicho todavía. */
  lugar?: LugarFuente;
  /** Los demás interruptores del tablero, de carga y de fuente, sin el principal. */
  interruptores_A?: readonly number[];
  /** Corriente de la demanda del tablero, si se conoce. */
  demanda_A?: number;
}

export interface CaminoBarraje {
  literal: 'a' | 'b' | 'c' | 'd';
  nombre: string;
  suma_A: number;
  limite_A: number;
  estado: Estado;
}

export interface BarrajeSolar {
  estado: Estado;
  /** El camino por el que cumple. */
  camino?: CaminoBarraje;
  caminos: CaminoBarraje[];
  /** 125 % de la salida de las fuentes. */
  fuente_A: number;
  /** Lo más que puede entregar una fuente en este tablero, con su interruptor en la punta opuesta. */
  salidaMaxima_A: number;
  /** Qué cambiar para que cumpla; vacío si ya cumple. */
  cambios: string[];
  /** Los avisos permanentes que debe llevar el tablero. */
  rotulos: string[];
}

const cabe = (suma_A: number, limite_A: number) => suma_A <= limite_A + 1e-6;
const arriba = (x: number) => Math.ceil(x - 1e-6);

export function barrajeSolar(p: PedidoBarraje): Resultado<BarrajeSolar | null> {
  const mal = (texto: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [texto], referencias: [ref('705.12(B)(2)(3)')] });
  if (!(p.barraje_A > 0)) return mal('Falta la corriente nominal del barraje. Está en la placa del tablero.');
  if (!(p.principal_A > 0)) return mal('Falta la corriente del interruptor principal.');
  if (!(p.salida_A > 0)) return mal('Falta la corriente de salida de la fuente.');

  const { barraje_A, principal_A, salida_A, lugar, demanda_A } = p, fuente_A = FACTOR_FUENTE * salida_A, tope_A = FACTOR_BARRAJE * barraje_A, suma_A = fuente_A + principal_A;
  const otros = (p.interruptores_A ?? []).filter((x) => x > 0), interruptores_A = otros.reduce((s, x) => s + x, 0);
  // Un principal mayor que el barraje no lo protege, con fuente o sin ella; y la demanda tiene que caber en el barraje.
  const protegido = cabe(principal_A, barraje_A), cargas = demanda_A === undefined || cabe(demanda_A, barraje_A), base = protegido && cargas;
  const enPunta: Estado = !base || !cabe(suma_A, tope_A) || lugar === 'otro' ? 'no-cumple' : lugar ? 'cumple' : 'revisar';
  const caminos: CaminoBarraje[] = [
    { literal: 'a', nombre: 'En cualquier puesto', suma_A, limite_A: barraje_A, estado: base && cabe(suma_A, barraje_A) ? 'cumple' : 'no-cumple' },
    { literal: lugar === 'centro' ? 'd' : 'b', nombre: lugar === 'centro' ? 'En una punta, con el principal en el centro' : 'En la punta opuesta al principal', suma_A, limite_A: tope_A, estado: enPunta },
    ...(otros.length ? [{ literal: 'c' as const, nombre: 'Por la suma de los interruptores', suma_A: interruptores_A, limite_A: barraje_A, estado: (base && cabe(interruptores_A, barraje_A) ? 'cumple' : 'no-cumple') as Estado }] : [])
  ];
  const camino = caminos.find((x) => x.estado === 'cumple'), estado: Estado = camino ? 'cumple' : enPunta;
  const salidaMaxima_A = Math.max(0, (tope_A - principal_A) / FACTOR_FUENTE);

  const advertencias: string[] = [], cambios: string[] = [];
  if (!protegido) advertencias.push(`El principal de ${a(principal_A)} no protege un barraje de ${a(barraje_A)}. Eso se corrige aunque no haya fuente.`);
  if (!cargas) advertencias.push(`La demanda del tablero es de ${a(demanda_A!)} y el barraje es de ${a(barraje_A)}.`);
  if (estado === 'revisar') advertencias.push('Solo cumple si el interruptor de la fuente queda en la punta del barraje opuesta al principal. Di dónde queda.');
  if (estado === 'no-cumple' && base) advertencias.push(`El barraje no alcanza: ${a(fuente_A)} de la fuente y ${a(principal_A)} del principal suman ${a(suma_A)}, y ${cabe(suma_A, tope_A) ? `fuera de la punta opuesta el límite es ${a(barraje_A)}` : `el límite es ${a(tope_A)}`}.`);
  if (estado === 'no-cumple') {
    if (base && cabe(suma_A, tope_A)) cambios.push('Pasar el interruptor de la fuente a la punta del barraje opuesta al principal.');
    const minimo_A = arriba(Math.max(suma_A / FACTOR_BARRAJE, principal_A, demanda_A ?? 0)), libre_A = arriba(Math.max(suma_A, demanda_A ?? 0));
    if (minimo_A > barraje_A) cambios.push(`Un tablero con barraje de ${minimo_A} A o más y la fuente en la punta opuesta, o de ${libre_A} A o más con la fuente en cualquier puesto.`);
    else cambios.push(`Un tablero con barraje de ${libre_A} A o más, con la fuente en cualquier puesto.`);
    const menor_A = [...INTERRUPTORES_A].reverse().find((x) => x < principal_A && cabe(x, Math.min(barraje_A, tope_A - fuente_A)));
    if (menor_A && !(protegido && cabe(suma_A, tope_A)) && (demanda_A === undefined || cabe(demanda_A, menor_A))) {
      cambios.push(`Un principal de ${menor_A} A con la fuente en la punta opuesta, si la demanda lo permite${demanda_A === undefined ? '' : `: hoy es de ${a(demanda_A)}`}.`);
    }
    if (protegido && !cabe(suma_A, tope_A) && salidaMaxima_A >= 1) cambios.push(`Una fuente que entregue ${a(Math.floor(salidaMaxima_A * 10) / 10)} o menos.`);
    if (base) cambios.push('Conectar la fuente antes del principal, del lado de la acometida (705.12(A)). Se consulta con el operador de red.');
  }

  const rotulos = ['En el tablero: que lo alimentan dos o más fuentes, y cuáles son.'];
  if (camino?.literal === 'b' || estado === 'revisar') rotulos.push('Junto al interruptor de la fuente: que por ahí entra una fuente y que ese interruptor no se puede cambiar de puesto.');
  if (camino?.literal === 'c') rotulos.push(`En el tablero: que la suma de todos los interruptores, sin el principal, no puede pasar de ${a(barraje_A)}.`);

  const paso = (nombre: string, formula: string, sustitucion: string, valor: number): Paso => ({ nombre, formula, sustitucion, valor, unidad: 'A' });
  const n = (x: number) => numeroEs(x, 2);
  return {
    valor: { estado, ...(camino ? { camino } : {}), caminos, fuente_A, salidaMaxima_A, cambios, rotulos },
    pasos: [
      paso('Corriente de la fuente, al 125 %', '1,25 × I de salida', `1,25 × ${n(salida_A)}`, fuente_A),
      paso('Suma de las dos fuentes', '1,25 × I de salida + principal', `${n(fuente_A)} + ${n(principal_A)}`, suma_A),
      paso('Límite en la punta opuesta', '1,20 × barraje', `1,20 × ${n(barraje_A)}`, tope_A),
      ...(otros.length ? [paso('Suma de los interruptores, sin el principal', 'Σ interruptores', otros.length > 12 ? `${otros.length} interruptores` : otros.map(n).join(' + '), interruptores_A)] : [])
    ],
    advertencias,
    referencias: [...(camino ? [literal(camino.literal)] : [literal('a'), literal(lugar === 'centro' ? 'd' : 'b'), ...(otros.length ? [literal('c')] : [])]), ref('705.12(B)(1)'), ref('705.12(B)(3)'), ref('705.12(B)(4)'), ...(estado === 'no-cumple' ? [ref('705.12(A)')] : [])]
  };
}
