import P from '../../data/precios-co.json';
import { fmtDate } from '../../util/format';
import { numeroEs } from '../numeroEs';
import type { Paso, Ref, Resultado } from '../resultado';
import { CONDUCTORES } from './conductores';

/** Precios de referencia para una primera cuenta en Colombia. Los datos, con su tienda, su fecha y su IVA, están en
 * src/data/precios-co.json. El suministro sale de una tienda ("publicado") o se deduce de una ("estimado", con el cómo).
 * La instalación siempre es estimada: horas por el valor de la hora. Lo que no tiene de dónde sacarse queda sin precio. */

export interface Fuente { nombre: string; fecha: string; iva: 'incluido' | 'excluido'; ivaPorLey?: boolean; url: string }
export interface PrecioUnitario {
  valor: number;
  origen: 'publicado' | 'estimado';
  /** Qué se tomó y cómo se llegó al valor. */
  detalle: string;
  /** De qué tiendas o listas sale. */
  fuentes: Fuente[];
  iva: 'incluido' | 'excluido' | 'descontado' | 'no aplica';
}
export interface PrecioReferencia { suministro?: PrecioUnitario; instalacion?: PrecioUnitario }
/** Lo que el precio necesita y la clave del ítem no dice. */
export interface DatosPrecio { polos?: number; trifilar?: boolean; corriente_A?: number }
export interface ItemConPrecio { key: string; description: string; datosPrecio?: DatosPrecio }

type Tabla = keyof typeof P.tablas;
type IdFuente = keyof typeof P.fuentes;
interface Fila { nombre: string; x: number; precio: number; fuente: IdFuente }
/** Un precio de suministro. `como` está solo si se dedujo: es lo que lo vuelve estimado. */
interface Hallazgo { precio: number; texto: string; fuentes: IdFuente[]; como?: string }

const horas3 = (n: number) => numeroEs(n, 3);
const pesos = (n: number) => `$ ${numeroEs(Math.round(n), 0)}`, dec = (n: number) => numeroEs(n, 2);
const unir = (...x: (string | undefined)[]) => x.filter(Boolean).join('; ') || undefined;
const seccion = (calibre: string) => CONDUCTORES.find((c) => c.calibre === calibre);
const nombreCalibre = (calibre: string) => `${calibre} ${seccion(calibre)?.unidad ?? ''}`.trim();

function filasDe(t: Tabla): Fila[] {
  const { filas, fuente, medida } = P.tablas[t];
  return (filas as unknown as [number | string, number, IdFuente?][]).map(([m, precio, f]) => ({
    nombre: medida === 'calibre' ? nombreCalibre(String(m)) : typeof m === 'number' ? `${dec(m)} ${m === 1 && medida === 'polos' ? 'polo' : medida}` : m,
    x: medida === 'calibre' ? seccion(String(m))?.seccion_mm2 ?? NaN : Number(m), precio, fuente: f ?? (fuente as IdFuente)
  }));
}
const hallazgo = (t: Tabla, f: Fila): Hallazgo => ({ precio: f.precio, texto: `${P.tablas[t].que}, ${f.nombre}`, fuentes: [f.fuente] });
const pieza = (t: Tabla, nombre: string): Hallazgo => { const f = filasDe(t).find((x) => x.nombre === nombre)!; return { precio: f.precio, texto: nombre, fuentes: [f.fuente] }; };
const estimar = (h: Hallazgo | undefined, como: string, factor = 1): Hallazgo | undefined => h && { ...h, precio: h.precio * factor, como: unir(h.como, como) };
const suma = (...hs: (Hallazgo | undefined)[]): Hallazgo | undefined => hs.every((h): h is Hallazgo => !!h)
  ? { precio: hs.reduce((s, h) => s + h.precio, 0), texto: hs.map((h) => h.texto).join(' + '), fuentes: [...new Set(hs.flatMap((h) => h.fuentes))], como: unir(...hs.map((h) => h.como)) } : undefined;

/** El de esa medida o, si no hay, el de la siguiente. */
function siguiente(t: Tabla, x: number): Hallazgo | undefined {
  const f = filasDe(t).filter((y) => y.x >= x - 1e-9).sort((a, b) => a.x - b.x)[0];
  return f && (Math.abs(f.x - x) < 1e-6 ? hallazgo(t, f) : estimar(hallazgo(t, f), `no hay precio de ${dec(x)}, es el de la medida siguiente`));
}

