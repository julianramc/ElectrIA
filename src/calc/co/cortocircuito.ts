import type { Paso, Ref, Resultado } from '../resultado';
import tabla from '../../norms/tables/ieee-242-monofasicos.json';
import { conductor, impedanciaConductor, type Material, type Tuberia } from './conductores';

/** Cortocircuito en baja tensión, con el aporte del transformador, el de devanado partido 120/240 V incluido.
 *
 * Sigue el método de la IEC 60909, que es el que pide la guía GM-10 de EPM: una fuente de tensión c · U y las impedancias
 * en serie hasta la falla. En la red 120/240 V hay dos fallas que mirar: entre fases, con el devanado completo, y de una
 * fase al neutro, con medio devanado. Cerca del transformador la segunda es la mayor. Función pura: no sabe de proyectos. */

export const IEC_60909: Ref = { norma: 'IEC 60909-0', numeral: 'Tabla 1 y ecuaciones de la falla', edicion: '2016' };
export const GM_10: Ref = { norma: 'EPM GM-10', numeral: '6.2.4 y 7', edicion: 'Análisis de cortocircuito y falla a tierra' };
export const NTC_110_9: Ref = { norma: 'NTC 2050', numeral: '110.9', edicion: 'Segunda actualización, 2020' };
const IEEE_242: Ref = { norma: tabla.norma, numeral: 'Impedancia de transformadores monofásicos', edicion: tabla.edicion };

/** Factor de tensión c en baja tensión: con el máximo se escoge el interruptor, con el mínimo se revisa que dispare. */
export const C = { maxima: 1.05, minima: 0.95 } as const;
export type Modo = keyof typeof C;

export interface Impedancia { r_ohm: number; x_ohm: number }

export type FuenteCorto =
  | {
    tipo: 'transformador'; potencia_kVA: number; impedancia_pct: number;
    /** Relación X/R. Sin ella, la de la tabla de la IEEE 242 en el monofásico y 5 en el trifásico. */
    xr?: number;
    /** Impedancia de la red de media tensión por fase, referida a la tensión entre fases del secundario. Sin ella, red infinita. */
    red?: Impedancia;
    /** R y X del transformador ya calculadas (con las pérdidas de placa), referidas a la tensión entre fases. */
    propia?: Impedancia;
  }
  | { tipo: 'nivel'; entreFases_kA: number; faseNeutro_kA?: number; xr?: number };

/** Un cable del camino. Cada impedancia es la de un solo conductor, de punta a punta. */
export interface TramoCorto { nombre: string; fase: Impedancia; neutro?: Impedancia; /** Conductor de protección. En la acometida es el neutro. */ tierra?: Impedancia }

export interface PedidoCorto {
  sistema: '1f3h' | '3f';
  /** Entre fases: 240 en la red 120/240 V. */
  tension_V: number;
  fuente: FuenteCorto;
  tramos: TramoCorto[];
  modo?: Modo;
}

export interface Corto {
  /** Entre las dos fases en la red 120/240 V; trifásica en la otra. */
  entreFases_A: number;
  /** Ausente si algún cable del camino no lleva neutro. */
  faseNeutro_A?: number;
  faseTierra_A?: number;
  /** La mayor de las dos primeras: con ella se compara la capacidad del interruptor. */
  mayor_A: number;
  /** Los lazos completos, de ida y vuelta. En la trifásica, el de fases es la impedancia de una fase. */
  lazoFases: Impedancia;
  lazoNeutro?: Impedancia;
  lazoTierra?: Impedancia;
}

const mas = (a: Impedancia, b: Impedancia, k = 1): Impedancia => ({ r_ohm: a.r_ohm + k * b.r_ohm, x_ohm: a.x_ohm + k * b.x_ohm });
export const modulo = (z: Impedancia): number => Math.hypot(z.r_ohm, z.x_ohm);
const partir = (z_ohm: number, xr: number): Impedancia => { const r_ohm = z_ohm / Math.sqrt(1 + xr * xr); return { r_ohm, x_ohm: r_ohm * xr }; };
const positivo = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const es = (n: number, decimales = 2) => n.toLocaleString('es-CO', { maximumFractionDigits: decimales });
const mohm = (z: Impedancia) => `${es(z.r_ohm * 1000)} + j${es(z.x_ohm * 1000)}`;

/** La fila de la tabla para una potencia: la del tamaño más cercano por debajo, o la primera. */
export const filaMonofasico = (potencia_kVA: number) => tabla.filas.reduce((m, f) => (f.potencia_kVA <= potencia_kVA + 1e-9 ? f : m), tabla.filas[0]);
export const XR_TRIFASICO = 5;

