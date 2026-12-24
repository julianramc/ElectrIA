import { sizeTransformers } from '../calc/txGen';
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateFeeder } from '../calc/electrical';
import { setPerfil } from '../calc/perfilActivo';
import { phaseBalance } from '../calc/phaseBalance';
import { cuadroCargas } from '../docs/cuadroCargas';
import type { Project } from '../types';
import { boardSheetSvg } from '../diagram/boardSheet';
import { fallbackPriceEntry, newPriceList } from '../model/priceList';
import { buildBom } from '../calc/bom';
import { viviendaEjemplo } from './viviendaEjemplo';

const ARCHIVO = 'ejemplos/vivienda-120-240.lvds';
let p: Project;
beforeAll(() => { p = viviendaEjemplo(); });
afterAll(() => setPerfil(undefined));

describe('vivienda de ejemplo', () => {
  it('tiene ocho circuitos numerados por su posición', () =>
    expect(cuadroCargas(p, 'TD-1').filas.map((f) => f[0])).toEqual(['1', '2', '3', '4', '5', '6', '9-11', '10-12']));

  // A mano: 800+700+1440+1440+1500+1500+3500+1400 = 12.280 W. Fase A: 800+700+1500+1500 + (3500+1400)/2 = 6950; B: 2880 + 2450 = 5330.
  it('suma 12.280 W', () => expect(cuadroCargas(p, 'TD-1').totales[0].filter((v) => typeof v === 'number')).toEqual([12280, 6950, 5330]));

  // Sin el transformador que la alimenta: ningún número ni «no cumple» a partir de una falla supuesta.
  const sinRed = (): Project => ({ ...p, boards: p.boards.map((b) => ({ ...b, supply: undefined })) });
  it('no juzga la capacidad de interrupción con una falla que nadie dio', () => {
    expect(evaluateFeeder(sinRed(), p.feeders[0]).breakerFaultKA).toBeNaN();
    expect(sizeTransformers(p).every((r) => r.checks === undefined)).toBe(true);
  });
  // A mano: 25 kVA y 3 % a 240 V son 1,05 · 25.000 / (240 · 0,03) = 3.646 A entre fases, y a neutro cerca de 1,5 veces.
  it('con el transformador de 25 kVA la falla en el medidor es de 5,4 kA y todos los interruptores aguantan', () => {
    expect(evaluateFeeder(p, p.feeders[0]).breakerFaultKA).toBeCloseTo(5.43, 2);
    expect(p.feeders.every((f) => evaluateFeeder(p, f).icuStatus === 'ok')).toBe(true);
  });
  // Queda un solo aviso, y es cierto: sin la corriente de falla del operador no se puede verificar la capacidad de interrupción.
  it('todos cumplen en corriente, protección, carga y caída', () => {
    const q = sinRed();
    for (const f of q.feeders) {
      const r = evaluateFeeder(q, f);
      expect([f.name, r.vdStatus, r.ampacityStatus, r.protectionStatus, r.loadingPct <= 100, r.icuStatus]).toEqual([f.name, 'ok', 'ok', 'ok', true, 'warn']);
    }
    const c = cuadroCargas(q, 'TD-1');
    expect(c.filas.some((x) => String(x[x.length - 1]).includes('evisar'))).toBe(false);
    expect(c.notas[0]).toContain('corriente de falla');
  });

  // A mano: calentador 3500 W ÷ 240 V = 14,6 A; NTC 2050, 422.13 y 210.20(A): × 1,25 = 18,2 A, interruptor de 20 A.
  it('calentador: 14,6 A y dos polos de 20 A', () => {
    const f = p.feeders.find((x) => x.name === 'Calentador de agua')!;
    expect(evaluateFeeder(p, f).ib).toBeCloseTo(3500 / 240, 2);
    expect(f.breakerRatingA).toBe(20);
  });

  it('el neutro solo lleva la diferencia entre las dos fases', () => {
    const b = phaseBalance(p, 'TD-1');
    expect(b.neutralA).toBeLessThan(Math.max(b.currentA.R, b.currentA.Y));
  });

  // Red 120/240 V: una fase, tres hilos (dos fases y neutro); nunca «3φ 4W».
  it('la hoja del tablero dice una fase, tres hilos', () => {
    const { svg } = boardSheetSvg(p, p.boards[0], []);
    expect(svg).toContain('1φ 3W');
    expect(svg).not.toContain('3φ 4W');
  });

  // Los precios de muestra heredados son dírhams: en Colombia el ítem queda sin precio y la moneda es el peso.
  it('no presenta precios de muestra en dírhams como si fueran pesos', () => {
    setPerfil('co');
    expect(newPriceList().currency).toBe('COP');
    expect(fallbackPriceEntry('mcb:DP:20')).toBeUndefined();
    setPerfil(undefined);
    expect(newPriceList().currency).toBe('AED');
    expect(fallbackPriceEntry('mcb:DP:20')).toEqual({ rate: 180 });
    setPerfil('co');
  });

  // A mano: ACOMETIDA, 12 m × 3 conductores (dos fases y neutro) de 3 AWG = 36 m; protección entre dos fases = 2 polos.
  it('cuenta conductores en tubería y polos de fase, no cable armado', () => {
    setPerfil('co');
    const items = buildBom(p), textos = items.map((i) => i.description).join('\n');
    expect(items.find((i) => i.key === 'wire-conductor:26.67')).toMatchObject({ qty: 36, unit: 'm' });
    expect(textos).toMatch(/\b80 A 2P\b/);
    expect(textos).toMatch(/\b15 A 1P\b/);
    expect(textos).not.toMatch(/SWA|gland|\bTP\b|SP\+N/);
  });

  it('el archivo de ejemplos/ es este proyecto', () => {
    if (process.env.GUARDAR_EJEMPLO) writeFileSync(ARCHIVO, `${JSON.stringify(p, null, 2)}\n`);
    // La identidad y las fechas son de cada copia.
    const comparable = (x: Project) => ({ ...(JSON.parse(JSON.stringify(x)) as Project), id: '', createdAt: '', updatedAt: '' });
    expect(comparable(JSON.parse(readFileSync(ARCHIVO, 'utf8')) as Project)).toEqual(comparable(p));
  });
});
