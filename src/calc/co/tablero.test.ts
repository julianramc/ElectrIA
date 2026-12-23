import { describe, expect, it } from 'vitest';
import { coloresRed, conductoresCircuito, fasesCircuito, letrasFase, nombreCircuito, posiciones, viaDeNombre } from './tablero';

const CASA = { perfil: 'co', supplySystem: '1f3h', voltageV: 240 } as const;
const LOCAL = { perfil: 'co', voltageV: 208 } as const;

describe('letras de fase', () => {
  // Fuente: RETIE 2026, Libro 3, Título 5, página 27: "las letras A, B y C".
  it('usa A, B y C en Colombia', () => expect(['R', 'Y', 'B', 'RYB'].map((f) => letrasFase(LOCAL, f as 'R'))).toEqual(['A', 'B', 'C', 'ABC']));
  it('en la red trifilar solo hay A y B', () => expect(letrasFase(CASA, 'RYB')).toBe('AB'));
  it('no cambia los demás perfiles', () => expect([letrasFase({}, 'Y'), letrasFase({}, 'RYB'), letrasFase(CASA, '')]).toEqual(['Y', 'RYB', '']));
});

describe('posiciones en el tablero', () => {
  // Fuente: disposición usual de un tablero de enchufar de dos columnas; NTC 2050, 408.4: circuitos identificados.
  it('monofásico trifilar: 1-2 A, 3-4 B, 5-6 A, 7-8 B', () => {
    expect(posiciones(CASA, 'R', 1)).toEqual([1]);
    expect(posiciones(CASA, 'R', 2)).toEqual([2]);
    expect(posiciones(CASA, 'Y', 1)).toEqual([3]);
    expect(posiciones(CASA, 'R', 3)).toEqual([5]);
    expect(posiciones(CASA, 'Y', 4)).toEqual([8]);
  });
  it('un bipolar ocupa dos posiciones seguidas de la misma columna', () => {
    expect(posiciones(CASA, 'RYB', 1)).toEqual([1, 3]);
    expect(posiciones(CASA, 'RYB', 4)).toEqual([6, 8]);
  });
  it('trifásico: 1-2 A, 3-4 B, 5-6 C, 7 A', () => {
    expect(posiciones(LOCAL, 'B', 2)).toEqual([6]);
    expect(posiciones(LOCAL, 'R', 3)).toEqual([7]);
    expect(posiciones(LOCAL, 'RYB', 1)).toEqual([1, 3, 5]);
  });
  it('ninguna posición se repite', () => {
    for (const [p, n] of [[CASA, 2], [LOCAL, 3]] as const) {
      const todas = (['R', 'Y', 'B'] as const).slice(0, n).flatMap((f) => Array.from({ length: 14 }, (_, i) => posiciones(p, f, i + 1)[0]));
      expect([...todas].sort((a, b) => a - b)).toEqual(Array.from({ length: 14 * n }, (_, i) => i + 1));
    }
  });
  it('da nombre al circuito según el perfil', () => {
    expect(nombreCircuito(CASA, 'RYB', 1)).toBe('1-3');
    expect(nombreCircuito({}, 'R', 3)).toBe('R3');
    expect(nombreCircuito(CASA, 'B', 1)).toBeUndefined();
    expect(nombreCircuito(CASA, 'R', undefined)).toBeUndefined();
  });
});

describe('colores de la red', () => {
  // Fuente: RETIE 2026, Libro 3, Tabla 3.5.a, página 26.
  it('208/120 V: amarillo, azul y rojo, neutro blanco', () =>
    expect(coloresRed(LOCAL)).toEqual({ fases: { R: 'amarillo', Y: 'azul', B: 'rojo' }, neutro: 'blanco', tierra: 'verde' }));
  it('480/277 V: café, naranja y amarillo', () =>
    expect(coloresRed({ perfil: 'co', voltageV: 480 })?.fases).toEqual({ R: 'cafe', Y: 'naranja', B: 'amarillo' }));
  it('120/240 V: la tabla no fija el par, y la app lo dice', () => {
    expect(coloresRed(CASA)?.fases).toEqual({ R: 'negro', Y: 'rojo' });
    expect(coloresRed(CASA)?.nota).toContain('confirma');
  });
  it('sin perfil Colombia o con otra tensión no colorea', () => {
    expect(coloresRed({ voltageV: 208 })).toBeUndefined();
    expect(coloresRed({ perfil: 'co', voltageV: 415 })).toBeUndefined();
  });
});

it('fases que toca cada circuito', () => {
  expect(fasesCircuito(CASA, { cores: 2, phase: 'Y' })).toEqual(['Y']);
  expect(fasesCircuito(CASA, { cores: 2, phase: 'RYB' })).toEqual(['R', 'Y']);
  expect(fasesCircuito(LOCAL, { cores: 4 })).toEqual(['R', 'Y', 'B']);
  expect(fasesCircuito(LOCAL, { cores: 2 })).toEqual([]);
});

describe('leer el nombre de un circuito', () => {
  it('devuelve la misma fase y vía que lo produjo', () => {
    for (const p of [CASA, LOCAL, {}]) for (const f of ['R', 'Y', 'RYB'] as const) for (let v = 1; v <= 12; v++) expect(viaDeNombre(p, nombreCircuito(p, f, v)!)).toEqual({ phase: f, way: v });
  });
  it('rechaza posiciones que no van juntas o no existen', () => {
    for (const t of ['1-2', '3-5', '0', 'R1', '1-3-5', '']) expect(viaDeNombre(CASA, t)).toBeUndefined();
  });
});

describe('conductores de un circuito', () => {
  // Fuente: RETIE 2026, Libro 3, Tabla 3.5.a: fases, neutro blanco y tierra verde.
  const colores = (p: typeof CASA | typeof LOCAL, f: Parameters<typeof conductoresCircuito>[1]) => conductoresCircuito(p, f).map((c) => c.color);
  it('un circuito a 120 V lleva fase, neutro y tierra', () => expect(colores(CASA, { cores: 2, phase: 'Y' })).toEqual(['rojo', 'blanco', 'verde']));
  it('un bipolar a 240 V no lleva neutro', () => expect(colores(CASA, { cores: 2, phase: 'RYB' })).toEqual(['negro', 'rojo', 'verde']));
  it('un alimentador trifásico de 4 hilos lleva todo', () => expect(colores(LOCAL, { cores: 4 })).toEqual(['amarillo', 'azul', 'rojo', 'blanco', 'verde']));
  it('sin fase asignada no inventa un color', () => expect(colores(LOCAL, { cores: 2 })).toEqual([]));
});