/** El de esa medida; si no hay, entre las dos vecinas. Por encima de la última crece con un exponente: 1 si el costo va con el
 * material, 0,6 en equipos (la regla de los seis décimos de la ingeniería de costos), y hasta cuatro veces esa medida. */
function curva(t: Tabla, x: number, exponente = 0.6): Hallazgo | undefined {
  const filas = filasDe(t).sort((a, b) => a.x - b.x), primera = filas[0], ultima = filas[filas.length - 1];
  if (!(x > 0)) return undefined;
  const igual = filas.find((f) => Math.abs(f.x - x) < 1e-6);
  if (igual) return hallazgo(t, igual);
  const { medida } = P.tablas[t], enMedida = (n: number) => `${dec(n)} ${medida === 'calibre' ? 'mm²' : medida}`;
  const desde = x < primera.x ? primera : x > ultima.x ? ultima : undefined;
  if (desde) {
    if (x > 4 * ultima.x) return undefined;
    if (x < primera.x && exponente < 1) return estimar(hallazgo(t, primera), 'es el más pequeño con precio');
    return estimar(hallazgo(t, desde), exponente === 1 ? `llevado a ${enMedida(x)} en proporción` : `llevado a ${enMedida(x)} con la regla de los seis décimos: ${pesos(desde.precio)} · (${dec(x)} / ${dec(desde.x)})^0,6`, (x / desde.x) ** exponente);
  }
  const i = filas.findIndex((f) => f.x > x), a = filas[i - 1], b = filas[i], precio = a.precio + ((b.precio - a.precio) * (x - a.x)) / (b.x - a.x);
  return { precio, texto: P.tablas[t].que, fuentes: [...new Set([a.fuente, b.fuente])], como: `entre el de ${a.nombre} (${pesos(a.precio)}) y el de ${b.nombre} (${pesos(b.precio)})` };
}

const conductor = (t: 'thhw' | 'desnudo', seccion_mm2: number) => curva(t, seccion_mm2, 1);
const porMetro = (h: Hallazgo | undefined, largo_m = 3): Hallazgo | undefined => h && { ...h, precio: h.precio / largo_m, texto: `${h.texto} a ${pesos(h.precio)}` };

/** Lo que vale de más el cédula 40 que el DB en 53 mm, el mayor que tiene precio en los dos. */
const cedula40SobreDb = () => filasDe('pvc40').find((f) => f.x === 53)!.precio / filasDe('pvcDb').find((f) => f.x === 53)!.precio;
function tubo(tipo: string, mm: number): Hallazgo | undefined {
  if (tipo === 'pvc40') { const k = cedula40SobreDb(); return porMetro(mm <= 53 ? curva('pvc40', mm) : estimar(curva('pvcDb', mm, 1), `por ${dec(k)}, lo que vale de más el cédula 40 en 53 mm`, k)); }
  if (tipo === 'pvc80') return estimar(tubo('pvc40', mm), 'cédula 40 más 35 %, que es el plástico de más en la pared', 1.35);
  if (tipo === 'pvcA') return porMetro(mm <= 53 ? curva('pvcA', mm) : estimar(curva('pvcDb', mm, 1), 'es el del tubo DB'));
  if (tipo === 'emt' || tipo === 'imc') return porMetro(curva(tipo, mm, 1));
  return tipo === 'rmc' ? estimar(tubo('imc', mm), 'IMC más 30 %, que es el acero de más en la pared', 1.3) : undefined;
}

