import type { Project } from '../../types';
import type { Resultado } from '../resultado';
import { liquidarAnio, tarifaIncompleta, type LiquidacionAnio, type TarifaCreg } from '../co/creg174';
import { DEFAULT_INVERTER, PV_DEFAULTS, sizePv, type PvResult, type PvSystem, type TarifaProyecto } from '../solar';
import { esTrifilar } from '../sistema';
import { simularAnio, type AnioFv, type SistemaFv } from './anio';
import { abrirDatosSolares, resumenRadiacion, type DatosSolares } from './datosSolares';
import { analisisFinanciero, FINANZAS_INICIAL, type Finanzas, type SupuestosFinancieros } from './financiero';
import { simularConsumo, type AnioConConsumo } from './flujos';
import type { Montaje } from './potencia';

/** El sistema solar del proyecto, dimensionado y con su energía del año si ya tiene datos del sitio. Todo lo que muestre el sistema
 * (página, reporte, resumen, cantidades) sale de aquí, para que diga lo mismo en todas partes. */

/** Orientación de partida para un proyecto que no ha escrito la suya. Se cambia en la página. */
export const PLANO_INICIAL = { inclinacion_deg: 10, azimut_deg: 180 } as const;
export const MONTAJE_INICIAL = 'sobreTecho' as const;
export const NOMBRE_MONTAJE: Record<Montaje, string> = {
  sobreTecho: 'Sobre el techo', abierto: 'Estructura abierta', abiertoDobleVidrio: 'Abierta, doble vidrio', integrado: 'Integrado al techo'
};

/** Inversor residencial genérico para redes 120/240 V, mientras se escribe el de la ficha técnica. */
const INVERSOR_RESIDENCIAL = { ...DEFAULT_INVERTER, name: 'Inversor de cadena (genérico)', acKw: 5, maxDcV: 600, mpptMinV: 100, mpptMaxV: 550, mppts: 2, maxInputA: 20, efficiencyPct: 97, phases: 1 as const };

/** Punto de partida en Colombia: ni tarifa ni factor de emisión, que cambian y los escribe el usuario. */
function inicialDe(p: Project): PvSystem {
  if (p.perfil !== 'co') return PV_DEFAULTS;
  const v = p.radiacion && resumenRadiacion(p.radiacion).valor;
  return {
    ...PV_DEFAULTS, tariff: undefined, gridKgPerKwh: 0,
    ...(esTrifilar(p) ? { targetKwp: 5, inverter: INVERSOR_RESIDENCIAL } : {}),
    ...(v ? { tMinC: v.ambienteMin_C, tMaxC: v.ambienteMax_C, tAvgC: v.ambienteDia_C } : {})
  };
}

/** El sistema del proyecto con los valores que falten. */
export function pvDe(p: Project): PvSystem {
  const inicial = inicialDe(p);
  return { ...inicial, ...p.pv, panel: { ...inicial.panel, ...p.pv?.panel }, inverter: { ...inicial.inverter, ...p.pv?.inverter } };
}

export const sistemaFvDe = (pv: PvSystem, pico_kW: number, nominalAC_kW: number): SistemaFv => ({
  plano: { inclinacion_deg: pv.inclinacion_deg ?? PLANO_INICIAL.inclinacion_deg, azimut_deg: pv.azimut_deg ?? PLANO_INICIAL.azimut_deg },
  montaje: pv.montaje ?? MONTAJE_INICIAL, pico_W: pico_kW * 1000, gammaPmax_pct: pv.panel.gammaPmaxPct, perdidas_pct: pv.perdidas_pct,
  nominalAC_W: nominalAC_kW * 1000, rendimientoInversor_pct: pv.inverter.efficiencyPct
});

export interface DisenoFv {
  pv: PvSystem;
  r: PvResult;
  /** La energía del año; ausente si el proyecto no tiene datos del sitio. */
  anio?: Resultado<AnioFv | null>;
  /** El año con el consumo del sitio y su batería; ausente si no se ha escrito el consumo. */
  flujos?: Resultado<AnioConConsumo | null>;
  /** Colombia, conectado a la red y con el consumo escrito: la factura con y sin paneles (CREG 174). */
  liquidacion?: Resultado<LiquidacionAnio | null>;
  /** Colombia, con el costo del sistema escrito: si se paga. */
  finanzas?: Resultado<Finanzas | null>;
  /** Si `r` trae energía que se pueda mostrar: calculada con el sitio o, fuera de Colombia, estimada con las horas de sol pico escritas. */
  hayEnergia: boolean;
}

