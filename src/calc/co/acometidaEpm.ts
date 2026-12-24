import tabla from '../../norms/tables/epm-acometidas.json';
import type { Estado, Paso, Ref, Resultado } from '../resultado';
import { AISLAMIENTO_C, ampacidadTabla_A } from './ampacidad';
import { calibreCircuito, protegido } from './calibre';
import { conductor, CONDUCTORES, impedanciaConductor, type Material } from './conductores';
import { conductorElectrodo } from './puestaTierra';
import { caidaTramo, LIMITES_CAIDA } from './regulacion';
import { nombreTamano, TUBERIAS, tuberiaMinima, type TamanoTuberia } from './tuberia';

/** Acometidas de baja tensión de EPM: tipo de medida, medidor, transformadores de corriente, interruptor, calibre, caja o
 * tablero y canalización. Los valores están en src/norms/tables/epm-acometidas.json; aquí solo se aplican. */

const { acometidas: A, tableros: T, medida: M } = tabla;
const ra020 = (numeral: string): Ref => ({ norma: A.norma, numeral, edicion: A.edicion });
const ra012 = (numeral: string): Ref => ({ norma: T.norma, numeral, edicion: T.edicion });
const ra030 = (numeral: string): Ref => ({ norma: M.norma, numeral, edicion: M.edicion });
const retie26 = (literal: string): Ref => ({ norma: 'RETIE L3', numeral: `Título 26, ${literal}`, edicion: 'Resolución 40284 del 23 de junio de 2026' });

const positivo = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const es = (n: number, decimales = 1) => n.toLocaleString('es-CO', { maximumFractionDigits: decimales });

export type ServicioId = '1f2h' | '1f3h' | '2f3h' | '3f4h';
export interface Servicio {
  id: ServicioId;
  nombre: string;
  /** Conductores de fase, que son los polos del interruptor. */
  polos: 1 | 2 | 3;
  tension_V: number;
  /** kVA × 1000 / divisor = corriente de cada fase. */
  divisor_V: number;
  formula: string;
  medidor: string;
}
export const SERVICIOS: readonly Servicio[] = [
  { id: '1f2h', nombre: 'Monofásica de dos hilos, 120 V', polos: 1, tension_V: 120, divisor_V: 120, formula: 'S / 120', medidor: 'monofásico bifilar, 120 V' },
  { id: '1f3h', nombre: 'Monofásica trifilar, 120/240 V', polos: 2, tension_V: 240, divisor_V: 240, formula: 'S / 240', medidor: 'monofásico trifilar, 240 V' },
  { id: '2f3h', nombre: 'Dos fases y neutro, 120/208 V', polos: 2, tension_V: 120, divisor_V: 240, formula: 'S / (2 · 120)', medidor: 'bifásico trifilar, 2 × 120/208 V' },
  { id: '3f4h', nombre: 'Trifásica, 120/208 V', polos: 3, tension_V: 208, divisor_V: Math.sqrt(3) * 208, formula: 'S / (√3 · 208)', medidor: 'trifásico tetrafilar, 3 × 120/208 V' }
];
export const servicio = (id: string): Servicio => SERVICIOS.find((s) => s.id === id) ?? SERVICIOS[0];

// ---- La medida ----

export type TipoMedida = 'directa' | 'semidirecta' | 'indirecta';
export const NOMBRE_MEDIDA: Record<TipoMedida, string> = { directa: 'Directa', semidirecta: 'Semidirecta', indirecta: 'Indirecta' };

export interface PedidoMedida {
  servicio: ServicioId;
  /** Suma de las cargas de la cuenta, sin factor de demanda. */
  instalada_kVA: number;
  /** La que se espera a plena carga, con el factor de demanda. */
  plenaCarga_A: number;
  uso: 'residencial' | 'comercial';
  /** Capacidad del transformador si alimenta solo a esta cuenta. */
  transformadorPropio_kVA?: number;
}
export interface Medida {
  tipo: TipoMedida;
  instalada_A: number;
  /** De 1, el más exigente, a 5 (CREG 038 de 2014). */
  punto: number;
  medidor: string;
  claseActiva: string;
  /** null: no hace falta medir la energía reactiva. */
  claseReactiva: string | null;
  transformadores?: TransformadorCorriente;
}
export interface TransformadorCorriente {
  /** Corrientes primarias que sirven para esa carga. */
  opciones_A: number[];
  primaria_A: number;
  clase: string;
  /** Uno por fase. */
  cantidad: number;
}