function moldeada(corriente_A: number, polos: number, corte_kA?: number): Hallazgo | undefined {
  if (polos < 3) return estimar(siguiente('moldeada2P', corriente_A) ?? moldeada(corriente_A, 3), 'la tienda no dice la capacidad de corte');
  const h = siguiente('moldeada3P', corriente_A), f = filasDe('moldeada3P').find((x) => x.x >= corriente_A);
  const tiene_kA = f && (P.tablas.moldeada3P.corte_kA as Record<string, number>)[String(f.x)];
  if (!corte_kA) return h;
  if (corte_kA > 65) return undefined;
  if (!tiene_kA) return estimar(h, 'la tienda no dice la capacidad de corte');
  return corte_kA <= tiene_kA ? h : estimar(h, `el publicado es de ${tiene_kA} kA; más 7 %, lo que sube el de 250 A de 25 a 50 kA`, 1.07);
}
function enchufable(corriente_A: number, polos: number, corte_kA = 10): Hallazgo | undefined {
  const t = ({ 1: 'enchufable1P', 2: 'enchufable2P', 3: 'enchufable3P' } as Record<number, Tabla>)[polos];
  if (corte_kA > 10) return estimar(moldeada(corriente_A, polos, corte_kA), 'con esa capacidad de corte va en caja moldeada');
  return (t && siguiente(t, corriente_A)) ?? (polos > 1 ? estimar(moldeada(corriente_A, polos), 'no hay enchufable de esa corriente: es en caja moldeada') : undefined);
}
const polosDe = (s = '') => ({ SP: 1, 'SP+N': 2, TP: 3, 'TP+N': 4 } as Record<string, number>)[s] ?? parseInt(s, 10);
function diferencial(sensibilidad_mA: number, polos: number, corriente_A: number): Hallazgo | undefined {
  const t: Tabla = polos <= 2 ? 'diferencial2P' : 'diferencial4P', h = siguiente(t, corriente_A) ?? curva(t, corriente_A);
  return sensibilidad_mA === 30 ? h : estimar(h, 'es el de 30 mA');
}
/** El tablero más pequeño donde caben los polos. Se compra así: el que sobra no vuelve estimado el precio. */
function conPolos(t: Tabla, polos: number): Hallazgo | undefined {
  const f = filasDe(t).filter((x) => x.x >= polos).sort((a, b) => a.x - b.x)[0];
  return f && hallazgo(t, f);
}
function tablero(d: DatosPrecio = {}): Hallazgo | undefined {
  const { polos = 0, trifilar, corriente_A = 0 } = d;
  if (!polos || corriente_A > 225) return undefined; // los armados se cotizan a la medida
  if (trifilar && polos <= 12) return conPolos('tableroBif', polos);
  const h = corriente_A <= 125 && polos <= 24 ? conPolos('tableroTrif', polos) : conPolos('tableroTotalizador', polos);
  return trifilar ? estimar(h, 'no hay bifásico de esos polos con precio: es el trifásico') : h;
}
function electrodo(calibre: string): Hallazgo | undefined {
  const c = seccion(calibre) ?? seccion('8')!;
  return estimar(suma(estimar(conductor('thhw', c.seccion_mm2), 'se suponen 6 m', 6), estimar(tubo('pvc40', 16), 'y 6 m de tubo', 6)), 'mídelos en la obra');
}
function varilla(largo_m: number, diametro_mm: number): Hallazgo | undefined {
  const cobre = pieza('tierra', 'varilla de 2,4 m por 15,9 mm'), igual = Math.abs(largo_m - 2.4) < 0.05 && Math.abs(diametro_mm - 15.9) < 0.2;
  return suma(igual ? cobre : estimar(cobre, `llevada a ${dec(largo_m)} m por ${dec(diametro_mm)} mm según el metal`, (largo_m * diametro_mm ** 2) / (2.4 * 15.9 ** 2)), pieza('tierra', 'conector'), pieza('tierra', 'caja de inspección de 30 × 30 cm'));
}
/** La lista oficial trae el juego de tres instalado, que incluye la calibración que pide el operador. */
function transformadorCorriente(primaria_A: number): Hallazgo {
  const juego = [[100, 683494.97], [125, 688494.97], [150, 728494.97], [200, 733494.97], [300, 773494.97]], f = juego.find(([a]) => a >= primaria_A) ?? juego[juego.length - 1], factor = Math.max(1, (primaria_A / f[0]) ** 0.6);
  return { precio: (f[1] / 3) * factor, texto: `transformador de corriente de ${f[0]}/5 A`, fuentes: ['boyaca'], como: `un tercio del juego de tres instalado, ${pesos(f[1])}${factor > 1 ? ', llevado a la medida con la regla de los seis décimos' : ''}. Ya trae la instalación` };
}

