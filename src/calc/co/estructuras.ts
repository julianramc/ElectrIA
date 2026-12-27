import type { Con } from '../../norms/operadores';
import type { Estado, Paso, Ref, Resultado } from '../resultado';
import { desnudo, nombreDesnudo, type Desnudo } from './conductoresDesnudos';
import { ordenar, type DisposicionId, type RedAerea, type SistemaRed, type TramoRed } from './redAerea';
import { numeroEs } from '../numeroEs';

/** Las estructuras del operador para una red aérea: cuál sirve en cada punto según el vano y el ángulo de la línea, y cuántas van. */

type O = Con<'estructuras'>;

export type Configuracion = 'suspension' | 'angulo' | 'retencion' | 'terminal';
export const CONFIGURACIONES: Record<Configuracion, { nombre: string; uso: string }> = {
  suspension: { nombre: 'Suspensión', uso: 'Tramos rectos o casi rectos.' },
  angulo: { nombre: 'Ángulo', uso: 'Donde la línea cambia de dirección.' },
  retencion: { nombre: 'Retención', uso: 'Ángulos grandes, o donde el conductor se corta a cada lado.' },
  terminal: { nombre: 'Terminal', uso: 'Donde la línea termina.' }
};
/** El cable que va aparte de las fases. */
export type CableArriba = 'ninguno' | 'neutro' | 'guarda';
export type Terreno = 'plano' | 'ondulado';
export type DisposicionApoyo = DisposicionId | 'vertical';

interface Comun { id: string; poste_kgf: number; retenidas: number; /** El vano que cabe por flecha en terreno plano. */ plano_m: number; /** El que cabe por separación entre fases. */ separacion_m?: number }
type Curva = readonly (readonly [number, number])[];
export interface Montaje extends Comun { cable: CableArriba; peso_m: Record<string, number>; curvas: Record<string, Curva> }
export interface PuntoTerminal { vano_m: number; cable_pulg: string; angulo_deg: number }
export interface MontajeTerminal extends Comun { cables: CableArriba[]; /** Las retenidas que toman las fases. Las demás son del cable aparte o del poste auxiliar. */ deFases: number; posteAuxiliar?: { alto_m: number; carga_kgf: number }; puntos: Record<string, PuntoTerminal> }
export interface Estructura {
  codigo: string;
  disposicion: DisposicionApoyo;
  configuracion: Configuracion;
  edicion: string;
  pagina: number;
  postes: number;
  alto_m: number;
  cruceta_mm?: number;
  montajes?: Montaje[];
  terminales?: MontajeTerminal[];
}
export const estructurasDe = (o: O) => o.estructuras.estructuras as unknown as readonly Estructura[];
export const estructura = (codigo: string, o: O): Estructura | undefined => estructurasDe(o).find((e) => e.codigo === codigo);
export const refEstructura = (e: Estructura, o: O): Ref => ({ norma: `${o.estructuras.norma} ${e.codigo}`, numeral: e.configuracion === 'terminal' ? 'Puntos de diseño' : 'Curvas de utilización', edicion: e.edicion });
export const VANO_POR_DEFECTO_m = 100;

/** El ACSR que el operador toma como equivalente de un AAAC, o el mismo conductor. */
export const equivalente = (c: Desnudo, o: O): string => o.estructuras.equivalentes[c.codigo] ?? c.codigo;
/** La columna de la tabla que le toca a un conductor: la suya o la que el operador manda usar. Los AAAC van con su ACSR equivalente. */
export function columnaDe(c: Desnudo, tabla: Record<string, unknown>, o: O): string | undefined {
  const acsr = equivalente(c, o), sigue = o.estructuras.sinCurva[acsr] as string | undefined;
  // La hache no trae 1/0 ni 2 AWG: se toma 2/0, que es más exigente.
  return [acsr, sigue, ...(['Sparrow', 'Raven'].includes(acsr) ? ['Quail'] : [])].find((x) => x !== undefined && x in tabla);
}
/** Vano viento máximo para un ángulo: recta entre los puntos de la curva. Pasada la curva, no hay vano que sirva. */
export function vanoDeCurva(curva: Curva, angulo_deg: number): number {
  if (angulo_deg <= curva[0][0]) return curva[0][1];
  for (let i = 1; i < curva.length; i++) { const [a, va] = curva[i - 1], [b, vb] = curva[i]; if (angulo_deg <= b) return va + ((vb - va) * (angulo_deg - a)) / (b - a); }
  return 0;
}
/** Hasta dónde llega una curva: el ángulo más grande con el que ese vano todavía sirve. */
export function anguloMaximo(curva: Curva, vano_m: number): number | undefined {
  for (let i = curva.length - 1; i > 0; i--) { const [a, va] = curva[i - 1], [b, vb] = curva[i]; if (vb >= vano_m) return b; if (va >= vano_m) return a + ((b - a) * (va - vano_m)) / (va - vb); }
  return curva[0][1] >= vano_m ? curva[0][0] : undefined;
}

