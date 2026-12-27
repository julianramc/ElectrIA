import { beforeEach, describe, expect, it } from 'vitest';
import { revisarTuberias } from '../calc/co/canalizacionProyecto';
import { conductor } from '../calc/co/conductores';
import { grupoDe, tramoPropio_m, tuberiasCompartidas } from '../calc/co/tuberiaCompartida';
import { tuberiasPorRevisar } from '../calc/co/tuberiaCircuito';
import { buildBom } from '../calc/bom';
import { evaluateFeeder } from '../calc/electrical';
import { setPerfil } from '../calc/perfilActivo';
import { runCalculations, staleStudies } from '../calc/runs';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Feeder, Project } from '../types';
import { anonymizeProject } from './anonymize';
import { duplicateBoard } from './sldMenuEdit';
import { applyMove } from './sldEdit';
import { checkProjectShape } from './projectValidate';
import { duplicateCircuit } from './schedule';
import { cambiarTuberia, circuitosParaJuntar, juntarCircuitos, separarTuberia } from './tuberias';

beforeEach(() => setPerfil('co'));
const mm2 = (c: string) => conductor(c)!.seccion_mm2;
const TOMAS = ['TD-1-Y1', 'TD-1-Y2', 'TD-1-R3', 'TD-1-R4'], RAMALES = ['TD-1-R1', ...TOMAS];
const f = (p: Project, id: string) => p.feeders.find((x) => x.id === id)!;
const tubos = (p: Project) => p.boards.find((b) => b.id === 'TD-1')!.tuberias ?? [];
/** Los circuitos con otros datos, sin que la app vuelva a escoger su calibre. */
const con = (cambios: Partial<Feeder>, ids = RAMALES, p = viviendaEjemplo()): Project => ({ ...p, feeders: p.feeders.map((x) => (ids.includes(x.id) ? { ...x, ...cambios } : x)) });