type Regla = (a: string[], it: ItemConPrecio) => Hallazgo | undefined;
const SUMINISTRO: Record<string, Regla> = {
  'wire-conductor': ([mm2]) => conductor('thhw', Number(mm2)),
  cpc: ([mm2]) => conductor('thhw', Number(mm2)),
  cable: ([, hilos, mm2]) => estimar(conductor('thhw', Number(mm2)), `por ${parseInt(hilos, 10)} conductores sueltos; el multiconductor cuesta más`, parseInt(hilos, 10)),
  conduit: ([tipo, mm]) => tubo(tipo, Number(mm)),
  mcb: ([, A, P_, kA]) => enchufable(Number(A), polosDe(P_), Number(kA)),
  mccb: ([A, P_, kA]) => moldeada(Number(A), polosDe(P_), Number(kA)),
  incomer: ([tipo, A, P_]) => (tipo === 'ACB' ? estimar(moldeada(Number(A), polosDe(P_ ?? '3P')), 'es en caja moldeada; uno abierto cuesta varias veces más') : moldeada(Number(A), polosDe(P_ ?? '3P'))),
  tie: ([, A]) => estimar(moldeada(Number(A), 3), 'sin el enclavamiento'),
  rccb: ([mA, P_, A]) => diferencial(Number(mA), polosDe(P_), Number(A)),
  rcd: ([mA, P_, A]) => diferencial(Number(mA), polosDe(P_), Number(A)),
  rcdaddon: ([mA, P_, A]) => estimar(diferencial(Number(mA), polosDe(P_), Number(A)), 'es el de un diferencial completo'),
  rcbo: ([mA, P_, A]) => {
    const polos = polosDe(P_), h = polos <= 2 ? siguiente('gfci', polos) : undefined;
    if (!h) return estimar(suma(enchufable(Number(A), 3), diferencial(Number(mA), 4, Number(A))), 'interruptor y diferencial por aparte');
    return A === '20' ? h : estimar(h, 'es el de 20 A');
  },
  spd: ([tipo]) => (tipo === 'T1' ? estimar(hallazgo('dps', filasDe('dps')[1]), 'es el de tipo 1+2') : hallazgo('dps', filasDe('dps')[tipo === 'T2' ? 0 : 1])),
  iso: ([A, P_]) => { const h = siguiente('rotativo', Number(A)) ?? curva('rotativo', Number(A)); return polosDe(P_) === 3 && Number(A) < 100 ? h : estimar(h, `es el de ${Number(A) > 63 ? 4 : 3} polos`); },
  'switch-isol': ([A]) => estimar(siguiente('rotativo', Number(A)) ?? curva('rotativo', Number(A)), 'es el de caja IP65'),
  gen: ([kVA]) => curva('planta', Number(kVA)),
  tx: ([kVA, , kV], it) => { const h = curva(it.datosPrecio?.trifilar ? 'transformadorMono' : 'transformadorTri', Number(kVA)); return !kV || kV.startsWith('13') ? h : estimar(h, 'es el de 13,2 kV'); },
  ups: ([kVA]) => { const h = curva('ups', Number(kVA)); return Number(kVA) < 10 ? h : estimar(h, 'sin el banco de baterías'); },
  cap: ([kvar, pasos, filtro]) => (Number(pasos) > 1 || Number(filtro) > 0 ? undefined : curva('condensador', Number(kvar), 1)),
  'ev-charger': ([kW, P_]) => (P_ === '1P' && Number(kW) >= 6.6 && Number(kW) <= 7.4 ? hallazgo('cargadorVe', filasDe('cargadorVe')[0]) : curva('cargadorVe', Number(kW))),
  'pv-module': ([W]) => curva('panel', Number(W), 1),
  'pv-mount': () => estimar(suma(estimar(pieza('estructura', 'riel de 4,7 m'), '2,3 m de riel', 2.3 / 4.7), estimar(pieza('estructura', 'abrazadera'), '2 abrazaderas', 2), estimar(pieza('estructura', 'apoyo en L'), '2 apoyos', 2)), 'por panel'),
  'pv-inverter': ([kW, fases]) => curva(fases === '3' ? 'inversorTri' : 'inversorMono', Number(kW)),
  'pv-dc-cable': () => estimar(curva('cableFv', 6), 'se suponen 40 m de 6 mm² por cadena, ida y vuelta', 40),
  'pv-connector': () => hallazgo('conectorMc4', filasDe('conectorMc4')[0]),
  'pv-dc-isol': ([V]) => siguiente('seccionadorDc', Number(V)) ?? curva('seccionadorDc', Number(V), 1),
  'pv-dc-spd': ([V]) => siguiente('dpsDc', Number(V)),
  'pv-battery': ([kWh, kW]) => estimar(suma(curva('bateria', Number(kWh), 1), curva('inversorHibrido', Number(kW))), 'batería e inversor híbrido por aparte'),
  'pv-ac-isol': ([A, P_]) => estimar(enchufable(Number(A), polosDe(P_) > 2 ? 3 : 2), 'es un interruptor enchufable'),
  kwh: ([tipo]) => (tipo === 'CT' ? estimar(suma(pieza('medida', 'medidor para transformadores de corriente'), estimar(transformadorCorriente(100), 'por 3', 3)), 'con transformadores de 100/5 A') : pieza('medida', tipo === '1-PH' ? 'medidor monofásico' : 'medidor trifásico')),
  panel: (_, it) => tablero(it.datosPrecio),
  'co-caja-medidor': ([tipo], it) => {
    // Tres puertas con medidor: 3.600.697 instalado. Menos el medidor y 8 h de cuadrilla de 2026.
    if (tipo && tipo !== 'directa') return { precio: 1_472_000, texto: 'gabinete de medida semidirecta de tres puertas', fuentes: ['boyaca', 'medidores'], como: 'el precio instalado de la lista oficial, menos el medidor y la mano de obra' };
    if (/^Tablero/.test(it.description)) return estimar(pieza('medida', 'caja para medidor industrial'), 'es una caja; el tablero se cotiza a la medida');
    return pieza('medida', /trifásico/.test(it.description) ? 'caja para medidor trifásico' : 'caja para medidor monofásico');
  },
  'co-medidor': ([texto = '']) => {
    const t = decodeURIComponent(texto);
    if (/\/5|5\(6\)/.test(t)) return pieza('medida', 'medidor para transformadores de corriente');
    if (/tetrafilar/.test(t)) return pieza('medida', 'medidor trifásico');
    if (/bifásico/.test(t)) return pieza('medida', 'medidor bifásico');
    return /trifilar/.test(t) ? estimar(pieza('medida', 'medidor bifásico'), 'es el más parecido con precio') : pieza('medida', 'medidor monofásico');
  },
  'co-tc': ([A]) => transformadorCorriente(Number(A)),
  'co-varilla': ([L, d]) => varilla(Number(L), Number(d)),
  'co-malla': ([calibre]) => conductor('desnudo', seccion(calibre)?.seccion_mm2 ?? 0),
  'co-union': () => pieza('tierra', 'soldadura exotérmica de 115 g'),
  'co-entre-varillas': () => estimar(conductor('desnudo', seccion('2')!.seccion_mm2), 'se supone 2 AWG'),
  'co-electrodo': ([calibre]) => electrodo(calibre),
  'co-salida': ([que]) => ({
    alumbrado: () => suma(pieza('salidas', 'caja octagonal'), pieza('salidas', 'portalámpara')),
    toma: () => suma(pieza('salidas', 'caja 5800'), pieza('salidas', 'toma doble con polo a tierra'), pieza('salidas', 'tapa')),
    'toma-gfci': () => suma(pieza('salidas', 'caja 5800'), pieza('salidas', 'toma GFCI'), pieza('salidas', 'tapa')),
    equipo: () => suma(pieza('salidas', 'caja 5800'), pieza('salidas', 'tapa'))
  } as Record<string, () => Hallazgo | undefined>)[que]?.(),
  acc: ([que]) => {
    const aparato = que === 'switch' ? 'suiche sencillo' : que === 'switch-2way' ? 'suiche conmutable' : /^socket(-twin)?$/.test(que) ? 'toma doble con polo a tierra' : undefined;
    if (aparato) return suma(pieza('salidas', 'caja 5800'), pieza('salidas', aparato));
    return /^(junction|pull)-box/.test(que) ? pieza('salidas', 'caja de 10 × 10 cm') : undefined;
  }
};

