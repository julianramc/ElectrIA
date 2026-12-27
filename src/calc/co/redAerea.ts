import type { Con } from '../../norms/operadores';
import type { Estado, Paso, Ref, Resultado } from '../resultado';
import { corrienteDesnudo_A, desnudo, DESNUDOS, IEEE_738, nombreDesnudo, reactanciaDesnudo_ohmkm, refDesnudo, resistenciaDesnudo_ohmkm, type Desnudo } from './conductoresDesnudos';
import { factorPerdidas } from './transformador';
import { numeroEs } from '../numeroEs';

/** Red aérea de media tensión en forma de árbol: corriente, caída y pérdidas de cada tramo, con el método de los momentos. Los
 * límites, las distancias entre fases y los climas son los del operador de red. */

type O = Con<'red'>;

export type SistemaRed = 'trifasica' | 'bifasica' | 'monofasica';
export const SISTEMAS: Record<SistemaRed, { nombre: string; tension_kV: number }> = {
  trifasica: { nombre: 'Trifásica, 13,2 kV', tension_kV: 13.2 }, bifasica: { nombre: 'Dos fases, 13,2 kV', tension_kV: 13.2 }, monofasica: { nombre: 'Monofásica, 7,62 kV', tension_kV: 7.62 }
};
export type DisposicionId = 'delta' | 'semibandera' | 'bandera' | 'hache';
export const disposicionesDe = (o: O) => o.red.disposiciones as readonly { id: DisposicionId; nombre: string; estructura: string; dmg_m: number }[];
export type ClimaId = 'calido' | 'templado' | 'frio' | 'muyFrio';
export const climasDe = (o: O) => o.red.climas.filas as readonly { id: ClimaId; nombre: string; ambiente_C: number; altitud_m: number }[];
export const climaDe = (red: Pick<RedAerea, 'clima'>, o: O) => climasDe(o).find((c) => c.id === red.clima) ?? climasDe(o)[0];
/** Las empresas a las que la tabla del operador les trae el tope de pérdidas. */
export const empresasDe = (o: O): string[] => Object.keys(o.red.perdidasMaximas_pct.filas);
/** Los que el operador usa en media tensión: en EPM, desde 2 AWG. */
export const calibresMtDe = (o: O): readonly Desnudo[] => DESNUDOS.filter((d) => d.aluminio_mm2 >= o.red.calibreMinimo.aluminio_mm2);

export interface TramoRed {
  id: string;
  /** El tramo del que sale. Ausente: del punto de arranque de la red. */
  desde?: string;
  longitud_m: number;
  /** Lo que se conecta al final del tramo: uno o varios transformadores. */
  carga_kVA: number;
  /** Ausentes: los de la red. */
  sistema?: SistemaRed;
  conductor?: string;
  /** Distancia entre postes. Ausente: la de la red. */
  vano_m?: number;
  /** Lo que gira la línea al final del tramo, si sigue. */
  angulo_deg?: number;
}
export interface RedAerea {
  tramos: TramoRed[];
  sistema: SistemaRed;
  /** Código del conductor: «Raven», «Azusa». */
  conductor: string;
  disposicion: DisposicionId;
  clima: ClimaId;
  factorPotencia: number;
  factorCarga: number;
  /** A la que se toma la resistencia. */
  conductor_C: number;
  /** De cuál empresa es el tope de pérdidas. */
  operador: string;
  caidaMaxima_pct: number;
  /** Cortocircuito al comienzo de la red y lo que tarda en despejarse, para revisar la sección. */
  corto_kA?: number;
  despeje_s?: number;
  /** Para escoger las estructuras. */
  vano_m?: number;
  cable?: 'ninguno' | 'neutro' | 'guarda';
  terreno?: 'plano' | 'ondulado';
  /** Para las retenidas. */
  retenidas?: { suelo?: 'blando' | 'medio' | 'duro'; retenida_deg?: number; diaria_C?: number; viento_C?: number; desdePunta_m?: number };
}

export interface TramoCalculado {
  id: string;
  conductor: Desnudo;
  sistema: SistemaRed;
  /** Lo que pasa por el tramo: su carga y la de todo lo que sigue. */
  potencia_kVA: number;
  corriente_A: number;
  admisible_A: number;
  carga_pct: number;
  caida_pct: number;
  acumulada_pct: number;
  /** Con la demanda máxima. */
  perdidas_W: number;
  estado: Estado;
}
export interface RedCalculada {
  tramos: TramoCalculado[];
  carga_kVA: number;
  longitud_m: number;
  /** El punto con más caída. */
  peor: { id: string; caida_pct: number };
  perdidas_kW: number;
  energia_kWh: number;
  perdidas_pct: number;
  perdidasMaximas_pct: number;
  /** Sección mínima por cortocircuito, si se conoce. */
  minima_mm2?: number;
  estado: Estado;
}

