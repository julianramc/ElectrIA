import { z } from 'zod';
import { ampacidadConductor, tierraEquipos } from '../calc/co/ampacidad';
import { calibreCircuito } from '../calc/co/calibre';
import { CONDUCTORES, conductor } from '../calc/co/conductores';
import { cortoSuelto } from '../calc/co/cortocircuito';
import { circuitoCompleto } from '../calc/co/circuitoCompleto';
import { corregirFactorPotencia, corrienteDeCarga, energiaDelMes, leyOhm, potencia, seccionDeCalibre } from '../calc/co/herramientas';
import { circuitoMotor } from '../calc/co/motor';
import { varillas } from '../calc/co/puestaTierra';
import { POR_DEFECTO as TIERRA } from '../calc/co/puestaTierraProyecto';
import { CONEXIONES, regulacionSuelta } from '../calc/co/regulacion';
import { capacidadTransformador } from '../calc/co/transformador';
import { primariosDe } from '../calc/co/transformadorProyecto';
import { EPM } from '../norms/operadores';
import { nombreTamano, tuberiaMinima, type TipoTuberia } from '../calc/co/tuberia';
import type { Estado, Resultado } from '../calc/resultado';
import { numeroEs } from '../calc/numeroEs';

/** Los cálculos del motor como herramientas que un modelo puede pedir por su nombre (tarea 5.3): nombre, para qué sirve y qué datos
 * recibe. El modelo escoge la herramienta y le pasa los datos; el número siempre sale de aquí. Las usan la pantalla de consulta y el
 * servidor MCP (src/headless/coTools.ts). No calculan nada: solo llaman a src/calc/co. */

export interface Calculo {
  titulo: string;
  resultado: Resultado<unknown>;
  principal: { etiqueta: string; valor: number | null; unidad: string; texto?: string; decimales?: number };
  estado?: Estado;
  /** Otros números del mismo cálculo. */
  datos: { etiqueta: string; valor: string }[];
}
export interface Herramienta {
  nombre: string;
  titulo: string;
  descripcion: string;
  entradas: z.ZodRawShape;
  correr(entradas: Record<string, unknown>): Calculo;
}

const es = (n: number, d = 2) => numeroEs(n, d);
const rotulo = (calibre: string) => `${calibre} ${conductor(calibre)?.unidad ?? ''}`.trim();

/** Une el esquema con la función, para que los datos lleguen revisados y con sus valores por defecto. */
function herramienta<E extends z.ZodRawShape>(h: { nombre: string; titulo: string; descripcion: string; entradas: E; correr(e: z.infer<z.ZodObject<E>>): Omit<Calculo, 'titulo'> }): Herramienta {
  const esquema = z.object(h.entradas);
  return { nombre: h.nombre, titulo: h.titulo, descripcion: h.descripcion, entradas: h.entradas, correr: (e) => ({ titulo: h.titulo, ...h.correr(esquema.parse(e)) }) };
}

const CALIBRES = CONDUCTORES.map((c) => c.calibre) as [string, ...string[]];
/** Las tensiones nominales de la red y las que se dicen en la obra por costumbre, que son las de placa de muchos equipos. */
const DE_PLACA: Record<1 | 3, readonly number[]> = { 1: [110, 127, 220, 440], 3: [220, 440] };
const TENSIONES = [...new Set([...CONEXIONES.map((c) => c.tension_V), ...DE_PLACA[1], ...DE_PLACA[3]])].sort((a, b) => a - b);
const existe = (fases: 1 | 3, tension_V: number) => DE_PLACA[fases].includes(tension_V) || CONEXIONES.some((c) => c.fases === fases && c.tension_V === tension_V);
const positivo = (que: string) => z.number().positive().describe(que);
const fases = z.union([z.literal(1), z.literal(3)]).describe('1 = monofásico o entre dos fases, 3 = trifásico');
const tension = positivo('Tensión, V: a neutro o entre fases si es monofásico; entre fases si es trifásico');
const factorPotencia = z.number().gt(0).max(1).default(0.9).describe('Factor de potencia');
const material = z.enum(['cobre', 'aluminio']).default('cobre').describe('Material del conductor');
const calibre = z.enum(CALIBRES).describe('Calibre: AWG de 18 a 1 y de 1/0 a 4/0, o kcmil desde 250');
const tramo = z.enum(['acometida', 'alimentador', 'ramal']).default('ramal').describe('Qué parte de la instalación es');
const tuberia = z.enum(['pvc', 'aluminio', 'acero']).default('pvc').describe('Material de la tubería');
export const TUBOS = { pvc40: 'PVC pesada (SCH 40)', pvc80: 'PVC SCH 80', pvcA: 'PVC liviana (tipo A)', emt: 'EMT', imc: 'IMC', rmc: 'RMC' } as const;

