import { describe, expect, it } from 'vitest';
import { conductorElectrodo, conductorMalla, contactoRetie_V, malla, resistividadDiseno, tolerables, varillas, wenner, type PedidoMalla, type PedidoVarillas } from './puestaTierra';

/** Anexo E de la guía GM-04 de EPM: malla de 7 × 7 m con cuadros de 3,5 m, cuatro varillas de 2,44 m y conductor de 9,3 mm.
 * La guía escribe Ie = 1,046 kA, pero su GPR de 7733 V sale con 1,040 kA. */
const EPM: PedidoMalla = {
  resistividad_ohm_m: 100, largo_m: 7, ancho_m: 7, separacion_m: 3.5, profundidad_m: 0.6, diametro_m: 0.0093, varillas: 4, longitudVarilla_m: 2.44, varillasEnBorde: false,
  corriente_A: 1040, tiempo_s: 0.3, capa: { resistividad_ohm_m: 4000, espesor_m: 0.15 }, peso_kg: 70, publico: false, uso: 'mt'
};
/** Ejercicio B.1 de la IEEE 80: malla de 70 × 70 m sin varillas, cuadros de 7 m, 1908 A y 0,5 s. */
const IEEE: PedidoMalla = {
  resistividad_ohm_m: 400, largo_m: 70, ancho_m: 70, separacion_m: 7, profundidad_m: 0.5, diametro_m: 0.01, varillas: 0, longitudVarilla_m: 0, varillasEnBorde: false,
  corriente_A: 1908, tiempo_s: 0.5, capa: { resistividad_ohm_m: 2500, espesor_m: 0.102 }, peso_kg: 70, publico: false, uso: 'mt'
};
const cerca = (a: number, b: number, pct: number) => expect(Math.abs(a / b - 1)).toBeLessThan(pct / 100);

describe('malla de puesta a tierra', () => {
  it('ejemplo de la guía GM-04 de EPM: 7,44 Ω, 7733 V, malla 1549 V y paso 1104 V', () => {
    const v = malla(EPM).valor!;
    expect(v.resistencia_ohm).toBeCloseTo(7.44, 2);
    cerca(v.elevacion_V, 7733, 0.05);
    cerca(v.contacto_V, 1549, 0.05);
    cerca(v.paso_V, 1104, 0.05);
    expect(v.tolerable.contacto_V).toBeCloseTo(1619.52, 2);
    expect(v.tolerable.paso_V).toBeCloseTo(5618.17, 2);
    expect(v.estado).toBe('cumple');
  });
  it('ejercicio B.1 de la IEEE 80: 2,776 Ω, 5296 V, contacto tolerable 840,5 V y malla cerca de 1000 V, que no cumple', () => {
    const v = malla(IEEE).valor!;
    expect(v.resistencia_ohm).toBeCloseTo(2.776, 3);
    cerca(v.elevacion_V, 5296, 0.05);
    expect(v.tolerable.contacto_V).toBeCloseTo(840.548, 2);
    expect(v.tolerable.paso_V).toBeCloseTo(2696.097, 2);
    expect(v.tolerable.factorCapa).toBeCloseTo(0.743, 3);
    expect(v.paralelos).toBeCloseTo(11, 9);
    cerca(v.contacto_V, 994.689, 1);
    expect([v.estadoContacto, v.estadoPaso, v.estado]).toEqual(['no-cumple', 'cumple', 'no-cumple']);
  });
  it('con varillas en el borde la tensión de contacto baja', () => {
    const v = malla({ ...IEEE, varillas: 20, longitudVarilla_m: 7.5, varillasEnBorde: true }).valor!;
    expect(v.contacto_V).toBeLessThan(840);
    expect(v.estado).toBe('cumple');
  });
  it('sin capa superficial manda la tabla del RETIE, más exigente para el público', () => {
    const v = malla({ ...EPM, capa: undefined, publico: true }).valor!;
    expect(v.tolerable).toMatchObject({ contacto_V: 200, tabla_V: 200, factorCapa: 1 });
    expect(v.estadoContacto).toBe('no-cumple');
  });
  it('si la elevación de potencial no pasa del contacto tolerable, no hace falta más', () => {
    const v = malla({ ...EPM, corriente_A: 100 }).valor!;
    expect(v.elevacion_V).toBeLessThan(v.tolerable.contacto_V);
    expect(v.estado).toBe('cumple');
  });
  it('acomoda la separación a un número entero de cuadros', () => {
    // 10 m con cuadros de 3 m: cuatro cuadros de 2,5 m. Conductor: 5 · 10 + 5 · 10 = 100 m.
    expect(malla({ ...EPM, largo_m: 10, ancho_m: 10, separacion_m: 3 }).valor!.conductor_m).toBeCloseTo(100, 9);
  });
  it('sin corriente o tiempo dice quién los da', () => {
    const r = malla({ ...EPM, corriente_A: 0 });
    expect(r.valor).toBeNull();
    expect(r.advertencias[0]).toContain('operador de red');
  });
});

