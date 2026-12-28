import { describe, expect, it } from 'vitest';
import { articuloDeReferencia, cargarBuscador } from '../../consulta/cargar';
import { TABLAS } from '../../data/retie/tablas';
import colores from '../../norms/tables/retie-3-5-b.json';
import { conductor } from '../co/conductores';
import { COLORES_CC, CONEXION_INICIAL, proteccionBateria, QUIMICAS, type PedidoBateria } from './proteccionBateria';

const pide = (x: Partial<PedidoBateria> = {}) => proteccionBateria({
  ...CONEXION_INICIAL, capacidad_kWh: 10, potencia_kW: 5, rendimiento_pct: 100, vivienda: true, ambiente_C: 30, tension_V: 50, tensionMinima_V: 50, corto_kA: 10, ...x
});
const textos = (r: ReturnType<typeof pide>) => r.valor!.requisitos.map((x) => x.texto).join(' ');

describe('circuito de la batería en continua (NTC 2050, 706.20 y 706.21)', () => {
  it('5 kW a 50 V: 100 A, protección de 125 A y 1/0 AWG, a mano', () => {
    // I = 5.000 ÷ 50 = 100 A; 1,25 × 100 = 125 A, normalizada en 240.6(A); 125 A a 60 °C en 1 AWG son 110, y 1/0 AWG da 150 a 75 °C (Tabla 310.15(B)(16)).
    const cc = pide().valor!.cc!;
    expect(cc).toMatchObject({ corriente_A: 100, proteccion_A: 125, calibre: '1/0', tierra: '6' });
    // Tabla 8: 1/0 AWG de cobre, corriente continua a 75 °C; ida y vuelta de 1,5 m.
    expect(cc.caida_V).toBeCloseTo((2 * 1.5 * conductor('1/0')!.cc.slice(-1)[0].cobre * 100) / 1000, 9);
    expect(cc.caida_pct).toBeCloseTo((100 * cc.caida_V) / 50, 9);
  });
  it('el rendimiento de salida y la tensión mínima suben la corriente', () => {
    // 5.000 ÷ (√0,81 × 40) = 5.000 ÷ 36 = 138,9 A; × 1,25 = 173,6 → 175 A; 2/0 AWG da 175 A a 75 °C.
    const cc = pide({ rendimiento_pct: 81, tensionMinima_V: 40 }).valor!.cc!;
    expect(cc.corriente_A).toBeCloseTo(138.889, 3);
    expect(cc).toMatchObject({ proteccion_A: 175, calibre: '2/0' });
  });
  it('manda la corriente de la placa si es mayor', () => {
    // 1,25 × 160 = 200 A; 3/0 AWG da 200 A a 75 °C.
    expect(pide({ corriente_A: 160 }).valor!.cc).toMatchObject({ corriente_A: 160, proteccion_A: 200, calibre: '3/0' });
    const corta = pide({ corriente_A: 80 });
    expect(corta.valor!.cc!.corriente_A).toBe(100);
    expect(corta.advertencias.join(' ')).toContain('no alcanza esa potencia');
  });
  it('el conductor lleva completa la protección: no usa el valor siguiente de 240.4(B)', () => {
    // 5.600 ÷ 50 = 112 A × 1,25 = 140 → 150 A. 1/0 AWG da justo 150 A; con 45 °C de ambiente baja a 123 A y pide 3/0 (200 × 0,82 = 164 A).
    expect(pide({ potencia_kW: 5.6 }).valor!.cc).toMatchObject({ proteccion_A: 150, calibre: '1/0' });
    expect(pide({ potencia_kW: 5.6, ambiente_C: 45 }).valor!.cc).toMatchObject({ proteccion_A: 150, calibre: '3/0' });
  });
  it('sin un dato lo pide o lo avisa, y no lo inventa', () => {
    expect(pide({ tension_V: undefined }).valor).toBeNull();
    expect(pide({ tensionMinima_V: 60 }).valor).toBeNull();
    expect(pide({ distancia_m: 0 }).valor).toBeNull();
    expect(pide({ potencia_kW: 0 }).valor).toBeNull();
    const r = pide({ corto_kA: undefined, tensionMinima_V: undefined });
    expect(r.advertencias.join(' ')).toMatch(/Falta la tensión mínima.*Falta el cortocircuito/);
    expect(r.valor!.rotulo.find((x) => x.nombre === 'Cortocircuito máximo')!.valor).toBeNull();
    expect(pide().advertencias).toEqual([]);
  });
});

