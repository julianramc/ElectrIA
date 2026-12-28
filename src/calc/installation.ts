import { tr } from '../idioma';
import { iecAmbientFactor, cablesInUse, INSTALL_METHODS, isBuried, methodOf, methodRating, type CableSource, tendidoDe, type CircuitoTendido, type InstallMethod } from './cableTable';
import { bunchedFactor } from './cableTray';
import { buriedGroupFactor, GROUND_TEMP_RANGE_C, groundTempFactor, SOIL_RANGE_KMW, soilFactor } from './containment';
import type { Feeder, Project } from '../types';
import { AISLAMIENTO_C, ampacidadConductor, ampacidadTabla_A } from './co/ampacidad';
import { calibreDe } from './co/cables';
import { familyLabel, isDefaultFamily, type CableFamily } from './cableFamily';

/** A cable's current rating Iz for its installation method (IEC 60364-5-52):
 * the method's tabulated rating × the correction factors × parallel runs.
 *
 * - E (free air / tray): the cable data's rating; air ambient (Table B.52.14); grouping from the cable tray route
 *   when the cable is on one, else its own parallel runs (one layer on a tray).
 * - A1 / A2 / B1 / B2 / C: the method's rating; air ambient; parallel runs grouped as bunched / enclosed
 *   (Table B.52.17 item 1 — for method C, clipped side by side, this is on the safe side).
 * - D1 / D2 (buried): the method's rating; ground temperature (Table B.52.15, reference 20 °C) and soil thermal
 *   resistivity (Table B.52.16, reference 2.5 K·m/W) instead of air ambient; parallel runs grouped as one cable
 *   per duct (D1) or touching direct in the ground (D2). A cable tray route does not apply below ground.
 * No rating for the method (Cables.xlsx or the built-in reference): Iz is NaN and `missing` says why. */

/** IEC reference ground conditions, used when the project gives none. */
export const REFERENCE_GROUND_C = 20;
export const REFERENCE_SOIL_KMW = 2.5;

export interface RatingFactor { label: string; value: number }
export interface RatingBasis {
  method: InstallMethod;
  /** Tabulated rating for one cable before derating (A); undefined = none for this method. */
  baseA?: number;
  source?: CableSource;
  factors: RatingFactor[];
  runs: number;
  /** Derated rating of the whole circuit (all runs), A; NaN when there is no rating. */
  iz: number;
  missing?: string;
}

export const methodLabel = (m: InstallMethod) => INSTALL_METHODS.find((x) => x.id === m)!.label;

/** Iz of a cable size laid by `method`, with `runs` in parallel. `trayFactor`: grouping from a tray route (method E).
 * `multiEnBandeja`: Colombia, un cable multiconductor en una ruta de bandeja, con la NTC 2050, 392.80(A)(1). */
