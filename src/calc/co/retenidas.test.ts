import { describe, expect, it } from 'vitest';
import { desnudo } from './conductoresDesnudos';
import { pedidoRed, RAMAL_EJEMPLO } from './redAereaProyecto';
import type { RedAerea, TramoRed } from './redAerea';
import { admisible_kgf, cableRetenida, fuerzaGiro_kgf, geometriaRetenida, neutroDe, retenidasDeRed, varillaPara } from './retenidas';
import { EPM } from '../../norms/operadores';

const red = (tramos: TramoRed[], x: Partial<RedAerea> = {}): RedAerea => ({ ...pedidoRed(undefined, EPM), tramos, ...x });

describe('piezas de la retenida', () => {
  it('pasa el ejemplo de la RA6-001: 300 kgf con 60° en suelo blando', () => {
    // Numeral 6.3: R = 300 / cos 60° = 600 kgf, y alcanza la varilla de 1,50 m.
    const tension = 300 / Math.sin((30 * Math.PI) / 180);
    expect(tension).toBeCloseTo(600, 9);
    expect(varillaPara(tension, 30, 'blando', EPM)).toEqual({ largo_m: 1.5, maxima_kgf: 913 });
  });
  it('escoge la varilla de la tabla 15 según el suelo y el ángulo', () => {
    expect(varillaPara(1700, 30, 'medio', EPM)).toEqual({ largo_m: 2, maxima_kgf: 2023 });
    expect(varillaPara(1700, 45, 'duro', EPM)).toEqual({ largo_m: 1.8, maxima_kgf: 2294 });
    expect(varillaPara(4000, 30, 'medio', EPM)).toBeUndefined();
  });
  it('el cable trabaja al 65 % de su rotura', () => {
    // ASTM A475 EHS: 6.650 lb en 1/4" son 3.016 kgf; 65 %, 1.960.
    expect(admisible_kgf('1/4', EPM)).toBeCloseTo(1960.4, 1);
    expect([cableRetenida(1900, '1/4', EPM), cableRetenida(2000, '1/4', EPM), cableRetenida(1000, '3/8', EPM), cableRetenida(7000, '1/4', EPM), cableRetenida(9000, '1/4', EPM)]).toEqual(['1/4', '3/8', '3/8', '1/2', undefined]);
  });
  it('da las distancias y el cable de la tabla 17', () => {
    // Poste de 16 m, amarrada a 20 cm de la punta: 8 m y 16 m con 30°; 11 y 18 con 40°; 14 y 19 con 45°.
    const medidas = [30, 40, 45].map((a) => { const g = geometriaRetenida(16, 0.2, a, EPM); return [Math.round(g.distancia_m), Math.round(g.cable_m)]; });
    expect(medidas).toEqual([[8, 16], [11, 18], [14, 19]]);
    expect(geometriaRetenida(12, 0.2, 30, EPM).alto_m).toBeCloseTo(10, 9);
  });
  it('la fuerza del giro sigue la ecuación 28 de la GM-12', () => {
    expect(fuerzaGiro_kgf(500, 500, 60)).toBeCloseTo(500, 9);
    expect(fuerzaGiro_kgf(500, 500, 0)).toBe(0);
    expect(fuerzaGiro_kgf(400, 600, 90)).toBeCloseTo(707.1, 1);
  });
  it('el neutro sale de la NC-RA2-111', () => { expect(['Raven', 'Quail', 'Penguin', 'Butte'].map((c) => neutroDe(desnudo(c)!, EPM))).toEqual(['Raven', 'Raven', 'Quail', 'Quail']); });
});

describe('retenidas de una red', () => {
  it('un final trifásico de Raven con 200 m queda con las dos de 1/4" que pide EPM', () => {
    // NC-RA2-144, tabla 4: 200 m con 2 retenidas de 1/4" a 30°.
    const { valor: v } = retenidasDeRed(red([{ id: '1', longitud_m: 200, carga_kVA: 75, vano_m: 200 }], { cable: 'ninguno', clima: 'calido', terreno: 'ondulado' }), EPM);
    const [r] = v!.retenidas;
    expect(r).toMatchObject({ tipo: 'final', estructura: 'NC-RA2-144', cantidad: 2, retenida_deg: 30, cable: '1/4', cableNorma: '1/4', estado: 'cumple' });
    expect(r.fuerza_kgf).toBeCloseTo(3 * v!.tensiones[0].viento_kgf, 6);
    expect(r.tension_kgf).toBeCloseTo(r.fuerza_kgf, 6);
  });
  it('en un giro empuja contra las dos tensiones y el viento', () => {
    const { valor: v } = retenidasDeRed(red([{ id: '1', longitud_m: 100, carga_kVA: 0, angulo_deg: 15 }, { id: '2', desde: '1', longitud_m: 100, carga_kVA: 45 }], { cable: 'ninguno' }), EPM);
    const giro = v!.retenidas.find((r) => r.tipo === 'giro')!, T = v!.tensiones[0].viento_kgf;
    // 3 · (2 · T · sen 7,5° + 100 m · 0,4389 kgf/m), con Raven a 1.000 m sobre el mar.
    expect(giro.fuerza_kgf).toBeCloseTo(3 * (2 * T * Math.sin((7.5 * Math.PI) / 180) + 100 * 0.4388), 0);
    expect(giro.cantidad).toBe(1);
  });
  it('si el cable de EPM no alcanza tomando toda la fuerza, sube el calibre y lo dice', () => {
    const { valor: v, advertencias } = retenidasDeRed(red([{ id: '1', longitud_m: 100, carga_kVA: 75 }], { cable: 'ninguno', conductor: 'Penguin' }), EPM);
    expect(v!.retenidas[0]).toMatchObject({ cable: '3/8', cableNorma: '1/4' });
    expect(advertencias.join(' ')).toContain('sale cable de 3/8", y EPM acepta desde 1/4"');
  });
  it('en suelo blando pide otra solución si ninguna varilla alcanza', () => {
    const { valor: v, advertencias } = retenidasDeRed(red([{ id: '1', longitud_m: 60, carga_kVA: 75 }], { cable: 'ninguno', conductor: 'Penguin', disposicion: 'semibandera', retenidas: { suelo: 'blando' } }), EPM);
    expect(v!.estado).toBe('revisar');
    expect(advertencias.join(' ')).toMatch(/no aguanta [\d.]+ kgf en suelo blando/);
  });
  it('el ramal de ejemplo sale con sus cuatro puntos con retenida', () => {
    const { valor: v } = retenidasDeRed(pedidoRed(RAMAL_EJEMPLO, EPM), EPM);
    expect(v!.retenidas.map((r) => [r.tramo, r.lugar, r.tipo])).toEqual([['4', 'derivacion', 'final'], ['2', 'fin', 'giro'], ['3', 'fin', 'final'], ['4', 'fin', 'final']]);
    expect(v!.tensiones.every((t) => t.viento_pct < 50)).toBe(true);
    expect(v!.cable_m).toBeGreaterThan(60);
  });
  it('sin datos de tensado lo dice', () => { expect(retenidasDeRed(red([{ id: '1', longitud_m: 100, carga_kVA: 45 }], { conductor: 'Hawk' }), EPM).advertencias[0]).toContain('no dice con cuánta fuerza se templa el Hawk'); });
});