/** Corrientes primarias que dejan la carga entre el 80 % y el 120 % de la nominal (RA8-030, 5.1.3 b). */
export const primariasPara = (plenaCarga_A: number): number[] => {
  const t = M.transformadores;
  return t.primarias_A.filter((n) => plenaCarga_A >= t.minimo * n - 1e-9 && plenaCarga_A <= t.cargabilidad * n + 1e-9);
};

export function sistemaMedida(p: PedidoMedida): Resultado<Medida | null> {
  const s = servicio(p.servicio), referencias = [ra030('9 d y Tabla 5'), ra030('Tablas 1, 2 y 6')];
  if (!positivo(p.instalada_kVA) || !positivo(p.plenaCarga_A)) return { valor: null, pasos: [], advertencias: ['Escribe la carga instalada y la demanda, mayores que cero.'], referencias };
  const instalada_A = (p.instalada_kVA * 1000) / s.divisor_V, propio = (p.transformadorPropio_kVA ?? 0) > M.transformadorPropio_kVA.valor;
  const grande = p.instalada_kVA >= M.semidirectaHasta_kVA.valor, exclusivo = positivo(p.transformadorPropio_kVA);
  const tipo: TipoMedida = propio || (grande && exclusivo) ? 'indirecta' : instalada_A < M.directaHasta_A.valor ? 'directa' : 'semidirecta';
  const punto = M.puntos.filas.find((f) => p.instalada_kVA / 1000 >= f.desde_MVA)!.tipo, clases = M.exactitud.filas.find((f) => f.tipo === punto)!;
  const reactiva = tipo !== 'directa' || p.instalada_kVA > M.reactivaDesde_kVA.valor || (p.uso === 'comercial' && (s.id === '2f3h' || s.id === '3f4h'));
  const pasos: Paso[] = [{ nombre: 'Corriente de la carga instalada', formula: s.formula, sustitucion: `${es(p.instalada_kVA * 1000)} / ${es(s.divisor_V)}`, valor: instalada_A, unidad: 'A' }];
  const advertencias: string[] = [];
  if (tipo === 'indirecta') {
    referencias.push(ra030('Tabla 5, nota 7'));
    advertencias.push(propio
      ? `Un transformador de ${es(p.transformadorPropio_kVA!)} kVA para una sola cuenta lleva medida indirecta, en media tensión. Desde aquí solo se calcula lo de baja tensión.`
      : 'Desde 100 kVA con transformador propio la medida es indirecta, en media tensión. Desde aquí solo se calcula lo de baja tensión.');
  }
  const maxima_A = M.maximasDirecta_A.find((x) => p.plenaCarga_A < x) ?? M.maximasDirecta_A[M.maximasDirecta_A.length - 1];
  const base = { tipo, instalada_A, punto, claseActiva: clases.activa, claseReactiva: reactiva ? clases.reactiva : null };
  if (tipo === 'directa') return { valor: { ...base, medidor: `Electrónico ${s.medidor}, 10(${maxima_A}) A` }, pasos, advertencias, referencias };
  if (s.id === '1f2h' || s.id === '2f3h') advertencias.push('EPM no trae medida con transformadores de corriente para este servicio. Pide uno trifásico o monofásico trifilar.');

  const t = M.transformadores, opciones_A = primariasPara(p.plenaCarga_A), primaria_A = opciones_A.find((x) => x >= p.plenaCarga_A) ?? opciones_A[opciones_A.length - 1];
  if (tipo === 'semidirecta') {
    referencias.push(ra030('5.1.3 b y Tabla 9'));
    if (!primaria_A) advertencias.push(`Ningún transformador de corriente de la tabla queda entre el 80 % y el 120 % con ${es(p.plenaCarga_A)} A. EPM pide acordarlo antes con ellos.`);
    else pasos.push({ nombre: 'Carga del transformador de corriente', formula: `100 · I / ${primaria_A}, entre 80 % y 120 %`, sustitucion: `100 · ${es(p.plenaCarga_A)} / ${primaria_A}`, valor: (100 * p.plenaCarga_A) / primaria_A, unidad: '%' });
  }
  return {
    valor: {
      ...base, medidor: `Electrónico ${s.medidor}, ${t.secundaria_A}(6) A`,
      ...(tipo === 'semidirecta' && primaria_A && clases.corriente ? { transformadores: { opciones_A, primaria_A, clase: clases.corriente, cantidad: s.polos } } : {})
    }, pasos, advertencias, referencias
  };
}

