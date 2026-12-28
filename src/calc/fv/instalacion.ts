import type { Project } from '../../types';
import { numeroEs } from '../numeroEs';
import { acConnection } from '../solar';
import { bateriaDe } from '../../model/bateriaProyecto';
import { conductor } from '../co/conductores';
import { disenoFv } from './proyecto';

/** El sistema del proyecto contado para quien lo va a instalar: qué guía le sirve y sus números, para leerlos junto a los pasos.
 * No calcula nada: todo sale del diseño que ya muestra la página Solar. */

export interface NumeroInstalacion { nombre: string; valor: string }
export interface InstalacionFv { guia: 'solar-red' | 'solar-aislado' | 'solar-hibrido'; numeros: NumeroInstalacion[] }

const n = (x: number, d = 1) => numeroEs(x, d);

/** `conexion`: el breaker y el cable del unifilar, si ya se pueden armar. Sin paneles no hay nada que instalar. */
export function instalacionFv(p: Project, conexion?: string): InstalacionFv | undefined {
  const { pv, r } = disenoFv(p), a = pv.almacenamiento, b = a?.bateria;
  if (!r.panels || !r.inverters) return undefined;
  const cc = b && bateriaDe(p)?.resultado.valor?.cc;
  const kW = r.inverters * pv.inverter.acKw, red = acConnection(pv, p.voltageV, p);
  return {
    guia: a?.aislado ? 'solar-aislado' : b ? 'solar-hibrido' : 'solar-red',
    numeros: [
      { nombre: 'Paneles', valor: `${r.panels} de ${n(pv.panel.pmaxW, 0)} W, en ${r.strings === 1 ? 'una cadena' : `${r.strings} cadenas`} de ${r.perString} en serie: ${n(r.kwp)} kWp` },
      { nombre: 'Voltaje al medir cada cadena', valor: `cerca de ${n(r.perString * pv.panel.vocV, 0)} V; a ${n(pv.tMinC, 0)} °C llega a ${n(r.perString * r.vocColdV, 0)} V, y el inversor aguanta ${n(pv.inverter.maxDcV, 0)} V` },
      { nombre: 'Corriente de cada cadena', valor: `${n(pv.panel.impA)} A con sol pleno; en cortocircuito, ${n(pv.panel.iscA)} A` },
      { nombre: 'Inversor', valor: `${r.inverters === 1 ? '' : `${r.inverters} de `}${n(pv.inverter.acKw)} kW. ${red.text}` },
      { nombre: 'Salida de alterna', valor: `${n(r.acCurrentA)} A en total${kW > 0 && r.acBreakerA ? `, breaker de ${r.acBreakerA} A` : ''}` },
      ...(conexion ? [{ nombre: 'Conexión al tablero', valor: conexion }] : []),
      ...(b ? [{ nombre: 'Batería', valor: `${n(b.capacidad_kWh)} kWh, ${n(b.potencia_kW)} kW, con descarga hasta el ${n(b.descarga_pct, 0)} %` }] : []),
      ...(cc ? [{ nombre: 'Protección de la batería', valor: `${n(cc.proteccion_A, 0)} A, para corriente continua, con dos conductores de ${cc.calibre} ${conductor(cc.calibre)!.unidad} en cobre` }] : [])
    ]
  };
}