export interface PuntoRed { disposicion: DisposicionApoyo; cable: CableArriba; conductor: Desnudo; angulo_deg: number; /** El promedio de los vanos de los dos lados. */ vanoViento_m: number; vanoMayor_m: number; terreno: Terreno }
export type Motivo = 'curva' | 'flecha' | 'separacion' | 'diseño';
export interface Opcion { estructura: Estructura; montaje: string; poste_kgf: number; retenidas: number; /** El vano más largo que acepta en ese punto. */ limite_m: number; motivo: Motivo; cabe: boolean; /** Vano peso que aguanta. En terreno plano nunca limita; con desnivel hay que compararlo con el del perfil. */ peso_m?: number; terminal?: PuntoTerminal; auxiliar?: { alto_m: number; carga_kgf: number } }

const menor = (topes: [Motivo, number | undefined][]) => topes.filter((t): t is [Motivo, number] => t[1] !== undefined).reduce((a, b) => (b[1] < a[1] ? b : a));
const porVano = (m: Comun, terreno: Terreno): [Motivo, number | undefined][] => [['flecha', terreno === 'plano' ? m.plano_m : undefined], ['separacion', m.separacion_m]];

/** Lo que el operador tiene para un punto donde la línea sigue, de lo más sencillo a lo más fuerte: primero sin retenida. */
export function opcionesDePaso(p: PuntoRed, o: O): Opcion[] {
  const orden: Configuracion[] = ['suspension', 'angulo', 'retencion'];
  return estructurasDe(o).filter((e) => e.disposicion === p.disposicion && e.montajes).sort((a, b) => orden.indexOf(a.configuracion) - orden.indexOf(b.configuracion)).flatMap((e) => e.montajes!.filter((m) => m.cable === p.cable).sort((a, b) => a.retenidas - b.retenidas).flatMap((m): Opcion[] => {
    const col = columnaDe(p.conductor, m.curvas, o);
    if (!col) return [];
    const curva_m = vanoDeCurva(m.curvas[col], p.angulo_deg), vanos = porVano(m, p.terreno), [motivo, limite_m] = menor([['curva', curva_m], ...vanos]);
    const cabe = p.vanoViento_m <= curva_m && vanos.every(([, x]) => x === undefined || p.vanoMayor_m <= x);
    return [{ estructura: e, montaje: m.id, poste_kgf: m.poste_kgf, retenidas: m.retenidas, limite_m, motivo, cabe, peso_m: m.peso_m[col] }];
  }));
}
/** Lo que el operador tiene para el final de una línea. */
export function opcionesDeFin(p: Omit<PuntoRed, 'angulo_deg' | 'vanoViento_m'>, o: O): Opcion[] {
  return estructurasDe(o).filter((e) => e.disposicion === p.disposicion && e.terminales).flatMap((e) => e.terminales!.filter((m) => m.cables.includes(p.cable)).flatMap((m): Opcion[] => {
    const col = columnaDe(p.conductor, m.puntos, o);
    if (!col) return [];
    const terminal = m.puntos[col], [motivo, limite_m] = menor([['diseño', terminal.vano_m], ...porVano(m, p.terreno)]);
    return [{ estructura: e, montaje: m.id, poste_kgf: m.poste_kgf, retenidas: m.retenidas, limite_m, motivo, cabe: p.vanoMayor_m <= limite_m, terminal, ...(m.posteAuxiliar ? { auxiliar: m.posteAuxiliar } : {}) }];
  }));
}
/** La primera que cabe; si ninguna, la que más vano acepta. */
export const elegir = (opciones: readonly Opcion[]): Opcion | undefined => opciones.find((o) => o.cabe) ?? [...opciones].sort((a, b) => b.limite_m - a.limite_m)[0];