// ---- El cable y el interruptor ----

export interface PedidoCable {
  servicio: ServicioId;
  demanda_A: number;
  /** Lo que vuelve por el neutro en 120/240 V con las fases desparejas. */
  neutro_A?: number;
  factorPotencia: number;
  material: Material;
  longitud_m: number;
  ambiente_C?: number;
  /** Temperatura certificada de los bornes. A 75 °C la norma deja 50 A con 8 AWG de cobre y 80 A con 4 AWG. */
  terminales_C: 60 | 75;
  /** Un solo cable para el tablero de varias cuentas. */
  general: boolean;
}
export interface CableAcometida {
  calibre: string;
  seccion_mm2: number;
  ampacidad_A: number;
  proteccion_A: number;
  manda: 'corriente' | 'minimo' | 'caida';
  caida_pct: number;
  limite_pct: number;
  /** Cable con neutro concéntrico; los calibres mayores van en cable de varios conductores. */
  concentrico: boolean;
}

/** Calibre mínimo de EPM: 8 AWG en cobre y 6 en aluminio. El cable del tablero de varias cuentas va desde 4 AWG en cobre, y en
 * aluminio dos calibres por encima del que se necesitaría en cobre (RA8-020, 6.1 a). */
export function calibreMinimoEpm(material: Material, general: boolean, enCobre?: string): string {
  if (!general) return A.calibreMinimo[material];
  const puesto = (calibre: string) => CONDUCTORES.findIndex((c) => c.calibre === calibre), i = puesto(A.multiple.calibreCobre);
  return material === 'cobre' ? A.multiple.calibreCobre : CONDUCTORES[Math.min(Math.max(i, puesto(enCobre ?? '')) + A.multiple.calibresMasAluminio, CONDUCTORES.length - 1)].calibre;
}

/** Caída entre una fase y el neutro cuando solo llegan dos fases de una red trifásica: por el neutro vuelve la misma corriente
 * de cada fase, desfasada 60°. Se toma la fase que más cae. */
export function caidaDosFases_V(corriente_A: number, longitud_m: number, resistencia_ohm_km: number, reactancia_ohm_km: number, factorPotencia: number): number {
  const seno = Math.sqrt(1 - factorPotencia ** 2), enFase = resistencia_ohm_km * factorPotencia + reactancia_ohm_km * seno, enCuadratura = reactancia_ohm_km * factorPotencia - resistencia_ohm_km * seno;
  return (corriente_A * longitud_m * (1.5 * enFase + (Math.sqrt(3) / 2) * Math.abs(enCuadratura))) / 1000;
}

const LIMITE = LIMITES_CAIDA.find((l) => l.id === 'acometida')!;