describe('juntar circuitos en una tubería', () => {
  it('cinco ramales de 120 V: 10 conductores, factor 0,50; con 15 A siguen en 12 AWG y con 20 A suben a 10 AWG', () => {
    const p = juntarCircuitos(viviendaEjemplo(), 'TD-1', RAMALES), r = evaluateFeeder(p, f(p, 'TD-1-Y1'));
    expect(revisarTuberias(p)[0].resultado.valor).toMatchObject({ portadores: 10, factor: 0.5, cumple: true });
    expect([f(p, 'TD-1-Y1').cableCsaMm2, r.ampacity, r.protectionStatus]).toEqual([mm2('12'), 15, 'ok']); // 30 × 0,50
    // El de 15 A en 14 AWG daría 25 × 0,50 = 12,5 A: sube a 12. Con 20 A, 40 × 0,50 = 20 A en 10 AWG.
    expect(f(p, 'TD-1-R1').cableCsaMm2).toBe(mm2('12'));
    expect([f(p, 'TD-1-R3').cableCsaMm2, evaluateFeeder(p, f(p, 'TD-1-R3')).ampacity]).toEqual([mm2('10'), 20]);
    // El interruptor y su capacidad no se tocan.
    for (const id of RAMALES) expect([f(p, id).breakerRatingA, f(p, id).breakerIcuKa]).toEqual([f(viviendaEjemplo(), id).breakerRatingA, f(viviendaEjemplo(), id).breakerIcuKa]);
  });
  it('con THW, de 75 °C, los de 15 A piden 10 AWG (17,5 A) y los de 20 A, 8 AWG (25 A)', () => {
    const p = juntarCircuitos(con({ tuberia: { aislamiento: 'THW' } }), 'TD-1', RAMALES);
    expect(['TD-1-Y1', 'TD-1-R3'].map((id) => [f(p, id).cableCsaMm2, evaluateFeeder(p, f(p, id)).ampacity])).toEqual([[mm2('10'), 17.5], [mm2('8'), 25]]);
  });
  it('un solo THW entre los demás baja a todos a 75 °C, y la tarjeta y el motor dan lo mismo', () => {
    const p = juntarCircuitos(con({ tuberia: { aislamiento: 'THW' } }, ['TD-1-R1']), 'TD-1', RAMALES), t = revisarTuberias(p)[0];
    expect(evaluateFeeder(p, f(p, 'TD-1-R3')).ampacity).toBe(25);
    t.circuitos.forEach((x, i) => expect(t.resultado.valor!.circuitos[i].junta_A).toBeCloseTo(evaluateFeeder(p, x).ampacity, 9));
  });
  it('dos ramales: factor 0,80, 30 × 0,80 = 24 A con tope de 20 A, y ningún calibre cambia', () => {
    const p = juntarCircuitos(viviendaEjemplo(), 'TD-1', ['TD-1-R3', 'TD-1-R4']);
    expect(evaluateFeeder(p, f(p, 'TD-1-R3')).ampacity).toBe(20);
    expect([f(p, 'TD-1-R3').cableCsaMm2, f(p, 'TD-1-R4').cableCsaMm2]).toEqual([mm2('12'), mm2('12')]);
  });
  it('un calibre puesto a mano no se cambia: el circuito queda en rojo', () => {
    const p = juntarCircuitos(con({ manualSize: true }), 'TD-1', RAMALES), r = evaluateFeeder(p, f(p, 'TD-1-R3'));
    expect([f(p, 'TD-1-R3').cableCsaMm2, r.ampacity, r.protectionStatus]).toEqual([mm2('12'), 15, 'bad']);
    expect(revisarTuberias(p)[0].resultado.valor!.cumple).toBe(false);
  });
  it('la ampacidad de la tarjeta es la misma con la que se revisa cada circuito', () => {
    for (const p of [juntarCircuitos(viviendaEjemplo(), 'TD-1', RAMALES), juntarCircuitos(viviendaEjemplo(), 'TD-1', circuitosParaJuntar(viviendaEjemplo(), 'TD-1').map((x) => x.id))]) {
      const t = revisarTuberias(p)[0];
      t.circuitos.forEach((x, i) => expect(t.resultado.valor!.circuitos[i].junta_A).toBeCloseTo(evaluateFeeder(p, x).ampacity, 9));
    }
  });
  it('un alimentador con corridas en paralelo cuenta todas, y se queda en una sola tubería', () => {
    // 2 × (3 × 4/0) y dos ramales: 6 + 4 = 10 conductores. 260 × 0,50 × 2 = 260 A.
    const base = con({ cableCsaMm2: mm2('4/0'), cores: 3, parallel: 2, manualSize: true, tuberia: { separadas: true } }, ['TD-1-RYB5']), p = juntarCircuitos(base, 'TD-1', ['TD-1-RYB5', 'TD-1-R3', 'TD-1-R4']);
    expect(evaluateFeeder(p, f(p, 'TD-1-RYB5')).ampacity).toBeCloseTo(260, 9);
    expect(f(p, 'TD-1-RYB5').tuberia).toEqual({ compartida: tubos(p)[0].id });
  });
});

