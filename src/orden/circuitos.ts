import { claseDe, esVehiculo } from '../calc/co/demandaTablero';
import type { ClaseDemanda } from '../calc/co/demanda';
import { PERSONAS_mA } from '../calc/co/fallaTierra';
import { datosTierra, tierraCircuito } from '../calc/co/fallaTierraProyecto';
import { regulacionCircuito } from '../calc/co/regulacionProyecto';
import { nombreCircuito as posicionTexto, posiciones } from '../calc/co/tablero';
import { tuberiaCircuito } from '../calc/co/tuberiaCircuito';
import { nombreTamano } from '../calc/co/tuberia';
import { boardVoltageV } from '../calc/boardVoltage';
import { cables, cpcOf, sizeText } from '../calc/cableTable';
import { feederFamily } from '../calc/cableFamily';
import { evaluateFeeder, runsOf, type FeederResult } from '../calc/electrical';
import { phaseBalance } from '../calc/phaseBalance';
import { boardPhaseKw, isScheduleCircuit, minWireMm2, scheduleCircuits } from '../calc/loadSchedule';
import { numeroEs } from '../calc/numeroEs';
import { connectedPhaseKw } from '../calc/panelDemand';
import { quickFixes } from '../calc/quickFix';
import type { Estado, Ref } from '../calc/resultado';
import { entreFases, esTrifilar, faseNeutro_V, fasesDe } from '../calc/sistema';
import { boardDemandKva, icuSteps, recommend } from '../calc/sizing';
import { setRcbo } from '../model/elcbs';
import { addCircuit, updateCircuit } from '../model/schedule';
import type { Feeder, Phase, PointType, Project } from '../types';

/** Los circuitos como se leen en la obra: una fila por circuito, con lo que se escribe (salidas, vatios, largo) y lo que la app pone (breaker, cable y
 * caída). Aquí no se calcula nada: los números salen del motor, y `problemas` los pone en palabras. */

const n = (x: number, d = 2) => numeroEs(x, d);
export const nombreCircuito = (f: Pick<Feeder, 'room' | 'name' | 'id'>): string => f.room || f.name || f.id;
export const LETRA: Record<'R' | 'Y' | 'B', 'A' | 'B' | 'C'> = { R: 'A', Y: 'B', B: 'C' };

/** Un problema de un circuito, qué hacer y, si se puede, el arreglo de un toque. */
export interface Problema { estado: Exclude<Estado, 'cumple'>; texto: string; arreglo?: { nombre: string; aplicar: (p: Project) => Project } }

const cambia = (id: string, patch: Partial<Feeder>) => (p: Project): Project => updateCircuit(p, id, patch);

/** En los tomas, el GFCI va en el tomacorriente; en un equipo fijo, el diferencial va en el breaker. */
const ponerProteccionTierra = (p: Project, f: Feeder): Problema['arreglo'] => (datosTierra(p, f).carga === 'tomas'
  ? { nombre: 'Poner GFCI en el toma', aplicar: (q) => ({ ...q, feeders: q.feeders.map((x) => (x.id === f.id ? { ...x, tierra: { ...x.tierra, enToma: true } } : x)) }) }
  : { nombre: `Usar breaker con diferencial de ${PERSONAS_mA} mA`, aplicar: (q) => setRcbo(q, f.id, true, PERSONAS_mA) });

/** Breakers que corten el cortocircuito del tablero: se cambian todos los que no alcanzan, porque el corto es el mismo para los que salen de ahí. */
const masCorte = (boardId: string, corto_kA: number | undefined): Problema['arreglo'] => {
  const kA = icuSteps().find((k) => k >= (corto_kA ?? Infinity));
  return kA === undefined ? undefined : { nombre: `Usar breakers de ${n(kA, 0)} kA en ${boardId}`, aplicar: (q) => ({ ...q, feeders: q.feeders.map((x) => (x.boardId === boardId && x.breakerIcuKa < kA ? { ...x, breakerIcuKa: kA } : x)) }) };
};