const es = (n: number, d = 2) => numeroEs(n, d);
const positivo = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n) && n > 0;
const ref = ({ norma, numeral, edicion }: Ref): Ref => ({ norma, numeral, edicion });

/** Fases que lleva la corriente de ida y, si no es trifásica, el conductor por el que regresa. */
const conductoresActivos = (s: SistemaRed) => (s === 'trifasica' ? 3 : 2);
export const dmgDe = (red: Pick<RedAerea, 'disposicion'>, sistema: SistemaRed, o: O): number => (sistema === 'trifasica' ? (disposicionesDe(o).find((d) => d.id === red.disposicion) ?? disposicionesDe(o)[0]).dmg_m : o.red.monofasica.dmg_m);
/** Constante de regulación: porcentaje de caída por cada kVA·km. */
export function constanteRegulacion(c: Desnudo, sistema: SistemaRed, dmg_m: number, factorPotencia: number, conductor_C: number): number {
  const z = resistenciaDesnudo_ohmkm(c, conductor_C) * factorPotencia + reactanciaDesnudo_ohmkm(c, dmg_m) * Math.sqrt(1 - factorPotencia ** 2);
  return ((sistema === 'trifasica' ? 1 : 2) * z) / (10 * SISTEMAS[sistema].tension_kV ** 2);
}

/** Los tramos en orden: cada uno después del que lo alimenta. null si alguno se alimenta de sí mismo o de uno que no existe. */
export function ordenar(tramos: readonly TramoRed[]): TramoRed[] | null {
  const orden: TramoRed[] = [], baja = (desde: string | undefined) => tramos.filter((t) => (t.desde || undefined) === desde).forEach((t) => { if (!orden.includes(t)) { orden.push(t); baja(t.id); } });
  baja(undefined);
  return orden.length === tramos.length && new Set(tramos.map((t) => t.id)).size === tramos.length ? orden : null;
}

