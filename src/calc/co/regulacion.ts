import type { Estado, Paso, Ref, Resultado } from '../resultado';
import { impedanciaConductor, type Material, type Tuberia } from './conductores';
import { SISTEMAS_BT } from './perfil';
import { numeroEs } from '../numeroEs';

/** Regulación (caída de tensión) por tramos: acometida, alimentadores y ramal, con lo que exige el RETIE y lo que
 * recomienda la NTC 2050. Es la misma fórmula del motor heredado (src/calc/voltageDrop.ts), escrita para un tramo suelto. */

const RETIE: Ref = { norma: 'RETIE L3', numeral: 'Título 26, literal f', edicion: 'Resolución 40284 del 23 de junio de 2026' };
const ntc = (numeral: string): Ref => ({ norma: 'NTC 2050', numeral, edicion: 'Segunda actualización, 2020' });
const TABLA_9 = ntc('Capítulo 9, Tabla 9');

export type TipoTramo = 'acometida' | 'alimentador' | 'ramal';
export const NOMBRE_TRAMO: Record<TipoTramo, string> = { acometida: 'Acometida', alimentador: 'Alimentador', ramal: 'Ramal' };

export interface PedidoCaida {
  /** 1: dos conductores, sea fase y neutro o dos fases. 3: trifásico, con la tensión entre fases. */
  fases: 1 | 3;
  tension_V: number;
  corriente_A: number;
  factorPotencia: number;
  longitud_m: number;
  /** De un conductor, a la temperatura de servicio. */
  resistencia_ohm_km: number;
  reactancia_ohm_km: number;
  conductoresPorFase?: number;
}

export interface CaidaTramo {
  caida_V: number;
  caida_pct: number;
  /** Constante de regulación K: por ciento por cada kVA·m. La caída es K por el momento eléctrico. */
  constante_pct_kVAm: number;
}

const positivo = (n: number) => Number.isFinite(n) && n > 0;
const es = (n: number, decimales = 4) => numeroEs(n, decimales);

export function caidaTramo(p: PedidoCaida): Resultado<CaidaTramo | null> {
  const sin = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias: [TABLA_9] });
  if (![p.tension_V, p.corriente_A, p.longitud_m, p.resistencia_ohm_km].every(positivo)) return sin('Escribe la tensión, la corriente y la longitud, mayores que cero.');
  if (!positivo(p.factorPotencia) || p.factorPotencia > 1) return sin('El factor de potencia va de 0 a 1.');
  const porFase = p.conductoresPorFase ?? 1;
  if (!Number.isInteger(porFase) || porFase < 1) return sin('El número de conductores por fase debe ser un entero desde 1.');
  const k = p.fases === 3 ? Math.sqrt(3) : 2, kTexto = p.fases === 3 ? '√3' : '2', seno = Math.sqrt(1 - p.factorPotencia ** 2);
  const z = (p.resistencia_ohm_km * p.factorPotencia + p.reactancia_ohm_km * seno) / porFase;
  const caida_V = (k * p.corriente_A * z * p.longitud_m) / 1000, caida_pct = (100 * caida_V) / p.tension_V;
  const aparente_kVA = ((p.fases === 3 ? Math.sqrt(3) : 1) * p.tension_V * p.corriente_A) / 1000;
  const momento_kVAm = aparente_kVA * p.longitud_m;
  const pasos: Paso[] = [
    {
      nombre: 'Impedancia eficaz', formula: `Z = R · cos φ + X · sen φ${porFase > 1 ? ', entre los conductores por fase' : ''}`,
      sustitucion: `${porFase > 1 ? '(' : ''}${es(p.resistencia_ohm_km)} · ${es(p.factorPotencia)} + ${es(p.reactancia_ohm_km)} · ${es(seno)}${porFase > 1 ? `) / ${porFase}` : ''}`, valor: z, unidad: 'Ω/km'
    },
    { nombre: 'Caída en voltios', formula: `ΔV = ${kTexto} · I · Z · L / 1000`, sustitucion: `${kTexto} · ${es(p.corriente_A)} · ${es(z)} · ${es(p.longitud_m)} / 1000`, valor: caida_V, unidad: 'V' },
    { nombre: 'Caída porcentual', formula: '100 · ΔV / V', sustitucion: `100 · ${es(caida_V)} / ${es(p.tension_V)}`, valor: caida_pct, unidad: '%' },
    { nombre: 'Constante de regulación', formula: 'K = ΔV% / (kVA · m)', sustitucion: `${es(caida_pct)} / ${es(momento_kVAm, 1)}`, valor: caida_pct / momento_kVAm, unidad: '%/(kVA·m)' }
  ];
  return { valor: { caida_V, caida_pct, constante_pct_kVAm: caida_pct / momento_kVAm }, pasos, advertencias: [], referencias: [TABLA_9] };
}