function caida_pct(p: PedidoCable, calibre: string): { pct: number; pasos: Paso[] } | undefined {
  const z = impedanciaConductor({ calibre, material: p.material, tuberia: 'pvc', temperatura_C: AISLAMIENTO_C }).valor, s = servicio(p.servicio);
  if (z.resistencia_ohm_km === null || z.reactancia_ohm_km === null) return undefined;
  if (s.id === '2f3h') {
    const caida_V = caidaDosFases_V(p.demanda_A, p.longitud_m, z.resistencia_ohm_km, z.reactancia_ohm_km, p.factorPotencia), pct = (100 * caida_V) / s.tension_V;
    return { pct, pasos: [{ nombre: 'Caída con dos fases y neutro', formula: 'ΔV = I · L · [1,5 · (R cos φ + X sen φ) + 0,87 · |X cos φ − R sen φ|]', valor: caida_V, unidad: 'V' }, { nombre: 'Caída porcentual', formula: '100 · ΔV / 120', valor: pct, unidad: '%' }] };
  }
  if (s.id === '1f3h' && p.neutro_A) {
    // Se mide entre la fase cargada y el neutro: por la fase va su corriente y por el neutro, la diferencia entre las dos.
    const zeta = z.resistencia_ohm_km * p.factorPotencia + z.reactancia_ohm_km * Math.sqrt(1 - p.factorPotencia ** 2), caida_V = (zeta * (p.demanda_A + p.neutro_A) * p.longitud_m) / 1000, pct = (100 * caida_V) / 120;
    return { pct, pasos: [
      { nombre: 'Corriente del neutro', formula: '2 · (fase más cargada − fases parejas)', valor: p.neutro_A, unidad: 'A' }, { nombre: 'Impedancia eficaz', formula: 'Z = R · cos φ + X · sen φ', valor: zeta, unidad: 'Ω/km' },
      { nombre: 'Caída de fase a neutro', formula: 'ΔV = Z · L · (I fase + I neutro) / 1000', sustitucion: `${es(zeta, 4)} · ${es(p.longitud_m)} · (${es(p.demanda_A)} + ${es(p.neutro_A)}) / 1000`, valor: caida_V, unidad: 'V' }, { nombre: 'Caída porcentual', formula: '100 · ΔV / 120', valor: pct, unidad: '%' }
    ] };
  }
  const r = caidaTramo({ fases: s.id === '3f4h' ? 3 : 1, tension_V: s.tension_V, corriente_A: p.demanda_A, factorPotencia: p.factorPotencia, longitud_m: p.longitud_m, resistencia_ohm_km: z.resistencia_ohm_km, reactancia_ohm_km: z.reactancia_ohm_km });
  return r.valor ? { pct: r.valor.caida_pct, pasos: r.pasos.slice(0, 3) } : undefined;
}

export function cableAcometida(p: PedidoCable): Resultado<CableAcometida | null> {
  const s = servicio(p.servicio), referencias = [ra020(p.general ? '6.1 y 5.1.4' : '5.1.2 y 5.1.4'), retie26('d y f')];
  const sin = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias });
  if (![p.demanda_A, p.longitud_m, p.factorPotencia].every(positivo) || p.factorPotencia > 1) return sin('Escribe la demanda, la longitud y un factor de potencia entre 0 y 1.');
  const conMaterial = (material: Material) => calibreCircuito({ continua_A: p.demanda_A, noContinua_A: 0, material, aislamiento_C: 90, terminales_C: p.terminales_C === 75 ? 75 : undefined, ambiente_C: p.ambiente_C ?? 30, portadores: s.polos === 1 ? 2 : 3 });
  const base = conMaterial(p.material);
  if (!base.valor) return { ...sin(base.advertencias[0]), referencias: [...referencias, ...base.referencias] };
  const proteccion_A = Math.max(base.valor.proteccion_A, A.proteccion.minima_A), minimo = conductor(calibreMinimoEpm(p.material, p.general, p.general ? conMaterial('cobre').valor?.calibre : undefined))!;
  const columna = (seccion_mm2: number) => (p.terminales_C === 75 || seccion_mm2 > conductor('1')!.seccion_mm2 ? 75 : 60);
  const sirve = CONDUCTORES.filter((c) => c.seccion_mm2 >= Math.max(base.valor!.seccion_mm2, minimo.seccion_mm2) - 1e-9 && protegido(proteccion_A, ampacidadTabla_A(c.calibre, p.material, columna(c.seccion_mm2)) ?? 0));
  const caidas = sirve.map((c) => ({ c, d: caida_pct(p, c.calibre) })).filter((x) => x.d), elegido = caidas.find((x) => x.d!.pct <= LIMITE.limite_pct) ?? caidas[caidas.length - 1];
  if (!elegido) return sin('La norma no trae la impedancia de un calibre que alcance para esa corriente.');
  const { c, d } = elegido, ampacidad_A = ampacidadTabla_A(c.calibre, p.material, columna(c.seccion_mm2))!, advertencias: string[] = [];
  if (d!.pct > LIMITE.limite_pct) advertencias.push(`Ni con ${c.calibre} ${c.unidad} la caída baja del ${LIMITE.limite_pct} %. Acerca el medidor a la red o divide la carga.`);
  return {
    valor: {
      calibre: c.calibre, seccion_mm2: c.seccion_mm2, ampacidad_A, proteccion_A, caida_pct: d!.pct, limite_pct: LIMITE.limite_pct,
      manda: c !== sirve[0] ? 'caida' : c.seccion_mm2 > base.valor.seccion_mm2 + 1e-9 ? 'minimo' : 'corriente',
      concentrico: !p.general && c.seccion_mm2 <= conductor(A.concentricoHasta.calibre)!.seccion_mm2 + 1e-9
    },
    pasos: [
      { nombre: 'Corriente de diseño', formula: '1,25 × demanda', sustitucion: `1,25 × ${es(p.demanda_A)}`, valor: A.proteccion.factor * p.demanda_A, unidad: 'A' },
      { nombre: 'Interruptor', formula: `valor normalizado, mínimo ${A.proteccion.minima_A} A`, valor: proteccion_A, unidad: 'A' },
      { nombre: `Ampacidad de ${c.calibre} ${c.unidad} a ${columna(c.seccion_mm2)} °C`, formula: 'Tabla 310.15(B)(16)', valor: ampacidad_A, unidad: 'A' },
      ...d!.pasos
    ],
    advertencias, referencias: [...referencias, { norma: 'NTC 2050', numeral: '110.14(C)(1) y Tabla 310.15(B)(16)', edicion: 'Segunda actualización, 2020' }]
  };
}

