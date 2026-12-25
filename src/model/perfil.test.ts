import { afterEach, describe, expect, it } from 'vitest';
import { cableDataFindings, cables, cpcOf, getCable, parseSize, resolveCable, sizeText, sizeValue } from '../calc/cableTable';
import { conductor } from '../calc/co/conductores';
import { cableSizeText, feederRating, rOperatingOhmPerKm, voltageDropPct } from '../calc/electrical';
import { setPerfil } from '../calc/perfilActivo';
import { breakerRatings, recommend } from '../calc/sizing';
import { projectLimitsOf } from '../calc/authorityLimits';
import { newProject, type Feeder, type Project } from '../types';
import { cambiarPerfil, cambiarSistema, estudioDisponible, perfilDe, sistemaDe } from './perfil';

afterEach(() => setPerfil(undefined));
const mm2 = (c: string) => conductor(c)!.seccion_mm2;
const feeder = (o: Partial<Feeder> = {}): Feeder => ({
  id: 'F1', boardId: 'MDB-1', name: 'Toma', loadKw: 1.5, demandFactor: 1, powerFactor: 1, lengthM: 20, cableCsaMm2: mm2('12'),
  cores: 2, breakerRatingA: 20, breakerIcuKa: 10, phase: 'R', ...o
} as Feeder);
const casa = (o: Partial<Feeder> = {}): Project => { const p = cambiarPerfil(newProject('Casa'), 'co'); setPerfil(p.perfil); return { ...p, feeders: [feeder(o)] }; };
const limpio = (x: unknown) => JSON.parse(JSON.stringify(x)) as unknown;

describe('cambiar de perfil sin perder datos', () => {
  it('ida y vuelta deja el proyecto IEC exactamente igual', () => {
    const p: Project = { ...newProject('Torre'), voltageV: 400, ambientC: 48, vdLimitPct: 3, vdTempC: 90, studySettings: { pfTarget: 0.95, minWirePowerMm2: 6 }, feeders: [feeder({ cableCsaMm2: 4 })] };
    const vuelta = cambiarPerfil(cambiarPerfil(p, 'co'), 'iec');
    const { perfilGuardado, ...resto } = vuelta;
    expect(limpio(resto)).toEqual(limpio(p));
    expect(perfilGuardado?.voltageV).toBe(240);
  });
  it('y lo ajustado en Colombia también vuelve', () => {
    const co = { ...cambiarSistema(cambiarPerfil(newProject('X'), 'co'), '3f4h-120-208'), ambientC: 35 };
    const vuelta = cambiarPerfil(cambiarPerfil(co, 'iec'), 'co');
    expect([vuelta.voltageV, vuelta.supplySystem, vuelta.ambientC, vuelta.frequencyHz]).toEqual([208, undefined, 35, 60]);
  });
  it('sobrevive a guardarse en archivo entre un cambio y otro', () => {
    const p = { ...newProject('X'), vdTempC: undefined, ambientC: 41 };
    const vuelta = cambiarPerfil(limpio(cambiarPerfil(p, 'co')) as Project, 'iec');
    expect([vuelta.ambientC, vuelta.vdTempC, vuelta.frequencyHz, vuelta.supplySystem]).toEqual([41, undefined, 50, undefined]);
  });
  it('conserva circuitos y otros ajustes de estudio, y repetir el mismo perfil no hace nada', () => {
    const p: Project = { ...newProject('X'), studySettings: { pfTarget: 0.95 }, feeders: [feeder({ cableCsaMm2: 4 })] };
    const co = cambiarPerfil(p, 'co');
    expect(co.feeders).toBe(p.feeders);
    expect(co.studySettings?.pfTarget).toBe(0.95);
    expect(cambiarPerfil(co, 'co')).toBe(co);
    expect([perfilDe(p), perfilDe(co)]).toEqual(['iec', 'co']);
  });
  it('sistemas: 120/240 trifilar, 208 y 480 trifásicos', () => {
    const p = cambiarPerfil(newProject('X'), 'co');
    expect(sistemaDe(p)).toBe('1f3h-120-240');
    for (const id of ['3f4h-120-208', '3f4h-277-480', '1f3h-120-240'] as const) expect(sistemaDe(cambiarSistema(p, id))).toBe(id);
    expect(sistemaDe(newProject('X'))).toBeUndefined();
  });
  it('en trifilar no se ofrecen los estudios sin adaptar', () => {
    const p = cambiarPerfil(newProject('X'), 'co');
    expect([estudioDisponible(p, 'engines'), estudioDisponible(p, 'solar'), estudioDisponible(p, 'voltage-drop'), estudioDisponible(cambiarSistema(p, '3f4h-120-208'), 'solar')]).toEqual([false, true, true, true]); // solar, desde la 2.3
  });
});