describe('desconexión y requisitos', () => {
  it('una sola desconexión a la vista; con una pared de por medio, dos (706.7(E))', () => {
    expect(pide().valor!.desconexiones).toBe(1);
    expect(textos(pide())).not.toContain('extremo de la batería');
    expect(textos(pide({ distancia_m: 4 }))).toContain('extremo de la batería');
    expect(pide({ distancia_m: 4 }).valor!.desconexiones).toBe(1);
    expect(pide({ pared: true }).valor!.desconexiones).toBe(2);
  });
  it('las reglas de más de 100 V y de más de 240 V (706.30)', () => {
    expect(textos(pide())).not.toContain('706.30');
    const cien = textos(pide({ tension_V: 200, tensionMinima_V: 200 })), alta = textos(pide({ tension_V: 400, tensionMinima_V: 350 }));
    expect(cien).toMatch(/vivienda.*mantenimiento.*falla a tierra/);
    expect(cien).not.toContain('tramos');
    expect(alta).toContain('tramos de 240 V');
    expect(textos(pide({ tension_V: 200, tensionMinima_V: 200, vivienda: false }))).not.toContain('vivienda');
  });
  it('los umbrales son los de la Tabla 3.17.3.a del RETIE', () => {
    const filas = Object.fromEntries(TABLAS.find((t) => t.id === '3.17.3.a')!.filas.map((f) => [f.en.bateria, Number(f.valores.kWh)]));
    for (const q of ['litio', 'plomo', 'niquel', 'sodio', 'flujo', 'otra'] as const) expect(QUIMICAS[q].umbral_kWh).toBe(filas[q]);
    expect(QUIMICAS.ionSodio.umbral_kWh).toBe(70); // nota 3 de la tabla
    expect(pide({ capacidad_kWh: 20 }).valor!.grande).toBe(false);
    expect(pide({ capacidad_kWh: 20.5 }).valor!.grande).toBe(true);
    expect(pide({ capacidad_kWh: 60, quimica: 'plomo' }).valor!.grande).toBe(false);
  });
  it('los colores son los de la Tabla 3.5.b del RETIE', () => {
    const sin = colores.sistemas.filter((x) => !x.conductorMedio);
    expect(sin.every((x) => x.positivo.join() === 'rojo')).toBe(true);
    expect(sin.filter((x) => x.negativo.includes('negro')).map((x) => x.sistema)).toEqual(['TN-S']);
    expect(sin.every((x) => x.negativo.includes('blanco'))).toBe(true);
    expect(textos(pide())).toContain(COLORES_CC);
  });
  it('el equipo integrado no tiene circuito de continua por fuera', () => {
    const r = pide({ acople: 'integrado', tension_V: undefined });
    expect(r.valor!.cc).toBeUndefined();
    expect(textos(r)).not.toContain('706.21');
    expect(textos(r)).toContain('desconexión');
  });
});

describe('las citas del RETIE', () => {
  it('cada una abre su artículo en la norma', async () => {
    const b = await cargarBuscador(), todas = [pide(), pide({ capacidad_kWh: 50 })].flatMap((r) => [...r.referencias, ...r.valor!.requisitos.map((x) => x.ref)]).filter((r) => r.norma.startsWith('RETIE'));
    expect(todas.length).toBeGreaterThan(8);
    for (const r of todas) expect(articuloDeReferencia(r, b), r.numeral).toBeTruthy();
  });
});