// ---- Dónde va el medidor ----

/** Dónde se alojan los medidores según cuántos son (RA8-012, Tabla 6). */
export const lugarTablero = (medidores: number): string => T.ubicacion.filas.find((f) => f.hasta === null || medidores <= f.hasta)!.lugar;

export function alojamiento(p: { medidores: number; medida: TipoMedida; servicio: ServicioId; seccion_mm2: number }): { forma: string; lugar: string; ref: Ref; totalizador: boolean } {
  const s = servicio(p.servicio), grande = p.seccion_mm2 > conductor(A.concentricoHasta.calibre)!.seccion_mm2 + 1e-9, muy = p.seccion_mm2 >= conductor(A.caja.trifasicaHasta)!.seccion_mm2 - 1e-9;
  if (p.medida !== 'directa') return { forma: 'Tablero con compartimento aparte para los transformadores de corriente', lugar: 'Al exterior si es una bodega o un local independiente', ref: ra012('4.5 y 5.1'), totalizador: true };
  if (p.medidores > 1) return { forma: `Tablero para ${p.medidores} medidores`, lugar: lugarTablero(p.medidores), ref: ra012('4.1 a 4.4, Tabla 6'), totalizador: p.medidores >= T.totalizador.desde };
  const forma = muy ? 'Tablero para el medidor' : grande || s.id === '2f3h' || s.id === '3f4h' ? 'Caja para medidor trifásico, o un tablero' : 'Caja hermética para medidor monofásico';
  return { forma, lugar: 'En la fachada', ref: ra020('5.1.5'), totalizador: true };
}

// ---- Todo junto ----

export interface PedidoAcometida extends Omit<PedidoMedida, 'plenaCarga_A'>, Omit<PedidoCable, 'demanda_A' | 'general'> {
  /** De toda la acometida. */
  demanda_kVA: number;
  /** Corriente de la fase más cargada, si se conoce. Con las fases desparejas es mayor que la que sale de la demanda, y manda ella. */
  faseMayor_A?: number;
  tendido: 'aerea' | 'subterranea';
  medidores: number;
  zona: 'urbana' | 'rural';
  /** Altura del cable donde cruza una vía de carros. Sin ella, no cruza. */
  alturaVia_m?: number;
  /** Cortocircuito en el tablero de entrada. */
  corto_kA?: number;
}
export interface Requisito { texto: string; ref: Ref; estado?: Estado }
export interface Acometida {
  demanda_A: number;
  medida: Medida;
  cable: CableAcometida;
  polos: number;
  ruptura_kA: number;
  alojamiento: ReturnType<typeof alojamiento>;
  /** Calibre en cobre hasta la varilla. */
  tierra: string;
  tuberia?: TamanoTuberia;
  requisitos: Requisito[];
  estado: Estado;
}

const PVC40 = TUBERIAS.find((t) => t.id === 'pvc40')!;
const pulgadas = (x: string): TamanoTuberia => PVC40.tamanos.find((t) => t.pulgadas.replace('-', ' ').trim() === x)!;
const mayor = (a: TamanoTuberia, b: TamanoTuberia): TamanoTuberia => (b.diametro_mm > a.diametro_mm ? b : a);

