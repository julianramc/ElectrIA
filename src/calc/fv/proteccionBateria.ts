import { AISLAMIENTO_C, tierraEquipos } from '../co/ampacidad';
import { calibreCircuito } from '../co/calibre';
import { conductor } from '../co/conductores';
import { numeroEs } from '../numeroEs';
import type { Paso, Ref, Resultado } from '../resultado';

/** La conexión de la batería de un sistema solar: el circuito en corriente continua entre la batería y su inversor, dónde se desconecta y lo que
 * piden las normas. NTC 2050, artículos 480 y 706, y RETIE Libro 3, 3.17.3. El lado de alterna se calcula como el de cualquier inversor. */

const ntc = (numeral: string): Ref => ({ norma: 'NTC 2050', numeral, edicion: 'Segunda actualización, 2020' });
const baterias = (literal: string): Ref => ({ norma: 'RETIE L3', numeral: `Artículo 3.17.3, literal ${literal}`, edicion: 'Resolución 40284 del 23 de junio de 2026' });

/** RETIE, Tabla 3.17.3.a: desde esta energía se cumple además la sección 1207.1 del International Fire Code 2021. */
export const QUIMICAS = {
  litio: { nombre: 'Litio', umbral_kWh: 20 },
  plomo: { nombre: 'Plomo ácido', umbral_kWh: 70 },
  niquel: { nombre: 'Níquel cadmio', umbral_kWh: 70 },
  sodio: { nombre: 'Sodio', umbral_kWh: 20 },
  ionSodio: { nombre: 'Iones de sodio', umbral_kWh: 70 },
  flujo: { nombre: 'De flujo', umbral_kWh: 20 },
  otra: { nombre: 'Otra', umbral_kWh: 10 }
} as const;
export type Quimica = keyof typeof QUIMICAS;

/** NTC 2050, 706.7(E) y 706.21(F): más lejos que esto, la desconexión y la protección van del lado de la batería. */
export const LEJOS_m = 1.5;
/** NTC 2050, 706.1, y 480.7(A): desde aquí obligan esos artículos, en corriente continua. */
export const DESDE_V = 60;
/** NTC 2050, 706.30(A), (C) y (D). */
export const ALTA_V = 100;
/** NTC 2050, 706.30(B). */
export const TRAMOS_V = 240;

/** RETIE, Tabla 3.5.b, sin conductor medio: el negativo cambia con el sistema de puesta a tierra. */
export const COLORES_CC = 'Positivo rojo; negativo blanco, o negro si el sistema es TN-S; tierra verde';

/** hibrido: al inversor de los paneles, en continua. propio: a un inversor aparte. integrado: batería e inversor en un solo equipo de alterna. */
export type Acople = 'hibrido' | 'propio' | 'integrado';

/** Lo que se escribe de la ficha técnica y del sitio. */
export interface ConexionBateria {
  acople: Acople;
  quimica: Quimica;
  tension_V?: number;
  /** La menor con que trabaja: ahí la corriente es mayor. */
  tensionMinima_V?: number;
  /** La máxima continua de la batería, de su placa. */
  corriente_A?: number;
  /** Del fabricante. Nunca se estima. */
  corto_kA?: number;
  /** Del cable, de la batería al inversor. */
  distancia_m: number;
  /** El cable atraviesa una pared, un piso o un techo. */
  pared?: boolean;
  /** Del inversor propio o del equipo integrado. Ausente: las del inversor de los paneles. */
  fases?: 1 | 3;
}

export const CONEXION_INICIAL: ConexionBateria = { acople: 'hibrido', quimica: 'litio', distancia_m: 1.5 };

export interface PedidoBateria extends ConexionBateria {
  capacidad_kWh: number;
  potencia_kW: number;
  /** De ida y vuelta. La mitad de la pérdida queda en la salida, como en el año simulado. */
  rendimiento_pct: number;
  vivienda: boolean;
  ambiente_C: number;
}

export interface CircuitoCC {
  tension_V: number;
  corriente_A: number;
  proteccion_A: number;
  calibre: string;
  tierra: string | null;
  caida_V: number;
  caida_pct: number;
}

export interface ProteccionBateria {
  /** Ausente en un equipo integrado: por fuera de él no hay circuito de continua. */
  cc?: CircuitoCC;
  /** 2 si desde el inversor no se ve la que va junto a la batería. */
  desconexiones: 1 | 2;
  /** Pasa la energía de umbral de su química. */
  grande: boolean;
  /** Lo que lleva escrito el rótulo de la desconexión; null es un dato que falta. */
  rotulo: { nombre: string; valor: string | null }[];
  requisitos: { texto: string; ref: Ref }[];
  notas: string[];
}

const es = (x: number, d = 2) => numeroEs(x, d);
const unidad = (calibre: string) => `${calibre} ${conductor(calibre)!.unidad}`;

