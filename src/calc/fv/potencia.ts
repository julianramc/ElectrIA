/** Temperatura de celda y potencia. Portado de pvlib-python 0.16.2, `pvlib/temperature.py`, `pvlib/pvsystem.py` e
 * `pvlib/inverter.py` (BSD 3, ver THIRD_PARTY.md). */

/** Coeficientes de Sandia (King y otros, 2004) según cómo va montado el panel. */
export const MONTAJES = {
  /** Estructura abierta, panel vidrio y lámina. */
  abierto: { a: -3.56, b: -0.075, deltaT_C: 3 },
  /** Estructura abierta, panel de doble vidrio. */
  abiertoDobleVidrio: { a: -3.47, b: -0.0594, deltaT_C: 3 },
  /** Pegado al techo con poco aire por detrás, doble vidrio. */
  sobreTecho: { a: -2.98, b: -0.0471, deltaT_C: 1 },
  /** Integrado en la cubierta, sin aire por detrás. */
  integrado: { a: -2.81, b: -0.0455, deltaT_C: 0 }
} as const;
export type Montaje = keyof typeof MONTAJES;

/** `viento_ms`: a 10 m de altura. */
export function temperaturaCelda_C(irradiancia_Wm2: number, ambiente_C: number, viento_ms: number, montaje: Montaje): number {
  const { a, b, deltaT_C } = MONTAJES[montaje];
  return irradiancia_Wm2 * Math.exp(a + b * viento_ms) + ambiente_C + (irradiancia_Wm2 / 1000) * deltaT_C;
}

/** Potencia DC de PVWatts. `gammaPmax_pct`: cambio de la potencia por °C, negativo. */
export const potenciaDC_W = (efectiva_Wm2: number, celda_C: number, pico_W: number, gammaPmax_pct: number) =>
  Math.max(0, (efectiva_Wm2 / 1000) * pico_W * (1 + (gammaPmax_pct / 100) * (celda_C - 25)));

/** Potencia AC de PVWatts antes del límite del inversor: rendimiento según la carga.
 * `rendimiento_pct`: el nominal (ponderado) de la ficha del inversor. */
export function acSinRecorte_W(dc_W: number, nominalAC_W: number, rendimiento_pct: number): number {
  if (dc_W <= 0 || nominalAC_W <= 0) return 0;
  const nominal = rendimiento_pct / 100;
  const carga = dc_W / (nominalAC_W / nominal);
  return Math.max(0, (nominal / 0.9637) * (-0.0162 * carga - 0.0059 / carga + 0.9858) * dc_W);
}

/** Lo que entrega el inversor: recorta en su potencia nominal. */
export const potenciaAC_W = (dc_W: number, nominalAC_W: number, rendimiento_pct: number) =>
  Math.min(Math.max(0, nominalAC_W), acSinRecorte_W(dc_W, nominalAC_W, rendimiento_pct));

/** Viento a otra altura con la ley de potencia de Hellmann (`windspeed_powerlaw` en `pvlib/atmosphere.py`). El exponente, 0,219, es el que
 * midió Sandia para sus campos de prueba, los mismos de los coeficientes de temperatura (Menicucci y Hall, 1985, SAND84-2530). */
export const EXPONENTE_VIENTO = 0.219;
export const vientoAAltura_ms = (viento_ms: number, medido_m: number, pedido_m: number) => viento_ms * (pedido_m / medido_m) ** EXPONENTE_VIENTO;

/** Suma de pérdidas que se multiplican entre sí, no se suman (`pvwatts_losses`). */
export const perdidasTotales_pct = (perdidas_pct: number[]) => (1 - perdidas_pct.reduce((p, x) => p * (1 - x / 100), 1)) * 100;