export type Lugar = 'linea' | 'fin' | 'derivacion';
export interface Apoyo {
  tramo: string;
  lugar: Lugar;
  cantidad: number;
  sistema: SistemaRed;
  conductor: Desnudo;
  angulo_deg: number;
  vanoViento_m: number;
  /** Ausente si el operador no tiene una para ese caso. */
  opcion?: Opcion;
  estado: Estado;
}
export interface RenglonEstructura { codigo: string; montaje: string; configuracion: Configuracion; cantidad: number; postes: number; poste: string; retenidas: number }
export interface EstructurasRed { apoyos: Apoyo[]; vanos: Record<string, { cantidad: number; largo_m: number }>; resumen: RenglonEstructura[]; postes: number; auxiliares: number; retenidas: number; tierras: number; estado: Estado }

const es = (n: number, d = 0) => numeroEs(n, d);
const apoyoDe = (red: RedAerea, s: SistemaRed): DisposicionApoyo | undefined => (s === 'trifasica' ? red.disposicion : s === 'monofasica' ? 'vertical' : undefined);
const cableDe = (red: RedAerea, s: SistemaRed): CableArriba => (s === 'trifasica' ? red.cable ?? 'neutro' : 'neutro');
/** El vano de partida cuando nadie escribe uno: 100 m, o menos si en recta la suspensión o el terminal no los aceptan. */
export function vanoPorDefecto_m(red: RedAerea, sistema: SistemaRed, c: Desnudo, o: O): number {
  const disposicion = apoyoDe(red, sistema), terreno = red.terreno ?? 'plano', punto = { cable: cableDe(red, sistema), conductor: c, vanoMayor_m: 0, terreno };
  if (!disposicion) return VANO_POR_DEFECTO_m;
  const recta = opcionesDePaso({ ...punto, disposicion, angulo_deg: 0, vanoViento_m: 0 }, o)[0], fines = estructurasDe(o).filter((e) => e.disposicion === disposicion).flatMap((e) => e.terminales ?? []).filter((m) => m.cables.includes(punto.cable)).map((m) => menor([...porVano(m, terreno), ['diseño', Infinity]])[1]);
  return Math.min(VANO_POR_DEFECTO_m, recta?.limite_m || Infinity, fines.length ? Math.max(...fines) : Infinity);
}
export const nombreMontaje = (o: Pick<Opcion, 'estructura' | 'montaje'>): string => `${o.estructura.codigo}, montaje ${o.montaje}`;
/** Lo que se entierra un poste: en EPM, la décima parte más 60 cm. */
export const empotramiento_m = (alto_m: number, { estructuras: { empotramiento: e } }: O): number => e.fraccion * alto_m + e.fijo_m;
const MOTIVO: Record<Motivo, string> = { curva: 'la curva de utilización', flecha: 'la flecha en terreno plano', separacion: 'la separación entre fases', diseño: 'el punto de diseño' };

