import type { Resultado } from '../resultado';
import { abrirDatosSolares, type DatosSolares, type SerieSolar } from './datosSolares';
import { luzYCelda, pasoDifusaDe, REFERENCIAS_FV } from './instante';
import type { Plano } from './irradiancia';
import { perdidasEnUso, type PerdidasFv } from './perdidas';
import { posicionSolar, type Sol } from './posicionSolar';
import { acSinRecorte_W, MONTAJES, perdidasTotales_pct, potenciaDC_W, vientoAAltura_ms, type Montaje } from './potencia';

/** La energía que entrega un sistema fotovoltaico en el año de datos del proyecto, hora por hora. */

export interface SistemaFv {
  plano: Plano;
  montaje: Montaje;
  /** De todos los paneles. */
  pico_W: number;
  gammaPmax_pct: number;
  perdidas_pct?: PerdidasFv;
  /** De todos los inversores, con los paneles repartidos por igual entre ellos. */
  nominalAC_W: number;
  rendimientoInversor_pct: number;
}

export interface AnioFv {
  ac_kWh: number;
  dc_kWh: number;
  /** Enero a diciembre, en la hora legal del sitio. */
  mensual_kWh: number[];
  /** Promedio. */
  diario_kWh: number;
  especifico_kWhkWp: number;
  /** Relación de desempeño: lo entregado frente a lo que darían los paneles siempre a 25 °C y sin pérdidas (IEC 61724-1). */
  pr_pct: number;
  /** Radiación que recibe el panel en el año. */
  plano_kWhm2: number;
  /** Lo que se pierde porque el inversor llega a su límite. */
  recorte_kWh: number;
  celdaMax_C: number;
  /** Potencia AC en cada dato, en el orden de la serie. */
  ac_W: Float64Array;
}

/** El modelo de temperatura de Sandia pide el viento a esta altura. */
const ALTURA_VIENTO_m = 10;
const num = (x: number, d = 0) => x.toLocaleString('es-CO', { maximumFractionDigits: d });
const falta = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias: [] });

/** La posición del sol no depende del sistema: se calcula una vez por cada año de datos, y solo de día. */
const soles = new WeakMap<SerieSolar, (Sol | undefined)[]>();
function solesDe(d: DatosSolares, s: SerieSolar): (Sol | undefined)[] {
  let v = soles.get(s);
  if (!v) {
    const lugar = { latitud_deg: d.latitud_deg, longitud_deg: d.longitud_deg, altitud_m: d.altitud_m };
    v = Array.from({ length: s.n }, (_, i) => (s.ghi_Wm2[i] > 0 || s.dhi_Wm2[i] > 0 || s.dni_Wm2[i] > 0 ? posicionSolar(s.inicio_ms + i * s.paso_ms, lugar) : undefined));
    soles.set(s, v);
  }
  return v;
}

function datoMalo(f: SistemaFv): string | undefined {
  if (!(f.pico_W > 0)) return 'Falta la potencia de los paneles.';
  if (!(f.nominalAC_W > 0) || !(f.rendimientoInversor_pct > 0 && f.rendimientoInversor_pct <= 100)) return 'Falta la potencia o el rendimiento del inversor.';
  if (!(f.plano.inclinacion_deg >= 0 && f.plano.inclinacion_deg <= 90)) return 'La inclinación va de 0° (acostado) a 90° (vertical).';
  if (!(f.plano.azimut_deg >= 0 && f.plano.azimut_deg <= 360)) return 'La orientación va de 0° a 360°, desde el norte hacia el oriente.';
  if (!(f.montaje in MONTAJES)) return 'El montaje guardado no es ninguno de los de la lista.';
  if (!(f.gammaPmax_pct <= 0 && f.gammaPmax_pct > -2)) return 'El coeficiente de temperatura de la potencia es negativo y menor que 2 %/°C.';
  if (Object.values(perdidasEnUso(f.perdidas_pct)).some((x) => !(x >= 0 && x < 100))) return 'Cada pérdida va de 0 a menos de 100 %.';
  return undefined;
}

