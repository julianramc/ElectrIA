import { corridasDe, sinCompartir, type TuberiaCompartida } from '../calc/co/tuberiaCompartida';
import { vaEnTuberia } from '../calc/co/aislamientoCircuito';
import type { TuberiaElegida } from '../calc/co/tuberiaCircuito';
import { isScheduleCircuit, minWireMm2 } from '../calc/loadSchedule';
import { recommend } from '../calc/sizing';
import type { Feeder, Project } from '../types';

/** Juntar y separar circuitos en una misma tubería. Al juntarlos, los calibres automáticos suben si hace falta; al separarlos,
 * vuelven a lo que pide cada circuito solo. Solo cambian los conductores: el interruptor se queda igual. Lo que alguien fijó a
 * mano no se toca: queda señalado. */

const conCircuito = (p: Project, id: string, cambio: (f: Feeder) => Feeder): Project => ({ ...p, feeders: p.feeders.map((f) => (f.id === id ? cambio(f) : f)) });
const conTuberias = (p: Project, tablero: string, cambio: (t: TuberiaCompartida[]) => TuberiaCompartida[]): Project =>
  ({ ...p, boards: p.boards.map((b) => { if (b.id !== tablero) return b; const { tuberias, ...resto } = b, t = cambio(tuberias ?? []); return t.length ? { ...resto, tuberias: t } : resto; }) });
const enTuberia = (p: Project, tablero: string, id: string) => p.feeders.filter((f) => f.boardId === tablero && f.tuberia?.compartida === id);

/** Los circuitos de un tablero que pueden compartir tubería: conductores sueltos, sin los de generación. */
export const circuitosParaJuntar = (p: Project, tablero: string): Feeder[] => p.feeders.filter((f) => f.boardId === tablero && !f.generation && vaEnTuberia(p, f));

/** Sube el calibre de los circuitos de la tubería que ya no soportan su protección. Nunca lo baja ni cambia el interruptor. */
export function ajustarCalibres(p: Project, tablero: string, id: string): Project {
  // Un circuito que pasa a varios conductores en paralelo suma conductores a los demás: se repite hasta que nadie cambie.
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    let cambio = false;
    for (const { id: circuito, manualSize, existing } of enTuberia(p, tablero, id)) {
      if (manualSize || existing) continue;
      const f = p.feeders.find((x) => x.id === circuito)!, r = recommend(p, f, 'fix'), corridas = r.parallel ?? 1;
      if (!r.cableCsaMm2 || (r.cableCsaMm2 === f.cableCsaMm2 && corridas === corridasDe(f))) continue;
      p = conCircuito(p, circuito, (x) => ({ ...x, cableCsaMm2: r.cableCsaMm2!, parallel: corridas > 1 ? corridas : undefined, cpcMm2: undefined }));
      cambio = true;
    }
    if (!cambio) break;
  }
  return p;
}

/** Los circuitos del cuadro con calibre automático vuelven al más pequeño que sirve con el interruptor que tienen. */
const recalcular = (p: Project, ids: string[]): Project => ids.reduce((q, id) => {
  const f = q.feeders.find((x) => x.id === id);
  if (!f || f.manualSize || f.existing || !isScheduleCircuit(f)) return q;
  const minimo_mm2 = minWireMm2(q, f), base: Feeder = { ...f, cableCsaMm2: minimo_mm2, parallel: undefined, cpcMm2: undefined }, r = recommend(conCircuito(q, id, () => base), base, 'fix');
  return r.cableCsaMm2 ? conCircuito(q, id, () => ({ ...base, cableCsaMm2: Math.max(minimo_mm2, r.cableCsaMm2!), parallel: (r.parallel ?? 1) > 1 ? r.parallel : undefined })) : q;
}, p);

/** En la compartida, todas las corridas del circuito van en el mismo tubo. */
const sinSeparar = ({ separadas: _, ...t }: TuberiaElegida = {}): TuberiaElegida => t;
const nuevoId = () => globalThis.crypto?.randomUUID?.() ?? `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Deja en la tubería exactamente esos circuitos. Sin `id` hace una nueva. Con menos de dos circuitos, la tubería se quita. */
export function juntarCircuitos(p: Project, tablero: string, circuitos: readonly string[], id?: string): Project {
  const posibles = new Set(circuitosParaJuntar(p, tablero).map((f) => f.id)), van = new Set(circuitos.filter((c) => posibles.has(c)));
  if (van.size < 2) return id ? separarTuberia(p, tablero, id) : p;
  const usadas = new Set(p.boards.find((b) => b.id === tablero)?.tuberias?.map((t) => t.nombre)), tubo = id ?? nuevoId();
  let n = 1;
  while (usadas.has(`T${n}`)) n++;
  // Si un circuito viene de otra tubería, los que quedan en ella también cambian.
  const antes = new Set(p.feeders.filter((f) => van.has(f.id)).map((f) => f.tuberia?.compartida).filter((t): t is string => !!t && t !== tubo));
  const salen = enTuberia(p, tablero, tubo).filter((f) => !van.has(f.id)).map((f) => f.id);
  let q = id ? p : conTuberias(p, tablero, (t) => [...t, { id: tubo, nombre: `T${n}` }]);
  q = { ...q, feeders: q.feeders.map((f) => (van.has(f.id) ? { ...f, tuberia: { ...sinSeparar(f.tuberia), compartida: tubo } } : salen.includes(f.id) ? { ...f, tuberia: sinCompartir(f.tuberia) } : f)) };
  for (const otra of antes) {
    const quedan = enTuberia(q, tablero, otra).map((f) => f.id);
    q = quedan.length < 2 ? separarTuberia(q, tablero, otra) : recalcular(q, quedan);
  }
  // Primero lo que pide cada uno ahora, por si la tubería quedó con menos; después sube lo que haga falta.
  if (salen.length) q = recalcular(q, [...salen, ...van]);
  return ajustarCalibres(q, tablero, tubo);
}

/** Cada circuito vuelve a su propia tubería. */
export function separarTuberia(p: Project, tablero: string, id: string): Project {
  const van = enTuberia(p, tablero, id).map((f) => f.id);
  const q = conTuberias({ ...p, feeders: p.feeders.map((f) => (van.includes(f.id) ? { ...f, tuberia: sinCompartir(f.tuberia) } : f)) }, tablero, (t) => t.filter((x) => x.id !== id));
  return recalcular(q, van);
}

export function cambiarTuberia(p: Project, tablero: string, id: string, cambio: Partial<Omit<TuberiaCompartida, 'id'>>): Project {
  return conTuberias(p, tablero, (t) => t.map((x) => (x.id === id ? Object.fromEntries(Object.entries({ ...x, ...cambio }).filter(([, v]) => v !== undefined)) as unknown as TuberiaCompartida : x)));
}