export function acometidaEpm(p: PedidoAcometida): Resultado<Acometida | null> {
  const s = servicio(p.servicio), n = Math.max(1, Math.round(p.medidores)), pareja_A = (p.demanda_kVA * 1000) / s.divisor_V, demanda_A = Math.max(pareja_A, p.faseMayor_A ?? 0);
  const cable = cableAcometida({ ...p, demanda_A, neutro_A: 2 * (demanda_A - pareja_A), general: n > 1 });
  // Con varias cuentas la demanda es de todas: la de cada una no pasa de su carga instalada.
  const plenaCarga_A = n > 1 ? Math.min((p.instalada_kVA * 1000) / s.divisor_V, demanda_A) : demanda_A, medida = sistemaMedida({ ...p, plenaCarga_A });
  const referencias = [...medida.referencias, ...cable.referencias];
  if (!medida.valor || !cable.valor) return { valor: null, pasos: [], advertencias: [(medida.valor ? cable : medida).advertencias[0]], referencias };
  const m = medida.valor, c = cable.valor, caja = alojamiento({ medidores: n, medida: m.tipo, servicio: p.servicio, seccion_mm2: c.seccion_mm2 });
  const electrodo = conductorElectrodo({ calibreFase: c.calibre, material: p.material, soloVarillas: true }).valor?.calibre ?? A.puestaTierra.calibreMinimo;
  const tierra = conductor(electrodo)!.seccion_mm2 < conductor(A.puestaTierra.calibreMinimo)!.seccion_mm2 ? A.puestaTierra.calibreMinimo : electrodo;
  const enTablero = n > 1 || m.tipo !== 'directa', minima_kA = enTablero && p.uso === 'residencial' ? T.ruptura.residencial_kA : A.proteccion.ruptura_kA, ruptura_kA = Math.max(minima_kA, p.corto_kA ?? 0);
  const advertencias = [...medida.advertencias, ...cable.advertencias], requisitos: Requisito[] = [];
  const pide = (ref: Ref, texto: string, estado?: Estado) => requisitos.push({ texto, ref, ...(estado ? { estado } : {}) });

  if (p.demanda_kVA > p.instalada_kVA * n * 1.001) advertencias.push('La demanda es mayor que la carga instalada. Revisa los dos datos.');
  pide(caja.ref, `${caja.forma}. ${caja.lugar}.`);
  if (n === 1 && m.tipo === 'directa') pide(ra020('5.1.5 d'), `El visor de la caja queda a ${A.caja.altura_mm / 1000} m del piso.`.replace('.', ','));
  if (n > 1) pide(ra012(n >= T.totalizador.desde ? '4.3' : '4.2 b'), caja.totalizador ? `Lleva interruptor general: es obligatorio desde ${T.totalizador.desde} medidores.` : `No necesita interruptor general: es obligatorio desde ${T.totalizador.desde} medidores.`);
  pide(ra020('5.1.4 c y d'), `Interruptor de ${s.polos === 1 ? 'un polo' : `${s.polos} polos en una sola pieza, no ${s.polos} sencillos juntos`}, de ${es(ruptura_kA)} kA o más.`);
  if (m.tipo === 'semidirecta') {
    const [alto, ancho, fondo] = T.semidirecta.compartimento_mm;
    pide(ra012('5.1 h'), `Compartimento de los transformadores de ${alto} × ${ancho} × ${fondo} mm como mínimo.`);
    pide(ra012('5.2'), `Cables del medidor: ${T.semidirecta.cableCorriente} AWG para la corriente y ${T.semidirecta.cableTension} AWG para la tensión, a la vista y con bloque de pruebas.`);
    if ((p.corto_kA ?? 0) > M.corto_kA.valor) pide(ra030(M.corto_kA.numeral), `El cortocircuito pasa de ${M.corto_kA.valor} kA: marca el compartimento del medidor con el aviso de nivel elevado.`, 'revisar');
  }
  pide(ra020('5.1.6'), `Cada instalación con su varilla, con la punta de arriba a ${A.puestaTierra.profundidad_mm / 10} cm bajo el suelo o más, y bajante de ${tierra} AWG en cobre dentro de tubería.`);

  let tuberia: TamanoTuberia | undefined;
  if (p.tendido === 'aerea') {
    if (p.alturaVia_m !== undefined) pide(retie26('a'), `Sobre la vía el cable va a ${es(A.aerea.alturaVia_m)} m o más. Pusiste ${es(p.alturaVia_m)} m.`, p.alturaVia_m >= A.aerea.alturaVia_m ? 'cumple' : 'no-cumple');
    pide(ra020('5.1.7'), c.concentrico ? `Cable concéntrico a la vista, con grapas cada ${A.aerea.grapas_mm / 10} cm o menos y entrada por el lado de la caja, nunca por arriba.` : 'En la fachada va en tubería empotrada, o metálica intermedia si queda a la vista.');
    pide(ra020(n > 1 ? '5.1.7 f' : '5.1.1 c'), n > 1 ? 'El cable va entero, sin empalmes.' : `La conexión a la red queda a ${A.aerea.distanciaPoste_m} m del poste, y el cable va entero, sin empalmes.`);
  } else {
    const minima = pulgadas(n > 1 ? A.multiple.tuberiaMinima : A.subterranea.tuberiaIndividual);
    const calculada = c.concentrico ? undefined : tuberiaMinima({ tipo: 'pvc40', aislamiento: 'XHHW', conductores: [{ calibre: c.calibre, cantidad: s.polos + 1 }] }).valor?.tamano;
    tuberia = calculada ? mayor(minima, calculada) : minima;
    pide(ra020(n > 1 ? '6.1 e' : '5.3 g'), `Tubería de PVC tipo 40 de ${nombreTamano(tuberia)} hasta el medidor. Si cruza la calzada, PVC-DB de ${A.subterranea.cruceCalzada}" o PVC tipo 80.`);
    pide(ra020('5.3 a y b'), n > 1 ? `Bajante metálico en el poste de ${A.multiple.tuberiaMinima.replace(' 1/2', '½')}" y ${A.multiple.bajante_m} m o más, con capacete.` : `Bajante metálico en el poste: ${A.subterranea.bajante_m[0].bajante_m} m en postes de ${A.subterranea.bajante_m[0].poste_m} m y ${A.subterranea.bajante_m[1].bajante_m} m desde ${A.subterranea.bajante_m[1].poste_m} m.`);
    if (n === 1) pide(ra020('5.3 h'), `De una misma caja de distribución salen ${A.subterranea.maximoPorCaja} acometidas como máximo.`);
    if (n > 1) pide(ra020('6.1 f'), p.longitud_m < A.multiple.sinCaja_m ? `Con menos de ${A.multiple.sinCaja_m} m y hasta ${A.multiple.sinCajaCurvas} curvas no necesita caja de inspección.` : `Con ${A.multiple.sinCaja_m} m o más necesita caja de inspección.`);
    if (p.material === 'aluminio') pide(ra020('5.3 d'), 'El aluminio es de la serie AA-8000, con bloqueo contra el agua.');
  }
  if (p.zona === 'rural') pide(ra020('6.2'), `Si el medidor queda en el poste, van ${A.rural.cajasPorPoste} cajas como máximo por poste, y a más de ${A.rural.posteDesde_m} m de la casa se pone otro poste de ${A.rural.poste_m} m. El cable concéntrico aguanta vanos de ${A.rural.vanoConcentrico_m} m.`);
  const cumple = c.caida_pct <= c.limite_pct + 1e-9 && requisitos.every((r) => r.estado !== 'no-cumple');
  return {
    valor: { demanda_A, medida: m, cable: c, polos: s.polos, ruptura_kA, alojamiento: caja, tierra, ...(tuberia ? { tuberia } : {}), requisitos, estado: !cumple ? 'no-cumple' : advertencias.length || m.tipo === 'indirecta' ? 'revisar' : 'cumple' },
    pasos: [
      { nombre: s.polos > 1 ? 'Corriente de la demanda, con las fases parejas' : 'Corriente de la demanda', formula: s.formula, sustitucion: `${es(p.demanda_kVA * 1000)} / ${es(s.divisor_V)}`, valor: pareja_A, unidad: 'A' },
      ...(demanda_A > pareja_A ? [{ nombre: 'Corriente de la fase más cargada', formula: 'la mayor de las fases del cuadro de cargas', valor: demanda_A, unidad: 'A' }] : []), ...medida.pasos, ...cable.pasos
    ],
    advertencias, referencias: [...referencias, ra020('5.1 a 6.3'), ra012('3.5 y 4')]
  };
}