describe('varillas', () => {
  const casa: PedidoVarillas = { resistividad_ohm_m: 100, cantidad: 1, longitud_m: 2.4, diametro_m: 0.0159, separacion_m: 5, disposicion: 'linea', uso: 'bt' };
  it('una varilla: ρ/(2πL) · [ln(4L/a) − 1], a mano 40,4 Ω con 100 Ω·m', () => {
    // 100 / 15,0796 = 6,6315; ln(9,6 / 0,00795) = 7,0963; menos 1 = 6,0963.
    const r = varillas(casa);
    expect(r.valor!.resistencia_ohm).toBeCloseTo(40.43, 1);
    expect(r.valor!.estado).toBe('revisar');
    expect(r.advertencias.join(' ')).toContain('electrodo adicional');
  });
  it('dos varillas separadas su largo: 1,16 veces la mitad de una (IEEE 142, factores para varillas en paralelo)', () => {
    const L = 3, r = varillas({ ...casa, cantidad: 2, longitud_m: L, diametro_m: 0.016, separacion_m: L }).valor!;
    cerca(r.resistencia_ohm / (r.una_ohm / 2), 1.16, 3);
  });
  it('coincide con las series de Dwight para dos varillas: cercanas, s < L, y lejanas, s > L', () => {
    const L = 3, a = 0.008, k = 100 / (4 * Math.PI * L), con = (s: number) => varillas({ ...casa, cantidad: 2, longitud_m: L, diametro_m: 2 * a, separacion_m: s }).valor!.resistencia_ohm;
    const cercanas = (s: number) => k * (Math.log((4 * L) / a) + Math.log((4 * L) / s) - 2 + s / (2 * L) - s ** 2 / (16 * L ** 2) + s ** 4 / (512 * L ** 4));
    const lejanas = (s: number) => k * (Math.log((4 * L) / a) - 1) + (100 / (4 * Math.PI * s)) * (1 - L ** 2 / (3 * s ** 2) + (2 * L ** 4) / (5 * s ** 4));
    for (const s of [1.8, 2.4, 3]) cerca(con(s), cercanas(s), 0.1);
    for (const s of [6, 9, 15]) cerca(con(s), lejanas(s), 0.1);
  });
  it('lejos, n varillas casi dividen por n; juntas, mucho menos', () => {
    const lejos = varillas({ ...casa, cantidad: 4, separacion_m: 500 }).valor!, juntas = varillas({ ...casa, cantidad: 4, separacion_m: 1.8 }).valor!;
    cerca(lejos.resistencia_ohm, lejos.una_ohm / 4, 1);
    expect(juntas.resistencia_ohm).toBeGreaterThan(lejos.resistencia_ohm * 1.3);
  });
  it('dice cuántas faltan y revisa largo y separación', () => {
    const r = varillas({ ...casa, cantidad: 1 });
    expect(r.valor!.necesarias).toBe(2);
    expect(varillas({ ...casa, cantidad: 2 }).valor!.estado).toBe('cumple');
    expect(varillas({ ...casa, longitud_m: 1.8 }).advertencias.join(' ')).toContain('2,4 m o más');
    expect(varillas({ ...casa, cantidad: 2, separacion_m: 1 }).advertencias.join(' ')).toContain('1,8 m o más');
  });
  it('sin datos no da número', () => expect(varillas({ ...casa, resistividad_ohm_m: 0 }).valor).toBeNull());
});