/** Sin la falla fase a neutro en el punto de entrega se supone, frente a la de entre fases, la proporción que deja del lado
 * seguro: 1,5 como en bornes del transformador para la máxima, y 0,5 como al final de una red larga para la mínima. */
export const RAZON_SUPUESTA = { maxima: 1.5, minima: 0.5 } as const;

export function cortocircuito(p: PedidoCorto): Resultado<Corto | null> {
  const modo = p.modo ?? 'maxima', c = C[modo], partido = p.sistema === '1f3h', U = p.tension_V, f = p.fuente;
  const referencias = [IEC_60909, GM_10, ...(partido ? [IEEE_242] : [])];
  const sin = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias });
  if (!positivo(U)) return sin('Escribe la tensión entre fases.');
  const pasos: Paso[] = [], advertencias: string[] = [];
  const k = partido ? 2 : Math.sqrt(3), kTexto = partido ? '' : '√3 · ', Un = partido ? U / 2 : U / Math.sqrt(3);
  let lazoFases: Impedancia, lazoNeutro: Impedancia | undefined;

  if (f.tipo === 'transformador') {
    if (!positivo(f.potencia_kVA) || !positivo(f.impedancia_pct)) return sin('Escribe la potencia y la impedancia de placa del transformador.');
    const fila = filaMonofasico(f.potencia_kVA), xr = positivo(f.xr) ? f.xr : partido ? fila.xr : XR_TRIFASICO;
    const z_ohm = (f.impedancia_pct / 100) * (U * U) / (f.potencia_kVA * 1000), zt = f.propia ?? partir(z_ohm, xr);
    pasos.push({
      nombre: partido ? 'Transformador, devanado completo' : 'Transformador', formula: 'Z = Z% · V² / (100 · S)',
      sustitucion: `${es(f.impedancia_pct)} · ${es(U)}² / (100 · ${es(f.potencia_kVA * 1000, 0)}) = ${mohm(zt)} mΩ`, valor: z_ohm * 1000, unidad: 'mΩ'
    });
    if (partido) {
      const medio: Impedancia = { r_ohm: (fila.factorR * zt.r_ohm) / 2, x_ohm: (fila.factorX * zt.x_ohm) / 2 };
      pasos.push({
        nombre: 'Transformador, medio devanado', formula: `R = ${es(fila.factorR)} · R / 2;  X = ${es(fila.factorX)} · X / 2`,
        sustitucion: `${mohm(medio)} mΩ`, valor: modulo(medio) * 1000, unidad: 'mΩ'
      });
      // El primario va entre dos fases: el lazo son dos veces la impedancia de una fase, y visto desde medio devanado, la cuarta parte.
      lazoFases = f.red ? mas(zt, f.red, 2) : zt;
      lazoNeutro = f.red ? mas(medio, f.red, 0.5) : medio;
    } else {
      lazoFases = f.red ? mas(zt, f.red) : zt;
      lazoNeutro = lazoFases;
    }
    if (f.red) pasos.push({ nombre: 'Red de media tensión', formula: 'Z por fase, referida al secundario', sustitucion: `${mohm(f.red)} mΩ`, valor: modulo(f.red) * 1000, unidad: 'mΩ' });
    else if (modo === 'maxima') advertencias.push('No se descuenta la red de media tensión: la corriente real es un poco menor.');
  } else {
    if (!positivo(f.entreFases_kA)) return sin('Escribe la corriente de cortocircuito en el punto de entrega.');
    // Más reactiva da la máxima más alta al sumar cables; más resistiva, la mínima más baja.
    const xr = positivo(f.xr) ? f.xr : partido && modo === 'minima' ? filaMonofasico(0).xr : XR_TRIFASICO;
    lazoFases = partir((c * U) / (partido ? 1 : Math.sqrt(3)) / (f.entreFases_kA * 1000), xr);
    pasos.push({
      nombre: 'Red hasta el punto de entrega', formula: `Z = c · V / ${partido ? 'I' : '(√3 · I)'}`,
      sustitucion: `${es(c)} · ${es(U)} / ${partido ? '' : '(√3 · '}${es(f.entreFases_kA * 1000, 0)}${partido ? '' : ')'} = ${mohm(lazoFases)} mΩ`, valor: modulo(lazoFases) * 1000, unidad: 'mΩ'
    });
    if (partido) {
      const fn_kA = positivo(f.faseNeutro_kA) ? f.faseNeutro_kA : RAZON_SUPUESTA[modo] * f.entreFases_kA;
      lazoNeutro = partir((c * Un) / (fn_kA * 1000), xr);
      if (!positivo(f.faseNeutro_kA)) advertencias.push(`Falta la falla fase a neutro en el punto de entrega. Se supone ${es(RAZON_SUPUESTA[modo])} veces la de entre fases, el lado seguro.`);
    } else lazoNeutro = lazoFases;
  }
  let lazoTierra: Impedancia | undefined = lazoNeutro;
  for (const t of p.tramos) {
    lazoFases = mas(lazoFases, t.fase, partido ? 2 : 1);
    const vuelta = (z: Impedancia | undefined, retorno: Impedancia | undefined) => (z && retorno ? mas(mas(z, t.fase), retorno) : undefined);
    lazoTierra = vuelta(lazoTierra, t.tierra);
    lazoNeutro = vuelta(lazoNeutro, t.neutro);
    pasos.push({
      nombre: t.nombre, formula: partido ? 'Ida y vuelta: 2 · (R + jX) de un conductor' : 'R + jX de un conductor',
      sustitucion: partido ? `2 · (${mohm(t.fase)}) mΩ` : `${mohm(t.fase)} mΩ`, valor: modulo(t.fase) * (partido ? 2 : 1) * 1000, unidad: 'mΩ'
    });
  }
  const zf = modulo(lazoFases);
  if (!(zf > 0)) return sin('La impedancia hasta la falla es cero.');
  const entreFases_A = (c * U) / (partido ? 1 : k) / zf;
  pasos.push({
    nombre: partido ? 'Falla entre fases' : 'Falla trifásica', formula: `I = c · V / ${kTexto ? `(${kTexto}Z)` : 'Z'}`,
    sustitucion: `${es(c)} · ${es(U)} / ${kTexto ? `(${kTexto}` : ''}${es(zf, 5)}${kTexto ? ')' : ''}`, valor: entreFases_A, unidad: 'A'
  });
  const alNeutro = (z: Impedancia | undefined) => (z ? (c * Un) / modulo(z) : undefined);
  const faseNeutro_A = alNeutro(lazoNeutro), faseTierra_A = alNeutro(lazoTierra);
  if (faseNeutro_A !== undefined) pasos.push({ nombre: 'Falla de fase a neutro', formula: 'I = c · Vn / Z del lazo', sustitucion: `${es(c)} · ${es(Un)} / ${es(modulo(lazoNeutro!), 5)}`, valor: faseNeutro_A, unidad: 'A' });
  return { valor: { entreFases_A, faseNeutro_A, faseTierra_A, mayor_A: Math.max(entreFases_A, faseNeutro_A ?? 0), lazoFases, lazoNeutro, lazoTierra }, pasos, advertencias, referencias };
}