/** Horas de un oficial y de un ayudante por unidad, y de dónde salen. `equipo_pct`: en equipos grandes, parte de su precio. */
interface Trabajo { oficial_h?: number; ayudante_h?: number; equipo_pct?: number; de: 'boyaca' | 'cype' | 'supuesto' }
const cuadrilla = (h: number, de: Trabajo['de']): Trabajo => ({ oficial_h: h, ayudante_h: h, de });
const oficial = (h: number, de: Trabajo['de']): Trabajo => ({ oficial_h: h, de });
const EQUIPO: Trabajo = { equipo_pct: 10, de: 'supuesto' };
/** Boyacá: precio instalado menos el tubo, por metro. */
const TUBO_h: [number, number][] = [[16, 0.12], [21, 0.13], [27, 0.155], [35, 0.185], [41, 0.19], [53, 0.25], [78, 0.31], [103, 0.55]];
function horasTubo(mm: number): number {
  const i = TUBO_h.findIndex(([d]) => d >= mm), [d1, h1] = TUBO_h[i < 0 ? TUBO_h.length - 1 : i];
  if (i < 0) return (h1 * mm) / d1;
  if (d1 === mm || i === 0) return h1;
  const [d0, h0] = TUBO_h[i - 1];
  return h0 + ((h1 - h0) * (mm - d0)) / (d1 - d0);
}
const horasCable = (mm2: number): Trabajo => (mm2 <= 5.3 ? cuadrilla(0.016, 'cype') : mm2 <= 67.5 ? cuadrilla(0.035, 'boyaca') : cuadrilla(0.06, 'supuesto'));
const horasMoldeada = (A: number) => cuadrilla(2.3 * Math.max(1, A / 100) ** 0.5, 'boyaca');
const INSTALACION: Record<string, (a: string[], it: ItemConPrecio) => Trabajo | undefined> = {
  'wire-conductor': ([mm2]) => horasCable(Number(mm2)), cpc: ([mm2]) => horasCable(Number(mm2)),
  cable: ([, , mm2]) => cuadrilla(0.1 + Number(mm2) / 1000, 'supuesto'),
  conduit: ([tipo, mm]) => cuadrilla(horasTubo(Number(mm)) * (tipo.startsWith('pvc') ? 1 : 1.9), 'boyaca'),
  mcb: ([, , P_]) => cuadrilla(0.2 * polosDe(P_), 'boyaca'), rcbo: ([, P_]) => cuadrilla(0.2 * polosDe(P_), 'boyaca'), 'pv-ac-isol': ([, P_]) => cuadrilla(0.2 * polosDe(P_), 'boyaca'),
  mccb: ([A]) => horasMoldeada(Number(A)), incomer: ([, A]) => horasMoldeada(Number(A)), tie: ([, A]) => horasMoldeada(Number(A)), acb: ([A]) => horasMoldeada(Number(A)),
  rccb: () => oficial(0.266, 'cype'), rcd: () => oficial(0.266, 'cype'), rcdaddon: () => oficial(0.266, 'cype'), afdd: () => oficial(0.266, 'cype'), spd: () => oficial(0.266, 'cype'), 'pv-dc-isol': () => oficial(0.266, 'cype'), 'pv-dc-spd': () => oficial(0.266, 'cype'),
  iso: () => cuadrilla(0.5, 'supuesto'), 'switch-isol': () => cuadrilla(0.5, 'supuesto'),
  gen: () => EQUIPO, tx: () => EQUIPO, ups: () => EQUIPO, cap: () => EQUIPO, 'pv-battery': () => EQUIPO,
  'ev-charger': () => cuadrilla(4, 'supuesto'), 'pv-module': () => cuadrilla(0.25, 'supuesto'), 'pv-mount': () => cuadrilla(0.25, 'supuesto'), 'pv-inverter': () => cuadrilla(4, 'supuesto'),
  'pv-dc-cable': () => cuadrilla(40 * 0.016, 'cype'), 'pv-connector': () => cuadrilla(0.1, 'supuesto'),
  kwh: () => cuadrilla(1.6, 'boyaca'),
  // De los tableros de 4 a 36 circuitos: 2,3 h el de 4 y 11,4 h el de 36.
  panel: (_, it) => (it.datosPrecio?.polos && (it.datosPrecio.corriente_A ?? 0) <= 225 ? cuadrilla(1.2 + 0.29 * it.datosPrecio.polos, 'boyaca') : undefined),
  // El gabinete con su medidor toma 4,8 h en monofásico y 6,1 h en trifásico: dos tercios a la caja y uno al medidor.
  'co-caja-medidor': ([tipo], it) => cuadrilla(tipo && tipo !== 'directa' ? 8 : /trifásico/.test(it.description) ? 4.1 : 3.2, 'boyaca'),
  'co-medidor': ([t = '']) => cuadrilla(/tetrafilar/.test(t) ? 2 : 1.6, 'boyaca'),
  'co-varilla': () => cuadrilla(0.57, 'boyaca'), 'co-malla': () => cuadrilla(0.106, 'cype'), 'co-entre-varillas': () => cuadrilla(0.106, 'cype'), 'co-union': () => cuadrilla(0.3, 'supuesto'),
  'co-electrodo': () => cuadrilla(6 * (0.016 + 0.12), 'boyaca'),
  'co-salida': ([que]) => cuadrilla(que === 'alumbrado' ? 0.47 : 0.36, 'boyaca'),
  acc: ([que]) => (/^(switch(-2way)?|socket(-twin)?|(junction|pull)-box.*)$/.test(que) ? cuadrilla(0.3, 'boyaca') : undefined)
};
const DE = { boyaca: 'horas deducidas de la lista oficial de Boyacá de 2026', cype: 'horas de CYPE para Colombia', supuesto: 'es un supuesto, sin fuente' };