/** Lo que no cumple o le falta a un circuito, según el motor, el RETIE y la NTC 2050. Vacío: cumple. */
export function problemas(p: Project, f: Feeder, r: FeederResult = evaluateFeeder(p, f)): Problema[] {
  const out: Problema[] = [], no = (texto: string, arreglo?: Problema['arreglo']) => out.push({ estado: 'no-cumple', texto, arreglo });
  const falta = (texto: string) => out.push({ estado: 'revisar', texto });
  const propio = isScheduleCircuit(f), ib = r.breakerIb ?? r.ib;
  if (!f.feedsBoardId && !f.generation && !f.kvar && !(f.loadKw > 0)) falta('Falta la carga: escribe cuántas salidas tiene y los vatios.');
  if (r.lengthMissing || !(f.lengthM > 0)) { falta('Falta el largo del cable.'); return out; }
  if (r.rating.missing) falta('No hay dato de la corriente que aguanta este cable.');
  // Un arreglo de un toque: dejar que la app escoja, si se fijó a mano, o el cambio más pequeño que cumple.
  const auto = propio && f.manualSize ? { nombre: 'Que lo escoja la app', aplicar: (q: Project) => updateCircuit(q, f.id, { manualSize: false }) } : undefined;
  const bueno = (de: 'cable' | 'breaker') => {
    if (auto) return auto;
    const x = propio ? quickFixes(p, f).find((q) => (de === 'cable' ? q.patch.cableCsaMm2 && !q.patch.breakerRatingA : q.patch.breakerRatingA)) : undefined;
    if (!x) return undefined;
    const nombre = [x.patch.breakerRatingA && `breaker de ${x.patch.breakerRatingA} A`, x.patch.cableCsaMm2 && `cable ${sizeText(x.patch.cableCsaMm2)}`].filter(Boolean).join(' y ');
    return { nombre: `Usar ${nombre}`, aplicar: cambia(f.id, x.patch) };
  };
  if (ib > f.breakerRatingA) no(`El breaker es de ${n(f.breakerRatingA, 0)} A y el circuito pide ${n(ib, 1)} A.`, bueno('breaker'));
  if (!r.rating.missing) {
    if (r.ampacityStatus === 'bad') no(`El cable aguanta ${n(r.ampacity, 1)} A y el circuito pide ${n(r.ib, 1)} A.`, bueno('cable'));
    else if (r.protectionStatus === 'bad' && ib <= f.breakerRatingA) no(`El breaker de ${n(f.breakerRatingA, 0)} A no protege este cable, que aguanta ${n(r.ampacity, 1)} A.`, bueno('cable'));
  }
  const retie = f.generation ? undefined : regulacionCircuito(p, f).valor?.limites.find((l) => l.obligatorio && l.estado === 'no-cumple');
  if (retie) no(`La tensión cae ${n(retie.caida_pct)} % en ${retie.id === 'acometida' ? 'la acometida' : 'los alimentadores y el ramal'}, y el RETIE permite ${n(retie.limite_pct, 1)} %.`, bueno('cable'));
  else if (r.vdStatus === 'bad') no(`La tensión cae ${n(r.vdTotalPct)} % desde la red, y el límite del proyecto es ${n(p.vdLimitPct, 1)} %.`, bueno('cable'));
  if (r.icuStatus === 'bad') no(`El breaker corta hasta ${n(f.breakerIcuKa, 1)} kA y en ese tablero el cortocircuito es de ${n(r.breakerFaultKA, 1)} kA.`, masCorte(f.boardId, r.breakerFaultKA));
  const t = tierraCircuito(p, f)?.resultado.valor;
  if (t?.estado === 'no-cumple') no(`Le falta protección de falla a tierra (GFCI o diferencial). ${t.motivos[0]?.texto ?? ''}`.trim(), propio ? ponerProteccionTierra(p, f) : undefined);
  const tubo = f.existing ? undefined : tuberiaCircuito(p, f);
  if (tubo?.elegida && tubo.resultado.valor && !tubo.resultado.valor.cumple) no(`La tubería de ${nombreTamano(tubo.resultado.valor.tamano)} queda llena al ${n(tubo.resultado.valor.llenado_pct, 0)} % y el máximo es ${n(tubo.resultado.valor.limite_pct, 0)} %.`);
  return out;
}
/** El veredicto de unos problemas: el peor. */
export const peorEstado = (x: readonly { estado: Estado }[]): Estado => (x.some((y) => y.estado === 'no-cumple') ? 'no-cumple' : x.length ? 'revisar' : 'cumple');