describe('terreno', () => {
  it('datos de campo del anexo D de la GM-04: 32,2 Ω·m con 70 % de probabilidad', () => {
    // La guía da 32,622 porque suma el término de la desviación a la media en vez de hacerlo en los logaritmos; su propia ecuación 4 da 32,2.
    const r = resistividadDiseno([37, 31.8, 23.3, 18.9, 27.8, 36.4]).valor!.resistividad_ohm_m;
    cerca(r, 32.622, 2);
    expect(resistividadDiseno([]).valor).toBeNull();
  });
  it('Wenner: con los electrodos casi sin enterrar es 2π · a · R', () => {
    expect(wenner({ separacion_m: 4, profundidad_m: 0, lectura_ohm: 5 })).toBeCloseTo(2 * Math.PI * 4 * 5, 6);
    // 4π · 4 · 5 / (1 + 8/√16,16 − 4/√16,04) = 251,33 / 1,9913.
    expect(wenner({ separacion_m: 4, profundidad_m: 0.2, lectura_ohm: 5 })!).toBeCloseTo(126.21, 2);
    expect(wenner({ separacion_m: 0, profundidad_m: 0.2, lectura_ohm: 5 })).toBeNull();
  });
});

describe('lo que aguanta una persona', () => {
  it('Tabla 3.12.1.a del RETIE: 0,5 s son 80 V para el público y 164 V ocupacional; entre dos tiempos, el más exigente', () => {
    expect([contactoRetie_V(0.5, true), contactoRetie_V(0.5, false), contactoRetie_V(0.45, true), contactoRetie_V(1.5, true)]).toEqual([80, 164, 80, 50]);
  });
  it('la columna ocupacional es 116/√t: la fórmula de 50 kg con el cuerpo solo', () => {
    for (const t of [0.1, 0.2, 0.5, 1]) expect(Math.abs(116 / Math.sqrt(t) - contactoRetie_V(t, false))).toBeLessThan(1.1);
  });
  it('una capa de gravilla sube lo que se tolera', () => {
    const base = { resistividad_ohm_m: 100, tiempo_s: 0.5, peso_kg: 50, publico: true } as const;
    expect(tolerables({ ...base, capa: { resistividad_ohm_m: 3000, espesor_m: 0.1 } }).contacto_V).toBeGreaterThan(3 * tolerables(base).contacto_V);
  });
});

describe('conductores de tierra', () => {
  it('malla: A = I · Kf · √t / 1,9737, con el mínimo de 50 mm² del RETIE', () => {
    // 20 kA, cobre con exotérmica, 0,5 s: 20 · 7,06 · 0,7071 / 1,9737 = 50,59 mm², que es 1/0 AWG.
    expect(conductorMalla({ corriente_A: 20000, tiempo_s: 0.5, material: 'cobre-exotermica' }).valor).toMatchObject({ seccion_mm2: expect.closeTo(50.59, 1), calibre: '1/0' });
    const r = conductorMalla({ corriente_A: 5000, tiempo_s: 0.5, material: 'cobre-exotermica' });
    expect(r.valor).toMatchObject({ seccion_mm2: 50, calibre: '1/0' });
    expect(r.advertencias[0]).toContain('Manda el mínimo');
  });
  it('electrodo: Tabla 250.66 de la NTC 2050, y 6 AWG como tope hasta varillas', () => {
    const de = (calibreFase: string, material: 'cobre' | 'aluminio', soloVarillas: boolean) => conductorElectrodo({ calibreFase, material, soloVarillas }).valor!.calibre;
    expect([de('4', 'cobre', false), de('2', 'cobre', false), de('1/0', 'cobre', false), de('3/0', 'cobre', false), de('500', 'cobre', false)]).toEqual(['8', '8', '6', '4', '1/0']);
    expect([de('1/0', 'aluminio', false), de('4/0', 'aluminio', false)]).toEqual(['8', '4']);
    expect(de('500', 'cobre', true)).toBe('6');
    expect(conductorElectrodo({ calibreFase: '99', material: 'cobre', soloVarillas: true }).valor).toBeNull();
  });
});
