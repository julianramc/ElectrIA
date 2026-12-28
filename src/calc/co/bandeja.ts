import tabla from '../../norms/tables/ntc-2050-392.json';
import { numeroEs } from '../numeroEs';
import type { Paso, Ref, Resultado } from '../resultado';
import { ampacidadConductor, type AislamientoC } from './ampacidad';
import { conductor, type Material } from './conductores';

/** Bandeja portacables: el ancho por la ocupación, NTC 2050, 392.22, y la corriente de sus cables, 392.80(A). El RETIE, Libro 3,
 * 3.17.6.2 n), manda usar esas mismas tablas. Los diámetros los da el fabricante del cable: aquí no se suponen. */

const ntc = (numeral: string): Ref => ({ norma: tabla.norma, numeral, edicion: tabla.edicion });
const RETIE_TABLAS: Ref = { norma: 'RETIE L3', numeral: 'Artículo 3.17.6.2, literal n', edicion: 'Resolución 40284 del 23 de junio de 2026' };
const es = (x: number, d = 0) => numeroEs(x, d);

/** escalera: también la de fondo ventilado y la de malla. */
export type TipoBandeja = 'escalera' | 'solido' | 'canalVentilado' | 'canalSolido';
export const TIPOS_BANDEJA: Record<TipoBandeja, string> = { escalera: 'Escalera, malla o fondo ventilado', solido: 'Fondo sólido', canalVentilado: 'Canal ventilado', canalSolido: 'Canal sólido' };
export const ANCHOS_mm: number[] = tabla.multiconductor.filas.map((f) => f.ancho_mm);

export interface CableEnBandeja {
  calibre: string;
  /** Los que lleva por dentro; 1 es un cable de un solo conductor. */
  conductores: number;
  /** Exterior, de la ficha técnica. */
  diametro_mm: number;
  cantidad: number;
  /** Un conductor de tierra suelto: ocupa, pero no cambia la regla. */
  tierra?: boolean;
}

export interface PedidoBandeja {
  tipo: TipoBandeja;
  cables: CableEnBandeja[];
  /** Espacio libre que se quiere dejar para después, sobre lo que ocupan hoy. */
  reserva_pct: number;
  /** Con más ancho que este se reparten en varios niveles. Ausente: hasta el mayor de la tabla. */
  anchoMaximo_mm?: number;
}

export interface GrupoEnBandeja {
  clase: 'multiconductor' | 'unSoloConductor';
  /** capa: suma de diámetros en una sola capa. area: suma de secciones. mixta: los grandes en una capa y los demás por área. */
  regla: 'capa' | 'area' | 'mixta';
  numeral: string;
  sumaDiametros_mm: number;
  /** De los cables que van por área. */
  area_mm2: number;
  /** El ancho que piden, sin reserva. */
  ancho_mm: number;
}

export interface Bandeja {
  /** Cada nivel. */
  ancho_mm: number;
  niveles: number;
  /** Lo que ocupan los cables hoy, en milímetros de ancho. */
  ocupado_mm: number;
  /** Con la reserva. */
  necesario_mm: number;
  grupos: GrupoEnBandeja[];
}

const area = (d_mm: number) => (Math.PI * d_mm * d_mm) / 4;
const seccion_mm2 = (calibre: string) => conductor(calibre)?.seccion_mm2 ?? NaN;
const S_4_0 = seccion_mm2('4/0'), S_1000 = seccion_mm2('1000');

/** El ancho en que la tabla llega a esa área: la fila, o entre dos filas en línea recta. Al escoger un ancho de la tabla da lo
 * mismo que comparar contra la fila. */
function anchoPorArea_mm(filas: { ancho_mm: number; mm2: number }[], area_mm2: number): number {
  let antes = { ancho_mm: 0, mm2: 0 };
  for (const f of filas) {
    if (area_mm2 <= f.mm2 + 1e-9) return antes.ancho_mm + ((area_mm2 - antes.mm2) * (f.ancho_mm - antes.ancho_mm)) / (f.mm2 - antes.mm2);
    antes = f;
  }
  return (area_mm2 * antes.ancho_mm) / antes.mm2;
}