const SALIDAS: Partial<Record<PointType, [string, string]>> = { ltg: ['luz', 'luces'], s13: ['toma', 'tomas'], s15: ['toma', 'tomas'], s13t: ['toma', 'tomas'], shaver: ['toma', 'tomas'] };
/** «8 luces y 2 tomas», «1 equipo, 240 V». */
export function textoSalidas(p: Project, f: Feeder): string {
  const porTipo = new Map<string, { cuantos: number; nombres: [string, string] }>();
  for (const [t, c] of Object.entries(f.points ?? {})) if (c) { const nombres = SALIDAS[t as PointType] ?? ['equipo', 'equipos'], x = porTipo.get(nombres[1]) ?? { cuantos: 0, nombres }; porTipo.set(nombres[1], { ...x, cuantos: x.cuantos + c }); }
  const partes = [...porTipo.values()].map(({ cuantos, nombres }) => `${cuantos} ${nombres[cuantos === 1 ? 0 : 1]}`);
  if (!partes.length) return 'Sin salidas';
  const v = tensionCircuito_V(p, f), otra = v !== faseNeutro_V(p, boardVoltageV(p, f.boardId));
  return `${partes.join(', ').replace(/, ([^,]*)$/, ' y $1')}${otra ? `, ${n(v, 0)} V` : ''}`;
}
export const tensionCircuito_V = (p: Project, f: Feeder): number => {
  const v = boardVoltageV(p, f.boardId);
  return entreFases(p, f) || (!esTrifilar(p) && f.cores >= 3) ? v : Math.round(faseNeutro_V(p, v));
};
/** Los polos del breaker. */
export const polosDe = (p: Project, f: Feeder): 1 | 2 | 3 => (esTrifilar(p) ? (entreFases(p, f) ? 2 : 1) : f.cores >= 3 || f.phase === 'RYB' ? 3 : 1);
const faseTexto = (p: Project, f: Feeder): string => (f.phase && f.phase !== 'RYB' ? LETRA[f.phase] : f.cores === 2 && !esTrifilar(p) ? 'A' : fasesDe(p).map((x) => LETRA[x]).join(', ').replace(/, (\w)$/, ' y $1'));

export interface Fila {
  id: string; /** La posición en el tablero («3», «9-11»), la misma del cuadro de cargas y el unifilar. */ numero: string; nombre: string; salidas: string; carga_W: number; corriente_A: number; breaker_A: number; polos: 1 | 2 | 3; fase: string; cable: string;
  /** «2 × 12 AWG en cobre», para el detalle. */ conductores: string; tierra: string; aguanta_A: number; largo_m: number; caida_pct: number; limite_pct: number; estado: Estado; problemas: Problema[]; feeder: Feeder; /** El tablero que alimenta, si es un alimentador. */ alimenta?: string;
}

const hacerFila = (p: Project) => (f: Feeder): Fila => {
  const r = evaluateFeeder(p, f), xs = problemas(p, f, r), corridas = runsOf(f), material = feederFamily(p, f).conductor === 'al' ? 'aluminio' : 'cobre', alimenta = f.feedsBoardId;
  return {
    id: f.id, numero: posicionTexto(p, f.phase, f.way) ?? '', nombre: alimenta ? `Alimentador de ${alimenta}` : nombreCircuito(f), salidas: alimenta ? 'Tablero' : isScheduleCircuit(f) ? textoSalidas(p, f) : 'Carga directa',
    carga_W: Math.round(alimenta ? suma(connectedPhaseKw(p, alimenta)) * 1000 : f.loadKw * 1000), corriente_A: r.ib, breaker_A: f.breakerRatingA, polos: polosDe(p, f), fase: faseTexto(p, f),
    cable: `${corridas > 1 ? `${corridas} por fase, ` : ''}${sizeText(f.cableCsaMm2)}`, conductores: `${f.cores * corridas} × ${sizeText(f.cableCsaMm2)} en ${material}`, tierra: sizeText(cpcOf(f, p)), aguanta_A: r.ampacity,
    largo_m: f.lengthM, caida_pct: r.vdTotalPct, limite_pct: p.vdLimitPct, estado: peorEstado(xs), problemas: xs, feeder: f, ...(alimenta && { alimenta })
  };
};
const suma = (x: { R: number; Y: number; B: number }) => x.R + x.Y + x.B;

const primera = (p: Project, f: Feeder): number => (p.perfil === 'co' ? posiciones(p, f.phase, f.way)[0] ?? 0 : 0);
/** Lo que sale de un tablero, en el orden del cuadro de cargas: primero los alimentadores, después los circuitos por su posición. */
export const filasDe = (p: Project, boardId: string): Fila[] => [...p.feeders.filter((f) => f.boardId === boardId && !isScheduleCircuit(f) && !f.generation),
  ...scheduleCircuits(p, boardId).sort((a, b) => primera(p, a) - primera(p, b))].map(hacerFila(p));