describe('cambiar, sacar y separar', () => {
  it('separar deja el proyecto como estaba', () => {
    const p = viviendaEjemplo(), j = juntarCircuitos(p, 'TD-1', RAMALES);
    expect(tubos(j)).toMatchObject([{ nombre: 'T1' }]);
    const s = separarTuberia(j, 'TD-1', tubos(j)[0].id);
    expect([s.boards, s.feeders]).toEqual([p.boards, p.feeders]);
  });
  it('sacar circuitos baja otra vez el calibre de los que quedan; con uno solo la tubería se quita', () => {
    const j = juntarCircuitos(viviendaEjemplo(), 'TD-1', RAMALES), id = tubos(j)[0].id, tres = juntarCircuitos(j, 'TD-1', RAMALES.slice(0, 3), id);
    expect(revisarTuberias(tres)[0].resultado.valor).toMatchObject({ portadores: 6, factor: 0.8 });
    expect([f(tres, 'TD-1-Y1').cableCsaMm2, f(tres, 'TD-1-R3').cableCsaMm2, f(tres, 'TD-1-R3').tuberia]).toEqual([mm2('12'), mm2('12'), undefined]);
    expect(tubos(juntarCircuitos(j, 'TD-1', ['TD-1-R1'], id))).toEqual([]);
  });
  it('un circuito que pasa a otra tubería sale de la primera', () => {
    let p = juntarCircuitos(viviendaEjemplo(), 'TD-1', RAMALES);
    p = juntarCircuitos(p, 'TD-1', ['TD-1-R4', 'TD-1-RYB6']);
    expect(tuberiasCompartidas(p).map((g) => [g.tuberia.nombre, g.circuitos.map((x) => x.id)])).toEqual([['T1', ['TD-1-R1', 'TD-1-Y1', 'TD-1-Y2', 'TD-1-R3']], ['T2', ['TD-1-R4', 'TD-1-RYB6']]]);
    expect(revisarTuberias(p).map((t) => t.resultado.valor!.factor)).toEqual([0.7, 0.8]);
  });
  it('solo entran conductores sueltos del mismo tablero', () => {
    const p = con({ cableType: 'XLPE/PVC' }, ['TD-1-R3']);
    expect(circuitosParaJuntar(p, 'TD-1').map((x) => x.id)).not.toContain('TD-1-R3');
    expect(tuberiasCompartidas(juntarCircuitos(p, 'TD-1', ['TD-1-R3', 'TD-1-R4', 'ACOMETIDA']))).toEqual([]);
    // Si después pasa a cable o a bandeja, deja de contar.
    const j = juntarCircuitos(viviendaEjemplo(), 'TD-1', RAMALES), q = { ...j, feeders: j.feeders.map((x) => (x.id === 'TD-1-R4' ? { ...x, trayRoute: 'A' } : x)) };
    expect(revisarTuberias(q)[0].resultado.valor!.portadores).toBe(8);
  });
  it('una copia del circuito empieza en su propia tubería', () => {
    const j = juntarCircuitos(viviendaEjemplo(), 'TD-1', RAMALES), d = duplicateCircuit(j, 'TD-1-R4');
    expect(grupoDe(d.project, f(d.project, d.id))).toBeUndefined();
    expect(revisarTuberias(d.project)[0].circuitos).toHaveLength(5);
  });
});

describe('copiar, mover y guardar', () => {
  const j = () => juntarCircuitos(viviendaEjemplo(), 'TD-1', RAMALES);
  it('copiar el tablero copia su tubería, y cada tablero cuenta solo sus circuitos', () => {
    const c = duplicateBoard(j(), 'TD-1').project, t = revisarTuberias(c);
    expect(t.map((x) => [x.circuitos.length, x.resultado.valor!.portadores])).toEqual([[5, 10], [5, 10]]);
    expect(new Set(t.map((x) => x.tablero.id)).size).toBe(2);
  });
  it('el alimentador de un tablero copiado no entra solo a la tubería del original', () => {
    const dos = duplicateBoard(viviendaEjemplo(), 'TD-1').project, alimentadores = dos.feeders.filter((x) => x.boardId === 'MEDIDOR').map((x) => x.id);
    const q = duplicateBoard(juntarCircuitos(dos, 'MEDIDOR', alimentadores), 'TD-1').project;
    expect(q.feeders.filter((x) => x.boardId === 'MEDIDOR')).toHaveLength(3);
    expect(revisarTuberias(q).map((x) => x.circuitos.map((y) => y.id))).toEqual([alimentadores]);
  });
  it('un circuito que pasa a otro tablero deja la tubería', () => {
    const c = duplicateBoard(j(), 'TD-1').project, otro = revisarTuberias(c)[1].tablero.id;
    const q = applyMove(c, { kind: 'feeder', id: 'TD-1-R4' }, { type: 'bus', boardId: otro }).project;
    expect(q.feeders.find((x) => x.id === 'TD-1-R4')).toMatchObject({ boardId: otro });
    expect(grupoDe(q, f(q, 'TD-1-R4'))).toBeUndefined();
    expect(revisarTuberias(q).map((x) => x.circuitos.length)).toEqual([4, 5]);
  });
  it('se guarda y se abre igual', () => {
    const p = j();
    expect(revisarTuberias(checkProjectShape(JSON.parse(JSON.stringify(p))))[0].resultado).toEqual(revisarTuberias(p)[0].resultado);
  });
});