export const HERRAMIENTAS: readonly Herramienta[] = [
  herramienta({
    nombre: 'circuito_completo', titulo: 'Circuito de punta a punta',
    descripcion: 'Diseña el circuito de una carga conociendo su potencia y su distancia: corriente, interruptor, calibre que cumple por corriente y por caída de tensión, tierra y tubería. Es la que sirve para «¿qué cable y qué breaker le pongo a…?».',
    entradas: {
      potencia_kW: positivo('Potencia activa de la carga, kW'), tension_V: tension, longitud_m: positivo('Distancia del tablero a la carga, m'), fases: fases.default(1), factor_potencia: factorPotencia,
      continua: z.boolean().default(false).describe('Si trabaja tres horas seguidas o más'), material, tramo,
      tuberia: z.enum(Object.keys(TUBOS) as [TipoTuberia, ...TipoTuberia[]]).default('pvc40').describe(Object.entries(TUBOS).map(([k, t]) => `${k} = ${t}`).join(', ')), ambiente_C: z.number().max(70).default(30).describe('Temperatura del ambiente, °C')
    },
    correr: (e) => {
      const r = circuitoCompleto({ fases: e.fases, tension_V: e.tension_V, activa_kW: e.potencia_kW, factorPotencia: e.factor_potencia, longitud_m: e.longitud_m, continua: e.continua, material: e.material, tramo: e.tramo, tipoTuberia: e.tuberia, ambiente_C: e.ambiente_C }), v = r.valor;
      return {
        resultado: r, principal: { etiqueta: 'Conductor', valor: v ? conductor(v.calibre)!.seccion_mm2 : null, unidad: e.material, ...(v ? { texto: rotulo(v.calibre) } : {}) }, ...(v ? { estado: v.regulacion.estado } : {}),
        datos: v ? [
          { etiqueta: 'Corriente', valor: `${es(v.corriente_A, 1)} A` }, { etiqueta: 'Interruptor', valor: `${es(v.proteccion_A)} A` }, { etiqueta: 'Caída de tensión', valor: `${es(v.regulacion.total_pct)} %` }, { etiqueta: 'Tierra', valor: v.tierra ? rotulo(v.tierra) : 'sin dato en la tabla' },
          ...(v.tuberia ? [{ etiqueta: 'Tubería', valor: `${TUBOS[e.tuberia]} de ${nombreTamano(v.tuberia.tamano)}, con ${v.conductores} conductores` }] : [])
        ] : []
      };
    }
  }),
  herramienta({
    nombre: 'ley_de_ohm', titulo: 'Ley de Ohm',
    descripcion: 'Con dos datos cualesquiera entre tensión, corriente, resistencia y potencia, da los otros dos. Para corriente continua o una resistencia; no usa factor de potencia.',
    entradas: { tension_V: positivo('Tensión, V').optional(), corriente_A: positivo('Corriente, A').optional(), resistencia_ohm: positivo('Resistencia, Ω').optional(), potencia_W: positivo('Potencia, W').optional() },
    correr: (e) => {
      const r = leyOhm(e), v = r.valor;
      const todas = [['tension_V', 'Tensión', 'V'], ['corriente_A', 'Corriente', 'A'], ['resistencia_ohm', 'Resistencia', 'Ω'], ['potencia_W', 'Potencia', 'W']] as const;
      const [una, ...resto] = todas.filter(([k]) => e[k] === undefined);
      return { resultado: r, principal: { etiqueta: una?.[1] ?? 'Resultado', valor: v && una ? v[una[0]] : null, unidad: una?.[2] ?? '' }, datos: v ? resto.map(([k, etiqueta, u]) => ({ etiqueta, valor: `${es(v[k])} ${u}` })) : [] };
    }
  }),
  herramienta({
    nombre: 'corriente_de_carga', titulo: 'Corriente de una carga',
    descripcion: 'Corriente que toma una carga según su potencia en kW, su tensión, sus fases y su factor de potencia. Para motores en hp está circuito_de_motor.',
    entradas: { potencia_kW: positivo('Potencia activa, kW'), tension_V: tension, fases: fases.default(1), factor_potencia: factorPotencia },
    correr: (e) => {
      const r = corrienteDeCarga({ fases: e.fases, tension_V: e.tension_V, activa_kW: e.potencia_kW, factorPotencia: e.factor_potencia }), v = r.valor;
      return { resultado: r, principal: { etiqueta: 'Corriente', valor: v?.corriente_A ?? null, unidad: 'A' }, datos: v ? [{ etiqueta: 'Potencia aparente', valor: `${es(v.aparente_kVA)} kVA` }] : [] };
    }
  }),
  herramienta({
    nombre: 'potencia_de_corriente', titulo: 'Potencia de una carga',
    descripcion: 'Potencia activa, aparente y reactiva de una carga según su corriente, su tensión, sus fases y su factor de potencia.',
    entradas: { corriente_A: positivo('Corriente, A'), tension_V: tension, fases: fases.default(1), factor_potencia: factorPotencia },
    correr: (e) => {
      const r = potencia({ fases: e.fases, tension_V: e.tension_V, corriente_A: e.corriente_A, factorPotencia: e.factor_potencia }), v = r.valor;
      return { resultado: r, principal: { etiqueta: 'Potencia activa', valor: v?.activa_kW ?? null, unidad: 'kW' }, datos: v ? [{ etiqueta: 'Aparente', valor: `${es(v.aparente_kVA)} kVA` }, { etiqueta: 'Reactiva', valor: `${es(v.reactiva_kvar)} kvar` }] : [] };
    }
  }),
  herramienta({
    nombre: 'energia_del_mes', titulo: 'Energía de un equipo en el mes',
    descripcion: 'Energía en kWh que gasta un equipo en un mes según su potencia y las horas que trabaja al día, y lo que cuesta si se da la tarifa.',
    entradas: { potencia_W: positivo('Potencia, W'), horas_dia: positivo('Horas de uso al día').max(24), dias_mes: positivo('Días de uso al mes').max(31).default(30), tarifa_COPkWh: positivo('Tarifa, pesos por kWh').optional() },
    correr: (e) => {
      const r = energiaDelMes({ potencia_W: e.potencia_W, horasDia: e.horas_dia, diasMes: e.dias_mes, tarifa_COPkWh: e.tarifa_COPkWh }), v = r.valor;
      return { resultado: r, principal: { etiqueta: 'Energía del mes', valor: v?.energia_kWh ?? null, unidad: 'kWh' }, datos: v?.costo_COP === undefined ? [] : [{ etiqueta: 'Costo del mes', valor: `$ ${es(v.costo_COP, 0)}` }] };
    }
  }),
  herramienta({
    nombre: 'corregir_factor_de_potencia', titulo: 'Corregir el factor de potencia',
    descripcion: 'Condensadores, en kvar, para subir el factor de potencia de una carga.',
    entradas: { potencia_kW: positivo('Potencia activa, kW'), actual: z.number().gt(0).max(1).describe('Factor de potencia de hoy'), deseado: z.number().gt(0).max(1).default(0.95).describe('Factor de potencia que se busca') },
    correr: (e) => {
      const r = corregirFactorPotencia({ activa_kW: e.potencia_kW, actual: e.actual, deseado: e.deseado }), v = r.valor;
      return { resultado: r, principal: { etiqueta: 'Condensadores', valor: v?.condensador_kvar ?? null, unidad: 'kvar' }, datos: v ? [{ etiqueta: 'Aparente', valor: `de ${es(v.antes_kVA)} a ${es(v.despues_kVA)} kVA` }] : [] };
    }
  }),
  herramienta({
    nombre: 'seccion_de_calibre', titulo: 'De AWG a mm²',
    descripcion: 'Sección en mm² de un calibre AWG o kcmil, la que da la NTC 2050.',
    entradas: { calibre },
    correr: (e) => { const r = seccionDeCalibre(e.calibre); return { resultado: r, principal: { etiqueta: rotulo(e.calibre), valor: r.valor?.seccion_mm2 ?? null, unidad: 'mm²' }, datos: [] }; }
  }),
  herramienta({
    nombre: 'ampacidad', titulo: 'Ampacidad de un conductor',
    descripcion: 'Corriente que aguanta un conductor de 90 °C en tubería, corregida por la temperatura del ambiente y por cuántos conductores van juntos, sin pasar de lo que aguantan los terminales.',
    entradas: { calibre, material, ambiente_C: z.number().max(70).default(30).describe('Temperatura del ambiente, °C'), portadores: z.number().int().min(1).default(3).describe('Conductores con corriente en la misma tubería') },
    correr: (e) => {
      const r = ampacidadConductor({ ...e, aislamiento_C: 90 }), v = r.valor;
      return { resultado: r, principal: { etiqueta: `${rotulo(e.calibre)} en ${e.material}`, valor: v.ampacidad_A, unidad: 'A' }, datos: v.ampacidad_A === null ? [] : [{ etiqueta: 'Manda', valor: v.porTerminales ? 'La temperatura de los terminales' : 'El ambiente y los conductores juntos' }] };
    }
  }),
  herramienta({
    nombre: 'calibre_de_circuito', titulo: 'Calibre de un circuito',
    descripcion: 'Conductor, protección y tierra de un circuito según su corriente. La carga continua es la que dura tres horas o más. No revisa la caída de tensión: para eso está caida_de_tension.',
    entradas: {
      continua_A: z.number().min(0).default(0).describe('Carga continua, A'), no_continua_A: z.number().min(0).default(0).describe('Carga no continua, A'), material,
      aislamiento_C: z.union([z.literal(75), z.literal(90)]).default(90).describe('Temperatura del aislamiento, °C'), ambiente_C: z.number().max(70).default(30).describe('Temperatura del ambiente, °C'),
      portadores: z.number().int().min(1).default(3).describe('Conductores con corriente en la misma tubería')
    },
    correr: (e) => {
      const r = calibreCircuito({ continua_A: e.continua_A, noContinua_A: e.no_continua_A, material: e.material, aislamiento_C: e.aislamiento_C, ambiente_C: e.ambiente_C, portadores: e.portadores }), v = r.valor;
      const tierra = v && tierraEquipos({ proteccion_A: v.proteccion_A, seccionFase_mm2: v.seccion_mm2, material: e.material }).valor.calibre;
      return {
        resultado: r, principal: { etiqueta: 'Conductor', valor: v?.seccion_mm2 ?? null, unidad: e.material, ...(v ? { texto: rotulo(v.calibre) } : {}) },
        datos: v ? [{ etiqueta: 'Protección', valor: `${v.proteccion_A} A` }, { etiqueta: 'Tierra', valor: tierra ? rotulo(tierra) : 'sin dato en la tabla' }, { etiqueta: 'Aguanta', valor: `${es(v.ampacidad_A, 1)} A` }] : []
      };
    }
  }),
  herramienta({
    nombre: 'tierra_de_equipos', titulo: 'Conductor de tierra de un circuito',
    descripcion: 'Calibre del conductor de tierra de equipos según la protección del circuito.',
    entradas: { proteccion_A: positivo('Corriente nominal de la protección, A'), material },
    correr: (e) => {
      // Sin la fase se toma una grande: la tierra nunca se exige mayor que ella, y aquí se pregunta solo por la protección.
      const r = tierraEquipos({ proteccion_A: e.proteccion_A, seccionFase_mm2: CONDUCTORES[CONDUCTORES.length - 1].seccion_mm2, material: e.material }), c = r.valor.calibre;
      return { resultado: r, principal: { etiqueta: `Para una protección de ${es(e.proteccion_A)} A`, valor: r.valor.seccion_mm2, unidad: e.material, ...(c ? { texto: rotulo(c) } : {}) }, datos: [] };
    }
  }),
  herramienta({
    nombre: 'caida_de_tension', titulo: 'Caída de tensión',
    descripcion: 'Caída de tensión de un tramo de cable en tubería, en voltios y en porcentaje, con el límite del RETIE.',
    entradas: {
      corriente_A: positivo('Corriente, A'), longitud_m: positivo('Longitud de ida, m'), calibre, tension_V: z.union(TENSIONES.map((v) => z.literal(v)) as [z.ZodLiteral<number>, z.ZodLiteral<number>]).describe('Tensión, V: a neutro o entre fases si es monofásico; entre fases si es trifásico'),
      fases: fases.default(1), material, tuberia, factor_potencia: factorPotencia, tramo
    },
    correr: (e) => {
      const r: ReturnType<typeof regulacionSuelta> = existe(e.fases, e.tension_V)
        ? regulacionSuelta({ material: e.material, tuberia: e.tuberia, factorPotencia: e.factor_potencia, tramos: [{ tipo: e.tramo, conexion: { fases: e.fases, tension_V: e.tension_V }, corriente_A: e.corriente_A, longitud_m: e.longitud_m, calibre: e.calibre }] })
        : { valor: null, pasos: [], advertencias: [`${e.tension_V} V no es una tensión ${e.fases === 3 ? 'trifásica' : 'monofásica'} de las redes de baja tensión en Colombia.`], referencias: [] };
      const v = r.valor;
      return { resultado: r, principal: { etiqueta: `${es(e.longitud_m)} m en ${rotulo(e.calibre)}`, valor: v?.total_pct ?? null, unidad: '%' }, ...(v ? { estado: v.estado } : {}), datos: v ? [{ etiqueta: 'En voltios', valor: `${es((v.total_pct * e.tension_V) / 100)} V` }] : [] };
    }
  }),
  herramienta({
    nombre: 'tuberia_minima', titulo: 'Tubería para unos conductores',
    descripcion: 'La tubería más pequeña donde caben unos conductores del mismo calibre, contando la tierra.',
    entradas: {
      calibre, cantidad: z.number().int().min(1).describe('Cuántos conductores van, con el neutro y la tierra'), tipo: z.enum(Object.keys(TUBOS) as [TipoTuberia, ...TipoTuberia[]]).default('pvc40').describe(Object.entries(TUBOS).map(([k, t]) => `${k} = ${t}`).join(', ')),
      aislamiento: z.enum(['THHN', 'THW', 'XHHW']).default('THHN').describe('Aislamiento del conductor')
    },
    correr: (e) => {
      const r = tuberiaMinima({ tipo: e.tipo, aislamiento: e.aislamiento, conductores: [{ calibre: e.calibre, cantidad: e.cantidad }] }), v = r.valor;
      return { resultado: r, principal: { etiqueta: `${TUBOS[e.tipo]}, ${e.cantidad} de ${rotulo(e.calibre)}`, valor: v?.tamano.designacion_mm ?? null, unidad: '', ...(v ? { texto: nombreTamano(v.tamano) } : {}) }, ...(v ? { estado: 'cumple' as const } : {}), datos: v ? [{ etiqueta: 'Llenado', valor: `${es(v.llenado_pct, 1)} % de ${es(v.limite_pct)} %` }] : [] };
    }
  }),
  herramienta({
    nombre: 'circuito_de_motor', titulo: 'Circuito de un motor',
    descripcion: 'Corriente, conductor, protección y relé térmico de un motor según su potencia en hp, su tensión y sus fases.',
    entradas: { potencia_hp: positivo('Potencia, hp'), tension_V: tension, fases: fases.default(3), material, dispositivo: z.enum(['interruptor', 'fusible-retardo', 'fusible-rapido']).default('interruptor').describe('Protección contra cortocircuito'), factor_servicio: z.boolean().default(true).describe('Factor de servicio de 1,15 o más en la placa') },
    correr: (e) => {
      const r = circuitoMotor({ fases: e.fases, tension_V: e.tension_V, potencia_hp: e.potencia_hp, dispositivo: e.dispositivo, material: e.material, factorServicio: e.factor_servicio }), v = r.valor;
      return { resultado: r, principal: { etiqueta: 'Protección', valor: v?.proteccion_A ?? null, unidad: 'A', decimales: 0 }, datos: v ? [{ etiqueta: 'Corriente', valor: `${es(v.corriente_A, 1)} A` }, { etiqueta: 'Conductor', valor: `${rotulo(v.calibre)} en ${e.material}` }, { etiqueta: 'Relé térmico', valor: `${es(v.rele_A, 1)} A` }] : [] };
    }
  }),
  herramienta({
    nombre: 'cortocircuito', titulo: 'Cortocircuito',
    descripcion: 'Corriente de cortocircuito en los bornes de baja tensión de un transformador, o al final de un cable que sale de él.',
    entradas: {
      transformador_kVA: positivo('Potencia del transformador, kVA'), impedancia_pct: positivo('Impedancia de la placa, %'), tension_V: z.union([z.literal(208), z.literal(220), z.literal(240), z.literal(480)]).describe('Tensión entre fases, V. 240 = monofásico de tres hilos, 120/240 V'),
      longitud_m: z.number().min(0).default(0).describe('Longitud del cable, m. 0 = en los bornes'), calibre: calibre.default('2'), material, tuberia
    },
    correr: (e) => {
      const r = cortoSuelto({ sistema: e.tension_V === 240 ? '1f3h' : '3f', tension_V: e.tension_V, potencia_kVA: e.transformador_kVA, impedancia_pct: e.impedancia_pct, calibre: e.calibre, material: e.material, tuberia: e.tuberia, longitud_m: e.longitud_m }), v = r.valor;
      return { resultado: r, principal: { etiqueta: 'La mayor falla', valor: v ? v.mayor_A / 1000 : null, unidad: 'kA' }, datos: v ? [{ etiqueta: e.tension_V === 240 ? 'Entre fases' : 'Trifásica', valor: `${es(v.entreFases_A / 1000)} kA` }, ...(v.faseNeutro_A === undefined ? [] : [{ etiqueta: 'De fase a neutro', valor: `${es(v.faseNeutro_A / 1000)} kA` }])] : [] };
    }
  }),
  herramienta({
    nombre: 'varillas_de_tierra', titulo: 'Puesta a tierra con varillas',
    descripcion: 'Resistencia de una o varias varillas de puesta a tierra según la resistividad del terreno, comparada con el valor de referencia del RETIE para una acometida de baja tensión.',
    entradas: { resistividad_ohm_m: positivo('Resistividad del terreno, Ω·m'), cantidad: z.number().int().min(1).max(30).default(1).describe('Cuántas varillas'), longitud_m: positivo('Longitud de cada varilla, m').default(TIERRA.longitud_m), separacion_m: positivo('Separación entre varillas, m').default(TIERRA.separacion_m) },
    correr: (e) => {
      const r = varillas({ resistividad_ohm_m: e.resistividad_ohm_m, cantidad: e.cantidad, longitud_m: e.longitud_m, diametro_m: TIERRA.diametro_mm / 1000, separacion_m: e.separacion_m, disposicion: 'linea', uso: 'bt' }), v = r.valor;
      return { resultado: r, principal: { etiqueta: `${e.cantidad} ${e.cantidad === 1 ? 'varilla' : 'varillas'} de ${es(e.longitud_m)} m`, valor: v?.resistencia_ohm ?? null, unidad: 'Ω' }, ...(v ? { estado: v.estado } : {}), datos: v ? [{ etiqueta: 'Valor de referencia', valor: `${es(v.maximo_ohm)} Ω` }] : [] };
    }
  }),
  herramienta({
    nombre: 'capacidad_de_transformador', titulo: 'Capacidad de un transformador',
    descripcion: 'El transformador de distribución que cubre una demanda, con el crecimiento que usa EPM.',
    entradas: { demanda_kVA: positivo('Demanda máxima de hoy, kVA'), fases: fases.default(3), crecimiento_pct: z.number().min(0).default(EPM.transformador.ejemplo.tasa_pct).describe('Crecimiento de cada año, %'), anios: z.number().int().min(0).default(5).describe('Años que debe alcanzar') },
    correr: (e) => {
      const r = capacidadTransformador({ demanda_kVA: e.demanda_kVA, fases: e.fases, primario_kV: primariosDe(EPM, e.fases)[0], futuro: { modo: 'crece', tasa_pct: e.crecimiento_pct, anios: e.anios } }, EPM), v = r.valor;
      return { resultado: r, principal: { etiqueta: 'Transformador', valor: v?.placa.potencia_kVA ?? null, unidad: 'kVA', decimales: 1 }, ...(v ? { estado: v.estado } : {}), datos: v ? [{ etiqueta: 'Demanda futura', valor: `${es(v.futura_kVA, 1)} kVA` }, { etiqueta: 'Carga de hoy', valor: `${es(v.carga_pct, 0)} %` }] : [] };
    }
  })
];

export const herramientaPorNombre = (nombre: string): Herramienta | undefined => HERRAMIENTAS.find((h) => h.nombre === nombre);