export interface TableroOrden { id: string; nombre: string; /** Con circuitos propios: ahí se escribe. */ deCircuitos: boolean; filas: number }
/** Los tableros, primero los que llevan circuitos. */
export function tablerosDe(p: Project): TableroOrden[] {
  const lista = p.boards.map((b) => ({ id: b.id, nombre: b.name || b.id, deCircuitos: b.kind === 'DB' || scheduleCircuits(p, b.id).length > 0, filas: p.feeders.filter((f) => f.boardId === b.id && !f.generation).length }));
  return [...lista.filter((x) => x.deCircuitos), ...lista.filter((x) => !x.deCircuitos)];
}
/** Cuántos circuitos de carga tiene el proyecto. */
export const cuantosCircuitos = (p: Project): number => p.feeders.filter((f) => !f.feedsBoardId && !f.generation && !f.kvar).length;

export interface TotalTablero { conectada_kW: number; demanda_kVA: number; fases: { nombre: string; carga_W: number }[]; desbalance_pct: number }
export function totalDe(p: Project, boardId: string): TotalTablero {
  const c = connectedPhaseKw(p, boardId);
  return { conectada_kW: suma(c), demanda_kVA: boardDemandKva(p, boardId), fases: fasesDe(p).map((f) => ({ nombre: `Fase ${LETRA[f]}`, carga_W: Math.round(c[f] * 1000) })), desbalance_pct: phaseBalance(p, boardId).unbalancePct };
}

// ---- Agregar un circuito ----

export type TipoCircuito = 'alumbrado' | 'tomas' | 'cocina' | 'lavanderia' | 'ducha' | 'calentador' | 'estufa' | 'aire' | 'motor' | 'vehiculo' | 'otro';
interface Plantilla { id: TipoCircuito; nombre: string; punto: PointType; cantidad: number; vatios: number; largo_m: number; fp: number; /** Entre dos fases, sin neutro, en una red de 120/240 V. */ dosFases?: boolean; clase?: ClaseDemanda; /** GFCI en el tomacorriente. */ gfci?: boolean; /** Diferencial en el breaker. */ diferencial?: boolean; /** La guía que enseña a instalarlo. */ guia?: string }
/** Para empezar a escribir. Las cantidades, los vatios y el largo son un ejemplo: se cambian por los de la obra y por los de la placa de cada equipo. */
export const TIPOS: readonly Plantilla[] = [
  { id: 'alumbrado', nombre: 'Alumbrado', punto: 'ltg', cantidad: 8, vatios: 100, largo_m: 20, fp: 0.95, clase: 'alumbrado', guia: 'suiche' },
  { id: 'tomas', nombre: 'Tomas', punto: 's15', cantidad: 8, vatios: 180, largo_m: 20, fp: 0.95, clase: 'tomas', guia: 'toma' },
  { id: 'cocina', nombre: 'Tomas de cocina', punto: 's15', cantidad: 3, vatios: 500, largo_m: 10, fp: 0.95, clase: 'cocina', gfci: true, guia: 'toma' },
  { id: 'lavanderia', nombre: 'Lavadora y plancha', punto: 's15', cantidad: 1, vatios: 1500, largo_m: 12, fp: 0.95, clase: 'lavanderia', gfci: true, guia: 'toma' },
  { id: 'ducha', nombre: 'Ducha eléctrica', punto: 'wh', cantidad: 1, vatios: 3500, largo_m: 14, fp: 1, dosFases: true, clase: 'fijo', diferencial: true, guia: 'ducha' },
  { id: 'calentador', nombre: 'Calentador de agua', punto: 'wh', cantidad: 1, vatios: 3500, largo_m: 14, fp: 1, dosFases: true, clase: 'fijo' },
  { id: 'estufa', nombre: 'Estufa eléctrica', punto: 'cooker', cantidad: 1, vatios: 5000, largo_m: 10, fp: 1, dosFases: true, clase: 'estufa' },
  { id: 'aire', nombre: 'Aire acondicionado', punto: 'sac', cantidad: 1, vatios: 1400, largo_m: 16, fp: 0.85, dosFases: true, clase: 'aire' },
  { id: 'motor', nombre: 'Motor o bomba', punto: 'pump', cantidad: 1, vatios: 750, largo_m: 20, fp: 0.8, clase: 'motor', guia: 'motor' },
  { id: 'vehiculo', nombre: 'Cargador de vehículo', punto: 'spare1', cantidad: 1, vatios: 7200, largo_m: 15, fp: 1, dosFases: true, clase: 'vehiculo', diferencial: true },
  { id: 'otro', nombre: 'Otro equipo', punto: 'spare1', cantidad: 1, vatios: 500, largo_m: 20, fp: 0.95, clase: 'otro' }
];
export const plantilla = (id: TipoCircuito): Plantilla => TIPOS.find((t) => t.id === id)!;