function grupoMulti(cables: CableEnBandeja[], tipo: 'escalera' | 'solido'): GrupoEnBandeja {
  const grande = (c: CableEnBandeja) => !c.tierra && seccion_mm2(c.calibre) >= S_4_0 - 0.1, solido = tipo === 'solido', parte = solido ? '(A)(3)' : '(A)(1)';
  const Sd = suma(cables.filter(grande), (c) => c.diametro_mm), chicos = cables.filter((c) => !grande(c)), A = suma(chicos, (c) => area(c.diametro_mm));
  const filas = tabla.multiconductor.filas.map((f) => ({ ancho_mm: f.ancho_mm, mm2: solido ? f.solido_mm2 : f.ventilado_mm2 })), resta = tabla.multiconductor.restaPorDiametro_mm[solido ? 'solido' : 'ventilado'];
  const base = { clase: 'multiconductor', sumaDiametros_mm: Sd, area_mm2: A } as const;
  if (!chicos.length) return { ...base, regla: 'capa', numeral: `392.22${parte}(a)`, ancho_mm: solido ? Sd / 0.9 : Sd };
  if (!Sd) return { ...base, regla: 'area', numeral: `392.22${parte}(b)`, ancho_mm: anchoPorArea_mm(filas, A) };
  return { ...base, regla: 'mixta', numeral: `392.22${parte}(c)`, ancho_mm: Math.max(anchoPorArea_mm(filas, A + resta * Sd), solido ? Sd / 0.9 : Sd) };
}

function grupoSolo(cables: CableEnBandeja[]): GrupoEnBandeja {
  const S = cables.filter((c) => !c.tierra).map((c) => seccion_mm2(c.calibre)), D = suma(cables, (c) => c.diametro_mm), base = { clase: 'unSoloConductor' } as const;
  // Hasta 4/0 AWG, todos en una sola capa: 392.22(B)(1)(d). También los menores de 1/0, que admite el RETIE y la tabla no cubre.
  if (S.some((s) => s <= S_4_0 + 0.1) || !S.length) return { ...base, regla: 'capa', numeral: '392.22(B)(1)(d)', sumaDiametros_mm: D, area_mm2: 0, ancho_mm: D };
  const grande = (c: CableEnBandeja) => !c.tierra && seccion_mm2(c.calibre) >= S_1000 - 0.1;
  const Sd = suma(cables.filter(grande), (c) => c.diametro_mm), chicos = cables.filter((c) => !grande(c)), A = suma(chicos, (c) => area(c.diametro_mm));
  const filas = tabla.unSoloConductor.filas.map((f) => ({ ancho_mm: f.ancho_mm, mm2: f.ventilado_mm2 }));
  if (!chicos.length) return { ...base, regla: 'capa', numeral: '392.22(B)(1)(a)', sumaDiametros_mm: Sd, area_mm2: 0, ancho_mm: Sd };
  if (!Sd) return { ...base, regla: 'area', numeral: '392.22(B)(1)(b)', sumaDiametros_mm: 0, area_mm2: A, ancho_mm: anchoPorArea_mm(filas, A) };
  return { ...base, regla: 'mixta', numeral: '392.22(B)(1)(c)', sumaDiametros_mm: Sd, area_mm2: A, ancho_mm: Math.max(Sd, anchoPorArea_mm(filas, A + tabla.unSoloConductor.restaPorDiametro_mm * Sd)) };
}

const suma = (cables: CableEnBandeja[], f: (c: CableEnBandeja) => number) => cables.reduce((s, c) => s + c.cantidad * f(c), 0);

/** Un grupo en una frase, para la pantalla y los informes. */
export function textoGrupo(g: GrupoEnBandeja): string {
  const de = g.clase === 'unSoloConductor' ? 'Cables de un solo conductor' : 'Cables multiconductores';
  return `${de}: ${g.regla === 'capa' ? `en una sola capa, sin otros encima, suma de diámetros ${es(g.sumaDiametros_mm)} mm` : g.regla === 'area' ? `sección ${es(g.area_mm2)} mm²` : `los grandes en una sola capa, sin otros encima, ${es(g.sumaDiametros_mm)} mm; los demás al lado, ${es(g.area_mm2)} mm²`} (NTC 2050, ${g.numeral})`;
}