describe('tablas del perfil Colombia en el motor', () => {
  it('ofrece calibres AWG e interruptores de la NTC, y al volver a IEC todo queda como estaba', () => {
    const iec = cables(), interruptores = breakerRatings();
    casa();
    expect(cables().map((c) => sizeText(c.csaMm2)).slice(0, 4)).toEqual(['14 AWG', '12 AWG', '10 AWG', '8 AWG']);
    expect(sizeText(mm2('250'))).toBe('250 kcmil');
    expect(sizeText(4)).toBe('4 mm²');
    expect(breakerRatings().slice(0, 3)).toEqual([15, 20, 25]);
    setPerfil(undefined);
    expect(cables()).toBe(iec);
    expect(breakerRatings()).toBe(interruptores);
    expect(sizeText(4)).toBe('4 mm²');
  });
  it('a 75 °C el motor devuelve la resistencia de la norma: 12 AWG 6,6 Ω/km', () => {
    casa();
    expect(rOperatingOhmPerKm(mm2('12'), 75)).toBeCloseTo(6.6, 6);
    // 10 AWG: la Tabla 9 redondea por debajo de la resistencia en continua (Tabla 8, cable de 7 hilos).
    expect(rOperatingOhmPerKm(mm2('10'), 75)).toBeCloseTo(conductor('10')!.cc[1].cobre, 6);
  });
  it('caída de una toma: 1500 W a 120 V, 20 m en 12 AWG = 2 · 12,5 A · 0,02 km · 6,6 Ω/km = 3,3 V = 2,75 %', () => {
    const p = casa();
    expect(voltageDropPct(p.feeders[0], p)).toBeCloseTo(2.75, 3);
  });
  it('capacidad del circuito: 20 A en 12 AWG; a 50 °C, 30 · 0,82 = 24,6 A no pasa del terminal, y con THW baja a 25 · 0,75 = 18,75 A', () => {
    const p = casa();
    expect(feederRating(p, p.feeders[0]).iz).toBe(20);
    expect(feederRating({ ...p, ambientC: 50 }, p.feeders[0]).iz).toBe(20);
    expect(feederRating({ ...p, ambientC: 65 }, p.feeders[0]).iz).toBeCloseTo(30 * 0.65, 6);
    expect(feederRating({ ...p, ambientC: 50 }, { ...p.feeders[0], tuberia: { aislamiento: 'THW' } }).iz).toBeCloseTo(18.75, 6);
  });
  it('elige interruptor y calibre: ducha de 5,5 kW a 240 V, 22,9 A → 30 A y 10 AWG', () => {
    const p = casa({ loadKw: 5.5, phase: 'RYB', cores: 3, breakerRatingA: 15, cableCsaMm2: mm2('14'), lengthM: 10 });
    const r = recommend(p, p.feeders[0], 'optimise');
    expect([r.breakerRatingA, sizeText(r.cableCsaMm2!)]).toEqual([30, '10 AWG']);
  });
  it('tierra por la protección y sin topes de DEWA', () => {
    const p = casa({ breakerRatingA: 100, cableCsaMm2: mm2('1') });
    expect(sizeText(cpcOf(p.feeders[0]))).toBe('8 AWG');
    expect(projectLimitsOf(p)).toBeUndefined();
  });
  it('un circuito viejo en mm² se conserva, se calcula y se avisa', () => {
    const p = casa({ cableCsaMm2: 4 });
    expect(getCable(4).rOhmPerKm20C).toBe(4.61);
    expect(resolveCable(mm2('12'))?.source).toBe('norma');
    expect(cableSizeText(p.feeders[0])).toBe('2C × 4 mm²');
    expect(cableDataFindings(p).some((x) => /4 mm² no son calibres/.test(x.text))).toBe(true);
    expect(cableDataFindings(casa()).some((x) => /calibres/.test(x.text))).toBe(false);
  });
  it('en las hojas se lee y se escribe el calibre; en IEC siguen los mm²', () => {
    casa();
    expect([sizeValue(mm2('12')), sizeValue(4)]).toEqual(['12 AWG', '4']);
    expect(['12 AWG', '12', '1/0', '250 kcmil', '3.31', '13'].map(parseSize)).toEqual([mm2('12'), mm2('12'), mm2('1/0'), mm2('250'), mm2('12'), null]);
    setPerfil(undefined);
    expect([sizeValue(4), parseSize('4'), parseSize('2,5'), parseSize('12 AWG')]).toEqual([4, 4, 2.5, null]);
  });
  it('aluminio usa su propia columna', () => {
    casa();
    expect(getCable(mm2('4/0'), { conductor: 'al', insulation: 'xlpe', form: 'multi' }).ampacityA).toBe(180);
    expect(resolveCable(mm2('14'), { conductor: 'al', insulation: 'xlpe', form: 'multi' })).toBeNull();
  });
});
