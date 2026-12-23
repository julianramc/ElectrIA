import { describe, expect, it } from 'vitest';
import { newProject, pointTemplateOf, type Feeder } from '../types';
import { devicePoles } from '../diagram/deviceText';
import { polosDeRed } from '../calc/sistema';
import { supplyAuthorityOf } from './designReference';
import { inicioColombia, nuevoEnColombia, perfilDe, sistemaDe } from './perfil';
import { applyStartLevel } from './startLevel';

const circuito = (x: Partial<Feeder>): Feeder => ({ id: 'C1', boardId: 'MDB-1', name: 'C1', cores: 2, breakerRatingA: 20, lengthM: 10, cableCsaMm2: 3.31, ...x }) as Feeder;

describe('proyecto nuevo en Colombia', () => {
  // RETIE 2026, Libro 3, Título 9 (tensiones normalizadas) y 60 Hz.
  it.each([['1f3h-120-240', 240, '1f3h'], ['3f4h-120-208', 208, undefined], ['3f4h-277-480', 480, undefined]] as const)('nace con el sistema %s', (id, tension_V, red) => {
    const p = nuevoEnColombia(newProject('Casa'), id);
    expect([perfilDe(p), sistemaDe(p), p.voltageV, p.supplySystem, p.frequencyHz]).toEqual(['co', id, tension_V, red, 60]);
    expect(p.perfilGuardado).toBeUndefined();
    expect(pointTemplateOf(p).columns.slice(0, 2)).toEqual(['ltg', 's15']);
    expect(p.boards[0].ratedCurrentA).toBeUndefined();
    expect(supplyAuthorityOf(p, [])).toBe('OPERADOR DE RED');
  });

  it('empieza en la red de baja tensión, y con 480/277 V en un transformador', () => {
    expect(inicioColombia('1f3h-120-240').level).toBe('source');
    expect(inicioColombia('3f4h-277-480').level).toBe('transformer');
    const p = applyStartLevel(nuevoEnColombia(newProject('Casa'), '1f3h-120-240'), inicioColombia('1f3h-120-240'));
    expect(p.boards).toHaveLength(1);
    expect(p.boards[0].sourceKva).toBeUndefined();
  });

  // NTC 2050, 240.15(B): el interruptor abre todos los conductores no puestos a tierra; en 120/240 V son dos.
  it('rotula de dos polos los circuitos entre fases de una red 120/240 V', () => {
    const casa = nuevoEnColombia(newProject('Casa'), '1f3h-120-240'), local = nuevoEnColombia(newProject('Local'), '3f4h-120-208');
    expect(devicePoles(circuito({ phase: 'RYB' }), casa)).toBe('2P');
    expect(devicePoles(circuito({ cores: 3 }), casa)).toBe('2P');
    expect(devicePoles(circuito({ phase: 'R' }), casa)).toBe('SP');
    expect(devicePoles(circuito({ cores: 4, phase: 'RYB' }), local)).toBe('TPN');
    expect([polosDeRed(casa), polosDeRed(local)]).toEqual(['2P', 'TP']);
  });
});