/** El ancho normalizado y los niveles para ese ancho necesario. */
export function escogerAncho(necesario_mm: number, anchos: number[], maximo_mm = Infinity): { ancho_mm: number; niveles: number } {
  const lista = [...anchos].sort((x, y) => x - y), hasta = lista.filter((x) => x <= maximo_mm), usables = hasta.length ? hasta : lista;
  for (let niveles = 1; ; niveles++) {
    const ancho_mm = usables.find((x) => x >= necesario_mm / niveles - 1e-9);
    if (ancho_mm) return { ancho_mm, niveles };
  }
}

/** Si ese cable va en una sola capa, sin otros encima, con la regla que le tocó a su grupo. */
export function enUnaCapa(c: Pick<CableEnBandeja, 'calibre' | 'conductores' | 'tierra'>, grupos: GrupoEnBandeja[]): boolean {
  const multi = c.conductores > 1 || (!!c.tierra && grupos.some((x) => x.clase === 'multiconductor')), g = grupos.find((x) => x.clase === (multi ? 'multiconductor' : 'unSoloConductor'));
  return g?.regla === 'capa' || (g?.regla === 'mixta' && !c.tierra && seccion_mm2(c.calibre) >= (multi ? S_4_0 : S_1000) - 0.1);
}

/** Lo que no sale de una cuenta y hay que cumplir al montarla. */
const literal = (x: string): Ref => ({ ...RETIE_TABLAS, numeral: `Artículo 3.17.6.2, literal ${x}` });
export const REQUISITOS_BANDEJA: { texto: string; ref: Ref }[] = [
  { texto: 'No va en viviendas, fosos de ascensor, ductos de ventilación ni sitios con alta concentración de personas.', ref: literal('s') },
  { texto: 'Los cables deben estar certificados y marcados para bandeja.', ref: literal('b') },
  { texto: 'Los tramos metálicos deben quedar unidos eléctricamente entre sí.', ref: literal('a') },
  { texto: 'Queda a la vista y accesible.', ref: literal('g') },
  { texto: 'Con conductores de más de 600 V lleva un aviso de peligro permanente, cada 3 m o menos.', ref: literal('h') },
  { texto: 'No comparte la bandeja con tuberías de gas ni de líquidos.', ref: literal('m') },
  { texto: 'Si le da el sol, la bandeja y los cables deben resistir la radiación ultravioleta.', ref: literal('p') }
];

/** Los pasos de un grupo, para leerlos con su numeral. */
function pasosDe(g: GrupoEnBandeja, tipo: 'escalera' | 'solido'): Paso[] {
  const resta = g.clase === 'unSoloConductor' ? tabla.unSoloConductor.restaPorDiametro_mm : tabla.multiconductor.restaPorDiametro_mm[tipo === 'solido' ? 'solido' : 'ventilado'], de = g.clase === 'unSoloConductor' ? 'de un solo conductor' : 'multiconductores';
  return [
    ...(g.regla !== 'area' ? [{ nombre: g.regla === 'mixta' ? `Diámetros de los cables grandes, ${de}` : `Diámetros de los cables ${de}`, formula: 'Sd = suma de diámetros', valor: g.sumaDiametros_mm, unidad: 'mm' }] : []),
    ...(g.regla !== 'capa' ? [{ nombre: g.regla === 'mixta' ? 'Sección de los demás cables' : `Sección de los cables ${de}`, formula: 'suma de π × D² ÷ 4', valor: g.area_mm2, unidad: 'mm²' }] : []),
    { nombre: 'Ancho que ocupan', formula: g.regla === 'capa' ? `${tipo === 'solido' && g.clase === 'multiconductor' ? 'Sd ÷ 0,9' : 'una sola capa'}, ${g.numeral}` : g.regla === 'area' ? `donde la tabla admite esa sección, ${g.numeral}` : `donde la tabla admite la sección más ${resta} × Sd, ${g.numeral}`, valor: g.ancho_mm, unidad: 'mm' }
  ];
}