/** Valor de la hora de un oficial electricista y de un ayudante, con prestaciones. */
export function valorHora(): Resultado<{ oficial: number; ayudante: number }> {
  const m = P.manoObra, base = ((m.salarioMinimo + m.auxilioTransporte) / m.diasMes / m.horasDia) * m.factorPrestacional;
  const paso = (nombre: string, factor: number): Paso => ({ nombre, formula: '(salario mínimo + auxilio) / 30 días / 8 h · prestaciones · factor del oficio', sustitucion: `(${numeroEs(m.salarioMinimo, 0)} + ${numeroEs(m.auxilioTransporte, 0)}) / ${m.diasMes} / ${m.horasDia} · ${numeroEs(m.factorPrestacional, 4)} · ${dec(factor)}`, valor: base * factor, unidad: '$/h' });
  return {
    valor: { oficial: base * m.oficial, ayudante: base * m.ayudante },
    pasos: [paso('Oficial electricista', m.oficial), paso('Ayudante', m.ayudante)],
    advertencias: [], referencias: [{ norma: m.norma, numeral: 'Salario mínimo', edicion: String(m.ano) }]
  };
}

const LEY_PRECIOS: Ref = { norma: P.iva.norma, numeral: P.iva.numeral, edicion: P.iva.edicion };
const fuentesDe = (ids: IdFuente[]) => ids.map((id) => P.fuentes[id] as Fuente);
const redondo = (n: number) => (n >= 1000 ? Math.round(n / 10) * 10 : Math.round(n));

