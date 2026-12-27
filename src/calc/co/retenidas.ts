import type { Con } from '../../norms/operadores';
import type { Estado, Paso, Ref, Resultado } from '../resultado';
import { desnudo, type Desnudo } from './conductoresDesnudos';
import { empotramiento_m, equivalente, estructurasDeRed, type Apoyo, type MontajeTerminal } from './estructuras';
import { climaDe, type RedAerea, type TramoRed } from './redAerea';
import { cableDesnudo, cableGuarda, cargaConViento_kgm, flecha_m, tensionDiaria_kgf, tensionEnEstado_kgf, tensionGuarda_kgf, vientoCable_kgm, type Cable } from './tendido';
import { numeroEs } from '../numeroEs';

/** Retenidas de una red aérea: la fuerza que hacen los cables donde la línea gira, se deriva o termina, y el cable, la varilla y
 * el sitio del ancla que la aguantan, con las normas del operador (en EPM, NC-RA6-001 y GM-12). */

type O = Con<'retenidas'>;
/** Para calcular las de una red hacen falta también sus estructuras y sus climas. */
type Completo = Con<'red' | 'estructuras' | 'retenidas'>;

export type Suelo = 'blando' | 'medio' | 'duro';
export const SUELOS: Record<Suelo, string> = { blando: 'Blando', medio: 'Medio', duro: 'Duro' };
/** Cómo reconocerlo en la mano (NC-RA6-001, tabla 14). */
export const DETALLE_SUELO: Record<Suelo, string> = { blando: 'arcilla o limo muy húmedo, se escurre entre los dedos', medio: 'arena con algo de grava y limo, los granos se ven', duro: 'arena con grava que no retiene el agua' };
/** Ángulo de la retenida con el poste. La varilla se entierra con el complemento. */
export const ANGULOS_RETENIDA = [30, 40, 45] as const;
export type CableRetenida = '1/4' | '3/8' | '1/2';
const CABLES: readonly CableRetenida[] = ['1/4', '3/8', '1/2'];
/** Lo que se le puede pedir a un cable de retenida: en EPM, el 65 % de su rotura. */
export const admisible_kgf = (c: CableRetenida, { retenidas: { cables } }: O): number => (cables.uso_pct / 100) * cables.rotura_kgf[c];
const ref = ({ norma, numeral, edicion }: Ref): Ref => ({ norma, numeral, edicion });

export interface Varilla { largo_m: number; maxima_kgf: number }
/** La varilla más corta que aguanta en ese suelo. undefined si ninguna alcanza. */
export function varillaPara(tension_kgf: number, retenida_deg: number, suelo: Suelo, { retenidas: { anclaje } }: O): Varilla | undefined {
  const filas = Object.entries(anclaje.filas[String(90 - retenida_deg)] ?? {}).map(([largo, r]): Varilla => ({ largo_m: Number(largo), maxima_kgf: r[anclaje.suelos.indexOf(suelo)] })).sort((a, b) => a.largo_m - b.largo_m);
  return filas.find((f) => f.maxima_kgf >= tension_kgf);
}
export const cableRetenida = (tension_kgf: number, minimo: CableRetenida, o: O): CableRetenida | undefined => CABLES.slice(CABLES.indexOf(minimo)).find((c) => admisible_kgf(c, o) >= tension_kgf);

export interface Geometria { alto_m: number; distancia_m: number; cable_m: number }
/** Dónde queda el ancla y cuánto cable hace falta, desde el punto del poste donde se amarra. */
export function geometriaRetenida(poste_m: number, desdePunta_m: number, retenida_deg: number, o: Con<'estructuras'>): Geometria {
  const alto_m = poste_m - empotramiento_m(poste_m, o) - desdePunta_m, a = (retenida_deg * Math.PI) / 180;
  return { alto_m, distancia_m: alto_m * Math.tan(a), cable_m: alto_m / Math.cos(a) };
}
/** Lo que empuja un cable hacia adentro del giro: las dos tensiones y el viento. */
export const fuerzaGiro_kgf = (tension1_kgf: number, tension2_kgf: number, giro_deg: number): number => (tension1_kgf + tension2_kgf) * Math.sin((giro_deg * Math.PI) / 360);

