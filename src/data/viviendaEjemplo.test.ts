import { sizeTransformers } from '../calc/txGen';
import { readFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateFeeder } from '../calc/electrical';
import { setPerfil } from '../calc/perfilActivo';
import { phaseBalance } from '../calc/phaseBalance';
import { cuadroCargas } from '../docs/cuadroCargas';
import type { Project } from '../types';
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

  // El cortocircuito trifilar no se calcula todavía: ningún número ni «no cumple» a partir de una falla supuesta.
  it('no juzga la capacidad de interrupción con una falla que nadie dio', () => {
    expect(evaluateFeeder(p, p.feeders[0]).breakerFaultKA).toBeNaN();
    expect(sizeTransformers(p).every((r) => r.checks === undefined)).toBe(true);
  });
  // Queda un solo aviso, y es cierto: sin la corriente de falla del operador no se puede verificar la capacidad de interrupción.
  it('todos cumplen en corriente, protección, carga y caída', () => {
    for (const f of p.feeders) {
      const r = evaluateFeeder(p, f);
      expect([f.name, r.vdStatus, r.ampacityStatus, r.protectionStatus, r.loadingPct <= 100, r.icuStatus]).toEqual([f.name, 'ok', 'ok', 'ok', true, 'warn']);
    }
    const c = cuadroCargas(p, 'TD-1');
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

  it('el archivo de ejemplos/ es este proyecto', () => {
    if (process.env.GUARDAR_EJEMPLO) writeFileSync(ARCHIVO, `${JSON.stringify(p, null, 2)}\n`);
    // La identidad y las fechas son de cada copia.
    const comparable = (x: Project) => ({ ...(JSON.parse(JSON.stringify(x)) as Project), id: '', createdAt: '', updatedAt: '' });
    expect(comparable(JSON.parse(readFileSync(ARCHIVO, 'utf8')) as Project)).toEqual(comparable(p));
  });
});