/** El precio de referencia de un ítem del presupuesto, por su clave. `sinIva`: cuando el IVA va sobre todo el presupuesto, se
 * le quita al material para no cobrarlo dos veces. Sin suministro ni instalación, `valor` es null. */
export function precioReferencia(it: ItemConPrecio, { sinIva = false } = {}): Resultado<PrecioReferencia | null> {
  const [tipo, ...a] = it.key.replace(/:emg$/, '').split(':'), pasos: Paso[] = [], advertencias: string[] = [], referencias: Ref[] = [];
  const h = SUMINISTRO[tipo]?.(a, it), valor: PrecioReferencia = {};
  if (h && Number.isFinite(h.precio) && h.precio > 0) {
    const fuentes = fuentesDe(h.fuentes), conIva = fuentes.some((f) => f.iva === 'incluido'), quita = sinIva && conIva, factor = quita ? 1 / (1 + P.iva.tarifa_pct / 100) : 1;
    const final = h.como ? redondo(h.precio * factor) : Math.round(h.precio * factor);
    pasos.push({ nombre: 'Suministro', formula: h.como ? `${h.texto}: ${h.como}` : h.texto, ...(quita ? { sustitucion: `${numeroEs(h.precio, 0)} / ${dec(1 + P.iva.tarifa_pct / 100)}, sin IVA` } : {}), valor: final, unidad: '$' });
    valor.suministro = { valor: final, origen: h.como ? 'estimado' : 'publicado', detalle: mayuscula(h.como ? `${h.texto}: ${h.como}` : h.texto), fuentes, iva: quita ? 'descontado' : conIva ? 'incluido' : 'excluido' };
    if (fuentes.some((f) => f.ivaPorLey)) referencias.push(LEY_PRECIOS);
    if (h.como && final >= 1_000_000) advertencias.push('Es un equipo costoso con precio estimado. Pide una cotización antes de ofertar.');
  }
  const t = tipo === 'co-tc' ? undefined : INSTALACION[tipo]?.(a, it);
  if (t && (t.equipo_pct === undefined || valor.suministro)) {
    const hora = valorHora(), m = t.equipo_pct !== undefined ? (valor.suministro!.valor * t.equipo_pct) / 100 : (t.oficial_h ?? 0) * hora.valor.oficial + (t.ayudante_h ?? 0) * hora.valor.ayudante;
    const horas = t.oficial_h === t.ayudante_h ? `${horas3(t.oficial_h ?? 0)} h de un oficial con su ayudante` : `${horas3(t.oficial_h ?? 0)} h de un oficial`;
    const como = t.equipo_pct !== undefined ? `${t.equipo_pct} % del equipo, sin grúa ni obra civil` : horas, final = redondo(m);
    pasos.push({ nombre: 'Instalación', formula: t.equipo_pct !== undefined ? como : 'horas · valor de la hora', ...(t.equipo_pct === undefined ? { sustitucion: [t.oficial_h ? `${horas3(t.oficial_h)} · ${numeroEs(hora.valor.oficial, 0)}` : '', t.ayudante_h ? `${horas3(t.ayudante_h)} · ${numeroEs(hora.valor.ayudante, 0)}` : ''].filter(Boolean).join(' + ') } : {}), valor: final, unidad: '$' });
    valor.instalacion = { valor: final, origen: 'estimado', detalle: mayuscula(`${como}; ${DE[t.de]}`), fuentes: t.de === 'supuesto' ? [] : fuentesDe([t.de]), iva: 'no aplica' };
    if (t.equipo_pct === undefined) referencias.push(...hora.referencias);
  } else if (tipo === 'co-tc' && valor.suministro) valor.instalacion = { valor: 0, origen: 'estimado', detalle: 'Va dentro del suministro', fuentes: [], iva: 'no aplica' };
  if (!valor.suministro) advertencias.push('No encontramos un precio publicado ni de dónde estimarlo. Pide una cotización.');
  return { valor: valor.suministro || valor.instalacion ? valor : null, pasos, advertencias, referencias };
}
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** 'Suministro publicado, instalación estimada'. */
export function etiquetaOrigen(r: PrecioReferencia): string {
  const s = r.suministro?.origen, i = r.instalacion?.origen;
  if (s && i) return s === i ? 'Suministro e instalación estimados' : 'Suministro publicado, instalación estimada';
  return s ? `Suministro ${s}` : 'Instalación estimada';
}
const IVA_TEXTO = { incluido: 'con IVA', excluido: 'sin IVA, porque la ley lo excluye', descontado: 'ya sin IVA', 'no aplica': '' };
/** De dónde sale cada parte, con tienda, fecha e IVA. */
export const textoOrigen = (r: PrecioReferencia): string[] => ([['Suministro', r.suministro], ['Instalación', r.instalacion]] as const).flatMap(([nombre, u]) => (u
  ? [`${nombre} ${u.origen === 'publicado' ? 'publicado' : nombre === 'Suministro' ? 'estimado' : 'estimada'}. ${u.detalle}.${nombre === 'Suministro' && u.fuentes.length ? ` ${[...new Set(u.fuentes.map((f) => `${f.nombre}, ${fmtDate(f.fecha)}`))].join('; ')}, ${IVA_TEXTO[u.iva]}.` : ''}`] : []));

/** Los precios de tienda envejecen: pasados seis meses de la lectura, lo dice. */
export function avisoVigencia(hoy: Date): string | undefined {
  const dias = (hoy.getTime() - new Date(`${P.leidos}T12:00:00`).getTime()) / 86_400_000;
  return dias > 183 ? `Los precios de referencia se leyeron el ${fmtDate(P.leidos)}. Ya tienen más de seis meses: confírmalos antes de ofertar.` : undefined;
}
