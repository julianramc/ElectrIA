import { ITEMS_INSPECCION, type ItemInspeccion, type TipoObra } from '../../data/retie/preinspeccion';
import { lvSupplied, type Feeder, type Project } from '../../types';
import { feederFamily } from '../cableFamily';
import { evaluateFeeder, voltageDropPct } from '../electrical';
import { QUIMICAS } from '../fv/proteccionBateria';
import { disenoFv } from '../fv/proyecto';
import { numeroEs } from '../numeroEs';
import type { Paso, Ref, Resultado } from '../resultado';
import { esTrifilar } from '../sistema';
import { boardVoltageV } from '../boardVoltage';
import { cableDeAcometida } from './acometidaProyecto';
import { nombreDeCircuito, revisarTuberias } from './canalizacionProyecto';
import { paresCoordinados } from './coordinacionProyecto';
import { capacidades } from './cortocircuitoProyecto';
import { datosTierra, tierraExigida, usoDe } from './fallaTierraProyecto';
import { tierraDeProyecto } from './puestaTierraProyecto';
import { peoresCasos } from './regulacionProyecto';
import { coloresRed } from './tablero';
import { transformadorCalculado, transformadorDelProyecto } from './transformadorProyecto';
import { tuberiasPorRevisar } from './tuberiaCircuito';

/** La lista de pre-inspección de un proyecto: los puntos que le tocan, lo que la persona marcó en la obra y lo que el diseño ya permite proponer.
 * Es una ayuda para llegar preparado. No es el dictamen ni la declaración de cumplimiento. */

export type EstadoItem = 'cumple' | 'no-cumple' | 'no-aplica';
export interface MarcaItem { estado?: EstadoItem; nota?: string }
/** Lo que se guarda en el proyecto. */
export interface PreinspeccionElegida { tipos?: TipoObra[]; /** AAAA-MM-DD */ fecha?: string; reviso?: string; items?: Record<string, MarcaItem> }

/** Lo que dice el diseño de un punto. Sin `estado` es solo un dato para mirarlo en la obra. */
export interface Propuesta { estado?: EstadoItem; razon: string }
export interface ItemRevisado { item: ItemInspeccion; estado: EstadoItem | 'sin-revisar'; nota?: string; propuesta?: Propuesta; /** Está marcado como que cumple, y el diseño dice que no. */ contradice: boolean }
export interface Preinspeccion { tipos: TipoObra[]; items: ItemRevisado[]; cumple: number; noCumple: number; noAplica: number; sinRevisar: number }

export const EDICION_RETIE = 'Resolución 40284 del 23 de junio de 2026';
export const refDe = (x: Pick<ItemInspeccion, 'libro' | 'numeral' | 'literal'>): Ref => ({ norma: `RETIE L${x.libro}`, numeral: `${x.numeral.split('.').length === 2 ? `Título ${x.numeral.split('.')[1]}` : x.numeral}${x.literal ? `, ${/ y |,/.test(x.literal) ? 'literales' : 'literal'} ${x.literal}` : ''}`, edicion: EDICION_RETIE });

const n = (x: number, d = 1) => numeroEs(x, d);
const lista = (t: readonly string[]) => (t.length > 4 ? `${t.slice(0, 4).join(', ')} y ${t.length - 4} más` : t.length > 1 ? `${t.slice(0, -1).join(', ')} y ${t[t.length - 1]}` : t[0]);
const cargas = (p: Project) => p.feeders.filter((f) => !f.generation);
const ramales = (p: Project) => cargas(p).filter((f) => !f.feedsBoardId);
const nombres = (p: Project, fs: readonly Feeder[]) => lista(fs.map((f) => nombreDeCircuito(p, f)));
const esSolar = (p: Project) => !!p.pv || p.feeders.some((f) => f.loadType === 'pv');
/** El transformador que se calculó en su página o, si no, el propio del proyecto. El de la red pública no es de esta obra. */
const calculado = (p: Project) => p.transformadorCo && transformadorCalculado(p);
const trafo_kVA = (p: Project) => { const t = transformadorDelProyecto(p); return calculado(p)?.capacidad.valor?.placa.potencia_kVA ?? (t?.propio ? t.potencia_kVA : undefined); };

/** Lo que se ve del proyecto. La persona puede cambiarlo. */
export function tiposDe(p: Project): TipoObra[] {
  const raiz = p.boards.find((b) => !b.upstreamId), mt = !!p.transformadorCo || !!p.redAerea?.tramos.length || (!!raiz?.sourceKva && !lvSupplied(raiz));
  return [usoDe(p) === 'vivienda' ? 'vivienda' : 'comercial', ...(esSolar(p) ? ['solar' as const] : []), ...(mt ? ['mt' as const] : [])];
}

