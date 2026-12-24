import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import { setPerfil } from '../perfilActivo';
import { posicionesMalla, posicionesVarillas } from './puestaTierra';
import { buildDashboard } from '../dashboard';
import { calcularTierra, faseAcometida, tierraDeProyecto, type PuestaTierraElegida } from './puestaTierraProyecto';

describe('puesta a tierra de un proyecto', () => {
  beforeEach(() => setPerfil('co'));
  afterEach(() => setPerfil(undefined));

  it('no hay hasta que alguien la escoge', () => expect(tierraDeProyecto(viviendaEjemplo())).toBeUndefined());
  it('toma la acometida del proyecto para el conductor del electrodo', () => {
    const p = viviendaEjemplo();
    expect(faseAcometida(p)).toEqual({ calibre: '3', material: 'cobre', porFase: 1 });
    const t = tierraDeProyecto({ ...p, puestaTierra: { resistividad_ohm_m: 50 } })!;
    expect(t.conductor!.valor!.calibre).toBe('8');
    expect(t.varillas!.valor!.estado).toBe('cumple');
  });
  it('el ejemplo de la GM-04 con los datos de la pantalla: 2/0 AWG son 9,3 mm', () => {
    const v = calcularTierra({ tipo: 'malla', resistividad_ohm_m: 100, largo_m: 7, ancho_m: 7, cuadro_m: 3.5, profundidad_m: 0.6, calibre: '2/0', varillasMalla: 4, longitud_m: 2.44, corriente_A: 1040, tiempo_s: 0.3, capa_ohm_m: 4000, capa_m: 0.15, publico: false }).malla!.valor!;
    expect(Math.abs(v.contacto_V / 1549 - 1)).toBeLessThan(0.002);
    expect(v.tolerable.contacto_V).toBeCloseTo(1619.52, 2);
  });
  it('el resumen avisa si la resistencia pasa del valor de referencia, y calla si cumple o si nadie la ha escogido', () => {
    const avisos = (puestaTierra?: PuestaTierraElegida) => buildDashboard({ ...viviendaEjemplo(), puestaTierra }).todo.map((t) => t.text).filter((t) => t.includes('puesta a tierra da'));
    expect(avisos({ resistividad_ohm_m: 100 })).toEqual(['La puesta a tierra da 40.4 Ω y el valor de referencia es 25 Ω']);
    expect(avisos({ resistividad_ohm_m: 100, cantidad: 2 })).toEqual([]);
    expect(avisos()).toEqual([]);
  });
  it('con el público se calcula para 50 kg', () => {
    const e = { tipo: 'malla', resistividad_ohm_m: 100, corriente_A: 500, capa_ohm_m: 3000, capa_m: 0.1 } as const;
    const publico = calcularTierra(e).malla!.valor!.tolerable.contacto_V, personal = calcularTierra({ ...e, publico: false }).malla!.valor!.tolerable.contacto_V;
    expect(personal / publico).toBeCloseTo(0.157 / 0.116, 9);
  });
});

describe('dibujo', () => {
  it('la malla se reparte en cuadros enteros y las varillas por el borde', () => {
    const m = posicionesMalla(10, 5, 3, 6);
    expect([m.x.length, m.y.length, m.varillas.length]).toEqual([5, 3, 6]);
    expect(m.varillas.every(([x, y]) => x === 0 || x === 10 || y === 0 || y === 5)).toBe(true);
    expect(posicionesMalla(10, 5, 3, 4).varillas).toContainEqual([10, 5]);
    expect(posicionesMalla(NaN, 5, 3, 4).varillas).toEqual([]);
  });
  it('las varillas van en línea o en un cuadrado', () => {
    expect(posicionesVarillas(3, 5, 'linea')).toEqual([[0, 0], [5, 0], [10, 0]]);
    expect(posicionesVarillas(4, 5, 'cuadro')).toEqual([[0, 0], [5, 0], [0, 5], [5, 5]]);
  });
});
