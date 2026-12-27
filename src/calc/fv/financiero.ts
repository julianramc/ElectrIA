import incentivos from '../../norms/tables/incentivos-fnce.json';
import { numeroEs } from '../numeroEs';
import type { Paso, Ref, Resultado } from '../resultado';

/** Si un sistema solar se paga: flujo de caja de cada año, valor presente neto, tasa interna de retorno y tiempo en recuperar la inversión.
 *
 * Todos los supuestos los escribe el usuario. Con las alzas en cero, el flujo queda en pesos de hoy y la tasa de descuento va sin inflación. */

/** De quién es el sistema: decide qué incentivos de renta le sirven. */
export type Contribuyente = 'no-declara' | 'persona' | 'negocio';

export type Incentivo = 'iva' | 'deduccion' | 'depreciacion';
export const INCENTIVOS: readonly { id: Incentivo; texto: string }[] = (['iva', 'deduccion', 'depreciacion'] as const).map((id) => ({ id, texto: incentivos[id].nombre }));

export interface SupuestosFinancieros {
  /** Sin IVA. */
  inversion_COP: number;
  /** El que cobran si no hay certificado de la UPME. */
  iva_COP?: number;
  /** Lo que se deja de pagar en el primer año. */
  ahorro_COP?: number;
  vida_anios: number;
  /** Sin ella no hay valor presente. */
  descuento_pct?: number;
  alzaTarifa_pct?: number;
  /** Lo que baja cada año la energía de los paneles. */
  degradacion_pct?: number;
  /** Operación y mantenimiento en un año. */
  mantenimiento_COP?: number;
  /** Lo que suben cada año el mantenimiento y los equipos de repuesto. */
  alzaCostos_pct?: number;
  /** A precio de hoy, y cada cuántos años se cambia. */
  inversor_COP?: number; inversor_anios?: number;
  bateria_COP?: number; bateria_anios?: number;
  contribuyente?: Contribuyente;
  /** Tarifa del impuesto de renta que paga. */
  renta_pct?: number;
  /** Renta líquida de un año, para el tope de la deducción. */
  rentaLiquida_COP?: number;
  incentivos?: readonly Incentivo[];
  /** En cuántos años se reparte la deducción: hasta 15. */
  deduccion_anios?: number;
  /** Tasa anual con el incentivo: hasta 33,33 %. */
  depreciacion_pct?: number;
}

export type RenglonId = 'inversion' | 'iva' | 'exclusionIva' | 'ahorro' | 'mantenimiento' | 'inversor' | 'bateria' | 'rentaAhorro' | 'depreciacion' | 'deduccion' | 'depreciacionAcelerada';
export const NOMBRE_RENGLON: Record<RenglonId, string> = {
  inversion: 'Inversión', iva: 'IVA de la inversión', exclusionIva: 'Exclusión de IVA', ahorro: 'Ahorro en la factura', mantenimiento: 'Operación y mantenimiento', inversor: 'Cambio de inversor', bateria: 'Cambio de batería',
  rentaAhorro: 'Renta sobre el ahorro, menos gastos', depreciacion: 'Depreciación normal', deduccion: 'Deducción de renta', depreciacionAcelerada: 'Depreciación acelerada'
};

export interface Finanzas {
  /** Un valor por año, del 0 al último. Positivo entra y negativo sale. */
  renglones: { id: RenglonId; nombre: string; valores_COP: number[] }[];
  flujo_COP: number[];
  acumulado_COP: number[];
  vpn_COP: number | null;
  /** null si el flujo no tiene una tasa, o tiene más de una. */
  tir_pct: number | null;
  /** Años, con decimales. null si no se recupera dentro de la vida del sistema. */
  retorno_anios: number | null;
  retornoDescontado_anios: number | null;
}

export const VIDA_MAXIMA = 40;
export const DEDUCCION_ANIOS = incentivos.deduccion.anios, DEPRECIACION_MAXIMA_PCT = incentivos.depreciacion.maxima_pct, AVISO_LEY = incentivos.porConfirmar, IVA_HOY = incentivos.ivaHoy;

/** De donde se parte. Con las alzas en cero todo queda en pesos de hoy. El 0,5 % al año es la mediana que midió NREL (Jordan y Kurtz, 2012) en paneles de silicio. */
export const FINANZAS_INICIAL = { vida_anios: 25, degradacion_pct: 0.5, alzaTarifa_pct: 0, alzaCostos_pct: 0, contribuyente: 'no-declara', deduccion_anios: 1, depreciacion_pct: DEPRECIACION_MAXIMA_PCT } as const satisfies Partial<SupuestosFinancieros>;

