import { EPM } from '../norms/operadores';
import { placas, type Placa } from '../calc/co/transformador';
import { applyRecommendation, recommend } from '../calc/sizing';
import type { SistemaBtId } from '../calc/co/perfil';
import { esTrifilar } from '../calc/sistema';
import { withUids } from '../model/stableIds';
import { applyStartLevel } from '../model/startLevel';
import { inicioColombia } from '../model/perfil';
import type { Board, Feeder, Project } from '../types';
import type { MainView } from '../views';
import { agregarCircuito, type TipoCircuito } from './circuitos';

/** Un proyecto nuevo armado según lo que se va a diseñar, para empezar por los circuitos y no por un formulario. */

export type ClaseProyecto = 'casa' | 'local' | 'mt' | 'blanco';
export const CLASES_PROYECTO: readonly { id: ClaseProyecto; nombre: string; detalle: string; /** Cómo se llama el proyecto si no se escribe otro nombre. */ corto: string; sistemas: readonly SistemaBtId[]; abre: MainView; boton: string }[] = [
  { id: 'casa', nombre: 'Casa o apartamento', detalle: 'Medidor y un tablero', corto: 'Casa', sistemas: ['1f3h-120-240', '3f4h-120-208'], abre: 'cargas', boton: 'Crear y escribir circuitos' },
  { id: 'local', nombre: 'Local, bodega o edificio', detalle: 'Tablero general y otros tableros', corto: 'Local', sistemas: ['3f4h-120-208', '1f3h-120-240', '3f4h-277-480'], abre: 'cargas', boton: 'Crear y escribir circuitos' },
  { id: 'mt', nombre: 'Transformador o red de 13,2 kV', detalle: 'Media tensión, con su transformador', corto: 'Transformador', sistemas: ['3f4h-120-208', '3f4h-277-480', '1f3h-120-240'], abre: 'transformador', boton: 'Crear y escoger el transformador' },
  { id: 'blanco', nombre: 'En blanco', detalle: 'Lo armas tú desde el unifilar', corto: 'Proyecto', sistemas: ['1f3h-120-240', '3f4h-120-208', '3f4h-277-480'], abre: 'design', boton: 'Crear y abrir el unifilar' }
];
export const clase = (id: ClaseProyecto) => CLASES_PROYECTO.find((c) => c.id === id)!;

/** El transformador de la red que se supone mientras no se sepa el de verdad: de él sale el cortocircuito. Se cambia en Datos. */
export const TRANSFORMADOR_SUPUESTO_KVA = { monofasico: 25, trifasico: 75 } as const;
/** Los transformadores de 13,2 kV, con la impedancia de la guía GM-02 de EPM. */
export const transformadoresDeRed = (p: Pick<Project, 'supplySystem'>): Placa[] => placas(esTrifilar(p) ? 1 : 3, 13.2, EPM);
const suministro = (p: Project): Board['supply'] => {
  const kva = TRANSFORMADOR_SUPUESTO_KVA[esTrifilar(p) ? 'monofasico' : 'trifasico'], t = transformadoresDeRed(p).find((x) => x.potencia_kVA === kva)!;
  return { trafoKva: t.potencia_kVA, trafoZPct: t.impedancia_pct };
};

const alimentador = (id: string, de: string, a: string, p: Project, largo_m: number): Feeder =>
  ({ id, boardId: de, feedsBoardId: a, name: a, loadKw: 0, demandFactor: 1, powerFactor: 0.95, lengthM: largo_m, cableCsaMm2: 33.62, cores: esTrifilar(p) ? 3 : 4, breakerRatingA: 70, breakerIcuKa: 10, breakerType: 'C' });

/** El primer tablero y el de circuitos, con el cable entre los dos. */
function dosTableros(p: Project, uno: Board, dos: Board, cable: string, largo_m: number): Project {
  const q: Project = { ...p, boards: [{ ...uno, supply: suministro(p) }, { ...dos, upstreamId: uno.id }], feeders: [alimentador(cable, uno.id, dos.id, p, largo_m)] };
  return ajustarAlimentadores(withUids(q));
}