export function estructurasDeRed(red: RedAerea, operador: O): Resultado<EstructurasRed | null> {
  const { puestaTierra } = operador.estructuras;
  const referencias: Ref[] = [], sinValor = (texto: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [texto], referencias }), orden = ordenar(red.tramos), base = desnudo(red.conductor), terreno = red.terreno ?? 'plano';
  if (!orden?.length || !base || orden.some((t) => !(t.longitud_m > 0))) return sinValor('Completa los tramos de la red para ver sus estructuras.');
  if (orden.some((t) => (t.angulo_deg ?? 0) < 0 || (t.angulo_deg ?? 0) > 90)) return sinValor('El ángulo de la línea va de 0 a 90 grados.');
  const sistemaDe = (t: TramoRed) => t.sistema ?? red.sistema, conductorDe = (t: TramoRed) => desnudo(t.conductor ?? red.conductor) ?? base, advertencias: string[] = [], pasos: Paso[] = [], apoyos: Apoyo[] = [], vanos: EstructurasRed['vanos'] = {};
  for (const t of orden) {
    const pedido = t.vano_m || red.vano_m || vanoPorDefecto_m(red, sistemaDe(t), conductorDe(t), operador), cantidad = Math.max(1, Math.ceil(t.longitud_m / pedido - 1e-9));
    vanos[t.id] = { cantidad, largo_m: t.longitud_m / cantidad };
    pasos.push({ nombre: `Vanos del tramo ${t.id}`, formula: 'longitud / vano, hacia arriba', sustitucion: `${es(t.longitud_m)} / ${es(pedido)}`, valor: cantidad, unidad: '' });
  }
  const poner = (t: TramoRed, lugar: Lugar, cantidad: number, conductor: Desnudo, vanoMayor_m: number, paso?: { angulo_deg: number; vanoViento_m: number; amarre?: boolean }) => {
    const sistema = sistemaDe(t), disposicion = apoyoDe(red, sistema), punto = { cable: cableDe(red, sistema), conductor, vanoMayor_m, terreno };
    const todas = !disposicion ? [] : paso ? opcionesDePaso({ ...punto, ...paso, disposicion }, operador) : opcionesDeFin({ ...punto, disposicion }, operador), amarres = paso?.amarre ? todas.filter((o) => o.estructura.configuracion === 'retencion' && o.retenidas) : [];
    const opcion = elegir(amarres.length ? amarres : todas);
    apoyos.push({ tramo: t.id, lugar, cantidad, sistema, conductor, angulo_deg: paso?.angulo_deg ?? 0, vanoViento_m: paso?.vanoViento_m ?? vanoMayor_m, ...(opcion ? { opcion } : {}), estado: !opcion ? 'revisar' : opcion.cabe ? 'cumple' : 'no-cumple' });
  };
  for (const t of orden) {
    const { cantidad, largo_m } = vanos[t.id], hijos = orden.filter((h) => h.desde === t.id), sigue = hijos.find((h) => sistemaDe(h) === sistemaDe(t)), c = conductorDe(t);
    if (cantidad > 1) poner(t, 'linea', cantidad - 1, c, largo_m, { angulo_deg: 0, vanoViento_m: largo_m });
    if (sigue) {
      const otro = vanos[sigue.id].largo_m, d = conductorDe(sigue), amarre = d.codigo !== c.codigo;
      poner(t, 'fin', 1, d.diametro_mm > c.diametro_mm ? d : c, Math.max(largo_m, otro), { angulo_deg: t.angulo_deg ?? 0, vanoViento_m: (largo_m + otro) / 2, amarre });
      if (amarre) advertencias.push(`Al final del tramo ${t.id} cambia el conductor. Ahí el jalón no es igual a los dos lados: la estructura va con retenidas.`);
    } else poner(t, 'fin', 1, c, largo_m);
    for (const h of hijos.filter((x) => x !== sigue)) poner(h, 'derivacion', 1, conductorDe(h), vanos[h.id].largo_m);
  }

  for (const a of apoyos) {
    const donde = a.lugar === 'linea' ? `los apoyos en línea del tramo ${a.tramo}` : a.lugar === 'fin' ? `el final del tramo ${a.tramo}` : `la derivación hacia el tramo ${a.tramo}`;
    if (!a.opcion) advertencias.push(a.sistema === 'bifasica' ? `No hay estructura de dos fases en las tablas para ${donde}.` : `${operador.nombre} no trae el ${nombreDesnudo(a.conductor)} en la estructura que iría en ${donde}.`);
    else if (!a.opcion.cabe) advertencias.push(a.opcion.limite_m < 20 ? `Ninguna estructura aguanta ${es(a.angulo_deg)}° en ${donde}. Reparte el giro en dos postes o cambia la disposición.` : `Para ${donde}, el vano más largo que sirve es ${es(Math.floor(a.opcion.limite_m))} m, por ${MOTIVO[a.opcion.motivo]}.`);
  }
  if (apoyos.some((a) => a.lugar === 'derivacion')) advertencias.push('Las derivaciones se toman como un terminal en el mismo poste. Las normas revisadas no traen una estructura propia para ellas.');
  if (terreno === 'ondulado') { const pesos = apoyos.flatMap((a) => a.opcion?.peso_m ?? []); advertencias.push(`En terreno ondulado falta comparar con el perfil la altura al piso de cada vano${pesos.length ? ` y el vano peso, que aquí llega a ${es(Math.min(...pesos))} m` : ''}.`); }

  const critico = apoyos.filter((a) => a.opcion?.limite_m).sort((a, b) => b.vanoViento_m / b.opcion!.limite_m - a.vanoViento_m / a.opcion!.limite_m)[0];
  if (critico) pasos.push({ nombre: `Apoyo más exigido, ${nombreMontaje(critico.opcion!)}`, formula: `vano / vano máximo por ${MOTIVO[critico.opcion!.motivo]}`, sustitucion: `${es(critico.vanoViento_m, 1)} / ${es(critico.opcion!.limite_m, 1)}`, valor: (100 * critico.vanoViento_m) / critico.opcion!.limite_m, unidad: '%' });
  const renglones = new Map<string, RenglonEstructura>();
  for (const { opcion: o, cantidad, lugar } of apoyos) {
    if (!o) continue;
    const clave = `${o.estructura.codigo}${o.montaje}`, r = renglones.get(clave) ?? { codigo: o.estructura.codigo, montaje: o.montaje, configuracion: o.estructura.configuracion, cantidad: 0, postes: 0, poste: `${es(o.estructura.alto_m)} m y ${es(o.poste_kgf)} kgf`, retenidas: 0 };
    renglones.set(clave, { ...r, cantidad: r.cantidad + cantidad, postes: r.postes + (lugar === 'derivacion' ? 0 : cantidad * o.estructura.postes), retenidas: r.retenidas + cantidad * o.retenidas });
    if (!referencias.some((x) => x.norma.endsWith(o.estructura.codigo))) referencias.push(refEstructura(o.estructura, operador));
  }
  const suma = (f: (a: Apoyo) => number) => apoyos.reduce((s, a) => s + f(a), 0), conCable = apoyos.filter((a) => cableDe(red, a.sistema) !== 'ninguno' && a.lugar !== 'derivacion'), finales = conCable.filter((a) => a.opcion?.estructura.configuracion === 'terminal');
  const tierras = finales.length + Math.ceil(conCable.filter((a) => !finales.includes(a)).reduce((s, a) => s + a.cantidad, 0) / puestaTierra.cadaApoyos);
  if (tierras) referencias.push({ norma: puestaTierra.norma, numeral: puestaTierra.numeral, edicion: puestaTierra.edicion });
  return {
    valor: {
      apoyos, vanos, resumen: [...renglones.values()], postes: suma((a) => (a.lugar === 'derivacion' ? 0 : a.cantidad * (a.opcion?.estructura.postes ?? 1))), auxiliares: suma((a) => (a.opcion?.auxiliar ? a.cantidad : 0)), retenidas: suma((a) => a.cantidad * (a.opcion?.retenidas ?? 0)), tierras,
      estado: apoyos.some((a) => a.estado === 'no-cumple') ? 'no-cumple' : apoyos.some((a) => a.estado === 'revisar') ? 'revisar' : 'cumple'
    },
    pasos, advertencias, referencias
  };
}