export interface CortoSuelto {
  sistema: '1f3h' | '3f'; tension_V: number; potencia_kVA: number; impedancia_pct: number;
  /** El cable desde el transformador. Sin longitud, la falla es en sus bornes. */
  calibre: string; material: Material; tuberia: Tuberia; longitud_m: number; conductoresPorFase?: number;
}

/** La cuenta de bolsillo: un transformador y un cable con neutro del mismo calibre. */
export function cortoSuelto(d: CortoSuelto): Resultado<Corto | null> {
  const fuente: FuenteCorto = { tipo: 'transformador', potencia_kVA: d.potencia_kVA, impedancia_pct: d.impedancia_pct };
  if (!(d.longitud_m > 0)) return cortocircuito({ sistema: d.sistema, tension_V: d.tension_V, fuente, tramos: [] });
  // El conductor frío, a 20 °C, da la corriente más alta.
  const z = impedanciaConductor({ calibre: d.calibre, material: d.material, tuberia: d.tuberia, temperatura_C: 20 }), { resistencia_ohm_km: r, reactancia_ohm_km: x } = z.valor;
  if (r === null || x === null) return { valor: null, pasos: [], advertencias: z.advertencias, referencias: z.referencias };
  const k = d.longitud_m / 1000 / Math.max(1, Math.round(d.conductoresPorFase ?? 1)), fase = { r_ohm: r * k, x_ohm: x * k };
  const c = conductor(d.calibre)!, res = cortocircuito({ sistema: d.sistema, tension_V: d.tension_V, fuente, tramos: [{ nombre: `Cable ${c.calibre} ${c.unidad}, ${es(d.longitud_m)} m`, fase, neutro: fase, tierra: fase }] });
  return { ...res, referencias: [...res.referencias, ...z.referencias] };
}