export interface Retenida {
  tramo: string;
  lugar: Apoyo['lugar'];
  /** Qué hace: aguanta el final de una línea o empuja contra el giro. */
  tipo: 'final' | 'giro';
  estructura: string;
  /** Lo que jalan todos los cables, horizontal. */
  fuerza_kgf: number;
  /** Las que se reparten esa fuerza. */
  cantidad: number;
  /** El neutro o el cable de guarda tiene su propia retenida, que no se cuenta aquí. */
  aparte?: boolean;
  tension_kgf: number;
  retenida_deg: number;
  cable?: CableRetenida;
  /** El más delgado que acepta el operador en esa estructura, si lo dice. */
  cableNorma?: CableRetenida;
  uso_pct?: number;
  varilla?: Varilla;
  geometria: Geometria;
  estado: Estado;
}
export interface TensionTramo { id: string; conductor: Desnudo; vano_m: number; diaria_kgf: number; viento_kgf: number; viento_pct: number; flecha_m: number }
export interface RetenidasRed { tensiones: TensionTramo[]; retenidas: Retenida[]; cable_m: number; estado: Estado }

export const RETENIDAS_POR_DEFECTO = { suelo: 'medio' as Suelo, retenida_deg: 30, diaria_C: 25, viento_C: 15, desdePunta_m: 0.6 };
const es = (n: number, d = 0) => numeroEs(n, d);