export interface RenglonCatalogo { estructura: Estructura; montajes: { id: string; cables: CableArriba[]; retenidas: number; /** El vano más largo en línea recta, o el del terminal. */ limite_m: number; /** Con el vano pedido. */ angulo_deg?: number }[] }
/** Las estructuras que el operador tiene para un conductor, con lo que acepta cada montaje. */
export function catalogo(c: Desnudo, vano_m: number, terreno: Terreno, o: O): RenglonCatalogo[] {
  return estructurasDe(o).map((e): RenglonCatalogo => ({ estructura: e, montajes: [
    ...(e.montajes ?? []).flatMap((m) => { const col = columnaDe(c, m.curvas, o); if (!col) return []; const curva = m.curvas[col], limite_m = menor([['curva', Math.max(...curva.map(([, v]) => v))], ...porVano(m, terreno)])[1], angulo_deg = vano_m <= limite_m ? anguloMaximo(curva, vano_m) : undefined; return [{ id: m.id, cables: [m.cable], retenidas: m.retenidas, limite_m, ...(angulo_deg !== undefined ? { angulo_deg } : {}) }]; }),
    ...(e.terminales ?? []).flatMap((m) => { const col = columnaDe(c, m.puntos, o); return col ? [{ id: m.id, cables: m.cables, retenidas: m.retenidas, limite_m: menor([['diseño', m.puntos[col].vano_m], ...porVano(m, terreno)])[1] }] : []; })
  ] })).filter((r) => r.montajes.length);
}