/** De qué tipo es un circuito ya escrito, por su clase de carga. */
export function tipoDe(p: Project, f: Feeder): TipoCircuito {
  const c = claseDe(f, p.boards.find((b) => b.id === f.boardId));
  if (c === 'fijo') return datosTierra(p, f).carga === 'ducha' ? 'ducha' : 'calentador';
  return ({ alumbrado: 'alumbrado', tomas: 'tomas', cocina: 'cocina', lavanderia: 'lavanderia', secadora: 'otro', estufa: 'estufa', aire: 'aire', motor: 'motor', vehiculo: 'vehiculo', otro: 'otro' } as const)[c];
}

/** La fase con menos carga: ahí entra el circuito nuevo. */
const faseLiviana = (p: Project, boardId: string): Phase => { const c = boardPhaseKw(p, boardId); return [...fasesDe(p)].sort((a, b) => c[a] - c[b])[0]; };
const repetido = (p: Project, boardId: string, nombre: string): string => {
  const usados = new Set(scheduleCircuits(p, boardId).map(nombreCircuito));
  if (!usados.has(nombre)) return nombre;
  for (let i = 2; ; i++) if (!usados.has(`${nombre} ${i}`)) return `${nombre} ${i}`;
};

export interface NuevoCircuito { tipo: TipoCircuito; nombre?: string; cantidad?: number; vatios?: number; largo_m?: number }
/** Un circuito nuevo en la fase con menos carga. El breaker, el cable y la tierra los escoge el motor. */
export function agregarCircuito(p: Project, boardId: string, nuevo: NuevoCircuito): { project: Project; id: string } {
  const t = plantilla(nuevo.tipo), dos = !!t.dosFases && esTrifilar(p), { project, id } = addCircuit(p, boardId, dos ? 'RYB' : faseLiviana(p, boardId));
  const nombre = nuevo.nombre?.trim() || repetido(p, boardId, t.nombre);
  const base: Project = dos ? { ...project, feeders: project.feeders.map((f) => (f.id === id ? { ...f, cores: 2 } : f)) } : project;
  const patch: Partial<Feeder> = {
    room: nombre, lengthM: nuevo.largo_m ?? t.largo_m, powerFactor: t.fp, loadItems: [{ name: nombre, pointType: t.punto, quantity: nuevo.cantidad ?? t.cantidad, unitWatts: nuevo.vatios ?? t.vatios }],
    ...(t.clase && { claseDemanda: t.clase }), ...(t.gfci && { tierra: { enToma: true } })
  };
  const listo = updateCircuit(base, id, patch);
  return { project: t.diferencial ? setRcbo(listo, id, true, PERSONAS_mA) : listo, id };
}

/** Cambia lo que se escribe de un circuito. El nombre también es el de su única carga. */
export function editarCircuito(p: Project, id: string, c: { nombre?: string; cantidad?: number; vatios?: number; largo_m?: number; fp?: number; breaker_A?: number; cable_mm2?: number; automatico?: true }): Project {
  const f = p.feeders.find((x) => x.id === id);
  if (!f) return p;
  const una = f.loadItems?.length === 1 ? f.loadItems[0] : undefined;
  return updateCircuit(p, id, {
    ...(c.nombre !== undefined && { room: c.nombre }), ...(c.largo_m !== undefined && { lengthM: c.largo_m }), ...(c.fp !== undefined && { powerFactor: c.fp }),
    ...(una && (c.cantidad !== undefined || c.vatios !== undefined || c.nombre !== undefined) && { loadItems: [{ ...una, name: c.nombre ?? una.name, quantity: c.cantidad ?? una.quantity, unitWatts: c.vatios ?? una.unitWatts }] }),
    ...(c.breaker_A !== undefined && { breakerRatingA: c.breaker_A }), ...(c.cable_mm2 !== undefined && { cableCsaMm2: c.cable_mm2, cpcMm2: undefined }), ...(c.automatico && { manualSize: false })
  });
}