export type LimiteId = 'acometida' | 'interior' | 'alimentador' | 'ramal';
export interface LimiteCaida {
  id: LimiteId;
  nombre: string;
  /** Tramos cuya caída se suma para compararla. */
  tramos: readonly TipoTramo[];
  limite_pct: number;
  /** El RETIE obliga. Las notas informativas de la NTC 2050 solo recomiendan, 90.5(C). */
  obligatorio: boolean;
  ref: Ref;
}

export const LIMITES_CAIDA: readonly LimiteCaida[] = [
  { id: 'acometida', nombre: 'Acometida', tramos: ['acometida'], limite_pct: 3, obligatorio: true, ref: RETIE },
  { id: 'interior', nombre: 'Alimentadores y ramal', tramos: ['alimentador', 'ramal'], limite_pct: 5, obligatorio: true, ref: RETIE },
  { id: 'alimentador', nombre: 'Solo alimentadores', tramos: ['alimentador'], limite_pct: 3, obligatorio: false, ref: ntc('215.2(A)(1), nota 2') },
  { id: 'ramal', nombre: 'Solo el ramal', tramos: ['ramal'], limite_pct: 3, obligatorio: false, ref: ntc('210.19(A)(1), nota 4') }
];

export interface Tramo { tipo: TipoTramo; nombre: string; caida_pct: number }
export interface LimiteVerificado extends LimiteCaida { caida_pct: number; estado: Estado }
export interface Regulacion {
  tramos: (Tramo & { acumulada_pct: number })[];
  /** Desde la red hasta la carga, con la acometida. Ninguna norma le pone límite a esta suma. */
  total_pct: number;
  limites: LimiteVerificado[];
  estado: Estado;
}

/** Los tramos en orden, desde la red hasta la carga. */
export function regulacion(tramos: readonly Tramo[]): Resultado<Regulacion | null> {
  const referencias = [RETIE, ...LIMITES_CAIDA.filter((l) => !l.obligatorio).map((l) => l.ref)];
  if (!tramos.length || !tramos.every((t) => Number.isFinite(t.caida_pct))) return { valor: null, pasos: [], advertencias: ['Falta la caída de un tramo.'], referencias };
  let acumulada_pct = 0;
  const conAcumulada = tramos.map((t) => ({ ...t, acumulada_pct: (acumulada_pct += t.caida_pct) }));
  const limites = LIMITES_CAIDA.filter((l) => tramos.some((t) => l.tramos.includes(t.tipo))).map((l): LimiteVerificado => {
    const caida_pct = tramos.reduce((s, t) => s + (l.tramos.includes(t.tipo) ? t.caida_pct : 0), 0);
    return { ...l, caida_pct, estado: caida_pct <= l.limite_pct + 1e-9 ? 'cumple' : l.obligatorio ? 'no-cumple' : 'revisar' };
  });
  const malos = limites.filter((l) => l.estado !== 'cumple');
  return {
    valor: { tramos: conAcumulada, total_pct: acumulada_pct, limites, estado: malos.some((l) => l.obligatorio) ? 'no-cumple' : malos.length ? 'revisar' : 'cumple' },
    pasos: conAcumulada.map((t) => ({ nombre: `${NOMBRE_TRAMO[t.tipo]}: ${t.nombre}`, formula: 'acumulada anterior + caída del tramo', sustitucion: `${es(t.acumulada_pct - t.caida_pct, 2)} + ${es(t.caida_pct, 2)}`, valor: t.acumulada_pct, unidad: '%' })),
    advertencias: malos.map((l) => l.obligatorio
      ? `${l.nombre}: ${es(l.caida_pct, 2)} % pasa del máximo obligatorio de ${l.limite_pct} % del RETIE. Sube el calibre o acorta el tramo.`
      : `${l.nombre}: ${es(l.caida_pct, 2)} % pasa del ${l.limite_pct} % que recomienda la NTC 2050. No es obligatorio.`),
    referencias
  };
}