export function retenidasDeRed(red: RedAerea, operador: Completo): Resultado<RetenidasRed | null> {
  const T = operador.retenidas, VIENTO_kmh = T.viento.velocidad_kmh, MAXIMO_VIENTO_PCT = T.tensado.viento_pct;
  const e = estructurasDeRed(red, operador), referencias: Ref[] = [ref(T.tensado), ref(T.anclaje)], advertencias: string[] = [], pasos: Paso[] = [], sinValor = (texto: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [texto], referencias });
  if (!e.valor) return sinValor(e.advertencias[0]);
  const o = { ...RETENIDAS_POR_DEFECTO, ...Object.fromEntries(Object.entries(red.retenidas ?? {}).filter(([, v]) => v !== undefined)) } as typeof RETENIDAS_POR_DEFECTO, clima = climaDe(red, operador);
  // La parte más baja de la franja del clima, donde el aire empuja más.
  const altitud_km = (clima.altitud_m - 1000) / 1000, templado = (c: Cable, vano_m: number, diaria_kgf: number) => tensionEnEstado_kgf(c, vano_m, diaria_kgf, { temperatura_C: o.diaria_C, carga_kgm: c.peso_kgm }, { temperatura_C: o.viento_C, carga_kgm: cargaConViento_kgm(c, VIENTO_kmh, altitud_km, operador) });
  const conductorDe = (t: TramoRed) => desnudo(t.conductor ?? red.conductor)!, sistemaDe = (t: TramoRed) => t.sistema ?? red.sistema, tramo = (id: string) => red.tramos.find((t) => t.id === id)!;
  const sinDato = [...new Set(red.tramos.map(conductorDe).filter((c) => tensionDiaria_kgf(c, operador) === undefined).map((c) => c.codigo))];
  if (sinDato.length) return sinValor(`La guía ${T.tensado.norma.replace(`${operador.nombre} `, '')} no dice con cuánta fuerza se templa el ${sinDato.join(' ni el ')}.`);

  /** Las tensiones con viento de los cables de un tramo: las fases y el neutro o el de guarda. */
  const cables = (t: TramoRed): { cable: Cable; tension_kgf: number; cuantos: number; aparte?: boolean }[] => {
    const c = conductorDe(t), fase = cableDesnudo(c, operador), diaria = tensionDiaria_kgf(c, operador)!, { largo_m } = e.valor!.vanos[t.id], s = sistemaDe(t), aparte = s === 'monofasica' ? 'neutro' : red.cable ?? 'neutro';
    const lista: ReturnType<typeof cables> = [{ cable: fase, tension_kgf: templado(fase, largo_m, diaria), cuantos: s === 'trifasica' ? 3 : s === 'bifasica' ? 2 : 1 }];
    if (aparte === 'guarda') { const k = cableGuarda(operador); lista.push({ cable: k, tension_kgf: templado(k, largo_m, tensionGuarda_kgf(diaria, fase, operador)), cuantos: 1, aparte: true }); }
    if (aparte === 'neutro') { const n = desnudo(neutroDe(c, operador))!, k = cableDesnudo(n, operador); lista.push({ cable: k, tension_kgf: templado(k, largo_m, tensionDiaria_kgf(n, operador)!), cuantos: 1, aparte: true }); }
    return lista;
  };
  const tensiones = red.tramos.map((t): TensionTramo => { const c = conductorDe(t), k = cableDesnudo(c, operador), diaria_kgf = tensionDiaria_kgf(c, operador)!, vano_m = e.valor!.vanos[t.id].largo_m, viento_kgf = templado(k, vano_m, diaria_kgf); return { id: t.id, conductor: c, vano_m, diaria_kgf, viento_kgf, viento_pct: (100 * viento_kgf) / c.rotura_kgf, flecha_m: flecha_m(diaria_kgf, k.peso_kgm, vano_m) }; });
  const pasadas = tensiones.filter((t) => t.viento_pct > MAXIMO_VIENTO_PCT);
  if (pasadas.length) advertencias.push(`Con viento, el conductor pasa del ${MAXIMO_VIENTO_PCT} % de su rotura en ${pasadas.length === 1 ? 'el tramo' : 'los tramos'} ${pasadas.map((t) => t.id).join(', ')}. Acorta el vano.`);

  const retenidas = e.valor.apoyos.filter((a) => a.opcion?.retenidas).map((a): Retenida => {
    const op = a.opcion!, t = tramo(a.tramo), lista = cables(t), final = op.estructura.configuracion === 'terminal', m = final ? op.estructura.terminales!.find((x): x is MontajeTerminal => x.id === op.montaje)! : undefined;
    let fuerza_kgf: number, cantidad = 1, separado = false;
    if (final) {
      // Con retenida propia para el cable aparte, las demás solo cargan las fases. En la vertical una sola lleva los dos.
      separado = lista.length > 1 && op.estructura.disposicion !== 'vertical' && op.retenidas > m!.deFases;
      fuerza_kgf = lista.filter((x) => !separado || !x.aparte).reduce((s, x) => s + x.cuantos * x.tension_kgf, 0); cantidad = m!.deFases;
    } else {
      const sigue = red.tramos.find((h) => h.desde === t.id && sistemaDe(h) === sistemaDe(t))!, otra = cables(sigue);
      fuerza_kgf = lista.reduce((s, x, i) => s + x.cuantos * Math.max(fuerzaGiro_kgf(x.tension_kgf, otra[i].tension_kgf, a.angulo_deg) + a.vanoViento_m * vientoCable_kgm(x.cable.diametro_mm, VIENTO_kmh, altitud_km, operador), Math.abs(x.tension_kgf - otra[i].tension_kgf)), 0);
    }
    const retenida_deg = Math.max(o.retenida_deg, op.terminal?.angulo_deg ?? T.montaje.anguloMinimo_deg), tension_kgf = fuerza_kgf / cantidad / Math.sin((retenida_deg * Math.PI) / 180), cableNorma = op.terminal?.cable_pulg as CableRetenida | undefined, cable = cableRetenida(tension_kgf, cableNorma ?? '1/4', operador), varilla = varillaPara(tension_kgf, retenida_deg, o.suelo, operador);
    return { tramo: a.tramo, lugar: a.lugar, tipo: final ? 'final' : 'giro', estructura: op.estructura.codigo, fuerza_kgf, cantidad, ...(separado ? { aparte: true } : {}), tension_kgf, retenida_deg, ...(cable ? { cable, uso_pct: (100 * tension_kgf) / T.cables.rotura_kgf[cable] } : {}), ...(cableNorma ? { cableNorma } : {}), ...(varilla ? { varilla } : {}), geometria: geometriaRetenida(op.estructura.alto_m, o.desdePunta_m, retenida_deg, operador), estado: !cable ? 'no-cumple' : varilla ? 'cumple' : 'revisar' };
  });
  for (const r of retenidas) {
    const donde = r.lugar === 'derivacion' ? `la derivación al tramo ${r.tramo}` : `el final del tramo ${r.tramo}`;
    if (!r.cable) advertencias.push(`En ${donde} ni un cable de 1/2" alcanza. Pon más retenidas o acorta el vano.`);
    else if (!r.varilla) advertencias.push(`En ${donde} la varilla más larga de la tabla, de 2,5 m, no aguanta ${es(r.tension_kgf)} kgf en suelo ${o.suelo}. Pon dos anclas, o abre más la retenida.`);
    if (r.cable && r.cableNorma && r.cable !== r.cableNorma) advertencias.push(`En ${donde} sale cable de ${r.cable}", y ${operador.nombre} acepta desde ${r.cableNorma}". Aquí la retenida toma toda la fuerza, sin contar con el poste.`);
  }
  if (!retenidas.length) advertencias.push('Esta red no lleva retenidas nuevas.');

  const peor = [...retenidas].sort((a, b) => b.tension_kgf - a.tension_kgf)[0];
  if (peor) {
    const t = tensiones.find((x) => x.id === peor.tramo)!, k = cableDesnudo(t.conductor, operador), sen = Math.sin((peor.retenida_deg * Math.PI) / 180);
    pasos.push(
      { nombre: `Tensión de todos los días, ${t.conductor.codigo}`, formula: `porcentaje de ${operador.nombre} · carga de rotura`, sustitucion: `${es((100 * t.diaria_kgf) / t.conductor.rotura_kgf, 1)} % · ${es(t.conductor.rotura_kgf)}`, valor: t.diaria_kgf, unidad: 'kgf' },
      { nombre: 'Viento sobre el cable', formula: 'Q · v² · d / 9,81', sustitucion: `(${es(T.viento.Q0, 3)} − ${es(T.viento.Q_porKm, 4)} · ${es(altitud_km)}) · (${VIENTO_kmh} / 3,6)² · ${es(k.diametro_mm / 1000, 5)} / 9,81`, valor: vientoCable_kgm(k.diametro_mm, VIENTO_kmh, altitud_km, operador), unidad: 'kgf/m' },
      { nombre: 'Peso con viento', formula: '√(peso² + viento²)', sustitucion: `√(${es(k.peso_kgm, 4)}² + ${es(vientoCable_kgm(k.diametro_mm, VIENTO_kmh, altitud_km, operador), 4)}²)`, valor: cargaConViento_kgm(k, VIENTO_kmh, altitud_km, operador), unidad: 'kgf/m' },
      { nombre: `Tensión con viento, vano de ${es(t.vano_m)} m`, formula: 'ecuación de cambio de estado', sustitucion: `de ${es(o.diaria_C)} °C sin viento a ${es(o.viento_C)} °C con ${VIENTO_kmh} km/h`, valor: t.viento_kgf, unidad: 'kgf' },
      { nombre: `Fuerza en la estructura ${peor.estructura}`, formula: peor.tipo === 'final' ? 'suma de los cables' : 'suma de 2 · T · sen(giro / 2) más el viento', valor: peor.fuerza_kgf, unidad: 'kgf' },
      { nombre: 'Tensión en cada retenida', formula: 'F / (n · sen θ)', sustitucion: `${es(peor.fuerza_kgf)} / (${peor.cantidad} · ${es(sen, 3)})`, valor: peor.tension_kgf, unidad: 'kgf' },
      ...(peor.cable ? [{ nombre: `Lo que aguanta el cable de ${peor.cable}"`, formula: `${es(T.cables.uso_pct)} % de la rotura`, sustitucion: `${es(T.cables.uso_pct / 100, 2)} · ${es(T.cables.rotura_kgf[peor.cable])}`, valor: admisible_kgf(peor.cable, operador), unidad: 'kgf' }] : []),
      { nombre: 'Distancia del poste al ancla', formula: 'altura · tan θ', sustitucion: `${es(peor.geometria.alto_m, 2)} · tan ${es(peor.retenida_deg)}°`, valor: peor.geometria.distancia_m, unidad: 'm' }
    );
    referencias.push({ norma: T.cables.norma, numeral: 'Carga de rotura', edicion: 'Catálogo' });
  }
  const cable_m = e.valor.apoyos.reduce((s, a) => { const r = retenidas.find((x) => x.tramo === a.tramo && x.lugar === a.lugar); return s + (r ? (a.opcion?.retenidas ?? 0) * a.cantidad * r.geometria.cable_m : 0); }, 0);
  return { valor: { tensiones, retenidas, cable_m, estado: pasadas.length || retenidas.some((r) => r.estado === 'no-cumple') ? 'no-cumple' : retenidas.some((r) => r.estado === 'revisar') ? 'revisar' : 'cumple' }, pasos, advertencias, referencias };
}

/** El neutro que el operador pone con cada conductor de fase. */
export function neutroDe(c: Desnudo, o: Con<'estructuras' | 'retenidas'>): string {
  return (o.retenidas.neutro.porFase[equivalente(c, o)] as string | undefined) ?? 'Raven';
}
/** Materiales de una retenida convencional a suelo, por unidad. */
export const piezasRetenida = (o: O) => o.retenidas.montaje.piezas as readonly (readonly [string, number])[];