// ---- Por qué este cable ----

export interface Explicacion { titulo: string; pasos: string[]; referencias: Ref[] }
const NTC = (numeral: string): Ref => ({ norma: 'NTC 2050', numeral, edicion: 'Segunda actualización, 2020' });

/** El camino del motor, con los números de este circuito: corriente, breaker, cable y el calibre anterior, con la razón por la que no sirve. */
export function porQueEsteCable(p: Project, f: Feeder): Explicacion {
  const r = evaluateFeeder(p, f), rec = recommend(p, f, 'optimise'), v = tensionCircuito_V(p, f), pasos: string[] = [], polos = polosDe(p, f), aqui = sizeText(f.cableCsaMm2);
  pasos.push(`Pide ${n(r.ib, 1)} A: ${n(f.loadKw * 1000 * f.demandFactor, 0)} W a ${n(v, 0)} V${polos === 3 ? ' en tres fases' : ''}, con factor de potencia ${n(f.powerFactor)}.`);
  const antes = [...cables()].map((c) => c.csaMm2).filter((x) => x < f.cableCsaMm2).sort((a, b) => b - a)[0];
  pasos.push(f.manualSize && rec.breakerRatingA !== f.breakerRatingA
    ? `El breaker de ${n(f.breakerRatingA, 0)} A lo escogiste tú. La app pondría ${n(rec.breakerRatingA ?? 0, 0)} A.`
    : esVehiculo(f) ? `El breaker es de ${n(f.breakerRatingA, 0)} A: un cargador es carga continua y pide al menos el 125 % de su corriente.`
      : `El breaker es de ${n(f.breakerRatingA, 0)} A: el primero en que la carga ocupa el 85 % o menos (${n(r.loadingPct, 0)} %).`);
  const tabla = r.rating.baseA, corregido = tabla !== undefined && Math.abs(tabla * runsOf(f) - r.ampacity) > 0.5;
  pasos.push(`${aqui} aguanta ${n(r.ampacity, 1)} A${corregido ? `: ${n(tabla!, 0)} A de la tabla, corregidos por la temperatura, los conductores del tubo y los terminales` : ''}. No es menos que el breaker, así que el breaker lo protege.`);
  if (antes !== undefined) {
    const e = evaluateFeeder(p, { ...f, cableCsaMm2: antes, cpcMm2: undefined }), menor = sizeText(antes), minimo = minWireMm2(p, f), margen = p.vdLimitPct * 0.85;
    if (f.manualSize && rec.cableCsaMm2 !== f.cableCsaMm2) pasos.push(`Este cable lo escogiste tú. La app pondría ${sizeText(rec.cableCsaMm2 ?? f.cableCsaMm2)}.`);
    else if (e.ampacity < f.breakerRatingA) pasos.push(`${menor} no sirve: aguanta ${n(e.ampacity, 1)} A y el breaker lo dejaría pasar de ahí.`);
    else if (e.vdTotalPct > p.vdLimitPct) pasos.push(`${menor} no sirve: la tensión caería ${n(e.vdTotalPct)} % y el límite es ${n(p.vdLimitPct, 1)} %.`);
    else if (antes < minimo - 1e-6) pasos.push(`${menor} alcanzaría por corriente, pero este proyecto pide ${sizeText(minimo)} o más en circuitos de ${tipoDe(p, f) === 'alumbrado' ? 'alumbrado' : 'fuerza'}. Se cambia en Ajustes del proyecto.`);
    else if (e.vdTotalPct > margen) pasos.push(`${menor} quedaría muy justo: la tensión caería ${n(e.vdTotalPct)} % y la app busca ${n(margen)} % o menos, para que quede margen antes del ${n(p.vdLimitPct, 1)} %.`);
  }
  pasos.push(`Con ${aqui} la tensión cae ${n(r.vdTotalPct)} % desde la red hasta la última salida, a ${n(f.lengthM, 0)} m. El límite es ${n(p.vdLimitPct, 1)} %.`);
  pasos.push(`La tierra es ${sizeText(cpcOf(f, p))}, por el tamaño del breaker.`);
  const refs = [NTC('Tabla 310.15(B)(16)'), NTC('110.14(C)'), NTC('Tabla 250.122'), ...regulacionCircuito(p, f).referencias];
  return { titulo: `Por qué ${aqui}`, pasos, referencias: refs.filter((x, i) => refs.findIndex((y) => y.norma === x.norma && y.numeral === x.numeral) === i) };
}
