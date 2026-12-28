import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { memoria } from '../docs/memoria';
import type { Feeder, Project } from '../types';
import { barrajesConFuente, cambiarBarraje } from './barrajeSolar';

/** La vivienda de ejemplo, 120/240 V, con un inversor de 5 kW entre las dos fases del tablero TD-1: 5.000 ÷ 240 = 20,83 A. */
const casa = (): Project => ({ ...viviendaEjemplo(), pv: { boardId: 'TD-1' } as Project['pv'] });
const de = (p: Project, id: string) => barrajesConFuente(p).find((x) => x.board.id === id)!;
const cable: Feeder = { id: 'X', boardId: 'TD-1', name: 'x', loadKw: 1, demandFactor: 1, powerFactor: 1, lengthM: 5, cableCsaMm2: 5.26, cores: 2, breakerRatingA: 20, breakerIcuKa: 10 };

beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));

describe('los barrajes por donde pasa la energía solar', () => {
  it('revisa desde el tablero donde entra el inversor hacia arriba, con el interruptor que protege a cada uno', () => {
    const p = cambiarBarraje(casa(), 'TD-1', { corriente_A: 125 }), t = de(p, 'TD-1'), acometida = p.feeders.find((f) => f.id === 'ACOMETIDA')!;
    expect(barrajesConFuente(p).map((x) => x.board.id)).toEqual(['TD-1', 'MEDIDOR']);
    // El tablero dice 125 A, pero lo protege el interruptor de la acometida, que es menor.
    expect(t).toMatchObject({ principal_A: acometida.breakerRatingA, alimentador: { id: 'ACOMETIDA' }, entradas: ['PV-TD-1'] });
    expect(t.resultado.valor).toMatchObject({ estado: 'cumple', camino: { literal: 'a' } });
    expect(t.resultado.valor!.fuente_A).toBeCloseTo(1.25 * 5000 / 240, 6);
    // A la caja del medidor la energía llega por el circuito que alimenta TD-1. Con una sola salida no se revisa, salvo que se escriba su barraje.
    expect(de(p, 'MEDIDOR')).toMatchObject({ soloPaso: true, entradas: ['ACOMETIDA'], principal_A: 100 });
    const q = cambiarBarraje(p, 'MEDIDOR', { corriente_A: 100 });
    expect(de(q, 'MEDIDOR')).toMatchObject({ soloPaso: false, resultado: { valor: { estado: 'cumple', camino: { literal: 'c', suma_A: acometida.breakerRatingA } } } });
  });

  it('dos inversores monofásicos en fases distintas no se suman; en la misma, sí', () => {
    const base = cambiarBarraje(viviendaEjemplo(), 'TD-1', { corriente_A: 125 }), gen = (id: string, phase: Feeder['phase']): Feeder => ({ ...cable, id, phase, loadKw: 1.2, generation: true, loadType: 'pv' });
    const con = (...f: Feeder[]) => de({ ...base, feeders: [...base.feeders, ...f] }, 'TD-1').resultado.valor!.fuente_A;
    // 1.200 ÷ 120 = 10 A; al 125 %, 12,5 A.
    expect(con(gen('G1', 'R'), gen('G2', 'Y'))).toBeCloseTo(12.5, 6);
    expect(con(gen('G1', 'R'), gen('G2', 'R'))).toBeCloseTo(25, 6);
    // Sin fase escrita cuenta en las dos.
    expect(con(gen('G1', 'R'), gen('G2', undefined))).toBeCloseTo(25, 6);
  });

  it('sin fuentes no hay nada que revisar, y borrar el dato no deja un campo vacío en el archivo', () => {
    expect(barrajesConFuente(viviendaEjemplo())).toEqual([]);
    const p = cambiarBarraje(casa(), 'TD-1', { corriente_A: 125, lugarFuente: 'opuesta' });
    expect(cambiarBarraje(p, 'TD-1', { lugarFuente: undefined }).boards[1].barraje).toEqual({ corriente_A: 125 });
    expect('barraje' in cambiarBarraje(p, 'TD-1', { corriente_A: undefined, lugarFuente: undefined }).boards[1]).toBe(false);
  });

  it('la memoria lleva la cuenta, los avisos permanentes y, si no cumple, qué cambiar', () => {
    const solar = (p: Project) => { const m = memoria(p, { capitulos: ['solar'] }); return { ...m, c: m.capitulos[0] }; };
    const bien = solar(cambiarBarraje(casa(), 'TD-1', { corriente_A: 125 })), x = bien.c.calculos.find((c) => c.titulo.startsWith('Barraje'))!;
    expect(x).toMatchObject({ titulo: 'Barraje de TD-1 con la fuente solar', estado: 'cumple' });
    expect(bien.c.notas.join(' ')).toContain('Avisos permanentes en TD-1');
    const mal = solar(cambiarBarraje(casa(), 'TD-1', { corriente_A: 80, lugarFuente: 'opuesta' }));
    expect(mal.c.calculos.find((c) => c.titulo.startsWith('Barraje'))!.estado).toBe('no-cumple');
    expect(mal.c.notas.join(' ')).toContain('basta con uno de estos cambios');
    expect(mal.pendientes.map((y) => y.texto).join(' ')).toContain('El barraje no alcanza');
    // Sin la placa queda pendiente, no supuesto.
    expect(solar(casa()).pendientes.map((y) => y.texto).join(' ')).toContain('Está en la placa del tablero');
  });
});