function requisitos(p: PedidoBateria, cc: CircuitoCC | undefined): ProteccionBateria['requisitos'] {
  const V = p.tension_V ?? 0, lejos = p.distancia_m > LEJOS_m || !!p.pared;
  return [
    { texto: 'Lleva un medio de desconexión fácil de alcanzar y a la vista de la batería, con su rótulo.', ref: baterias('c') },
    ...(cc && lejos ? [{ texto: `${p.pared ? 'El cable atraviesa una pared o un piso' : `Con ${es(p.distancia_m, 1)} m de cable`}: la desconexión va en el extremo de la batería${p.pared ? ', y se pone otra junto al inversor, porque desde allá no se ve la primera' : ''}.`, ref: ntc('706.7(E)') }] : []),
    ...(cc ? [
      { texto: `La protección va del lado de la batería${lejos ? '' : ' o pegada a ella'}, limita la corriente y dice que sirve para corriente continua a la tensión de la batería. Si la batería ya la trae por dentro, no se repite.`, ref: ntc('706.21(A), (C), (D) y (F)') },
      { texto: 'Si el cortocircuito de la batería pasa de lo que aguantan los equipos, va un limitador de corriente antes de ellos.', ref: baterias('d') },
      { texto: `Los conductores llevan sus colores. ${COLORES_CC}.`, ref: { ...baterias('c'), numeral: 'Tabla 3.5.b' } },
      { texto: 'Un fusible que recibe tensión por los dos lados necesita con qué desconectarlo de ambos antes de cambiarlo.', ref: ntc('706.21(E)') }
    ] : []),
    ...(cc && V > ALTA_V ? [
      ...(p.vivienda ? [{ texto: `En una vivienda solo se pasa de ${ALTA_V} V si al hacer el mantenimiento de rutina no queda ninguna parte con tensión al alcance.`, ref: ntc('706.30(A)') }] : []),
      ...(V > TRAMOS_V ? [{ texto: `Para repararla en el sitio, la cadena de baterías se puede abrir en tramos de ${TRAMOS_V} V o menos.`, ref: ntc('706.30(B)') }] : []),
      { texto: 'Lleva una desconexión de mantenimiento que solo alcance el personal calificado.', ref: ntc('706.30(C)') },
      { texto: 'Si ningún polo va a tierra, un detector avisa la falla a tierra.', ref: ntc('706.30(D)') }
    ] : []),
    ...(p.capacidad_kWh > QUIMICAS[p.quimica].umbral_kWh ? [{ texto: `Con ${es(p.capacidad_kWh, 1)} kWh pasa de los ${QUIMICAS[p.quimica].umbral_kWh} kWh de su química: cumple además la sección 1207.1 del International Fire Code 2021, contra incendio.`, ref: baterias('f') }] : []),
    { texto: 'Las partes con tensión quedan cubiertas, sea cual sea el voltaje.', ref: baterias('g') },
    { texto: 'Queda a 25 mm o más de la pared por el lado que no se abre para mantenimiento.', ref: baterias('h') },
    { texto: 'En ese cuarto no hay tubería de gas.', ref: baterias('i') },
    { texto: 'La batería es de ciclo profundo y permite descargas de más del 80 %.', ref: baterias('j') },
    { texto: 'Tiene un plan de mantenimiento con revisión cada tres meses y su registro.', ref: baterias('k') }
  ];
}

