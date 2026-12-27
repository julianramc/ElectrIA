import { afterAll, describe, expect, it } from 'vitest';
import { imbalancePct } from '../calc/loadSchedule';
import { connectedPhaseKw } from '../calc/panelDemand';
import { setPerfil } from '../calc/perfilActivo';
import { nuevoEnColombia } from '../model/perfil';
import { addCircuit, updateCircuit } from '../model/schedule';
import { juntarCircuitos } from '../model/tuberias';
import { newProject, type Project } from '../types';
import { cuadroCargas } from './cuadroCargas';
import { buildFormWorkbook } from './formWorkbook';
import { buildLoadScheduleHtml, loadScheduleCsv, loadScheduleRows } from './loadScheduleDoc';
import { phaseBalance } from '../calc/phaseBalance';
import { viviendaEjemplo } from '../data/viviendaEjemplo';

setPerfil('co');
afterAll(() => setPerfil(undefined));

/** Casa a 120/240 V con alumbrado (10 puntos de 100 W, fase A), tomas (5 de 180 W, fase B) y una estufa entre fases. */
function casa(): { p: Project; tablero: string } {
  let p = nuevoEnColombia(newProject('Casa'), '1f3h-120-240');
  const tablero = p.boards[0].id;
  p = { ...p, boards: p.boards.map((b) => ({ ...b, pointWatts: { ltg: 100, s15: 180, cooker: 6000 } })) };
  for (const [fase, via, room, points] of [['R', 1, 'Alumbrado', { ltg: 10 }], ['Y', 1, 'Tomas', { s15: 5 }], ['RYB', 2, 'Estufa', { cooker: 1 }]] as const) {
    const r = addCircuit(p, tablero, fase, via);
    p = updateCircuit(r.project, r.id, { room, points });
  }
  return { p, tablero };
}

describe('cuadro de cargas en Colombia', () => {
  const { p, tablero } = casa(), c = cuadroCargas(p, tablero);
  const col = (t: string) => c.columnas.findIndex((x) => x.titulo === t);
  const fila = (nombre: string) => c.filas.find((f) => f[col('Descripción')] === nombre)!;

  // Cargas: puntos × vatios, a mano. Tensiones: 120 V fase a neutro y 240 V entre fases (RETIE 2026, Libro 3, Título 9).
  it('numera por posición, en orden, y reparte la carga en A y B', () => {
    expect(c.filas.map((f) => f[0])).toEqual(['1', '2-4', '3']);
    expect(col('Fase C (W)')).toBe(-1);
    expect([fila('Alumbrado')[col('Fase A (W)')], fila('Alumbrado')[col('Fase B (W)')]]).toEqual([1000, '']);
    expect([fila('Tomas')[col('Fase A (W)')], fila('Tomas')[col('Fase B (W)')]]).toEqual(['', 900]);
    expect([fila('Estufa')[col('Fase A (W)')], fila('Estufa')[col('Fase B (W)')]]).toEqual([3000, 3000]);
  });

  it('suma la carga instalada: 1000 + 900 + 6000 = 7900 W', () => {
    expect(c.totales[0].slice(col('Carga (W)'), col('Tensión (V)'))).toEqual([7900, 4000, 3900]);
  });

  // Dos fases: (4000 − 3900) ÷ 3950 = 2,5 %. Con una tercera fase vacía daría más de 100 %.
  it('el desbalance y la carga conectada por fase cuentan solo las dos fases de la red', () => {
    expect(imbalancePct({ R: 4, Y: 3.9, B: 0 }, p)).toBeCloseTo(2.53, 2);
    expect(connectedPhaseKw(p, tablero)).toEqual({ R: expect.closeTo(4, 6), Y: expect.closeTo(3.9, 6), B: 0 });
  });

  it('muestra tensión, polos y conductores de cada circuito', () => {
    expect([fila('Alumbrado')[col('Tensión (V)')], fila('Estufa')[col('Tensión (V)')]]).toEqual([120, 240]);
    expect(fila('Alumbrado')[col('Protección (polos × A)')]).toMatch(/^1 × \d+$/);
    expect(fila('Estufa')[col('Protección (polos × A)')]).toMatch(/^2 × \d+$/);
    expect(fila('Alumbrado')[col('Conductores activos y neutro')]).toMatch(/^2 × \d+ AWG$/);
  });

  it('el PDF, el CSV y el Excel usan este cuadro, sin R-Y-B ni textos de Dubái', async () => {
    const html = buildLoadScheduleHtml(p, tablero);
    expect(html).toContain('Fase A (W)');
    expect(html).not.toMatch(/DISTRIBUTION SCHEDULE|ELCB|RYB|undefined|NaN/);
    expect(loadScheduleCsv(p, tablero).headers[0]).toBe('Circuito');
    const hojas = buildFormWorkbook(p, { boardIds: [tablero], forms: ['db'] }).worksheets;
    expect(hojas.map((h) => h.name)).toEqual([`Cuadro ${tablero}`]);
  });

  it('en trifásica hay tres fases y el circuito trifásico ocupa 1-3-5', () => {
    const l = nuevoEnColombia(newProject('Local'), '3f4h-120-208'), r = addCircuit(l, l.boards[0].id, 'RYB', 1), t = cuadroCargas(r.project, l.boards[0].id);
    expect(t.columnas.map((x) => x.titulo)).toContain('Fase C (W)');
    expect(t.filas[0][0]).toBe('1-3-5');
  });
});

// El cuadro y la hoja del tablero deben dar el mismo desbalance (definición NEMA MG 1: mayor desviación ÷ promedio).
it('el desbalance del cuadro es el mismo de la hoja del tablero', () => {
  setPerfil('co');
  const p = viviendaEjemplo();
  expect(loadScheduleRows(p, 'TD-1').imbalance).toBeCloseTo(phaseBalance(p, 'TD-1').unbalancePct, 9);
});

it('con tubería compartida, la columna dice cuál y la nota da el tubo, los metros y el factor', () => {
  const j = juntarCircuitos(viviendaEjemplo(), 'TD-1', ['TD-1-Y1', 'TD-1-R3', 'TD-1-R4']), c = cuadroCargas(j, 'TD-1'), k = c.columnas.findIndex((x) => x.titulo === 'Tubería');
  expect(c.filas.filter((f) => f[k] === 'T1').map((f) => f[0])).toEqual(['3', '5', '6']);
  // 6 conductores de 12 AWG y una tierra: 7 × 8,581 = 60,07 mm² en 183,9 mm², 33 %.
  expect(c.notas).toContain('T1: tubería compartida por los circuitos 3, 5 y 6, PVC cédula 40 de 16 mm (1/2"), llena al 33 %, 10 m juntos. 6 conductores con corriente, factor 0,8.');
  expect(cuadroCargas(j, 'MEDIDOR').notas.join(' ')).not.toContain('T1');
});