/** La potencia que da la acometida del proyecto con su interruptor. */
function instalable_kVA(p: Project): { kVA: number; A: number } | undefined {
  const raiz = p.boards.find((b) => !b.upstreamId), A = cableDeAcometida(p)?.interruptor_A;
  if (!raiz || !A) return undefined;
  const V = boardVoltageV(p, raiz.id);
  return { A, kVA: ((esTrifilar(p) ? 1 : Math.sqrt(3)) * V * A) / 1000 };
}
const potencia = (p: Project, regla: string): Propuesta | undefined => { const s = instalable_kVA(p); return s && { razon: `Con el interruptor de ${n(s.A, 0)} A, la acometida del proyecto da ${n(s.kVA)} kVA. ${regla}` }; };

/** De una lista de circuitos que no pasan, el veredicto con sus nombres. */
const veredicto = (p: Project, total: number, malos: readonly Feeder[], bien: string, mal: string): Propuesta | undefined =>
  (!total ? undefined : malos.length ? { estado: 'no-cumple', razon: `${mal}: ${nombres(p, malos)}.` } : { estado: 'cumple', razon: bien });
const cuantos = (k: number, uno: string, varios: string) => (k === 1 ? uno : `${varios.replace('#', n(k, 0))}`);

const PROPUESTAS: Record<string, (p: Project) => Propuesta | undefined> = {
  diseno: (p) => potencia(p, 'El esquema sirve hasta 15 kVA y 4 cuentas.'),
  dictamen: (p) => potencia(p, 'En una construcción nueva se pide dictamen con más de 15 kVA, con 5 cuentas o más, con subestación propia, o con 10 kVA o más en paneles.'),
  caida: (p) => {
    const peores = peoresCasos(p).filter((x) => x.obligatorio);
    if (!peores.length) return undefined;
    const malos = peores.filter((x) => x.estado !== 'cumple'), texto = (x: (typeof peores)[number]) => `${x.nombre}, ${n(x.caida_pct, 2)} % en ${nombreDeCircuito(p, x.f)}`;
    return malos.length ? { estado: 'no-cumple', razon: `Pasa del límite: ${malos.map(texto).join('. ')}.` } : { estado: 'cumple', razon: `Lo más exigido del diseño: ${peores.map(texto).join('. ')}.` };
  },
  interruptores: (p) => { const c = cargas(p); return veredicto(p, c.length, c.filter((f) => { const r = evaluateFeeder(p, f); return r.ampacityStatus === 'bad' || r.protectionStatus === 'bad'; }), `En el diseño ${cuantos(c.length, 'el circuito cumple', 'cumplen los # circuitos')}.`, 'No cumplen en el diseño'); },
  ruptura: (p) => {
    const c = capacidades(p), malos = c.filter((x) => x.estado === 'no-cumple').map((x) => x.f), sin = c.filter((x) => x.estado === 'revisar').length;
    if (!c.length) return undefined;
    if (malos.length) return { estado: 'no-cumple', razon: `Les falta capacidad: ${nombres(p, malos)}.` };
    return sin ? { razon: `En el diseño hay ${cuantos(sin, 'un interruptor sin capacidad escrita', '# interruptores sin capacidad escrita')}. Mírala en la placa.` } : { estado: 'cumple', razon: `En el diseño alcanzan. El mayor cortocircuito es de ${n(Math.max(...c.map((x) => x.corto_kA)), 2)} kA.` };
  },
  coordinacion: (p) => {
    const c = paresCoordinados(p).filter((x) => x.resultado.valor), malos = c.filter((x) => x.resultado.valor!.estado === 'no-cumple').map((x) => x.abajo);
    if (!c.length) return undefined;
    if (malos.length) return { estado: 'no-cumple', razon: `No coordinan con el de arriba: ${nombres(p, malos)}.` };
    return c.every((x) => x.resultado.valor!.estado === 'cumple') ? { estado: 'cumple', razon: `En el diseño ${cuantos(c.length, 'el par coordina', 'coordinan los # pares')}.` } : { razon: 'En el diseño hay pares por confirmar con las curvas del fabricante.' };
  },
  colores: (p) => { const c = coloresRed(p); return c && { razon: `Para la tensión del proyecto: fases ${lista([...new Set(Object.values(c.fases))])}, neutro ${c.neutro} y tierra ${c.tierra}.` }; },
  cobre: (p) => { const c = ramales(p); return veredicto(p, c.length, c.filter((f) => feederFamily(p, f).conductor === 'al'), 'En el diseño todos los ramales son de cobre.', 'En el diseño van en aluminio'); },
  cableados: (p) => {
    const c = cargas(p).filter((f) => f.cableCsaMm2 >= 8.3);
    return cargas(p).length ? (c.length ? { razon: `Van en 8 AWG o más: ${nombres(p, c)}.` } : { estado: 'no-aplica', razon: 'Ningún circuito del diseño llega a 8 AWG.' }) : undefined;
  },
  llenado: (p) => {
    const c = cargas(p), malos = [...new Set([...tuberiasPorRevisar(p).map((x) => x.f), ...revisarTuberias(p).filter((t) => !t.resultado.valor?.cumple).flatMap((t) => t.circuitos)])];
    return veredicto(p, c.length, malos, 'En el diseño ninguna tubería pasa del llenado permitido.', 'Pasa el llenado o falta la tubería');
  },
  // El diseño dice si está puesto; que dispare solo se sabe probándolo.
  gfci: (p) => {
    const c = tierraExigida(p), malos = c.filter((x) => x.resultado.valor.estado !== 'cumple').map((x) => x.f);
    return !c.length ? undefined : malos.length ? { estado: 'no-cumple', razon: `En el diseño les falta: ${nombres(p, malos)}.` } : { razon: `En el diseño lo tienen: ${nombres(p, c.map((x) => x.f))}. Falta probar que dispare.` };
  },
  ducha: (p) => { const c = ramales(p).filter((f) => datosTierra(p, f).carga === 'ducha'); return ramales(p).length ? (c.length ? veredicto(p, c.length, c.filter((f) => (f.loadItems?.length ?? 1) > 1), `En el diseño: ${nombres(p, c)}, sin otras cargas.`, 'En el diseño alimenta algo más') : { estado: 'no-aplica', razon: 'El diseño no tiene ducha eléctrica.' }) : undefined; },
  conector: (p) => (ramales(p).length && !ramales(p).some((f) => datosTierra(p, f).carga === 'ducha') ? { estado: 'no-aplica', razon: 'El diseño no tiene ducha eléctrica.' } : undefined),
  conductor: (p) => { const c = tierraDeProyecto(p)?.conductor?.valor?.calibre; return c ? { razon: `El diseño pide ${c} AWG en cobre.` } : undefined; },
  resistencia: (p) => {
    const t = tierraDeProyecto(p), v = (t?.malla ?? t?.varillas)?.valor;
    return { razon: `${v ? `El diseño calcula ${n(v.resistencia_ohm)} Ω. ` : ''}Los valores de referencia del RETIE son 25 Ω en la acometida de baja tensión y 10 Ω en una subestación de media (L3, Tabla 3.12.3.a).` };
  },
  arco: (p) => { const { r, pv } = disenoFv(p), V = r.perString * r.vocColdV; return p.pv && V > 0 ? (V >= 80 ? { razon: `Las cadenas del diseño llegan a ${n(V, 0)} V con ${n(pv.tMinC, 0)} °C: aplica.` } : { estado: 'no-aplica', razon: `Las cadenas del diseño no pasan de ${n(V, 0)} V.` }) : undefined; },
  caidaInversor: (p) => {
    const c = p.feeders.filter((f) => f.loadType === 'pv'), malos = c.filter((f) => voltageDropPct(f, p) > 3);
    return veredicto(p, c.length, malos, `En el diseño es de ${n(Math.max(...c.map((f) => voltageDropPct(f, p))), 2)} %.`, 'En el diseño pasa del 3 %');
  },
  aprobada: (p) => { const { r, pv } = disenoFv(p); return p.pv && r.inverters ? { razon: `El diseño tiene ${n(r.inverters * pv.inverter.acKw)} kW en inversores y ${n(r.kwp)} kWp en paneles.` } : undefined; },
  bateriaGrande: (p) => {
    const a = p.pv?.almacenamiento, k = a?.bateria?.capacidad_kWh, q = a?.conexion && QUIMICAS[a.conexion.quimica];
    if (!k) return undefined;
    if (q) return k <= q.umbral_kWh ? { estado: 'no-aplica', razon: `La batería del diseño es de ${n(k)} kWh, y el umbral de su química es de ${q.umbral_kWh}.` } : { razon: `La batería del diseño es de ${n(k)} kWh y pasa del umbral de su química, ${q.umbral_kWh} kWh.` };
    return k <= 10 ? { estado: 'no-aplica', razon: `La batería del diseño es de ${n(k)} kWh, y el umbral más bajo es de 10.` } : { razon: `La batería del diseño es de ${n(k)} kWh. El umbral es de 20 kWh en litio y de 70 en plomo ácido.` };
  },
  cargaPoste: (p) => {
    const S = trafo_kVA(p), fila = S && [[112.5, 510], [150, 750], [250, 1050]].find(([hasta]) => S <= hasta);
    return S ? { razon: fila ? `Para ${n(S)} kVA la norma pide ${n(fila[1], 0)} kgf o más.` : `La tabla de la norma llega a 250 kVA, y el del proyecto es de ${n(S)}.` } : undefined;
  },
  proteccionTrafo: (p) => { const v = calculado(p)?.proteccion?.valor; return v?.fusibleMaximo_A ? { razon: `En el diseño el fusible de expulsión es de ${n(v.fusibleMaximo_A)} A como máximo.` } : undefined; }
};
/** Los puntos en los que el diseño tiene algo que decir. */
export const CON_PROPUESTA = Object.keys(PROPUESTAS);

