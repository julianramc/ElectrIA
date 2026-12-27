import { tr } from '../idioma';
import { DEFAULT_CABLE_TYPE, type Feeder, type Project } from '../types';
import { loadTypeOf } from '../calc/summary';
import { roleOf } from './emergency';
import { boardOf } from '../calc/network';
import { aislamientoDe, marcaAislamiento, nombreAislamiento } from '../calc/co/aislamiento';

/** Cable constructions: what the SLD label, the schedules, the BOQ and the
 * tray schedule say about each cable. Fire-rated cable (BS 8491 / BS 6387
 * CWZ / IEC 60331) is drawn dashed and marked FR; it's the default for life
 * safety circuits, and a check flags them on any other cable. With the
 * project's "Cable data by type" setting the calculations use each type's
 * own family data (src/calc/cableFamily.ts); otherwise the copper / XLPE /
 * multicore data for every type. */

export interface CableTypeDef {
  value: string; // stored on the feeder (older projects' values kept)
  label: string;
  code: string; // on the SLD
  fireRated?: boolean;
  lszh?: boolean;
  armoured?: boolean;
}

export const CABLE_TYPE_DEFS: CableTypeDef[] = [
  { value: 'XLPE/PVC/SWA', label: tr('Cu/XLPE/SWA/PVC (armoured)'), code: 'XLPE/SWA', armoured: true },
  { value: 'XLPE/SWA/PVC', label: tr('Cu/XLPE/SWA/PVC (armoured, alt. name)'), code: 'XLPE/SWA', armoured: true },
  { value: 'XLPE/SWA/LSZH', label: tr('Cu/XLPE/SWA/LSZH (armoured, low smoke zero halogen)'), code: 'LSZH', lszh: true, armoured: true },
  { value: 'XLPE/LSF/SWA', label: tr('Cu/XLPE/LSF/SWA (low smoke and fume)'), code: 'LSF', lszh: true, armoured: true },
  { value: 'XLPE/PVC', label: tr('Cu/XLPE/PVC (unarmoured)'), code: 'XLPE' },
  { value: 'XLPE 1C', label: tr('Cu/XLPE single-core'), code: '1C XLPE' },
  { value: 'XLPE 1C FLAT', label: tr('Cu/XLPE single-core, laid flat'), code: '1C XLPE' },
  { value: 'AL/XLPE/SWA/PVC', label: tr('Al/XLPE/SWA/PVC (aluminium, armoured)'), code: tr('AL XLPE/SWA'), armoured: true },
  { value: 'AL/XLPE 1C', label: tr('Al/XLPE single-core (aluminium)'), code: tr('1C AL XLPE') },
  { value: 'PVC/PVC', label: tr('Cu/PVC/PVC (flexible / wiring)'), code: 'PVC' },
  { value: 'PVC/SWA/PVC', label: tr('Cu/PVC/SWA/PVC (armoured)'), code: 'PVC/SWA', armoured: true },
  { value: 'PVC 1C', label: tr('Cu/PVC single-core wires in conduit'), code: '1C PVC' },
  { value: 'FR BS 8491', label: tr('Fire-rated, BS 8491 (120 min, large cables)'), code: 'FR', fireRated: true, lszh: true, armoured: true },
  { value: 'FR BS 6387 CWZ', label: tr('Fire-rated, BS 6387 CWZ'), code: 'FR', fireRated: true, lszh: true },
  { value: 'FR IEC 60331', label: tr('Fire-rated, IEC 60331'), code: 'FR', fireRated: true, lszh: true },
  { value: 'MICC', label: tr('Mineral insulated (MICC), fire-rated'), code: 'MICC', fireRated: true },
  { value: 'H1Z2Z2-K', label: tr('Solar DC cable H1Z2Z2-K'), code: tr('PV DC') }
];

export const FIRE_RATED_DEFAULT = tr('FR BS 8491');
export const CABLE_TYPES_ALL = CABLE_TYPE_DEFS.map((d) => d.value);

export const cableTypeDef = (value: string | undefined): CableTypeDef =>
  CABLE_TYPE_DEFS.find((d) => d.value === value) ?? { value: value ?? DEFAULT_CABLE_TYPE, label: value ?? DEFAULT_CABLE_TYPE, code: value ?? 'XLPE/SWA' };

/** Emergency and fire pump panels: everything on them, and their incoming feeders, is life safety. */
const FIRE_ROLES = ['LV-EMDB', 'EMDB', 'ESMDB', 'EDB', 'EMCC', 'FP'];

/** Life safety circuits: fire pumps, feeders from an emergency board (EMDB)
 * and loads on the standby generator. Civil Defence expects fire-rated
 * cable for them. */
export function needsFireRated(project: Project, f: Feeder): boolean {
  if (loadTypeOf(f) === 'fire-pump') return true;
  if (f.essential) return true;
  const board = boardOf(project, f.boardId);
  if (board && FIRE_ROLES.includes(roleOf(project, board))) return true;
  const fed = f.feedsBoardId ? boardOf(project, f.feedsBoardId) : undefined;
  return !!fed && FIRE_ROLES.includes(roleOf(project, fed));
}

/** The cable type a feeder uses: its own, else fire-rated for life safety
 * circuits, else the default. */
/** Lo que calcula el perfil Colombia cuando el circuito no dice otro cable: conductores de cobre en tubería, sin armadura, con el
 * aislamiento escogido. `value` es el del tipo por defecto, que es la clave con la que el motor busca las filas. */
const conductorEnTuberia = (f: Feeder): CableTypeDef => {
  const a = aislamientoDe(f);
  return { value: DEFAULT_CABLE_TYPE, label: tr`Copper conductors, ${nombreAislamiento(a)}, in conduit`, code: `Cu ${marcaAislamiento(a)}` };
};

export function cableTypeOf(project: Project, f: Feeder): CableTypeDef {
  if (!f.cableType && project.perfil === 'co' && !needsFireRated(project, f)) return conductorEnTuberia(f);
  return cableTypeDef(f.cableType ?? (needsFireRated(project, f) ? FIRE_RATED_DEFAULT : DEFAULT_CABLE_TYPE));
}

/** The cable type a feeder gets without one of its own: what an "Auto" choice
 * gives, also while the feeder has a type chosen by hand. */
export function autoCableTypeOf(project: Project, f: Feeder): CableTypeDef {
  return cableTypeOf(project, { ...f, cableType: undefined });
}

/** El tipo de cable como se escribe en los cuadros. En Colombia, un circuito sin cable escogido dice su conductor, «THHN/THWN-2», y no
 * el cable armado del formulario de Dubái. */
export function tipoEnCuadro(project: Project, f: Feeder): string {
  if (f.cableType || project.perfil !== 'co') return f.cableType ?? DEFAULT_CABLE_TYPE;
  return needsFireRated(project, f) ? FIRE_RATED_DEFAULT : nombreAislamiento(aislamientoDe(f));
}

/** Life safety circuits on a cable that isn't fire-rated (chosen by hand). */
export function fireRatingIssues(project: Project): Feeder[] {
  return project.feeders.filter((f) => needsFireRated(project, f) && !cableTypeOf(project, f).fireRated);
}

/** Shown in the SLD label: nothing for the drawing's default cable (the
 * legend notes it), else the type's code. */
export function labelCode(project: Project, f: Feeder): string {
  const d = cableTypeOf(project, f);
  const def = cableTypeDef(DEFAULT_CABLE_TYPE);
  return d.code === def.code ? '' : d.code;
}