describe('cantidades de una tubería compartida', () => {
  const metros = (p: Project, clave: string) => buildBom(p).filter((x) => x.key.startsWith(clave)).reduce((s, x) => s + x.qty, 0);
  const tres = ['TD-1-Y1', 'TD-1-R3', 'TD-1-R4'];
  it('20 m compartidos por tres circuitos suman 20 m de tubo, no 60', () => {
    const p = con({ lengthM: 20 }, tres), j = juntarCircuitos(p, 'TD-1', tres);
    expect(metros(p, 'conduit:') - metros(j, 'conduit:')).toBeCloseTo(40, 6);
    expect(buildBom(j).find((x) => x.key === 'conduit:pvc40:16')!.qty).toBeCloseTo(metros(j, 'conduit:') - 12, 6); // 12 m de la acometida en 1"
  });
  it('sin decir cuánto, van juntos hasta la carga más cercana: 10 m, y cada uno sigue con lo suyo', () => {
    // 20, 10 y 12 m: 10 juntos, más 10, 0 y 2 aparte = 22 m, en vez de 42.
    const p = viviendaEjemplo(), j = juntarCircuitos(p, 'TD-1', tres);
    expect(tres.map((id) => tramoPropio_m(j, f(j, id)))).toEqual([10, 0, 2]);
    expect(metros(p, 'conduit:') - metros(j, 'conduit:')).toBeCloseTo(20, 6);
    const seis = cambiarTuberia(j, 'TD-1', tubos(j)[0].id, { longitud_m: 6 });
    expect(metros(p, 'conduit:') - metros(seis, 'conduit:')).toBeCloseTo(12, 6);
  });
  it('la tierra común también se cuenta una vez; con una por circuito, todas', () => {
    const p = viviendaEjemplo(), j = juntarCircuitos(p, 'TD-1', tres), varias = cambiarTuberia(j, 'TD-1', tubos(j)[0].id, { tierra: 'por-circuito' });
    expect(metros(p, 'cpc:') - metros(j, 'cpc:')).toBeCloseTo(20, 6);
    expect(metros(varias, 'cpc:')).toBeCloseTo(metros(p, 'cpc:'), 6);
    // Los conductores de fase y neutro no cambian de metros.
    expect(metros(j, 'wire-conductor:')).toBeCloseTo(metros(p, 'wire-conductor:'), 6);
  });
  it('el circuito que va todo el camino con otros no pide revisar una tubería que no existe', () => {
    const p = juntarCircuitos(con({ lengthM: 10, tuberia: { tipo: 'emt', designacion_mm: 16 }, cableCsaMm2: mm2('4'), manualSize: true }, tres), 'TD-1', tres);
    expect(tuberiasPorRevisar(p)).toEqual([]);
  });
});

describe('lo que no debe cambiar', () => {
  it('un proyecto sin tuberías compartidas da lo mismo, y una tubería con un solo circuito también', () => {
    const p = viviendaEjemplo(), sola: Project = { ...p, boards: p.boards.map((b) => (b.id === 'TD-1' ? { ...b, tuberias: [{ id: 'x', nombre: 'T1' }] } : b)), feeders: p.feeders.map((x) => (x.id === 'TD-1-R4' ? { ...x, tuberia: { compartida: 'x' } } : x)) };
    for (const x of p.feeders) expect(evaluateFeeder(sola, f(sola, x.id)).ampacity).toBe(evaluateFeeder(p, x).ampacity);
    expect(buildBom(sola)).toEqual(buildBom(p));
  });
  it('en el perfil IEC no cuenta', () => {
    const j = juntarCircuitos(viviendaEjemplo(), 'TD-1', RAMALES);
    expect(tuberiasCompartidas({ ...j, perfil: undefined })).toEqual([]);
  });
  it('juntar circuitos deja viejos los resultados calculados', () => {
    const p = viviendaEjemplo(), run = runCalculations(p);
    expect(staleStudies(run, juntarCircuitos(p, 'TD-1', ['TD-1-R3', 'TD-1-R4']))).toContain('checks');
  });
  it('la copia anónima conserva la tubería sin su nombre', () => {
    const j = juntarCircuitos(viviendaEjemplo(), 'TD-1', RAMALES), q = cambiarTuberia(j, 'TD-1', tubos(j)[0].id, { nombre: 'Casa de Marta' }), a = anonymizeProject(q).project;
    expect(JSON.stringify(a)).not.toContain('Marta');
    expect(revisarTuberias(a)[0].resultado.valor).toMatchObject({ portadores: 10, factor: 0.5 });
  });
});