const toca = (p: Project, tipos: readonly TipoObra[]) => (i: ItemInspeccion) => i.tipos.some((t) => tipos.includes(t)) && (!i.bateria || !!p.pv?.almacenamiento?.bateria);

export function preinspeccion(p: Project): Resultado<Preinspeccion> {
  const e = p.preinspeccion ?? {}, tipos = e.tipos ?? tiposDe(p);
  const items = ITEMS_INSPECCION.filter(toca(p, tipos)).map((item): ItemRevisado => {
    const m = e.items?.[item.id], propuesta = PROPUESTAS[item.id]?.(p);
    return { item, estado: m?.estado ?? 'sin-revisar', ...(m?.nota ? { nota: m.nota } : {}), ...(propuesta ? { propuesta } : {}), contradice: m?.estado === 'cumple' && propuesta?.estado === 'no-cumple' };
  });
  const cuenta = (x: ItemRevisado['estado']) => items.filter((i) => i.estado === x).length, sinRevisar = cuenta('sin-revisar'), noCumple = cuenta('no-cumple'), contradicen = items.filter((i) => i.contradice);
  const advertencias = [
    ...(items.length ? [] : ['Escoge qué tipo de obra es para armar la lista.']),
    ...(sinRevisar ? [`${sinRevisar === 1 ? 'Falta 1 punto' : `Faltan ${sinRevisar} puntos`} por revisar.`] : []),
    ...(noCumple ? [`${noCumple === 1 ? 'Hay 1 punto que no cumple' : `Hay ${noCumple} puntos que no cumplen`}.`] : []),
    ...contradicen.map((i) => `Marcaste que cumple, y el diseño dice que no: ${i.item.texto} ${i.propuesta!.razon}`)
  ];
  const paso = (nombre: string, valor: number): Paso => ({ nombre, formula: `Puntos de la lista: ${nombre.toLowerCase()}`, valor, unidad: `de ${items.length}` });
  return {
    valor: { tipos: [...tipos], items, cumple: cuenta('cumple'), noCumple, noAplica: cuenta('no-aplica'), sinRevisar },
    pasos: [paso('Cumple', cuenta('cumple')), paso('No cumple', noCumple), paso('No aplica', cuenta('no-aplica')), paso('Sin revisar', sinRevisar)],
    advertencias, referencias: items.map((i) => refDe(i.item))
  };
}

