import { tr } from '../idioma';
import { conductor } from '../calc/co/conductores';
import { FRECUENCIA_HZ, SISTEMAS_BT, sistemaBt, type SistemaBtId } from '../calc/co/perfil';
import type { AjustesPerfil, Project } from '../types';
import type { MainView } from '../views';
import { OPERADOR_DE_RED } from './designReference';
import type { StartChoice } from './startLevel';
import { esTrifilar } from '../calc/sistema';

/** Perfil de normas del proyecto: Colombia o IEC. Al cambiar, los ajustes del perfil que se deja quedan guardados en el
 * proyecto y vuelven tal cual al regresar. Tableros, circuitos, longitudes y secciones no se tocan aquí; al
 * guardar los ajustes, la app vuelve a dimensionar los circuitos automáticos, y al regresar recuperan sus tamaños. */

export type PerfilId = 'co' | 'iec';
export const PERFILES: readonly { id: PerfilId; texto: string }[] = [{ id: 'co', texto: tr('Colombia') }, { id: 'iec', texto: 'IEC' }];
export const perfilDe = (p: Pick<Project, 'perfil'>): PerfilId => (p.perfil === 'co' ? 'co' : 'iec');

/** Los de un proyecto nuevo en cada perfil. Colombia: base de 30 °C de las tablas, conductor a 75 °C, 5 % de caída total
 * (nota informativa de NTC 2050, 210.19(A)(1)) y mínimos de 14 AWG en alumbrado y 12 AWG en tomas. */
const NUEVO: Record<PerfilId, AjustesPerfil> = {
  co: {
    voltageV: 240, supplySystem: '1f3h', frequencyHz: FRECUENCIA_HZ, ambientC: 30, vdLimitPct: 5, vdTempC: 75,
    minWireLightingMm2: conductor('14')!.seccion_mm2, minWirePowerMm2: conductor('12')!.seccion_mm2
  },
  iec: { voltageV: 415, frequencyHz: 50, ambientC: 45, vdLimitPct: 4 }
};

const ajustesDe = (p: Project): AjustesPerfil => ({
  voltageV: p.voltageV, supplySystem: p.supplySystem, frequencyHz: p.frequencyHz, ambientC: p.ambientC, vdLimitPct: p.vdLimitPct, vdTempC: p.vdTempC,
  minWireLightingMm2: p.studySettings?.minWireLightingMm2, minWirePowerMm2: p.studySettings?.minWirePowerMm2
});

export function cambiarPerfil(p: Project, perfil: PerfilId): Project {
  if (perfil === perfilDe(p)) return p;
  const { minWireLightingMm2, minWirePowerMm2, ...a } = p.perfilGuardado ?? NUEVO[perfil];
  const { minWireLightingMm2: _l, minWirePowerMm2: _p, ...estudio } = p.studySettings ?? {};
  const studySettings = { ...estudio, ...(minWireLightingMm2 !== undefined && { minWireLightingMm2 }), ...(minWirePowerMm2 !== undefined && { minWirePowerMm2 }) };
  return {
    ...p, supplySystem: undefined, vdTempC: undefined, ...a,
    perfil: perfil === 'co' ? 'co' : undefined, perfilGuardado: ajustesDe(p),
    studySettings: Object.keys(studySettings).length ? studySettings : undefined
  };
}

/** El sistema de baja tensión de un proyecto con perfil Colombia; undefined si su tensión no es de ninguno. */
export const sistemaDe = (p: Pick<Project, 'voltageV' | 'supplySystem'>): SistemaBtId | undefined =>
  SISTEMAS_BT.find((s) => s.tensionFaseFase_V === p.voltageV && (s.fases === 1) === esTrifilar(p))?.id;

export function cambiarSistema(p: Project, id: SistemaBtId): Project {
  const s = sistemaBt(id);
  return { ...p, voltageV: s.tensionFaseFase_V, supplySystem: s.fases === 1 ? '1f3h' : undefined };
}

/** Un proyecto nuevo (un solo tablero, sin circuitos) en perfil Colombia. No queda guardado un perfil anterior: no lo tuvo.
 * El tablero general nace sin corriente nominal, porque la del proyecto IEC (1.600 A) no sirve de punto de partida. */
export function nuevoEnColombia(p: Project, id: SistemaBtId): Project {
  const co = cambiarSistema(cambiarPerfil(p, 'co'), id);
  return { ...co, perfilGuardado: undefined, pointTemplate: 'co-vivienda', drawing: { ...co.drawing, sldStyle: 'standard' }, boards: co.boards.map(({ ratedCurrentA: _a, ...b }) => b) };
}

/** Dónde empieza el unifilar: con 480/277 V, en un transformador propio; con las demás tensiones, en la red de baja tensión. */
export const inicioColombia = (id: SistemaBtId): StartChoice => ({ level: id === '3f4h-277-480' ? 'transformer' : 'source' });

/** Nombre de la entidad en el encargo de un proyecto colombiano. */
export const ENTIDAD_COLOMBIA = OPERADOR_DE_RED.charAt(0) + OPERADOR_DE_RED.slice(1).toLowerCase();

/** Páginas cuyos estudios todavía suponen una red trifásica (SIN_ADAPTAR en src/calc/sistema.ts). */
const SOLO_TRIFASICAS: readonly MainView[] = ['engines', 'coordination', 'pfc', 'solar'];
export const estudioDisponible = (p: Pick<Project, 'supplySystem'>, vista: MainView): boolean => !esTrifilar(p) || !SOLO_TRIFASICAS.includes(vista);
