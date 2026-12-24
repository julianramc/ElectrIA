import type { Ref, Resultado } from '../resultado';
import { irradianciaEnPlano, pasoVidrio, pasoVidrioDifusa, type Irradiancia, type Plano } from './irradiancia';
import { posicionSolar, type Lugar, type Sol } from './posicionSolar';
import { perdidasTotales_pct, potenciaAC_W, potenciaDC_W, temperaturaCelda_C, type Montaje } from './potencia';

/** Lo que entrega un sistema fotovoltaico en un instante, con sus pasos. */

export interface EntradaInstante {
  /** Instante en UTC, como lo da `Date.UTC`. */
  tiempo_ms: number;
  lugar: Lugar;
  plano: Plano;
  irradiancia: Irradiancia;
  ambiente_C: number;
  /** A 10 m de altura. */
  viento_ms: number;
  /** Fracción de luz que devuelve el suelo, de 0 a 1. */
  albedo: number;
  montaje: Montaje;
  pico_W: number;
  gammaPmax_pct: number;
  /** Suciedad, cableado, desajuste y demás, cada una en %. */
  perdidas_pct: number[];
  nominalAC_W: number;
  rendimientoInversor_pct: number;
}

export interface SalidaInstante {
  cenit_deg: number;
  azimutSol_deg: number;
  incidencia_deg: number;
  irradianciaPlano_Wm2: number;
  irradianciaEfectiva_Wm2: number;
  celda_C: number;
  dc_W: number;
  ac_W: number;
}

export const REFERENCIAS_FV: Ref[] = [
  { norma: 'NREL/TP-560-34302', numeral: 'SPA, posición del sol', edicion: '2008' },
  { norma: 'Perez y otros, Solar Energy 44(5)', numeral: 'Irradiancia difusa en plano inclinado', edicion: '1990' },
  { norma: 'SAND2004-3535', numeral: 'Temperatura de celda', edicion: '2004' },
  { norma: 'NREL/TP-6A20-62641', numeral: 'PVWatts versión 5, potencia DC y AC', edicion: '2014' }
];

const num = (x: number, d = 1) => x.toLocaleString('es-CO', { maximumFractionDigits: d });
const diaDelAnio = (ms: number) => Math.floor((ms - Date.UTC(new Date(ms).getUTCFullYear(), 0, 1)) / 86400000) + 1;

/** Fracción de luz difusa que pasa el vidrio. Depende solo de la inclinación. */
export interface PasoDifusa { cielo: number; suelo: number }
export const pasoDifusaDe = (inclinacion_deg: number): PasoDifusa => ({ cielo: pasoVidrioDifusa(inclinacion_deg, 'cielo'), suelo: pasoVidrioDifusa(inclinacion_deg, 'suelo') });

/** La luz que recibe la celda y la temperatura que alcanza: lo común entre un instante y el año completo (`anio.ts`). */
export function luzYCelda(e: Pick<EntradaInstante, 'tiempo_ms' | 'plano' | 'irradiancia' | 'ambiente_C' | 'viento_ms' | 'albedo' | 'montaje'>, sol: Sol, difusa: PasoDifusa) {
  const irr = irradianciaEnPlano(e.plano, e.irradiancia, diaDelAnio(e.tiempo_ms), sol, e.albedo);
  const efectiva_Wm2 = irr.directa_Wm2 * pasoVidrio(irr.incidencia_deg) + irr.difusaCielo_Wm2 * difusa.cielo + irr.difusaSuelo_Wm2 * difusa.suelo;
  return { irr, efectiva_Wm2, celda_C: temperaturaCelda_C(irr.global_Wm2, e.ambiente_C, e.viento_ms, e.montaje) };
}

export function instanteFv(e: EntradaInstante): Resultado<SalidaInstante> {
  const sol = posicionSolar(e.tiempo_ms, e.lugar);
  const { irr, efectiva_Wm2: efectiva, celda_C } = luzYCelda(e, sol, pasoDifusaDe(e.plano.inclinacion_deg));
  const perdidas = perdidasTotales_pct(e.perdidas_pct);
  const dc_W = potenciaDC_W(efectiva, celda_C, e.pico_W, e.gammaPmax_pct) * (1 - perdidas / 100);
  const ac_W = potenciaAC_W(dc_W, e.nominalAC_W, e.rendimientoInversor_pct);

  const advertencias: string[] = [];
  if (sol.cenitAparente_deg >= 90 && e.irradiancia.ghi_Wm2 > 20) {
    advertencias.push('Hay radiación con el sol bajo el horizonte: revisa la hora, la zona horaria y las coordenadas de los datos.');
  }
  const suma = e.irradiancia.dhi_Wm2 + e.irradiancia.dni_Wm2 * Math.max(0, Math.cos(sol.cenitAparente_deg * Math.PI / 180));
  if (Math.abs(suma - e.irradiancia.ghi_Wm2) > Math.max(50, 0.1 * e.irradiancia.ghi_Wm2)) {
    advertencias.push(`La directa y la difusa suman ${num(suma, 0)} W/m² y la global es ${num(e.irradiancia.ghi_Wm2, 0)} W/m²: los datos no concuerdan.`);
  }
  if (ac_W > 0 && ac_W >= e.nominalAC_W) advertencias.push('El inversor llega a su potencia nominal y recorta la producción en este instante.');

  return {
    valor: {
      cenit_deg: sol.cenitAparente_deg, azimutSol_deg: sol.azimut_deg, incidencia_deg: irr.incidencia_deg,
      irradianciaPlano_Wm2: irr.global_Wm2, irradianciaEfectiva_Wm2: efectiva, celda_C, dc_W, ac_W
    },
    pasos: [
      { nombre: 'Ángulo del sol desde la vertical', formula: 'Algoritmo SPA', valor: sol.cenitAparente_deg, unidad: '°' },
      {
        nombre: 'Irradiancia en el plano del panel', formula: 'Directa + difusa del cielo + reflejada por el suelo',
        sustitucion: `${num(irr.directa_Wm2)} + ${num(irr.difusaCielo_Wm2)} + ${num(irr.difusaSuelo_Wm2)}`, valor: irr.global_Wm2, unidad: 'W/m²'
      },
      { nombre: 'Irradiancia que pasa el vidrio', formula: 'Cada parte por su factor de reflexión', valor: efectiva, unidad: 'W/m²' },
      {
        nombre: 'Temperatura de celda', formula: 'E·e^(a + b·v) + Ta + (E/1000)·ΔT',
        sustitucion: `E = ${num(irr.global_Wm2)} W/m², v = ${num(e.viento_ms)} m/s, Ta = ${num(e.ambiente_C)} °C`, valor: celda_C, unidad: '°C'
      },
      {
        nombre: 'Potencia DC', formula: 'Ee/1000 · Ppico · (1 + γ·(Tc − 25)) · (1 − pérdidas)',
        sustitucion: `${num(efectiva)}/1000 · ${num(e.pico_W)} · (1 + ${num(e.gammaPmax_pct / 100, 4)}·(${num(celda_C)} − 25)) · (1 − ${num(perdidas / 100, 4)})`,
        valor: dc_W, unidad: 'W'
      },
      { nombre: 'Potencia AC', formula: 'Potencia DC por el rendimiento del inversor a esa carga', valor: ac_W, unidad: 'W' }
    ],
    advertencias, referencias: REFERENCIAS_FV
  };
}