/** Marca un punto. Sin estado ni nota, vuelve a quedar sin revisar. */
export function marcar(p: Project, id: string, m: MarcaItem): PreinspeccionElegida {
  const { [id]: _antes, ...resto } = p.preinspeccion?.items ?? {}, limpia: MarcaItem = { ...(m.estado ? { estado: m.estado } : {}), ...(m.nota?.trim() ? { nota: m.nota } : {}) };
  return { ...p.preinspeccion, items: Object.keys(limpia).length ? { ...resto, [id]: limpia } : resto };
}

/** Deja marcado lo que el diseño propone en los puntos sin revisar. Lo que ya marcó la persona no se toca. */
export function aceptarPropuestas(p: Project): PreinspeccionElegida {
  const nuevas = preinspeccion(p).valor.items.filter((i) => i.estado === 'sin-revisar' && i.propuesta?.estado).map((i): [string, MarcaItem] => [i.item.id, { estado: i.propuesta!.estado, nota: i.nota ?? i.propuesta!.razon }]);
  return { ...p.preinspeccion, items: { ...p.preinspeccion?.items, ...Object.fromEntries(nuevas) } };
}

/** Todo revisado y nada sin cumplir. */
export const preinspeccionLista = (p: Project): boolean => { const v = preinspeccion(p).valor; return v.items.length > 0 && !v.sinRevisar && !v.noCumple; };