export function proteccionBateria(p: PedidoBateria): Resultado<ProteccionBateria | null> {
  const base = [ntc('706.20'), ntc('706.21(B)'), baterias('c')], mal = (texto: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [texto], referencias: base });
  if (!(p.capacidad_kWh > 0) || !(p.potencia_kW > 0)) return mal('Escribe la capacidad y la potencia de la batería.');
  const grande = p.capacidad_kWh > QUIMICAS[p.quimica].umbral_kWh, corto = p.corto_kA && p.corto_kA > 0 ? `${es(p.corto_kA)} kA` : null;
  const rotulo = (V?: number) => [
    { nombre: 'Tensión nominal', valor: V ? `${es(V, 1)} V en corriente continua` : null }, { nombre: 'Cortocircuito máximo', valor: corto }, { nombre: 'Fecha del cálculo', valor: null }
  ];
  if (p.acople === 'integrado') return { valor: { desconexiones: 1, grande, rotulo: rotulo(p.tension_V), requisitos: requisitos(p, undefined), notas: ['Por fuera del equipo no hay circuito de corriente continua: solo se calcula su circuito de alterna.'] }, pasos: [], advertencias: [], referencias: [baterias('c'), ntc('706.7')] };

  const { tension_V, tensionMinima_V } = p;
  if (!(tension_V && tension_V > 0)) return mal('Escribe la tensión nominal de la batería. Está en su ficha técnica.');
  if (tensionMinima_V !== undefined && !(tensionMinima_V > 0 && tensionMinima_V <= tension_V)) return mal('La tensión mínima es mayor que cero y no pasa de la nominal.');
  if (!(p.rendimiento_pct > 0 && p.rendimiento_pct <= 100)) return mal('El rendimiento de la batería es mayor que 0 y hasta 100 %.');
  if (!(p.distancia_m > 0)) return mal('Escribe la longitud del cable entre la batería y el inversor.');

  const minima_V = tensionMinima_V ?? tension_V, salida = Math.sqrt(p.rendimiento_pct / 100), potencia_A = (p.potencia_kW * 1000) / (salida * minima_V), corriente_A = Math.max(potencia_A, p.corriente_A ?? 0);
  // Primero la protección normalizada; después, un conductor que lleve completa esa protección, sin el valor siguiente de 240.4(B).
  const uso = { material: 'cobre', aislamiento_C: AISLAMIENTO_C, ambiente_C: p.ambiente_C, portadores: 2 } as const;
  const proteccion = calibreCircuito({ ...uso, continua_A: corriente_A, noContinua_A: 0 }), c = proteccion.valor && calibreCircuito({ ...uso, continua_A: 0, noContinua_A: proteccion.valor.proteccion_A });
  if (!proteccion.valor || !c?.valor) return { ...(c ?? proteccion), valor: null, referencias: base };
  const { proteccion_A } = proteccion.valor, { calibre, seccion_mm2 } = c.valor, tierra = tierraEquipos({ proteccion_A, seccionFase_mm2: seccion_mm2, material: 'cobre' });
  const fila = conductor(calibre)!, r_ohm_km = fila.cc[fila.cc.length - 1].cobre, caida_V = (2 * p.distancia_m * r_ohm_km * corriente_A) / 1000;
  const cc: CircuitoCC = { tension_V, corriente_A, proteccion_A, calibre, tierra: tierra.valor.calibre, caida_V, caida_pct: (100 * caida_V) / tension_V };

  const placa = !!p.corriente_A && p.corriente_A > 0, pasos: Paso[] = [
    { nombre: 'Corriente que pide el inversor', formula: 'P ÷ (rendimiento de salida × tensión mínima), 706.20(A)(3)', sustitucion: `${es(p.potencia_kW * 1000, 0)} ÷ (${es(salida, 3)} × ${es(minima_V, 1)})`, valor: potencia_A, unidad: 'A' },
    ...(placa ? [{ nombre: 'Corriente de la batería', formula: 'la de su placa, 706.20(A)(1)', valor: p.corriente_A!, unidad: 'A' }] : []),
    { nombre: 'Protección mínima', formula: '1,25 × la mayor, 706.21(B)', sustitucion: `1,25 × ${es(corriente_A)}`, valor: 1.25 * corriente_A, unidad: 'A' },
    { nombre: 'Protección normalizada', formula: '240.6(A)', valor: proteccion_A, unidad: 'A' },
    { nombre: `Corriente que lleva ${unidad(calibre)}`, formula: 'no menor que la protección, 706.20(B)', valor: c.valor.ampacidad_A, unidad: 'A' },
    { nombre: 'Resistencia del conductor', formula: 'corriente continua, 75 °C, Tabla 8', valor: r_ohm_km, unidad: 'Ω/km' },
    { nombre: 'Caída de tensión', formula: '2 × L × R × I', sustitucion: `2 × ${es(p.distancia_m / 1000, 4)} × ${es(r_ohm_km, 4)} × ${es(corriente_A)}`, valor: caida_V, unidad: 'V' }
  ];
  const advertencias = [
    ...(tensionMinima_V === undefined ? ['Falta la tensión mínima de la batería. Con menos tensión la corriente sube, y la protección puede quedar corta.'] : []),
    ...(corto ? [] : ['Falta el cortocircuito de la batería, que da el fabricante. La protección y los equipos deben aguantarlo, y va escrito en el rótulo.']),
    ...(placa && p.corriente_A! < potencia_A ? [`La batería da hasta ${es(p.corriente_A!, 0)} A y el inversor pide ${es(potencia_A, 0)} A para entregar ${es(p.potencia_kW, 1)} kW: no alcanza esa potencia.`] : []),
  ];
  const notas = [
    ...(tension_V <= DESDE_V ? [`El artículo 706 cubre los sistemas de más de 50 V en alterna o ${DESDE_V} V en continua. Con ${es(tension_V, 1)} V se usa igual, como criterio para este circuito. El RETIE pide la desconexión con cualquier tensión.`] : []),
    'La norma no pone un límite de caída de tensión en este circuito. Una caída alta apaga el inversor antes de tiempo.'
  ];
  return {
    valor: { cc, desconexiones: p.pared ? 2 : 1, grande, rotulo: rotulo(tension_V), requisitos: requisitos(p, cc), notas },
    pasos, advertencias,
    referencias: [...base, ntc('706.20(A)'), ntc('706.20(B)'), ntc('706.7(E)'), ntc('480.7'), ...c.referencias, ...tierra.referencias]
  };
}