/** Vuelve a escoger breaker y cable de los alimentadores que nadie fijó a mano, de arriba hacia abajo. Se llama al cambiar los circuitos. */
export function ajustarAlimentadores(p: Project): Project {
  let q = p;
  const nivel = (id: string | undefined): number => { let k = 0; for (let b = q.boards.find((x) => x.id === id); b?.upstreamId && k < 50; k++) b = q.boards.find((x) => x.id === b!.upstreamId); return k; };
  for (const f of p.feeders.filter((x) => x.feedsBoardId && !x.manualSize && !x.existing && !x.busduct).sort((a, b) => nivel(a.boardId) - nivel(b.boardId))) {
    const actual = q.feeders.find((x) => x.id === f.id)!, r = recommend(q, actual, 'fix');
    if (r.changed) q = { ...q, feeders: q.feeders.map((x) => (x.id === f.id ? applyRecommendation(actual, r) : x)) };
  }
  return q;
}

/** `base` llega en perfil Colombia, con la tensión escogida y sin circuitos. */
export function armar(base: Project, que: ClaseProyecto): Project {
  const barra = 'copper' as const;
  if (que === 'casa') return dosTableros(base, { id: 'MEDIDOR', name: 'Caja del medidor', kind: 'MDB', ratedCurrentA: 100, busbarMaterial: barra }, { id: 'TD-1', name: 'Tablero de distribución', kind: 'DB', ratedCurrentA: 125, busbarMaterial: barra }, 'ACOMETIDA', 12);
  if (que === 'local') return dosTableros(base, { id: 'TGD', name: 'Tablero general', kind: 'MDB', ratedCurrentA: 225, busbarMaterial: barra }, { id: 'TD-1', name: 'Tablero de circuitos', kind: 'DB', ratedCurrentA: 125, busbarMaterial: barra }, 'ALIM-TD-1', 20);
  return applyStartLevel(base, que === 'mt' ? { level: 'transformer' } : inicioColombia(esTrifilar(base) ? '1f3h-120-240' : '3f4h-120-208'));
}

/** Otro tablero de circuitos, colgado del primero que no los tiene. */
export function agregarTablero(p: Project, nombre?: string): { project: Project; id: string } {
  let i = 1;
  while (p.boards.some((b) => b.id === `TD-${i}`)) i++;
  const id = `TD-${i}`, de = p.boards.find((b) => !b.upstreamId) ?? p.boards[0];
  if (!de) return { project: withUids({ ...p, boards: [{ id, name: nombre?.trim() || 'Tablero de circuitos', kind: 'DB', ratedCurrentA: 125, busbarMaterial: 'copper', supply: suministro(p) }] }), id };
  let cable = `ALIM-${id}`;
  for (let k = 2; p.feeders.some((f) => f.id === cable); k++) cable = `ALIM-${id}-${k}`;
  const q: Project = { ...p, boards: [...p.boards, { id, name: nombre?.trim() || 'Tablero de circuitos', kind: 'DB', upstreamId: de.id, ratedCurrentA: 125, busbarMaterial: 'copper' }], feeders: [...p.feeders, alimentador(cable, de.id, id, p, 20)] };
  return { project: ajustarAlimentadores(withUids(q)), id };
}

/** Los circuitos con que suele empezar cada tipo de lugar. En vivienda, dos de cocina y uno de lavandería, los mínimos de la NTC 2050, 210.11(C). */
export const CONJUNTOS: Record<'casa' | 'local', readonly TipoCircuito[]> = {
  casa: ['alumbrado', 'tomas', 'cocina', 'cocina', 'lavanderia', 'ducha'],
  local: ['alumbrado', 'alumbrado', 'tomas', 'tomas', 'aire']
};
export function agregarConjunto(p: Project, boardId: string, cual: keyof typeof CONJUNTOS): Project {
  return ajustarAlimentadores(CONJUNTOS[cual].reduce((q, tipo) => agregarCircuito(q, boardId, { tipo }).project, p));
}
