import { LATITUD, LONGITUD, NUTACION_ABCD, NUTACION_Y, RADIO } from './spaTablas';

/** Posición del sol con el algoritmo SPA del NREL (incertidumbre de ±0,0003°).
 * Portado de pvlib-python 0.16.2, `pvlib/spa.py` y `spa_python` de `pvlib/solarposition.py` (BSD 3, ver THIRD_PARTY.md). */

export interface Lugar {
  latitud_deg: number;
  /** Negativa al oeste: Medellín es -75,56. */
  longitud_deg: number;
  altitud_m: number;
}

export interface Sol {
  /** Desde la vertical, con la refracción del aire. Es el que usan los modelos de irradiancia. */
  cenitAparente_deg: number;
  cenit_deg: number;
  /** Desde el norte, hacia el este. */
  azimut_deg: number;
}

const RAD = Math.PI / 180;
const mod360 = (x: number) => ((x % 360) + 360) % 360;
const sen = (g: number) => Math.sin(g * RAD);
const cos = (g: number) => Math.cos(g * RAD);
const tan = (g: number) => Math.tan(g * RAD);
const polinomio = (series: typeof LONGITUD, x: number) =>
  series.reduce((s, filas, n) => s + filas.reduce((t, [a, b, c]) => t + a * Math.cos(b + c * x), 0) * x ** n, 0) / 1e8;

/** Presión media a una altitud (atmósfera estándar), de `alt2pres` en `pvlib/atmosphere.py`. */
export const presionPorAltitud_Pa = (altitud_m: number) => 100 * ((44331.514 - altitud_m) / 11880.516) ** (1 / 0.1902632);

/** `tiempo_ms`: instante en UTC, como lo da `Date.UTC`. */
export function posicionSolar(tiempo_ms: number, lugar: Lugar, presion_Pa = presionPorAltitud_Pa(lugar.altitud_m), temperatura_C = 12): Sol {
  const deltaT_s = 67; // tiempo terrestre menos UT1: el valor por defecto de pvlib
  const jd = tiempo_ms / 86400000 + 2440587.5;
  const jc = (jd - 2451545) / 36525;
  const jce = (jd + deltaT_s / 86400 - 2451545) / 36525;
  const jme = jce / 10;

  // La Tierra alrededor del sol
  const radio_ua = polinomio(RADIO, jme);
  const longitudGeo = mod360(polinomio(LONGITUD, jme) / RAD + 180);
  const latitudGeo = -polinomio(LATITUD, jme) / RAD;

  // Nutación y oblicuidad
  const x = [
    297.85036 + 445267.11148 * jce - 0.0019142 * jce ** 2 + jce ** 3 / 189474,
    357.52772 + 35999.05034 * jce - 0.0001603 * jce ** 2 - jce ** 3 / 300000,
    134.96298 + 477198.867398 * jce + 0.0086972 * jce ** 2 + jce ** 3 / 56250,
    93.27191 + 483202.017538 * jce - 0.0036825 * jce ** 2 + jce ** 3 / 327270,
    125.04452 - 1934.136261 * jce + 0.0020708 * jce ** 2 + jce ** 3 / 450000
  ];
  let psi = 0, eps = 0;
  NUTACION_ABCD.forEach(([a, b, c, d], i) => {
    const arg = NUTACION_Y[i].reduce((s, y, j) => s + y * x[j], 0);
    psi += (a + b * jce) * sen(arg);
    eps += (c + d * jce) * cos(arg);
  });
  psi /= 36000000;
  eps /= 36000000;
  const oblicuidad = [84381.448, -4680.93, -1.55, 1999.25, -51.38, -249.67, -39.05, 7.12, 27.87, 5.79, 2.45]
    .reduce((s, k, n) => s + k * (jme / 10) ** n, 0) / 3600 + eps;
  const lambda = longitudGeo + psi - 20.4898 / (3600 * radio_ua);

  // Ascensión recta, declinación y ángulo horario
  const sidereo = mod360(280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * jc ** 2 - jc ** 3 / 38710000) + psi * cos(oblicuidad);
  const ascension = mod360(Math.atan2(sen(lambda) * cos(oblicuidad) - tan(latitudGeo) * sen(oblicuidad), cos(lambda)) / RAD);
  const declinacion = Math.asin(sen(latitudGeo) * cos(oblicuidad) + cos(latitudGeo) * sen(oblicuidad) * sen(lambda)) / RAD;
  const horario = mod360(sidereo + lugar.longitud_deg - ascension);

  // Corrección por el sitio del observador
  const lat = lugar.latitud_deg;
  const paralaje = 8.794 / (3600 * radio_ua);
  const u = Math.atan(0.99664719 * tan(lat));
  const px = Math.cos(u) + (lugar.altitud_m / 6378140) * cos(lat);
  const py = 0.99664719 * Math.sin(u) + (lugar.altitud_m / 6378140) * sen(lat);
  const base = cos(declinacion) - px * sen(paralaje) * cos(horario);
  const dAscension = Math.atan2(-px * sen(paralaje) * sen(horario), base) / RAD;
  const decl = Math.atan2((sen(declinacion) - py * sen(paralaje)) * cos(dAscension), base) / RAD;
  const h = horario - dAscension;

  const elevacion = Math.asin(sen(lat) * sen(decl) + cos(lat) * cos(decl) * cos(h)) / RAD;
  const refraccion = elevacion >= -(0.26667 + 0.5667)
    ? (presion_Pa / 100 / 1010) * (283 / (273 + temperatura_C)) * 1.02 / (60 * tan(elevacion + 10.3 / (elevacion + 5.11)))
    : 0;
  return {
    cenitAparente_deg: 90 - elevacion - refraccion,
    cenit_deg: 90 - elevacion,
    azimut_deg: mod360(Math.atan2(sen(h), cos(h) * sen(lat) - tan(decl) * cos(lat)) / RAD + 180)
  };
}
