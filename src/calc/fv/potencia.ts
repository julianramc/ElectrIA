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

/** Potencia AC de PVWatts: rendimiento según la carga y recorte en la potencia nominal.
 * `rendimiento_pct`: el nominal (ponderado) de la ficha del inversor. */
export function potenciaAC_W(dc_W: number, nominalAC_W: number, rendimiento_pct: number): number {
  if (dc_W <= 0 || nominalAC_W <= 0) return 0;
  const nominal = rendimiento_pct / 100;
  const carga = dc_W / (nominalAC_W / nominal);
  const rendimiento = (nominal / 0.9637) * (-0.0162 * carga - 0.0059 / carga + 0.9858);
  return Math.max(0, Math.min(nominalAC_W, rendimiento * dc_W));
}

/** Suma de pérdidas que se multiplican entre sí, no se suman (`pvwatts_losses`). */
export const perdidasTotales_pct = (perdidas_pct: number[]) => (1 - perdidas_pct.reduce((p, x) => p * (1 - x / 100), 1)) * 100;