export function simularAnio(d: DatosSolares, f: SistemaFv): Resultado<AnioFv | null> {
  const { serie: s, error } = abrirDatosSolares(d);
  if (!s) return falta(error);
  const malo = datoMalo(f);
  if (malo) return falta(malo);

  const difusa = pasoDifusaDe(f.plano.inclinacion_deg), sol = solesDe(d, s);
  const perdidas_pct = perdidasTotales_pct(Object.values(perdidasEnUso(f.perdidas_pct)));
  const paso_h = s.paso_ms / 3600000, kWh = paso_h / 1000, dias = (s.n * paso_h) / 24;
  const ac_W = new Float64Array(s.n), mensual_kWh = new Array<number>(12).fill(0);
  let plano = 0, vidrio = 0, celda = 0, dc = 0, ac = 0, recorte = 0, celdaMax_C = -Infinity;
  for (let i = 0; i < s.n; i++) {
    const donde = sol[i];
    if (!donde) continue;
    const tiempo_ms = s.inicio_ms + i * s.paso_ms;
    const luz = luzYCelda({
      tiempo_ms, plano: f.plano, montaje: f.montaje, albedo: s.albedo[i], ambiente_C: s.ambiente_C[i],
      viento_ms: vientoAAltura_ms(s.viento_ms[i], d.alturaMedida_m, ALTURA_VIENTO_m),
      irradiancia: { ghi_Wm2: s.ghi_Wm2[i], dni_Wm2: s.dni_Wm2[i], dhi_Wm2: s.dhi_Wm2[i] }
    }, donde, difusa);
    const enCelda_W = potenciaDC_W(luz.efectiva_Wm2, luz.celda_C, f.pico_W, f.gammaPmax_pct);
    const dc_W = enCelda_W * (1 - perdidas_pct / 100);
    const entera_W = acSinRecorte_W(dc_W, f.nominalAC_W, f.rendimientoInversor_pct);
    ac_W[i] = Math.min(f.nominalAC_W, entera_W);
    plano += luz.irr.global_Wm2;
    vidrio += luz.efectiva_Wm2;
    celda += enCelda_W;
    dc += dc_W;
    ac += ac_W[i];
    recorte += entera_W - ac_W[i];
    celdaMax_C = Math.max(celdaMax_C, luz.celda_C);
    mensual_kWh[new Date(tiempo_ms + d.zona_h * 3600000).getUTCMonth()] += ac_W[i] * kWh;
  }

  const pico_kW = f.pico_W / 1000, plano_kWhm2 = plano * kWh, ideal_kWh = plano_kWhm2 * pico_kW;
  const conVidrio_kWh = vidrio * kWh * pico_kW, conCelda_kWh = celda * kWh, dc_kWh = dc * kWh, ac_kWh = ac * kWh, recorte_kWh = recorte * kWh;
  const pr_pct = ideal_kWh > 0 ? (100 * ac_kWh) / ideal_kWh : 0;
  const advertencias = [...(d.avisos ?? [])];
  if (recorte_kWh > 0.01 * (ac_kWh + recorte_kWh)) advertencias.push(`El inversor se queda corto en las horas de más sol: recorta ${num(recorte_kWh)} kWh al año, el ${num((100 * recorte_kWh) / (ac_kWh + recorte_kWh), 1)} %.`);
  const queda = (antes: number, despues: number) => `${num(antes)} kWh, cambio de ${num(100 * (despues / antes - 1), 1)} %`;
  return {
    valor: {
      ac_kWh, dc_kWh, mensual_kWh, diario_kWh: ac_kWh / dias, especifico_kWhkWp: ac_kWh / pico_kW, pr_pct, plano_kWhm2, recorte_kWh, celdaMax_C, ac_W
    },
    pasos: [
      { nombre: 'Radiación en el plano del panel', formula: 'Σ (directa + difusa del cielo + reflejada por el suelo) · Δt', valor: plano_kWhm2, unidad: 'kWh/m²' },
      { nombre: 'Energía ideal', formula: 'Radiación en el plano · potencia pico', sustitucion: `${num(plano_kWhm2, 1)} · ${num(pico_kW, 2)}`, valor: ideal_kWh, unidad: 'kWh' },
      { nombre: 'Después del reflejo en el vidrio', formula: 'Cada parte de la luz por su factor de paso', sustitucion: queda(ideal_kWh, conVidrio_kWh), valor: conVidrio_kWh, unidad: 'kWh' },
      { nombre: 'Después de la temperatura', formula: '1 + γ · (Tc − 25), hora por hora', sustitucion: queda(conVidrio_kWh, conCelda_kWh), valor: conCelda_kWh, unidad: 'kWh' },
      { nombre: 'Después de las pérdidas del sistema', formula: 'Π (1 − cada pérdida)', sustitucion: queda(conCelda_kWh, dc_kWh), valor: dc_kWh, unidad: 'kWh' },
      { nombre: 'Después del inversor', formula: 'Rendimiento a la carga de cada hora, hasta su potencia nominal', sustitucion: queda(dc_kWh, ac_kWh), valor: ac_kWh, unidad: 'kWh' },
      { nombre: 'Relación de desempeño', formula: 'Energía entregada ÷ energía ideal', sustitucion: `${num(ac_kWh)} ÷ ${num(ideal_kWh)}`, valor: pr_pct, unidad: '%' }
    ],
    advertencias,
    referencias: [
      { norma: `${d.fuente} ${d.version}`, numeral: d.tipo === 'tipico' ? `Año típico (${d.conjunto})` : `Año real ${d.conjunto}`, edicion: 'National Laboratory of the Rockies' },
      ...REFERENCIAS_FV,
      { norma: 'SAND84-2530', numeral: 'Viento según la altura', edicion: '1985' },
      { norma: 'IEC 61724-1', numeral: 'Relación de desempeño', edicion: '2021' }
    ]
  };
}