export function redAerea(red: RedAerea, o: O): Resultado<RedCalculada | null> {
  const E = o.red, CARGA_MAXIMA_PCT = E.cargaMaxima_pct.valor, referencias: Ref[] = [ref(E.metodo), ref(E.cargaMaxima_pct)], sinValor = (texto: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [texto], referencias });
  if (!red.tramos.length) return sinValor('Agrega el primer tramo de la red.');
  if (red.tramos.some((t) => !positivo(t.longitud_m))) return sinValor('Escribe la longitud de cada tramo.');
  if (![red.factorPotencia, red.factorCarga].every((x) => positivo(x) && x <= 1)) return sinValor('El factor de potencia y el de carga van de 0 a 1.');
  const orden = ordenar(red.tramos);
  if (!orden) return sinValor('Hay un tramo que no llega al punto de arranque. Revisa de dónde sale cada uno.');
  const clima = climaDe(red, o), base = desnudo(red.conductor);
  if (!base) return sinValor('Escoge el conductor.');
  const total = new Map<string, number>();
  for (const t of [...orden].reverse()) total.set(t.id, (total.get(t.id) ?? 0) + Math.max(0, t.carga_kVA || 0) + orden.filter((h) => h.desde === t.id).reduce((s, h) => s + total.get(h.id)!, 0));
  const carga_kVA = orden.filter((t) => !t.desde).reduce((s, t) => s + total.get(t.id)!, 0);
  if (!(carga_kVA > 0)) return sinValor('Escribe la carga al final de algún tramo.');
  const minima_mm2 = positivo(red.corto_kA) ? (red.corto_kA * 1000 * Math.sqrt(positivo(red.despeje_s) ? red.despeje_s : 0.2)) / E.k_aluminioDesnudo.valor : undefined;

  const acumulada = new Map<string, number>(), advertencias: string[] = [];
  const tramos = orden.map((t): TramoCalculado => {
    const sistema = t.sistema ?? red.sistema, c = desnudo(t.conductor ?? red.conductor) ?? base, potencia_kVA = total.get(t.id)!, km = t.longitud_m / 1000, U = SISTEMAS[sistema].tension_kV;
    const corriente_A = potencia_kVA / ((sistema === 'trifasica' ? Math.sqrt(3) : 1) * U), admisible_A = corrienteDesnudo_A(c, clima), carga_pct = (100 * corriente_A) / admisible_A;
    const caida_pct = constanteRegulacion(c, sistema, dmgDe(red, sistema, o), red.factorPotencia, red.conductor_C) * potencia_kVA * km, acumulada_pct = (t.desde ? acumulada.get(t.desde)! : 0) + caida_pct;
    acumulada.set(t.id, acumulada_pct);
    const estado: Estado = carga_pct > 100 || acumulada_pct > red.caidaMaxima_pct ? 'no-cumple' : carga_pct > CARGA_MAXIMA_PCT || (minima_mm2 !== undefined && c.aluminio_mm2 < minima_mm2) ? 'revisar' : 'cumple';
    return { id: t.id, conductor: c, sistema, potencia_kVA, corriente_A, admisible_A, carga_pct, caida_pct, acumulada_pct, perdidas_W: conductoresActivos(sistema) * corriente_A ** 2 * resistenciaDesnudo_ohmkm(c, red.conductor_C) * km, estado };
  });

  const ultimo = tramos.reduce((a, b) => (b.acumulada_pct > a.acumulada_pct ? b : a)), perdidas_kW = tramos.reduce((s, t) => s + t.perdidas_W, 0) / 1000, fp = factorPerdidas(red.factorCarga);
  const perdidas_pct = (100 * perdidas_kW * fp) / (carga_kVA * red.factorPotencia * red.factorCarga), perdidasMaximas_pct = E.perdidasMaximas_pct.filas[red.operador], energia_kWh = 8760 * perdidas_kW * fp;
  const estado: Estado = tramos.some((t) => t.estado === 'no-cumple') ? 'no-cumple' : perdidas_pct > perdidasMaximas_pct || tramos.some((t) => t.estado === 'revisar') ? 'revisar' : 'cumple';
  if (ultimo.acumulada_pct > red.caidaMaxima_pct) advertencias.push(`La caída llega a ${es(ultimo.acumulada_pct)} % al final del tramo ${ultimo.id} y el límite es ${es(red.caidaMaxima_pct)} %.`);
  const llenos = tramos.filter((t) => t.carga_pct > CARGA_MAXIMA_PCT);
  if (llenos.length) advertencias.push(`${llenos.length === 1 ? `El tramo ${llenos[0].id} pasa` : `Los tramos ${llenos.map((t) => t.id).join(', ')} pasan`} del ${CARGA_MAXIMA_PCT} % de lo que aguanta el conductor. ${o.nombre} pide no pasar de ahí en operación normal.`);
  if (perdidas_pct > perdidasMaximas_pct) advertencias.push(`Las pérdidas pasan del ${es(perdidasMaximas_pct)} % que ${red.operador} acepta en media tensión.`);
  if (minima_mm2 !== undefined) { const cortos = tramos.filter((t) => t.conductor.aluminio_mm2 < minima_mm2); if (cortos.length) advertencias.push(`Por cortocircuito hacen falta ${es(minima_mm2, 1)} mm² de aluminio. ${cortos.length === 1 ? 'No alcanza el tramo' : 'No alcanzan los tramos'} ${cortos.map((t) => t.id).join(', ')}.`); }
  if (tramos.some((t) => t.sistema !== 'trifasica') && tramos.some((t) => t.sistema === 'trifasica')) advertencias.push('Los ramales monofásicos se toman repartidos entre las tres fases. Si todos cuelgan de la misma, la caída en el tramo trifásico es mayor.');
  if (red.sistema !== 'trifasica' || red.tramos.some((t) => t.sistema && t.sistema !== 'trifasica')) advertencias.push('En los tramos monofásicos la corriente regresa toda por el otro conductor, del mismo calibre. Es del lado seguro: parte se va por tierra.');

  const c = ultimo.conductor, sistema = ultimo.sistema, dmg_m = dmgDe(red, sistema, o), km = red.tramos.find((t) => t.id === ultimo.id)!.longitud_m / 1000, U = SISTEMAS[sistema].tension_kV, r = resistenciaDesnudo_ohmkm(c, red.conductor_C), x = reactanciaDesnudo_ohmkm(c, dmg_m), k = constanteRegulacion(c, sistema, dmg_m, red.factorPotencia, red.conductor_C);
  const raiz = sistema === 'trifasica' ? '√3 · ' : '', ida = sistema === 'trifasica' ? '' : '2 · ', seno = Math.sqrt(1 - red.factorPotencia ** 2);
  const pasos: Paso[] = [
    { nombre: `Corriente en el tramo ${ultimo.id}`, formula: `S / (${raiz}U)`, sustitucion: `${es(ultimo.potencia_kVA, 1)} / (${raiz}${es(U)})`, valor: ultimo.corriente_A, unidad: 'A' },
    { nombre: `Corriente que aguanta el ${nombreDesnudo(c)}`, formula: 'balance de calor', sustitucion: `${clima.ambiente_C} °C de ambiente, 75 °C en el conductor, ${es(clima.altitud_m)} m`, valor: ultimo.admisible_A, unidad: 'A' },
    { nombre: `Resistencia a ${es(red.conductor_C)} °C`, formula: 'de la tabla', valor: r, unidad: 'Ω/km' },
    { nombre: 'Reactancia', formula: '0,0754 · ln(DMG / RMG)', sustitucion: `0,0754 · ln(${es(dmg_m * 1000, 0)} / ${es(c.rmg_mm)})`, valor: x, unidad: 'Ω/km' },
    { nombre: 'Constante de regulación', formula: `${ida}(R · cos φ + X · sen φ) / (10 · U²)`, sustitucion: `${ida}(${es(r, 4)} · ${es(red.factorPotencia)} + ${es(x, 4)} · ${es(seno, 3)}) / (10 · ${es(U)}²)`, valor: k, unidad: '%/kVA·km' },
    { nombre: `Caída en el tramo ${ultimo.id}`, formula: 'K · S · L', sustitucion: `${es(k, 7)} · ${es(ultimo.potencia_kVA, 1)} · ${es(km, 3)}`, valor: ultimo.caida_pct, unidad: '%' },
    { nombre: 'Caída desde el arranque', formula: 'la suma de los tramos del recorrido', valor: ultimo.acumulada_pct, unidad: '%' },
    { nombre: 'Pérdidas con la demanda máxima', formula: `suma de ${conductoresActivos(red.sistema)} · I² · R · L`, valor: perdidas_kW, unidad: 'kW' },
    { nombre: 'Factor de pérdidas', formula: '0,7 · Fc² + 0,3 · Fc', sustitucion: `0,7 · ${es(red.factorCarga, 3)}² + 0,3 · ${es(red.factorCarga, 3)}`, valor: fp, unidad: '' },
    { nombre: 'Porcentaje de pérdidas', formula: '100 · P · Fp / (S · fp · Fc)', sustitucion: `100 · ${es(perdidas_kW, 3)} · ${es(fp, 4)} / (${es(carga_kVA, 1)} · ${es(red.factorPotencia)} · ${es(red.factorCarga, 3)})`, valor: perdidas_pct, unidad: '%' }
  ];
  if (minima_mm2 !== undefined) pasos.push({ nombre: 'Sección por cortocircuito', formula: `I · √t / ${es(E.k_aluminioDesnudo.valor)}`, sustitucion: `${es(red.corto_kA! * 1000)} · √${es(positivo(red.despeje_s) ? red.despeje_s : 0.2)} / ${es(E.k_aluminioDesnudo.valor)}`, valor: minima_mm2, unidad: 'mm²' });
  for (const tipo of new Set(tramos.map((t) => t.conductor.tipo))) referencias.push(refDesnudo(tipo));
  referencias.push(IEEE_738);
  return {
    valor: { tramos, carga_kVA, longitud_m: orden.reduce((s, t) => s + t.longitud_m, 0), peor: { id: ultimo.id, caida_pct: ultimo.acumulada_pct }, perdidas_kW, energia_kWh, perdidas_pct, perdidasMaximas_pct, ...(minima_mm2 !== undefined ? { minima_mm2 } : {}), estado },
    pasos, advertencias, referencias
  };
}

/** El calibre más pequeño del mismo tipo que cumple en toda la red. */
export function calibreMinimo(red: RedAerea, o: O): Desnudo | undefined {
  const tipo = desnudo(red.conductor)?.tipo, uno = red.tramos.map((t): TramoRed => { const { conductor: _c, ...resto } = t; return resto; });
  return calibresMtDe(o).find((c) => c.tipo === tipo && redAerea({ ...red, tramos: uno, conductor: c.codigo }, o).valor?.estado === 'cumple');
}
