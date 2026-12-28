import type { Resultado } from '../resultado';
import { bateriaMala, capacidadAislado, repartirEnergia, type BateriaFv, type Flujos } from './bateria';
import { consumoHorario_W, consumoMalo, type ConsumoFv } from './consumo';
import { abrirDatosSolares, type DatosSolares } from './datosSolares';
import { numeroEs } from '../numeroEs';
import type { ConexionBateria } from './proteccionBateria';

/** El año del sistema solar con el consumo del sitio y, si tiene, su batería: cuánto se usa, cuánto sobra y cuánto falta. */

export interface AlmacenamientoFv {
  consumo: ConsumoFv;
  bateria?: BateriaFv;
  /** Cómo se conecta la batería y lo que dice su ficha técnica. */
  conexion?: ConexionBateria;
  /** Sistema aislado: lo que falta queda sin servicio y lo que sobra se pierde. */
  aislado?: boolean;
  /** Días sin sol que debe cubrir la batería de un sistema aislado. */
  autonomia_dias?: number;
}

export interface AnioConConsumo extends Flujos {
  /** Enero a diciembre, en hora legal. */
  mensualFalta_kWh: number[];
  mensualSobra_kWh: number[];
  /** Solo en aislados: la batería para los días de autonomía, y los paneles que cubren el mes de menos sol. */
  bateriaNecesaria_kWh?: number;
  panelesNecesarios_kWp?: number;
}

const num = (x: number, d = 0) => numeroEs(x, d);
const falta = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias: [] });

/** `ac_W`: la potencia del año simulado (AnioFv.ac_W), de `pico_kW` de paneles, con los mismos datos. */
export function simularConsumo(d: DatosSolares, ac_W: Float64Array, pico_kW: number, a: AlmacenamientoFv): Resultado<AnioConConsumo | null> {
  const { serie: s, error } = abrirDatosSolares(d);
  if (!s) return falta(error);
  const malo = consumoMalo(a.consumo) ?? (a.bateria && bateriaMala(a.bateria));
  if (malo) return falta(malo);
  if (ac_W.length !== s.n) return falta('La energía de los paneles no es del mismo año de datos.');

  const paso_h = s.paso_ms / 3600000, f = repartirEnergia(ac_W, consumoHorario_W(a.consumo, s, d.zona_h), paso_h, a.bateria);
  const mensualFalta_kWh = new Array<number>(12).fill(0), mensualSobra_kWh = new Array<number>(12).fill(0), generado = new Array<number>(12).fill(0), horas = new Array<number>(12).fill(0);
  for (let i = 0; i < s.n; i++) {
    const mes = new Date(s.inicio_ms + i * s.paso_ms + d.zona_h * 3600000).getUTCMonth();
    mensualFalta_kWh[mes] += (f.falta_W[i] * paso_h) / 1000;
    mensualSobra_kWh[mes] += (f.sobra_W[i] * paso_h) / 1000;
    generado[mes] += (ac_W[i] * paso_h) / 1000;
    horas[mes] += paso_h;
  }
  const valor: AnioConConsumo = { ...f, mensualFalta_kWh, mensualSobra_kWh };
  const pasos = [
    { nombre: 'Consumo del año', formula: 'Consumo del mes · 12', sustitucion: `${num(a.consumo.mensual_kWh, 1)} · 12`, valor: f.consumo_kWh, unidad: 'kWh' },
    { nombre: 'De los paneles, en el momento', formula: 'Σ mínimo(generación, consumo) · Δt', valor: f.directo_kWh, unidad: 'kWh' },
    ...(a.bateria ? [
      { nombre: 'Entra a la batería', formula: 'Σ mínimo(lo que sobra, potencia de la batería, espacio libre) · Δt', valor: f.cargado_kWh, unidad: 'kWh' },
      { nombre: 'Sale de la batería', formula: 'Σ mínimo(lo que falta, potencia de la batería, lo guardado) · Δt', valor: f.descargado_kWh, unidad: 'kWh' }
    ] : []),
    { nombre: 'Consumo cubierto', formula: '(De los paneles + de la batería) ÷ consumo', sustitucion: `(${num(f.directo_kWh)} + ${num(f.descargado_kWh)}) ÷ ${num(f.consumo_kWh)}`, valor: f.cubierto_pct, unidad: '%' },
    { nombre: 'Autoconsumo', formula: '1 − lo que sobra ÷ lo generado', sustitucion: `1 − ${num(f.sobra_kWh)} ÷ ${num(f.generado_kWh)}`, valor: f.autoconsumo_pct, unidad: '%' }
  ];
  const advertencias: string[] = [];
  if (a.aislado) {
    const dia_kWh = f.consumo_kWh / ((s.n * paso_h) / 24), b = a.bateria;
    if (!b || !(b.capacidad_kWh > 0)) advertencias.push('Un sistema sin red necesita batería: sin ella no hay energía de noche.');
    if (b) {
      const cap = capacidadAislado({ consumoDia_kWh: dia_kWh, autonomia_dias: a.autonomia_dias ?? AUTONOMIA_INICIAL_DIAS, descarga_pct: b.descarga_pct, rendimiento_pct: b.rendimiento_pct });
      advertencias.push(...cap.advertencias);
      if (cap.valor !== null) {
        valor.bateriaNecesaria_kWh = cap.valor;
        pasos.push(...cap.pasos.map((p) => ({ ...p, sustitucion: p.sustitucion ?? '' })));
        if (b.capacidad_kWh < cap.valor * 0.995) advertencias.push(`Para ${num(a.autonomia_dias ?? AUTONOMIA_INICIAL_DIAS, 1)} días sin sol hacen falta ${num(cap.valor, 1)} kWh de batería y hay ${num(b.capacidad_kWh, 1)}.`);
      }
      // Cada mes consume lo mismo por día: manda el de menos generación por día. Supone que toda la energía pasa por la batería.
      const peor = Math.min(...generado.map((g, i) => g / (horas[i] / 24)));
      if (peor > 0 && pico_kW > 0) {
        valor.panelesNecesarios_kWp = (pico_kW * dia_kWh) / (peor * (b.rendimiento_pct / 100));
        pasos.push({
          nombre: 'Paneles para el mes de menos sol', formula: 'Consumo del día ÷ (energía de 1 kWp en un día de ese mes · rendimiento de la batería)',
          sustitucion: `${num(dia_kWh, 2)} ÷ (${num(peor / pico_kW, 2)} · ${num(b.rendimiento_pct / 100, 2)})`, valor: valor.panelesNecesarios_kWp, unidad: 'kWp'
        });
      }
    }
    if (f.falta_kWh > 0.001 * f.consumo_kWh) advertencias.push(`Quedan ${num(f.falta_kWh)} kWh sin servicio en el año, repartidos en ${num(f.horasConFalta)} horas. Hacen falta más paneles o más batería.`);
  }
  return {
    valor, pasos, advertencias,
    referencias: [
      { norma: `${d.fuente} ${d.version}`, numeral: d.tipo === 'tipico' ? `Año típico (${d.conjunto})` : `Año real ${d.conjunto}`, edicion: 'National Laboratory of the Rockies' },
      ...(a.consumo.curva ? [] : [{ norma: 'Hernández y Carrillo, U. Distrital', numeral: 'Tabla IV, curva de 19 casas de Bogotá', edicion: '2017' }]),
      ...(a.bateria ? [{ norma: 'NREL ATB', numeral: 'Batería residencial, valores de partida', edicion: '2024' }] : [])
    ]
  };
}

/** Punto de partida; lo decide quien diseña. */
export const AUTONOMIA_INICIAL_DIAS = 2;