/** La tarifa para la CREG 174. Un proyecto que ya tenía su tarifa por kWh la conserva como CUv. */
export const tarifaCregDe = (pv: PvSystem): TarifaProyecto => ({ ...pv.tarifaCreg, cuv_COPkWh: pv.tarifaCreg?.cuv_COPkWh ?? pv.tariff });

/** Lo que el usuario escribió, lo de partida en lo demás y el ahorro de la liquidación si no escribió otro. */
export const supuestosDe = (pv: PvSystem, liquidacion?: Resultado<LiquidacionAnio | null>): SupuestosFinancieros => ({
  inversion_COP: 0, ...FINANZAS_INICIAL, ...pv.finanzas, ahorro_COP: pv.finanzas?.ahorro_COP ?? liquidacion?.valor?.ahorro_COP
});

function liquidar(d: DatosSolares, pv: PvSystem, f: AnioConConsumo, capacidadAC_kW: number): Resultado<LiquidacionAnio | null> {
  const t = tarifaCregDe(pv), malo = tarifaIncompleta(t, capacidadAC_kW), { serie } = abrirDatosSolares(d);
  if (malo || !serie) return { valor: null, pasos: [], advertencias: malo ? [malo] : [], referencias: [] };
  return liquidarAnio({ importa_W: f.falta_W, exporta_W: f.sobra_W, inicio_ms: serie.inicio_ms, paso_ms: serie.paso_ms, zona_h: d.zona_h, consumo_kWh: f.consumo_kWh }, capacidadAC_kW, t as TarifaCreg & { bolsa_COPkWh: number });
}

const calculados = new WeakMap<Project, DisenoFv>();

export function disenoFv(p: Project): DisenoFv {
  let d = calculados.get(p);
  if (!d) calculados.set(p, d = calcular(p));
  return d;
}

function calcular(p: Project): DisenoFv {
  const pv = pvDe(p), { supplySystem, radiacion } = p;
  if (!radiacion) {
    // En Colombia no hay horas de sol pico de partida: sin los datos del sitio no se dimensiona por energía.
    const falta = p.perfil === 'co' && pv.mode === 'energy';
    const r = sizePv(falta ? { ...pv, dailyKwh: 0 } : pv, p.voltageV, { supplySystem });
    return { pv, r: falta ? { ...r, status: 'bad', notes: ['Elige la ciudad en «Radiación del sitio» para dimensionar por energía'] } : r, hayEnergia: p.perfil !== 'co' };
  }
  // Lo que da 1 kWp en este sitio, para dimensionar por energía.
  const unitario = simularAnio(radiacion, sistemaFvDe(pv, 1, 1 / pv.dcAcRatio)).valor;
  const r = sizePv(pv, p.voltageV, { supplySystem, kWhPorKwpDia: unitario?.diario_kWh });
  const anio = r.kwp > 0 ? simularAnio(radiacion, sistemaFvDe(pv, r.kwp, r.inverters * pv.inverter.acKw)) : undefined;
  const v = anio?.valor;
  if (!v) return { pv, r, anio, hayEnergia: false };
  const a = pv.almacenamiento, flujos = a && a.consumo.mensual_kWh > 0 ? simularConsumo(radiacion, v.ac_W, r.kwp, a) : undefined;
  // Con el consumo escrito, el ahorro es solo lo que se deja de comprar: lo que va a la red se paga con otras reglas. Sin red no hay qué comprar.
  const evitado_kWh = a?.aislado ? undefined : flujos?.valor ? flujos.valor.consumo_kWh - flujos.valor.falta_kWh : v.ac_kWh;
  const liquidacion = p.perfil === 'co' && a && !a.aislado && flujos?.valor ? liquidar(radiacion, pv, flujos.valor, r.inverters * pv.inverter.acKw) : undefined;
  const finanzas = p.perfil === 'co' && pv.finanzas?.inversion_COP ? analisisFinanciero(supuestosDe(pv, liquidacion)) : undefined;
  return {
    pv, anio, flujos, liquidacion, finanzas, hayEnergia: true,
    r: {
      ...r, dailyKwh: v.diario_kWh, annualKwh: v.ac_kWh, specificYield: v.especifico_kWhkWp, prPct: v.pr_pct,
      savings: liquidacion?.valor?.ahorro_COP ?? (pv.tariff === undefined || evitado_kWh === undefined ? undefined : evitado_kWh * pv.tariff), co2Tonnes: (v.ac_kWh * pv.gridKgPerKwh) / 1000
    }
  };
}
