import type { Sol } from './posicionSolar';

/** Irradiancia sobre el plano del panel. Portado de pvlib-python 0.16.2, `pvlib/irradiance.py`,
 * `pvlib/atmosphere.py` y `pvlib/iam.py` (BSD 3, ver THIRD_PARTY.md). */

export interface Plano {
  /** 0 = acostado, 90 = vertical. */
  inclinacion_deg: number;
  /** Hacia dónde mira el panel, desde el norte: 90 = este, 180 = sur. */
  azimut_deg: number;
}

export interface Irradiancia {
  /** Global sobre el plano horizontal. */
  ghi_Wm2: number;
  /** Directa sobre un plano que mira al sol. */
  dni_Wm2: number;
  /** Difusa sobre el plano horizontal. */
  dhi_Wm2: number;
}

export interface IrradianciaPlano {
  incidencia_deg: number;
  directa_Wm2: number;
  difusaCielo_Wm2: number;
  difusaSuelo_Wm2: number;
  global_Wm2: number;
}

const RAD = Math.PI / 180;
const sen = (g: number) => Math.sin(g * RAD);
const cos = (g: number) => Math.cos(g * RAD);

/** Radiación fuera de la atmósfera (Spencer, 1971). `dia`: 1 a 366. */
export function extraterrestre_Wm2(dia: number): number {
  const b = (2 * Math.PI / 365) * (dia - 1);
  return 1366.1 * (1.00011 + 0.034221 * Math.cos(b) + 0.00128 * Math.sin(b) + 0.000719 * Math.cos(2 * b) + 0.000077 * Math.sin(2 * b));
}

/** Masa de aire relativa (Kasten y Young, 1989). Sin valor con el sol bajo el horizonte. */
export const masaDeAire = (cenitAparente_deg: number): number | undefined =>
  cenitAparente_deg > 90 ? undefined : 1 / (cos(cenitAparente_deg) + 0.50572 * (96.07995 - cenitAparente_deg) ** -1.6364);

/** Coseno del ángulo entre el sol y la normal del panel. */
export const proyeccion = (p: Plano, s: Sol) => Math.max(-1, Math.min(1,
  cos(p.inclinacion_deg) * cos(s.cenitAparente_deg) + sen(p.inclinacion_deg) * sen(s.cenitAparente_deg) * cos(s.azimut_deg - p.azimut_deg)));

/** Perez y otros (1990), coeficientes "all sites composite". Una fila por rango de claridad del cielo. */
const CLARIDAD = [1.065, 1.23, 1.5, 1.95, 2.8, 4.5, 6.2];
const PEREZ = [
  [-0.008, 0.588, -0.062, -0.06, 0.072, -0.022],
  [0.13, 0.683, -0.151, -0.019, 0.066, -0.029],
  [0.33, 0.487, -0.221, 0.055, -0.064, -0.026],
  [0.568, 0.187, -0.295, 0.109, -0.152, -0.014],
  [0.873, -0.392, -0.362, 0.226, -0.462, 0.001],
  [1.132, -1.237, -0.412, 0.288, -0.823, 0.056],
  [1.06, -1.6, -0.359, 0.264, -1.127, 0.131],
  [0.678, -0.327, -0.25, 0.156, -1.377, 0.251]
];

/** Difusa del cielo sobre el panel con el modelo de Perez: brillo alrededor del sol y en el horizonte. */
export function difusaPerez_Wm2(p: Plano, irr: Irradiancia, extra_Wm2: number, s: Sol): number {
  const am = masaDeAire(s.cenitAparente_deg);
  if (am === undefined || irr.dhi_Wm2 <= 0) return 0;
  const z = s.cenitAparente_deg * RAD, k = 1.041 * z ** 3;
  const brillo = irr.dhi_Wm2 * am / extra_Wm2;
  const claridad = ((irr.dhi_Wm2 + irr.dni_Wm2) / irr.dhi_Wm2 + k) / (1 + k);
  const c = PEREZ[CLARIDAD.filter((x) => claridad >= x).length];
  const f1 = Math.max(0, c[0] + c[1] * brillo + c[2] * z);
  const f2 = c[3] + c[4] * brillo + c[5] * z;
  const a = Math.max(0, proyeccion(p, s)), b = Math.max(cos(s.cenitAparente_deg), cos(85));
  return Math.max(0, irr.dhi_Wm2 * (0.5 * (1 - f1) * (1 + cos(p.inclinacion_deg)) + f1 * a / b + f2 * sen(p.inclinacion_deg)));
}

/** Suma directa, difusa del cielo y reflejada por el suelo sobre el plano del panel. */
export function irradianciaEnPlano(p: Plano, irr: Irradiancia, dia: number, s: Sol, albedo: number): IrradianciaPlano {
  const proy = proyeccion(p, s);
  const directa_Wm2 = Math.max(0, irr.dni_Wm2 * proy);
  const difusaCielo_Wm2 = difusaPerez_Wm2(p, irr, extraterrestre_Wm2(dia), s);
  const difusaSuelo_Wm2 = irr.ghi_Wm2 * albedo * (1 - cos(p.inclinacion_deg)) * 0.5;
  return { incidencia_deg: Math.acos(proy) / RAD, directa_Wm2, difusaCielo_Wm2, difusaSuelo_Wm2, global_Wm2: directa_Wm2 + difusaCielo_Wm2 + difusaSuelo_Wm2 };
}

/** Fracción de luz que pasa el vidrio frente a la que pasa de frente (`iam.physical`: n 1,526, K 4 m⁻¹, 2 mm). */
export function pasoVidrio(incidencia_deg: number): number {
  const n = 1.526, kl = 4 * 0.002;
  const c1 = Math.max(0, cos(incidencia_deg));
  const c2 = Math.sqrt(1 - (1 - c1 ** 2) / n ** 2);
  const s = 1 - ((c1 - n * c2) / (c1 + n * c2)) ** 2;
  const p = 1 - ((c2 - n * c1) / (c2 + n * c1)) ** 2;
  return ((s + p) / 2 * Math.exp(-kl / c2)) / ((1 - ((1 - n) / (1 + n)) ** 2) * Math.exp(-kl));
}

/** Lo mismo para la luz difusa, que llega de todas partes: integra `pasoVidrio` en la parte del cielo o del suelo que
 * ve el panel (Marion, 2017; `iam.marion_integrate`). Depende solo de la inclinación: se calcula una vez por plano. */
export function pasoVidrioDifusa(inclinacion_deg: number, region: 'cielo' | 'suelo'): number {
  const num = 180, paso = Math.PI / num;
  const beta = inclinacion_deg * RAD;
  let arriba = 0, abajo = 0;
  const [desde, hasta] = region === 'cielo' ? [0, num / 2] : [num / 2, num];
  for (let i = desde; i < hasta; i++) {
    const phi = i * paso, medio = phi + paso / 2;
    const area = paso * (Math.cos(phi) - Math.cos(phi + paso));
    for (let j = 0; j < 2 * num; j++) {
      const c = Math.cos(beta) * Math.cos(medio) + Math.sin(beta) * Math.sin(medio) * Math.cos((j + 0.5) * paso);
      if (c <= 0) continue;
      arriba += pasoVidrio(Math.acos(Math.min(1, c)) / RAD) * c * area;
      abajo += c * area;
    }
  }
  return abajo > 0 ? arriba / abajo : 0;
}
