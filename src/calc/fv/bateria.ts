import type { Resultado } from '../resultado';

/** Reparto hora por hora de la energía entre los paneles, el consumo, la batería y la red. Es un balance propio, sin código portado: la
 * batería solo guarda lo que sobra de los paneles, como el control por defecto de SAM (NREL/TP-6A20-68614), y lo entrega en cuanto falta. */

export interface BateriaFv {
  /** Nominal, la de la placa. */
  capacidad_kWh: number;
  /** Cuánto de la capacidad se usa. */
  descarga_pct: number;
  /** Ida y vuelta: lo que se recupera de cada kWh guardado, con el inversor de la batería incluido. */
  rendimiento_pct: number;
  /** La mayor potencia con que carga y descarga. */
  potencia_kW: number;
}

/** Sistema residencial representativo del NREL (ATB 2024): 5 kW, 12,5 kWh y 85 %. La descarga, de 95 a 15 %, es la del ejemplo de ion de
 * litio de NREL/TP-6A20-68614, tabla 1. Son puntos de partida: el usuario escribe los de la ficha técnica. */
export const BATERIA_INICIAL: BateriaFv = { capacidad_kWh: 12.5, descarga_pct: 80, rendimiento_pct: 85, potencia_kW: 5 };

export interface Flujos {
  generado_kWh: number;
  consumo_kWh: number;
  /** De los paneles al consumo en la misma hora. */
  directo_kWh: number;
  /** Lo que entra a la batería y lo que sale, medidos por fuera de ella. */
  cargado_kWh: number;
  descargado_kWh: number;
  perdido_kWh: number;
  /** Diferencia entre lo guardado al final y al comienzo del año. */
  quedaEnBateria_kWh: number;
  /** Lo que sobra: va a la red o, sin red, se pierde. */
  sobra_kWh: number;
  /** Lo que falta: viene de la red o, sin red, queda sin servicio. */
  falta_kWh: number;
  /** Parte de lo generado que se usa en el sitio. */
  autoconsumo_pct: number;
  /** Parte del consumo que cubren los paneles, con la batería. */
  cubierto_pct: number;
  horasConFalta: number;
  sobra_W: Float64Array;
  falta_W: Float64Array;
}

const fuera = (x: number, min: number, max: number) => !(x >= min && x <= max);

/** Qué tiene mal la batería; ausente si sirve. */
export function bateriaMala(b: BateriaFv): string | undefined {
  if (!(Number.isFinite(b.capacidad_kWh) && b.capacidad_kWh >= 0)) return 'La capacidad de la batería va de cero en adelante.';
  if (!(Number.isFinite(b.potencia_kW) && b.potencia_kW >= 0)) return 'La potencia de la batería va de cero en adelante.';
  if (fuera(b.descarga_pct, 0, 100)) return 'La profundidad de descarga va de 0 a 100 %.';
  if (!(b.rendimiento_pct > 0 && b.rendimiento_pct <= 100)) return 'El rendimiento de la batería es mayor que 0 y hasta 100 %.';
  return undefined;
}