const pesos = (x: number) => `$ ${numeroEs(x, 0)}`, es = (x: number, d = 2) => numeroEs(x, d);

/** Valor presente neto de un flujo que empieza en el año 0. */
export const valorPresente = (flujo_COP: readonly number[], tasa_pct: number): number => flujo_COP.reduce((s, f, k) => s + f / (1 + tasa_pct / 100) ** k, 0);

/** La tasa que deja el valor presente en cero. Se busca entre −95 % y 1.000 %: puede no existir, y con varios cambios de signo puede haber más de una. */
export function tasaInterna(flujo_COP: readonly number[]): Resultado<number | null> {
  const nada = (aviso: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [aviso], referencias: [] });
  if (!flujo_COP.some((f) => f > 0) || !flujo_COP.some((f) => f < 0)) return nada('No hay tasa interna de retorno: hace falta que haya plata que sale y plata que entra.');
  const PASOS = 4000, desde = Math.log(0.05), hasta = Math.log(11), tasa = (i: number) => (Math.exp(desde + ((hasta - desde) * i) / PASOS) - 1) * 100;
  const tramos: [number, number][] = [];
  for (let i = 0, antes = valorPresente(flujo_COP, tasa(0)); i < PASOS; i++) {
    const despues = valorPresente(flujo_COP, tasa(i + 1));
    if (antes === 0 || antes * despues < 0) tramos.push([tasa(i), tasa(i + 1)]);
    antes = despues;
  }
  if (!tramos.length) return nada('No hay tasa interna de retorno: ninguna tasa entre −95 % y 1.000 % deja el valor presente en cero.');
  if (tramos.length > 1) return nada('El flujo cambia de signo varias veces y tiene más de una tasa interna de retorno. Compara por el valor presente neto.');
  let [a, b] = tramos[0];
  const signo = Math.sign(valorPresente(flujo_COP, a));
  for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (Math.sign(valorPresente(flujo_COP, m)) === signo) a = m; else b = m; }
  return { valor: (a + b) / 2, pasos: [], advertencias: [], referencias: [] };
}

/** En cuántos años lo que ha entrado iguala lo que ha salido, para no volver a quedar por debajo. Dentro del año, a ritmo parejo. */
export function tiempoRetorno(flujo_COP: readonly number[]): number | null {
  let acumulado = 0, desde: number | null = flujo_COP[0] >= 0 ? 0 : null;
  for (let k = 0; k < flujo_COP.length; k++) {
    const antes = acumulado;
    acumulado += flujo_COP[k];
    if (acumulado < -1e-6) desde = null;
    else if (desde === null) desde = k - 1 + -antes / flujo_COP[k];
  }
  return desde;
}

const REF = (r: readonly Ref[]) => r as Ref[];