export function bandeja(p: PedidoBandeja): Resultado<Bandeja | null> {
  const mal = (texto: string, refs: Ref[] = [ntc('392.22')]): Resultado<null> => ({ valor: null, pasos: [], advertencias: [texto], referencias: refs });
  const cables = p.cables.filter((c) => c.cantidad > 0);
  if (!cables.length) return mal('Agrega los cables que van en la bandeja.');
  if (cables.some((c) => !(c.diametro_mm > 0))) return mal('Falta el diámetro exterior de un cable. Está en su ficha técnica.');
  if (cables.some((c) => !Number.isFinite(seccion_mm2(c.calibre)))) return mal('Un calibre no está en la tabla de conductores.');
  if (!(p.reserva_pct >= 0)) return mal('La reserva va de cero en adelante.');
  const solos = cables.filter((c) => c.conductores === 1 && !c.tierra), varios = cables.filter((c) => c.conductores > 1), tierras = cables.filter((c) => c.tierra);
  const advertencias: string[] = [], conReserva = 1 + p.reserva_pct / 100;
  if (solos.length) advertencias.push('Los cables de un solo conductor van en bandeja en instalaciones industriales atendidas por personal calificado, de 1/0 AWG en adelante y marcados para bandeja: NTC 2050, 392.10(B)(1). Fuera de la industria, el RETIE los admite hasta 1/0 AWG, amarrados y separados de los mayores por una pared rígida (L3, 3.17.6.2 q).');

  if (p.tipo === 'canalVentilado' || p.tipo === 'canalSolido') {
    const ventilado = p.tipo === 'canalVentilado', numeral = ventilado ? '392.22(A)(5)' : '392.22(A)(6)';
    if (solos.length && (varios.length || !ventilado)) return mal(ventilado ? 'En un canal no se mezclan cables multiconductores y de un solo conductor: la norma da la ocupación de cada clase por aparte.' : 'La norma no da la ocupación de un canal sólido con cables de un solo conductor.');
    if (solos.length) {
      const D = suma(cables, (c) => c.diametro_mm), ancho = [50, 75, 100, 150].find((w) => w >= D * conReserva - 1e-9), ref = [ntc('392.22(B)(2)')];
      if (!ancho) return mal('No caben en un canal de 150 mm. Usa una bandeja.', ref);
      return { valor: { ancho_mm: ancho, niveles: 1, ocupado_mm: D, necesario_mm: D * conReserva, grupos: [{ clase: 'unSoloConductor', regla: 'capa', numeral: '392.22(B)(2)', sumaDiametros_mm: D, area_mm2: 0, ancho_mm: D }] }, pasos: [{ nombre: 'Diámetros de los cables', formula: 'su suma no pasa del ancho interior, 392.22(B)(2)', valor: D, unidad: 'mm' }], advertencias, referencias: ref };
    }
    const A = suma(cables, (c) => area(c.diametro_mm)), uno = cables.reduce((s, c) => s + c.cantidad, 0) === 1, filas = tabla[p.tipo].map((f) => ({ ancho_mm: f.ancho_mm, mm2: uno ? f.uno_mm2 : f.varios_mm2 }));
    const fila = filas.find((f) => f.mm2 >= A * conReserva - 1e-9);
    if (!fila) return mal('No caben en un canal de 150 mm. Usa una bandeja.', [ntc(numeral)]);
    return {
      valor: { ancho_mm: fila.ancho_mm, niveles: 1, ocupado_mm: anchoPorArea_mm(filas, A), necesario_mm: anchoPorArea_mm(filas, A * conReserva), grupos: [{ clase: 'multiconductor', regla: 'area', numeral, sumaDiametros_mm: 0, area_mm2: A, ancho_mm: anchoPorArea_mm(filas, A) }] },
      pasos: [{ nombre: uno ? 'Sección del cable' : 'Sección de los cables', formula: 'suma de π × D² ÷ 4', valor: A, unidad: 'mm²' }, { nombre: `Lo que admite un canal de ${fila.ancho_mm} mm`, formula: `Tabla ${numeral}, ${uno ? 'un solo cable' : 'más de un cable'}`, valor: fila.mm2, unidad: 'mm²' }],
      advertencias, referencias: [ntc(numeral)]
    };
  }

  const tipo = p.tipo;
  if (solos.length && tipo === 'solido') return mal('La norma no da la ocupación de una bandeja de fondo sólido con cables de un solo conductor, 392.22(B). Usa una de escalera o de fondo ventilado.');
  if (solos.length && varios.length) advertencias.push('Van juntos cables multiconductores y de un solo conductor. La norma da la ocupación de cada clase por aparte: van separados por un divisor, y el ancho suma las dos partes.');
  // La tierra suelta se cuenta con los multiconductores si los hay.
  const grupos = [...(varios.length || !solos.length ? [grupoMulti([...varios, ...tierras], tipo)] : []), ...(solos.length ? [grupoSolo([...solos, ...(varios.length ? [] : tierras)])] : [])];
  const ocupado_mm = grupos.reduce((s, g) => s + g.ancho_mm, 0), necesario_mm = ocupado_mm * conReserva, { ancho_mm, niveles } = escogerAncho(necesario_mm, ANCHOS_mm, p.anchoMaximo_mm);
  return {
    valor: { ancho_mm, niveles, ocupado_mm, necesario_mm, grupos },
    pasos: [
      ...grupos.flatMap((g) => pasosDe(g, tipo)),
      ...(p.reserva_pct > 0 ? [{ nombre: 'Con la reserva', formula: 'ancho × (1 + reserva)', sustitucion: `${es(ocupado_mm, 1)} × ${es(conReserva, 2)}`, valor: necesario_mm, unidad: 'mm' }] : []),
      { nombre: niveles > 1 ? `Ancho de cada uno de los ${niveles} niveles` : 'Ancho normalizado', formula: 'el siguiente de la tabla', valor: ancho_mm, unidad: 'mm' }
    ],
    advertencias, referencias: [...grupos.map((g) => ntc(g.numeral)), RETIE_TABLAS]
  };
}