export function ratingBasis(project: Pick<Project, 'ambientC' | 'groundTempC' | 'soilResistivityKmW'>, csaMm2: number, method: InstallMethod, runs: number, trayFactor?: number, defaultGroup?: (runs: number) => number, family?: CableFamily, circuito?: Partial<CircuitoTendido>, multiEnBandeja = false): RatingBasis {
  const rating = methodRating(csaMm2, method, family);
  const calibre = rating?.source === 'norma' ? calibreDe(csaMm2)?.calibre : undefined;
  if (calibre) {
    const { ambiente_C, portadores, aislamiento_C } = tendidoDe({ ...circuito, installMethod: method, enBandeja: trayFactor !== undefined }, project, runs);
    const { valor, advertencias } = ampacidadConductor({ calibre, material: family?.conductor === 'al' ? 'aluminio' : 'cobre', ambiente_C, portadores, aislamiento_C });
    // Con tapa, un multiconductor lleva el 95 % de lo que da su aislamiento, 392.80(A)(1)(b). El tope de los terminales va aparte.
    if (multiEnBandeja && trayFactor! < 1 && valor.ampacidad_A !== null) {
      const deTabla_A = ampacidadTabla_A(calibre, family?.conductor === 'al' ? 'aluminio' : 'cobre', aislamiento_C ?? AISLAMIENTO_C)!, conTapa_A = deTabla_A * valor.factorAmbiente * valor.factorAgrupamiento * trayFactor!;
      if (conTapa_A < valor.ampacidad_A) return { method, baseA: deTabla_A, source: 'norma', factors: [{ label: tr`ambiente ${ambiente_C} °C`, value: valor.factorAmbiente }, { label: 'bandeja con tapa', value: valor.factorAgrupamiento * trayFactor! }], runs, iz: conTapa_A * runs };
      trayFactor = 1;
    }
    // En una ruta de bandeja vale el menor de los dos agrupamientos.
    const grupo = Math.min(valor.factorAgrupamiento, trayFactor ?? 1), bandeja = grupo < valor.factorAgrupamiento;
    const factors = valor.porTerminales && !bandeja
      ? [{ label: tr('terminales del equipo'), value: 1 }]
      : [{ label: tr`ambiente ${ambiente_C} °C`, value: valor.factorAmbiente }, { label: bandeja ? 'agrupamiento en la bandeja (IEC)' : tr`agrupamiento, ${portadores} conductores`, value: grupo }];
    if (valor.ampacidad_A === null) return { method, factors, runs, iz: NaN, missing: advertencias[0] };
    return { method, baseA: valor.base_A!, source: 'norma', factors, runs, iz: valor.base_A! * factors.reduce((p, f) => p * f.value, 1) * runs };
  }
  const factors: RatingFactor[] = [];
  if (isBuried(method)) {
    const ducts = method === 'D1';
    const t = project.groundTempC ?? REFERENCE_GROUND_C, rho = project.soilResistivityKmW ?? REFERENCE_SOIL_KMW;
    factors.push({ label: tr`ground ${t} °C`, value: groundTempFactor(t) }, { label: tr`soil ${rho} K·m/W`, value: soilFactor(rho, ducts) });
    factors.push({ label: tr`grouping, ${runs} ${ducts ? tr('in ducts') : tr('in the ground')}`, value: buriedGroupFactor(runs, ducts) });
  } else {
    factors.push({ label: tr`ambient ${project.ambientC} °C`, value: iecAmbientFactor(project.ambientC, family) });
    if (method === 'E') factors.push({ label: trayFactor !== undefined ? tr('grouping on the tray route') : tr`grouping, ${runs} on a tray`, value: trayFactor ?? (defaultGroup ? defaultGroup(runs) : 1) });
    else factors.push({ label: tr`grouping, ${runs} bunched`, value: bunchedFactor(runs) });
  }
  if (!rating) return { method, factors, runs, iz: NaN, missing: isDefaultFamily(family) ? tr`no ${method} rating for ${csaMm2} mm² (Cables.xlsx or reference)` : tr`no ${method} rating for ${csaMm2} mm² ${familyLabel(family!)} (Cables.xlsx)` };
  const iz = rating.a * factors.reduce((p, f) => p * f.value, 1) * runs;
  return { method, baseA: rating.a, source: rating.source, factors, runs, iz };
}

/** The circuit's rating basis at its own (or a candidate) size and runs. */
export function feederRatingBasis(project: Pick<Project, 'ambientC' | 'groundTempC' | 'soilResistivityKmW'>, f: Pick<Feeder, 'installMethod'> & Partial<CircuitoTendido>, csaMm2: number, runs: number, trayFactor: number | undefined, defaultGroup: (runs: number) => number, family?: CableFamily, multiEnBandeja = false): RatingBasis {
  const method = methodOf(f);
  return ratingBasis(project, csaMm2, method, runs, method === 'E' ? trayFactor : undefined, defaultGroup, family, f, multiEnBandeja && method === 'E' && trayFactor !== undefined);
}

/** Text of the factors, e.g. "0.89 · 1.00 · 1.00". */
export const factorsText = (b: RatingBasis) => b.factors.map((f) => (Number.isFinite(f.value) ? f.value.toFixed(2) : '—')).join(' · ');

/** Ground conditions the buried circuits use: 'bad' when a value is not a number or outside the tables,
 * 'warn' when the IEC reference is used because the project gives none. */
export function groundChecks(project: Project): { status: 'warn' | 'bad'; text: string }[] {
  // En Colombia la tabla no pide resistividad y, sin temperatura del suelo, se usa la del ambiente.
  if (project.perfil === 'co' || !cablesInUse(project).some((f) => isBuried(methodOf(f)))) return [];
  const out: { status: 'warn' | 'bad'; text: string }[] = [];
  const check = (v: number | undefined, ref: number, name: string, unit: string, min: number, max: number) => {
    if (v === undefined) out.push({ status: 'warn', text: tr`Buried cables: ${name} not set — the IEC reference ${ref} ${unit} is used (Project settings)` });
    else if (!Number.isFinite(v)) out.push({ status: 'bad', text: tr`Buried cables: ${name} is not a number` });
    else if (v < min || v > max) out.push({ status: 'bad', text: tr`Buried cables: ${name} ${v} ${unit} is outside the ${min}–${max} ${unit} the derating table covers` });
  };
  check(project.groundTempC, REFERENCE_GROUND_C, 'ground temperature', '°C', GROUND_TEMP_RANGE_C.min, GROUND_TEMP_RANGE_C.max);
  check(project.soilResistivityKmW, REFERENCE_SOIL_KMW, tr('soil thermal resistivity'), 'K·m/W', SOIL_RANGE_KMW.min, SOIL_RANGE_KMW.max);
  return out;
}
