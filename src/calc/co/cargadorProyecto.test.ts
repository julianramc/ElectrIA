import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import { memoria } from '../../docs/memoria';
import type { Board, Feeder, Project } from '../../types';
import { boardDiversity } from '../network';
import { setPerfil } from '../perfilActivo';
import { recommend } from '../sizing';
import { boardDemandA } from '../summary';
import { cargadoresDeProyecto } from './cargadorProyecto';
import { demandaTablero, vehiculosDe } from './demandaTablero';

/** Cargadores de 7,68 kW a 240 V, entre las dos fases: 7.680 ÷ 240 = 32 A. */
const cargador = (id: string, x: Partial<Feeder> = {}): Feeder => ({
  id, boardId: 'TD-1', name: 'Cargador del carro', loadType: 'ev', phase: 'RYB', cores: 2, loadKw: 7.68, demandFactor: 1, powerFactor: 1, lengthM: 12, cableCsaMm2: 13.3, breakerRatingA: 40, breakerIcuKa: 10, rcdMa: 30, ...x
});
const con = (f: Feeder[], tablero: Partial<Board> = {}): Project => { const v = viviendaEjemplo(); return { ...v, feeders: [...v.feeders, ...f], boards: v.boards.map((b) => (b.id === 'TD-1' ? { ...b, ...tablero } : b)) }; };
/** Un tablero que solo tiene tres cargadores. */
const garaje = (tablero: Partial<Board> = {}): Project => {
  const v = viviendaEjemplo(), entrada = v.feeders.find((f) => f.id === 'ACOMETIDA')!;
  return { ...v, boards: [...v.boards, { id: 'TV', name: 'Vehículos', kind: 'DB', upstreamId: 'MEDIDOR', ...tablero }], feeders: [...v.feeders, { ...entrada, id: 'AL-TV', feedsBoardId: 'TV', name: 'Tablero de vehículos' }, ...['C1', 'C2', 'C3'].map((id) => cargador(id, { boardId: 'TV' }))] };
};

beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));

describe('cargadores de vehículo del proyecto', () => {
  it('compara el circuito con lo que pide la norma: 32 A en 40 A y 8 AWG cumplen; en 32 A y 10 AWG, no', () => {
    expect(cargadoresDeProyecto(con([cargador('C1')]))[0]).toMatchObject({ corriente_A: 32, estado: 'cumple', faltas: [], resultado: { valor: { proteccion_A: 40, calibrePorCorriente: '8' } } });
    const mal = cargadoresDeProyecto(con([cargador('C1', { breakerRatingA: 35, cableCsaMm2: 5.26 })]))[0];
    expect(mal.estado).toBe('no-cumple');
    expect(mal.faltas.join(' ')).toMatch(/35 A y necesita 40 A.*necesita 8 AWG/);
    // Vale también el que se marcó en la protección contra falla a tierra, y no el que solo se llama así.
    expect(cargadoresDeProyecto(con([cargador('C1', { loadType: 'general', tierra: { carga: 'vehiculo' } })]))).toHaveLength(1);
    expect(cargadoresDeProyecto({ ...con([cargador('C1')]), perfil: undefined })).toEqual([]);
  });

  it('la app escoge el interruptor con el 125 %, en el cargador y en el alimentador de un tablero solo de cargadores (625.41)', () => {
    const p = con([cargador('C1', { breakerRatingA: 20 })]);
    expect(recommend(p, p.feeders.find((f) => f.id === 'C1')!, 'optimise').breakerRatingA).toBe(40);
    // 32 ÷ 0,85 = 37,6 daría también 40; con 34 A la regla del 85 % daría 40 y el 125 % pide 45.
    const q = con([cargador('C1', { loadKw: 8.16 })]);
    expect(recommend(q, q.feeders.find((f) => f.id === 'C1')!, 'optimise').breakerRatingA).toBe(45);
    const g = garaje(), al = (x: Project) => recommend(x, x.feeders.find((f) => f.id === 'AL-TV')!, 'optimise').breakerRatingA;
    expect(al(g)).toBe(125); // 1,25 × 96 = 120
    expect(al(garaje({ gestionVehiculos_A: 40 }))).toBe(50); // 1,25 × 40
  });

  it('la gestión de carga baja la demanda del tablero y de los de arriba, nunca la sube (625.42)', () => {
    const libre = garaje(), limitado = garaje({ gestionVehiculos_A: 40 });
    expect(vehiculosDe(libre, 'TV').corriente_A).toBeCloseTo(96, 6);
    expect(boardDemandA(libre, 'TV')).toBeCloseTo(96, 6);
    expect(boardDemandA(limitado, 'TV')).toBeCloseTo(40, 6);
    // Arriba bajan los mismos 56 A, un poco menos porque las otras cargas tienen factor de potencia menor que 1.
    const baja_A = boardDemandA(libre, 'MEDIDOR') - boardDemandA(limitado, 'MEDIDOR');
    expect(baja_A).toBeGreaterThan(55);
    expect(baja_A).toBeLessThanOrEqual(56);
    expect(boardDiversity(garaje({ gestionVehiculos_A: 200 }), garaje({ gestionVehiculos_A: 200 }).boards[2])).toBe(1);
    // En un tablero con otras cargas solo baja la parte de los vehículos: 64 A que pasan a 40.
    const dos = [cargador('C1'), cargador('C2')], mixto = (x: Partial<Board>) => boardDemandA(con(dos, x), 'TD-1');
    expect(mixto({}) - mixto({ gestionVehiculos_A: 40 })).toBeCloseTo(24, 0);
    expect(mixto({}) - mixto({ gestionVehiculos_A: 40 })).toBeLessThanOrEqual(24 + 1e-6);
  });

  it('con los métodos de la NTC 2050 el cargador cuenta al 100 %, o por el límite de la gestión', () => {
    for (const metodo of ['general', 'opcional'] as const) {
      const g = (x: Partial<Board> = {}) => demandaTablero(con([cargador('C1'), cargador('C2')], { demanda: { metodo, uso: 'vivienda', area_m2: 90 }, ...x }), con([cargador('C1'), cargador('C2')], { demanda: { metodo, uso: 'vivienda', area_m2: 90 }, ...x }).boards[1])!.resultado.valor!.grupos.find((y) => y.nombre === 'Cargadores de vehículos')!;
      expect(g()).toMatchObject({ factor: 1, numeral: '625.42' });
      expect(g().demanda_VA).toBeCloseTo(2 * 7680, 6);
      expect(g({ gestionVehiculos_A: 40 }).demanda_VA).toBeCloseTo(40 * 240, 6);
    }
  });

  it('la memoria los lista, dice que piden dictamen y escribe el límite de la gestión', () => {
    const m = memoria(garaje({ gestionVehiculos_A: 40 })), prot = m.capitulos.find((c) => c.id === 'protecciones')!, cargas = m.capitulos.find((c) => c.id === 'cargas')!;
    expect(prot.tablas.find((t) => t.titulo === 'Cargadores de vehículos eléctricos')!.filas).toHaveLength(3);
    expect(prot.notas.join(' ')).toContain('dictamen de inspección con cualquier potencia');
    expect(cargas.notas.join(' ')).toContain('piden 96 A al tiempo. Cuentan por los 40 A');
    expect(memoria(viviendaEjemplo()).capitulos.find((c) => c.id === 'protecciones')!.tablas.some((t) => t.titulo?.includes('vehículos'))).toBe(false);
  });
});