export interface PedidoCorrienteBandeja {
  calibre: string;
  material: Material;
  /** Portadores de corriente dentro del cable. 1: cable de un solo conductor. */
  portadores: number;
  ambiente_C: number;
  aislamiento_C: AislamientoC;
  /** Tapa sólida y continua en más de 1,8 m. */
  conTapa: boolean;
}

/** La corriente de un cable en bandeja, 392.80(A). En los multiconductores el agrupamiento cuenta los conductores del propio cable, no
 * los de la bandeja. La de los de un solo conductor sale de las Tablas 310.15(B)(17) y (19), que faltan: no se da. */
export function corrienteEnBandeja(p: PedidoCorrienteBandeja): Resultado<number | null> {
  if (p.portadores <= 1) return { valor: null, pasos: [], advertencias: ['Falta la Tabla 310.15(B)(17) de la NTC 2050 para dar la corriente de un cable de un solo conductor en bandeja.'], referencias: [ntc('392.80(A)(2)')] };
  const r = ampacidadConductor(p), k = p.conTapa ? tabla.ampacidad.multiconductorConTapa : 1;
  if (r.valor.ampacidad_A === null) return { ...r, valor: null };
  const [aislamiento, corregida, terminal] = r.pasos, conTapa_A = corregida.valor * k, valor = Math.min(conTapa_A, terminal.valor);
  return {
    valor,
    pasos: [aislamiento, corregida, ...(k < 1 ? [{ nombre: 'Con tapa en más de 1,8 m', formula: '95 %, 392.80(A)(1)(b)', sustitucion: `${es(corregida.valor, 2)} × ${es(k, 2)}`, valor: conTapa_A, unidad: 'A' }] : []), terminal],
    advertencias: r.advertencias, referencias: [ntc('392.80(A)(1)'), ...r.referencias]
  };
}
export const FACTOR_TAPA = tabla.ampacidad.multiconductorConTapa;
