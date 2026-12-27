import type { Resultado } from '../resultado';
import { numeroEs } from '../numeroEs';
import { PV_DEFAULTS } from '../solar';
import { simularAnio } from './anio';
import type { DatosSolares } from './datosSolares';
import { sistemaFvDe } from './proyecto';

/** Solar sin abrir un proyecto: cuánto da un sistema en una ciudad y cuántos paneles hacen falta para un consumo. Es la misma simulación hora por
 * hora de la página Solar, con sus valores de partida: paneles sobre el techo, 10° al sur y las pérdidas de PVWatts. */

const SUPUESTO = 'Supone paneles sobre el techo, a 10° mirando al sur y sin sombras. Se cambia en la página Solar fotovoltaica.';
const es = (n: number, d = 0) => numeroEs(n, d);

export interface EnergiaRapida { anual_kWh: number; mensual_kWh: number; peorMes_kWh: number; especifico_kWhkWp: number }

export function energiaDeSistema(d: DatosSolares, pico_kW: number): Resultado<EnergiaRapida | null> {
  if (!(pico_kW > 0) || !Number.isFinite(pico_kW)) return { valor: null, pasos: [], advertencias: ['Escribe una potencia mayor que cero, en kWp.'], referencias: [] };
  const r = simularAnio(d, sistemaFvDe(PV_DEFAULTS, pico_kW, pico_kW / PV_DEFAULTS.dcAcRatio)), v = r.valor;
  if (!v) return { ...r, valor: null };
  return { ...r, valor: { anual_kWh: v.ac_kWh, mensual_kWh: v.ac_kWh / 12, peorMes_kWh: Math.min(...v.mensual_kWh), especifico_kWhkWp: v.especifico_kWhkWp }, advertencias: [...r.advertencias, SUPUESTO] };
}

export interface SistemaParaConsumo { pico_kW: number; paneles: number; anual_kWh: number }

/** La potencia que en un año genera lo mismo que se consume. No dice nada de cuánto se aprovecha en el momento: eso es la simulación con consumo. */
export function sistemaParaConsumo(d: DatosSolares, consumo_kWhMes: number, panel_W: number): Resultado<SistemaParaConsumo | null> {
  if (!(consumo_kWhMes > 0) || !(panel_W > 0)) return { valor: null, pasos: [], advertencias: ['Escribe el consumo del mes y la potencia del panel, mayores que cero.'], referencias: [] };
  const uno = energiaDeSistema(d, 1);
  if (!uno.valor) return { ...uno, valor: null };
  const anual_kWh = consumo_kWhMes * 12, exacta_kW = anual_kWh / uno.valor.especifico_kWhkWp, paneles = Math.ceil((exacta_kW * 1000) / panel_W - 1e-9), pico_kW = (paneles * panel_W) / 1000;
  return {
    valor: { pico_kW, paneles, anual_kWh: pico_kW * uno.valor.especifico_kWhkWp },
    pasos: [
      { nombre: 'Consumo del año', formula: 'consumo del mes × 12', sustitucion: `${es(consumo_kWhMes, 1)} × 12`, valor: anual_kWh, unidad: 'kWh' },
      { nombre: 'Lo que da 1 kWp en este sitio', formula: 'simulación hora por hora del año típico', valor: uno.valor.especifico_kWhkWp, unidad: 'kWh/kWp' },
      { nombre: 'Potencia necesaria', formula: 'consumo ÷ producción de 1 kWp', sustitucion: `${es(anual_kWh)} ÷ ${es(uno.valor.especifico_kWhkWp)}`, valor: exacta_kW, unidad: 'kWp' },
      { nombre: 'Paneles', formula: 'potencia ÷ potencia del panel, hacia arriba', sustitucion: `${es(exacta_kW * 1000)} ÷ ${es(panel_W)}`, valor: paneles, unidad: 'paneles' }
    ],
    advertencias: [SUPUESTO, 'Iguala la energía del año. Lo que sobra de día y se compra de noche se paga con las reglas de la CREG 174: eso se ve en la página Solar.'],
    referencias: uno.referencias
  };
}