/** Cómo se conecta un tramo: fase y neutro, dos fases o trifásico, en las tensiones de Colombia. */
export interface Conexion { id: string; nombre: string; fases: 1 | 3; tension_V: number }
export const CONEXIONES: readonly Conexion[] = SISTEMAS_BT.flatMap((s): Conexion[] => [
  { id: `fn-${s.tensionFaseNeutro_V}`, nombre: `${s.tensionFaseNeutro_V} V, fase y neutro`, fases: 1, tension_V: s.tensionFaseNeutro_V },
  { id: `ff-${s.tensionFaseFase_V}`, nombre: `${s.tensionFaseFase_V} V, dos fases`, fases: 1, tension_V: s.tensionFaseFase_V },
  ...(s.fases === 3 ? [{ id: `3f-${s.tensionFaseFase_V}`, nombre: `${s.tensionFaseFase_V} V, trifásico`, fases: 3 as const, tension_V: s.tensionFaseFase_V }] : [])
]).filter((c, i, todas) => todas.findIndex((x) => x.id === c.id) === i);

export interface TramoSuelto { tipo: TipoTramo; /** El id de una de CONEXIONES o, para otra tensión como 220 V, sus fases y voltios. */ conexion: string | Pick<Conexion, 'fases' | 'tension_V'>; corriente_A: number; /** Sin longitud, el tramo no se cuenta. */ longitud_m: number; calibre: string }

/** La regulación de una instalación sin proyecto: los tramos en orden, con el mismo material, tubería y factor de potencia.
 * Conductores a 75 °C, como la tabla 9 de la NTC 2050. */
export function regulacionSuelta(p: { material: Material; tuberia: Tuberia; factorPotencia: number; tramos: readonly TramoSuelto[] }): Resultado<Regulacion | null> {
  const tramos: Tramo[] = [], pasos: Paso[] = [], advertencias: string[] = [];
  for (const t of p.tramos) {
    if (!Number.isFinite(t.longitud_m)) continue;
    const c = typeof t.conexion === 'string' ? CONEXIONES.find((x) => x.id === t.conexion) : t.conexion, nombre = NOMBRE_TRAMO[t.tipo];
    const z = impedanciaConductor({ calibre: t.calibre, material: p.material, tuberia: p.tuberia, temperatura_C: 75 });
    const { resistencia_ohm_km, reactancia_ohm_km } = z.valor;
    const r = c && resistencia_ohm_km !== null && reactancia_ohm_km !== null
      ? caidaTramo({ fases: c.fases, tension_V: c.tension_V, corriente_A: t.corriente_A, factorPotencia: p.factorPotencia, longitud_m: t.longitud_m, resistencia_ohm_km, reactancia_ohm_km }) : undefined;
    advertencias.push(...[...z.advertencias, ...(r?.advertencias ?? [])].map((a) => `${nombre}: ${a}`));
    if (!r?.valor) return { valor: null, pasos: [], advertencias, referencias: [TABLA_9] };
    pasos.push(...r.pasos.slice(0, 3).map((x) => ({ ...x, nombre: `${nombre}: ${x.nombre.toLowerCase()}` })));
    tramos.push({ tipo: t.tipo, nombre: `${es(t.longitud_m)} m en ${t.calibre}`, caida_pct: r.valor.caida_pct });
  }
  if (!tramos.length) return { valor: null, pasos: [], advertencias: ['Escribe la longitud de al menos un tramo.'], referencias: [TABLA_9] };
  const r = regulacion(tramos);
  return { ...r, pasos: [...pasos, ...r.pasos], advertencias: [...r.advertencias, ...advertencias], referencias: [...r.referencias, TABLA_9] };
}