export function analisisFinanciero(s: SupuestosFinancieros): Resultado<Finanzas | null> {
  const no = (aviso: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [aviso], referencias: [] });
  if (!(s.inversion_COP > 0)) return no('Escribe cuánto cuesta el sistema.');
  const { ahorro_COP } = s;
  if (ahorro_COP === undefined || !Number.isFinite(ahorro_COP)) return no('Falta el ahorro del primer año. Sale de «Excedentes y ahorro», o escríbelo tú.');
  const vida = Math.round(s.vida_anios);
  if (!(vida >= 1 && vida <= VIDA_MAXIMA)) return no(`La vida del sistema va de 1 a ${VIDA_MAXIMA} años.`);

  const advertencias: string[] = [], referencias: Ref[] = [], con = (i: Incentivo) => !!s.incentivos?.includes(i);
  const anios = Array.from({ length: vida + 1 }, (_, k) => k), cada = (f: (k: number) => number) => anios.map((k) => (k === 0 ? 0 : f(k))), solo0 = (x: number) => anios.map((k) => (k === 0 ? x : 0));
  const crece = (pct: number | undefined, k: number) => (1 + (pct ?? 0) / 100) ** (k - 1), iva_COP = Math.max(0, s.iva_COP ?? 0);
  const renglones: Finanzas['renglones'] = [], agrega = (id: RenglonId, valores_COP: number[]) => { if (valores_COP.some((v) => v !== 0)) renglones.push({ id, nombre: NOMBRE_RENGLON[id], valores_COP }); return valores_COP; };

  agrega('inversion', solo0(-s.inversion_COP));
  agrega('iva', solo0(-iva_COP));
  if (con('iva')) {
    agrega('exclusionIva', solo0(iva_COP));
    referencias.push(...REF(incentivos.iva.referencias));
    if (!iva_COP) advertencias.push('Prendiste la exclusión de IVA, pero no escribiste el IVA que te cobran sin ella.');
  }
  const ahorro = agrega('ahorro', cada((k) => ahorro_COP * crece(s.alzaTarifa_pct, k) * (1 - (s.degradacion_pct ?? 0) / 100) ** (k - 1)));
  const mantenimiento = agrega('mantenimiento', cada((k) => -(s.mantenimiento_COP ?? 0) * crece(s.alzaCostos_pct, k)));
  // El último año no se cambia nada: el sistema ya terminó.
  const cambio = (id: 'inversor' | 'bateria', costo_COP: number | undefined, periodo: number | undefined) => agrega(id, cada((k) => (costo_COP && periodo && periodo >= 1 && k < vida && k % Math.round(periodo) === 0 ? -costo_COP * (1 + (s.alzaCostos_pct ?? 0) / 100) ** k : 0)));
  const inversor = cambio('inversor', s.inversor_COP, s.inversor_anios), bateria = cambio('bateria', s.bateria_COP, s.bateria_anios);

  const quien = s.contribuyente ?? 'no-declara', t = (s.renta_pct ?? 0) / 100, pideRenta = quien !== 'no-declara';
  if (pideRenta && !(t > 0)) advertencias.push('Falta la tarifa de renta: sin ella no se cuentan los efectos en el impuesto.');
  if (quien === 'negocio' && t > 0) {
    const normal_pct = incentivos.depreciacionNormal.maxima_pct, deprecia = (pct: number) => { let falta = 100; return cada(() => { const d = Math.min(falta, pct); falta -= d; return (s.inversion_COP * d) / 100; }); };
    const normal = deprecia(normal_pct);
    agrega('rentaAhorro', cada((k) => -t * (ahorro[k] + mantenimiento[k] + inversor[k] + bateria[k])));
    agrega('depreciacion', normal.map((d) => t * d));
    referencias.push(incentivos.depreciacionNormal.referencia);
    if (con('depreciacion')) {
      const pct = Math.min(DEPRECIACION_MAXIMA_PCT, Math.max(0, s.depreciacion_pct ?? DEPRECIACION_MAXIMA_PCT));
      if ((s.depreciacion_pct ?? 0) > DEPRECIACION_MAXIMA_PCT) advertencias.push(`La depreciación acelerada va hasta ${es(DEPRECIACION_MAXIMA_PCT)} % al año. Se usó ese valor.`);
      const rapida = deprecia(pct);
      agrega('depreciacionAcelerada', rapida.map((d, k) => t * (d - normal[k])));
      referencias.push(...REF(incentivos.depreciacion.referencias));
    }
  } else if (con('depreciacion') && quien !== 'negocio') advertencias.push('La depreciación acelerada es para quien lleva contabilidad. No se contó.');

  if (con('deduccion')) {
    if (!pideRenta) advertencias.push('La deducción de renta solo le sirve a quien declara. No se contó.');
    else if (!(s.rentaLiquida_COP && s.rentaLiquida_COP > 0)) advertencias.push('Falta tu renta líquida de un año: la deducción de cada año no pasa de la mitad. No se contó.');
    else if (t > 0) {
      const { inversion_pct, topeRentaLiquida_pct } = incentivos.deduccion, reparto = Math.min(DEDUCCION_ANIOS, Math.max(1, Math.round(s.deduccion_anios ?? DEDUCCION_ANIOS)));
      const total_COP = (s.inversion_COP * inversion_pct) / 100, tope_COP = (s.rentaLiquida_COP * topeRentaLiquida_pct) / 100;
      let porRestar = 0, restado = 0;
      agrega('deduccion', cada((k) => { if (k > DEDUCCION_ANIOS) return 0; if (k <= reparto) porRestar += total_COP / reparto; const d = Math.min(porRestar, tope_COP); porRestar -= d; restado += d; return t * d; }));
      if (total_COP - restado > 1) advertencias.push(`No alcanzas a restar ${pesos(total_COP - restado)} de la deducción: el tope de cada año es ${pesos(tope_COP)}, la mitad de tu renta líquida.`);
      referencias.push(...REF(incentivos.deduccion.referencias));
    }
  }

  const flujo_COP = anios.map((k) => renglones.reduce((x, r) => x + r.valores_COP[k], 0));
  let suma = 0;
  const acumulado_COP = flujo_COP.map((f) => (suma += f)), tasa = s.descuento_pct, conTasa = tasa !== undefined && Number.isFinite(tasa) && tasa > -100;
  const vpn_COP = conTasa ? valorPresente(flujo_COP, tasa) : null, tir = tasaInterna(flujo_COP), retorno_anios = tiempoRetorno(flujo_COP);
  const retornoDescontado_anios = conTasa ? tiempoRetorno(flujo_COP.map((f, k) => f / (1 + tasa / 100) ** k)) : null;
  if (!conTasa) advertencias.push('Escribe la tasa de descuento para calcular el valor presente neto.');
  advertencias.push(...tir.advertencias);
  if (retorno_anios === null) advertencias.push(`En ${vida} años no se recupera la inversión: al final faltan ${pesos(-suma)}.`);
  else if (vpn_COP !== null && vpn_COP < 0) advertencias.push(`Se recupera la plata, pero rinde menos que el ${es(tasa!)} % que pides.`);
  if (!s.inversor_COP) advertencias.push('No está el cambio del inversor, que dura menos que los paneles. Mira su garantía.');

  const pasos: Paso[] = [
    { nombre: 'Lo que sale al comienzo', formula: 'Inversión + IVA − exclusión de IVA', valor: -flujo_COP[0], unidad: 'COP' },
    { nombre: 'Flujo del primer año', formula: renglones.filter((r) => r.valores_COP[1]).map((r) => r.nombre).join(' + ') || 'Sin movimientos', sustitucion: renglones.filter((r) => r.valores_COP[1]).map((r) => es(r.valores_COP[1], 0)).join(' + '), valor: flujo_COP[1], unidad: 'COP' },
    ...(vpn_COP === null ? [] : [{ nombre: 'Valor presente neto', formula: 'Σ flujo del año k ÷ (1 + i)^k', sustitucion: `i = ${es(tasa!)} %, ${vida} años`, valor: vpn_COP, unidad: 'COP' }]),
    ...(tir.valor === null ? [] : [{ nombre: 'Tasa interna de retorno', formula: 'La tasa que deja el valor presente en cero', valor: tir.valor, unidad: '%' }]),
    ...(retorno_anios === null ? [] : [{ nombre: 'Tiempo de retorno', formula: 'Cuando el acumulado deja de ser negativo', valor: retorno_anios, unidad: 'años' }])
  ];
  return { valor: { renglones, flujo_COP, acumulado_COP, vpn_COP, tir_pct: tir.valor, retorno_anios, retornoDescontado_anios }, pasos, advertencias, referencias };
}