/** Una pasada por la serie, con la batería empezando en `guardado_kWh` de energía útil. */
function pasada(gen_W: ArrayLike<number>, consumo_W: ArrayLike<number>, paso_h: number, b: BateriaFv | undefined, inicio_kWh: number): Flujos & { fin_kWh: number } {
  const n = gen_W.length, sobra_W = new Float64Array(n), falta_W = new Float64Array(n);
  const util_Wh = b ? b.capacidad_kWh * 10 * b.descarga_pct : 0, max_W = b ? b.potencia_kW * 1000 : 0;
  const medio = b ? Math.sqrt(b.rendimiento_pct / 100) : 1; // la mitad de la pérdida al entrar y la otra al salir
  let guardado = Math.min(inicio_kWh * 1000, util_Wh), generado = 0, consumo = 0, directo = 0, cargado = 0, descargado = 0, sobra = 0, falta = 0, horasConFalta = 0;
  for (let i = 0; i < n; i++) {
    const neto = gen_W[i] - consumo_W[i];
    generado += gen_W[i];
    consumo += consumo_W[i];
    directo += Math.min(gen_W[i], consumo_W[i]);
    if (neto > 0) {
      const entra = Math.min(neto, max_W, (util_Wh - guardado) / medio / paso_h);
      guardado += entra * medio * paso_h;
      cargado += entra;
      sobra += sobra_W[i] = neto - entra;
    } else if (neto < 0) {
      const sale = Math.min(-neto, max_W, (guardado * medio) / paso_h);
      guardado = Math.max(0, guardado - (sale / medio) * paso_h);
      descargado += sale;
      falta += falta_W[i] = -neto - sale;
      if (falta_W[i] > 1e-6) horasConFalta += paso_h;
    }
  }
  const kWh = paso_h / 1000, fin_kWh = guardado / 1000, queda = fin_kWh - Math.min(inicio_kWh, util_Wh / 1000);
  return {
    generado_kWh: generado * kWh, consumo_kWh: consumo * kWh, directo_kWh: directo * kWh, cargado_kWh: cargado * kWh, descargado_kWh: descargado * kWh,
    perdido_kWh: (cargado - descargado) * kWh - queda, quedaEnBateria_kWh: queda, sobra_kWh: sobra * kWh, falta_kWh: falta * kWh,
    autoconsumo_pct: generado > 0 ? 100 * (1 - sobra / generado) : 0, cubierto_pct: consumo > 0 ? 100 * (1 - falta / consumo) : 0,
    horasConFalta, sobra_W, falta_W, fin_kWh
  };
}

/** El año de un sistema con batería o sin ella. La batería empieza con lo que le quedó de una primera pasada, para que el año no gane ni
 * pierda energía por cómo arrancó. */
export function repartirEnergia(gen_W: ArrayLike<number>, consumo_W: ArrayLike<number>, paso_h: number, bateria?: BateriaFv): Flujos {
  const b = bateria && bateria.capacidad_kWh > 0 && bateria.potencia_kW > 0 ? bateria : undefined;
  const inicio = b ? pasada(gen_W, consumo_W, paso_h, b, 0).fin_kWh : 0;
  const { fin_kWh: _fin, ...flujos } = pasada(gen_W, consumo_W, paso_h, b, inicio);
  return flujos;
}

export interface AisladoPedido {
  consumoDia_kWh: number;
  autonomia_dias: number;
  descarga_pct: number;
  rendimiento_pct: number;
}

const es = (x: number, d = 2) => x.toLocaleString('es-CO', { maximumFractionDigits: d });

/** La batería que atiende el consumo de varios días sin sol. Solo cuenta la pérdida de salida, porque ya está cargada. */
export function capacidadAislado({ consumoDia_kWh, autonomia_dias, descarga_pct, rendimiento_pct }: AisladoPedido): Resultado<number | null> {
  const malo = !(consumoDia_kWh > 0) ? 'Falta el consumo de un día.'
    : !(autonomia_dias > 0 && autonomia_dias <= 30) ? 'Los días de autonomía van de más de 0 a 30.'
      : !(descarga_pct > 0 && descarga_pct <= 100) ? 'La profundidad de descarga es mayor que 0 y hasta 100 %.'
        : !(rendimiento_pct > 0 && rendimiento_pct <= 100) ? 'El rendimiento de la batería es mayor que 0 y hasta 100 %.' : undefined;
  if (malo) return { valor: null, pasos: [], advertencias: [malo], referencias: [] };
  const entrega_kWh = consumoDia_kWh * autonomia_dias, salida = Math.sqrt(rendimiento_pct / 100), valor = entrega_kWh / ((descarga_pct / 100) * salida);
  return {
    valor,
    pasos: [
      { nombre: 'Energía que debe entregar', formula: 'Consumo del día · días de autonomía', sustitucion: `${es(consumoDia_kWh)} · ${es(autonomia_dias)}`, valor: entrega_kWh, unidad: 'kWh' },
      { nombre: 'Rendimiento de salida', formula: '√(rendimiento de ida y vuelta)', sustitucion: `√${es(rendimiento_pct / 100)}`, valor: salida, unidad: '' },
      { nombre: 'Capacidad nominal', formula: 'Energía ÷ (profundidad de descarga · rendimiento de salida)', sustitucion: `${es(entrega_kWh)} ÷ (${es(descarga_pct / 100)} · ${es(salida, 3)})`, valor, unidad: 'kWh' }
    ],
    advertencias: [],
    referencias: []
  };
}