export const NOMBRE_CONTRIBUYENTE: Record<Contribuyente, string> = { 'no-declara': 'No declara renta', persona: 'Declara renta, sin contabilidad', negocio: 'Negocio con contabilidad' };

/** Los supuestos con los que se calculó, para que un documento los muestre completos. */
export function supuestosEnTexto(s: SupuestosFinancieros): [string, string][] {
  const con = (i: Incentivo) => !!s.incentivos?.includes(i), quien = s.contribuyente ?? 'no-declara', declara = quien !== 'no-declara';
  const cambio = (costo_COP?: number, periodo?: number) => (costo_COP && periodo ? `${pesos(costo_COP)} cada ${es(periodo, 0)} años` : 'Sin incluir');
  return [
    ['Inversión', `${pesos(s.inversion_COP)} sin IVA${s.iva_COP ? `, más ${pesos(s.iva_COP)} de IVA` : ''}`],
    ['Ahorro del primer año', s.ahorro_COP === undefined ? 'Sin escribir' : pesos(s.ahorro_COP)],
    ['Vida y tasa de descuento', `${es(s.vida_anios, 0)} años; ${s.descuento_pct === undefined ? 'sin tasa' : `${es(s.descuento_pct)} % al año`}`],
    ['Cambios en un año', `Tarifa ${es(s.alzaTarifa_pct ?? 0)} %, costos ${es(s.alzaCostos_pct ?? 0)} %, energía de los paneles −${es(s.degradacion_pct ?? 0)} %`],
    ['Mantenimiento en un año', s.mantenimiento_COP ? pesos(s.mantenimiento_COP) : 'Sin incluir'],
    ['Cambio del inversor', cambio(s.inversor_COP, s.inversor_anios)],
    ...(s.bateria_COP ? [['Cambio de la batería', cambio(s.bateria_COP, s.bateria_anios)] as [string, string]] : []),
    ['Quién lo compra', `${NOMBRE_CONTRIBUYENTE[quien]}${declara && s.renta_pct ? `, con renta del ${es(s.renta_pct)} %` : ''}`],
    ['Incentivos', INCENTIVOS.filter((x) => con(x.id)).map((x) => x.texto).join(', ') || 'Ninguno']
  ];
}
