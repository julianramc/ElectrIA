import { describe, expect, it } from 'vitest';
import { acometida, alojamiento, cableAcometida, caidaDosFases_V, calibreMinimo, lugarTablero, primariasPara, sistemaMedida, type PedidoAcometida, type PedidoCable, type PedidoMedida } from './acometida';
import { EPM } from '../../norms/operadores';

/** Valores de EPM RA8-012 (2015), RA8-020 (2020) y RA8-030 (2023), y cálculos hechos a mano donde se dice. */

describe('transformadores de corriente: la Tabla 9 de la RA8-030, fila por fila', () => {
  const filas: [number, number, number[]][] = [
    [100, 120, [100]], [120, 160, [150]], [160, 180, [150, 200]], [180, 240, [200, 250]], [240, 300, [250, 300]], [300, 320, [300]], [320, 360, [300, 400]],
    [360, 400, [400]], [400, 480, [400, 500]], [480, 600, [500, 600]], [600, 640, [600]], [640, 720, [600, 800]], [720, 800, [800]], [800, 960, [800, 1000]],
    [960, 1200, [1000, 1200]], [1200, 1440, [1200, 1500]], [1440, 1600, [1500]], [1600, 1800, [1500, 2000]], [1800, 2400, [2000]], [2400, 3200, [3000]], [3200, 3600, [3000, 4000]]
  ];
  it.each(filas)('de %i a %i A', (desde, hasta, esperadas) => expect(primariasPara((desde + hasta) / 2, EPM)).toEqual(esperadas));
});

describe('sistema de medida', () => {
  const pedir = (x: Partial<PedidoMedida>) => sistemaMedida({ servicio: '3f4h', instalada_kVA: 45, plenaCarga_A: 111, uso: 'comercial', ...x }, EPM);
  it('una casa de 12 kVA a 120/240 V: 50 A, directa, punto de medición 4 y sin reactiva', () => {
    const v = pedir({ servicio: '1f3h', instalada_kVA: 12, plenaCarga_A: 33, uso: 'residencial' }).valor!;
    expect(v).toEqual({ tipo: 'directa', instalada_A: 50, punto: 4, claseActiva: '1', claseReactiva: null, medidor: 'Electrónico monofásico trifilar, 240 V, 10(60) A' });
  });
  it('hasta 10 kVA es punto 5 y desde 100 kVA es punto 3 (Tabla 1)', () => {
    expect([9.9, 10, 99, 100].map((instalada_kVA) => pedir({ instalada_kVA }).valor!.punto)).toEqual([5, 4, 4, 3]);
  });
  it('100 A de carga instalada separan la directa de la semidirecta (numeral 9 d)', () => {
    // A 240 V, 23,9 kVA son 99,6 A y 24 kVA son 100 A.
    const tipo = (instalada_kVA: number) => pedir({ servicio: '1f3h', instalada_kVA, plenaCarga_A: 90 }).valor!;
    expect([tipo(23.9).tipo, tipo(24).tipo]).toEqual(['directa', 'semidirecta']);
    expect(tipo(23.9).medidor).toContain('10(100) A');
  });
  it('45 kVA trifásicos: 124,9 A, semidirecta con tres transformadores 100/5 clase 0,5', () => {
    const v = pedir({}).valor!;
    expect(v.instalada_A).toBeCloseTo(45000 / (Math.sqrt(3) * 208), 9);
    expect(v.transformadores).toEqual({ opciones_A: [100], primaria_A: 100, clase: '0,5', cantidad: 3 });
    expect(v.claseReactiva).toBe('2');
  });
  it('desde 100 kVA el medidor sube a clase 0,5 S; con transformador propio la medida es indirecta', () => {
    expect(pedir({ instalada_kVA: 120, plenaCarga_A: 300 }).valor).toMatchObject({ tipo: 'semidirecta', claseActiva: '0,5 S', transformadores: { clase: '0,5 S' } });
    expect(pedir({ instalada_kVA: 120, plenaCarga_A: 300, transformadorPropio_kVA: 150 }).valor!.tipo).toBe('indirecta');
  });
  it('un transformador para una sola cuenta: 15 kVA todavía es directa, 25 kVA ya es indirecta (Tabla 5, nota 7)', () => {
    const finca = (transformadorPropio_kVA: number) => pedir({ servicio: '1f3h', instalada_kVA: 10, plenaCarga_A: 30, uso: 'residencial', transformadorPropio_kVA });
    expect(finca(15).valor!.tipo).toBe('directa');
    expect(finca(25).valor!.tipo).toBe('indirecta');
    expect(finca(25).advertencias[0]).toContain('25 kVA');
  });
  it('la reactiva se mide desde 15 kVA, o en un comercio de dos o tres fases (numeral 4.3)', () => {
    const r = (x: Partial<PedidoMedida>) => pedir({ plenaCarga_A: 20, ...x }).valor!.claseReactiva;
    expect(r({ servicio: '1f3h', instalada_kVA: 15 })).toBeNull();
    expect(r({ servicio: '1f3h', instalada_kVA: 15.1 })).toBe('2');
    expect(r({ instalada_kVA: 9, uso: 'comercial' })).toBe('2');
    expect(r({ instalada_kVA: 9, uso: 'residencial' })).toBeNull();
  });
  it('sin datos no inventa la medida', () => expect(pedir({ instalada_kVA: NaN }).valor).toBeNull());
});

describe('cable e interruptor', () => {
  const cable = (x: Partial<PedidoCable>) => cableAcometida({ servicio: '1f3h', demanda_A: 8000 / 240, factorPotencia: 0.95, material: 'cobre', longitud_m: 20, terminales_C: 60, general: false, ...x }, EPM).valor!;
  it('8 kVA a 240 V y 20 m: 41,7 A de diseño, 45 A, 6 AWG y 0,88 % de caída', () => {
    // 6 AWG en PVC: R 1,61 y X 0,167 Ω/km. Z = 1,61·0,95 + 0,167·0,3122 = 1,5817. ΔV = 2 · 33,33 · 1,5817 · 0,02 = 2,109 V.
    const c = cable({});
    expect(c).toMatchObject({ calibre: '6', proteccion_A: 45, manda: 'corriente', concentrico: true, ampacidad_A: 55 });
    expect(c.caida_pct).toBeCloseTo(0.8787, 3);
  });
  it('con bornes de 75 °C sirve 8 AWG con 45 A: EPM acepta hasta 50 A en ese calibre', () => {
    expect(cable({ terminales_C: 75 })).toMatchObject({ calibre: '8', ampacidad_A: 50, proteccion_A: 45 });
    // 64 A de demanda piden 80 A, y EPM los acepta con 4 AWG de cobre (RA8-012, 3.5 i).
    expect(cable({ terminales_C: 75, demanda_A: 64 })).toMatchObject({ calibre: '4', proteccion_A: 80 });
  });
  it('una carga pequeña queda en el mínimo de EPM: 40 A con 8 AWG de cobre o 6 de aluminio', () => {
    expect(cable({ demanda_A: 15 })).toMatchObject({ calibre: '8', proteccion_A: 40, manda: 'minimo' });
    expect(cable({ demanda_A: 15, material: 'aluminio' })).toMatchObject({ calibre: '6', proteccion_A: 40, manda: 'minimo' });
  });
  it('a 100 m en aluminio manda la caída: 4 AWG da 4,54 % y sube a 2 AWG', () => {
    // 2 AWG: Z = 1,05·0,95 + 0,148·0,3122 = 1,0437. ΔV = 2 · 33,33 · 1,0437 · 0,1 = 6,958 V, 2,90 %.
    const c = cable({ material: 'aluminio', longitud_m: 100 });
    expect(c).toMatchObject({ calibre: '2', manda: 'caida', concentrico: false });
    expect(c.caida_pct).toBeCloseTo(2.899, 2);
  });
  it('avisa cuando ningún calibre baja del 3 %', () => {
    const r = cableAcometida({ servicio: '1f2h', demanda_A: 60, factorPotencia: 0.95, material: 'cobre', longitud_m: 3000, terminales_C: 60, general: false }, EPM);
    expect(r.valor!.caida_pct).toBeGreaterThan(3);
    expect(r.advertencias[0]).toContain('Acerca el medidor');
  });
  it('el tablero de varias cuentas: 4 AWG en cobre como mínimo y dos calibres más en aluminio', () => {
    expect([calibreMinimo('cobre', true, EPM), calibreMinimo('aluminio', true, EPM), calibreMinimo('aluminio', true, EPM, '1')]).toEqual(['4', '2', '2/0']);
    // 30 kVA trifásicos: 83,3 A, 104,1 de diseño. Cobre 1 AWG (110 A a 60 °C); en aluminio bastaría 1/0, pero son dos más que 1.
    const demanda_A = 30000 / (Math.sqrt(3) * 208);
    expect(cable({ servicio: '3f4h', demanda_A, general: true })).toMatchObject({ calibre: '1', proteccion_A: 110 });
    expect(cable({ servicio: '3f4h', demanda_A, general: true, material: 'aluminio' })).toMatchObject({ calibre: '2/0', manda: 'minimo' });
  });
  it('en 120/240 V con las fases desparejas, la caída es la de la fase cargada con lo que vuelve por el neutro', () => {
    // 60 y 40 A: por el neutro vuelven 20.
    const c = cable({ demanda_A: 60, neutro_A: 20, terminales_C: 75 });
    expect(c.calibre).toBe('4'); // 75 A de diseño: 6 AWG da 65 a 75 °C
    // 4 AWG: Z = 1,02·0,95 + 0,157·0,3122 = 1,0180. ΔV = 1,0180 · 20 · 80 / 1000 = 1,629 V, 1,357 %.
    expect(c.caida_pct).toBeCloseTo(1.357, 2);
    // Con las fases parejas vuelve a la fórmula de siempre: 2 · I · Z · L sobre 240 V es lo mismo que I · Z · L sobre 120.
    expect(cable({ demanda_A: 60, neutro_A: 1e-9, terminales_C: 75 }).caida_pct).toBeCloseTo(cable({ demanda_A: 60, terminales_C: 75 }).caida_pct, 6);
  });
  it('dos fases y neutro: la caída es la de la fase peor, sumada con fasores', () => {
    const I = 40, L = 35, R = 1.61, X = 0.167, fp = 0.9, f = Math.acos(fp), rad = (g: number) => (g * Math.PI) / 180;
    const rama = (angulo: number, otra: number) => {
      // Corriente propia más la que vuelve por el neutro, por la impedancia, proyectada sobre la tensión de la fase.
      const re = I * (2 * Math.cos(angulo - f) + Math.cos(otra - f)), im = I * (2 * Math.sin(angulo - f) + Math.sin(otra - f));
      const vr = re * R - im * X, vi = re * X + im * R;
      return ((vr * Math.cos(angulo) + vi * Math.sin(angulo)) * L) / 1000;
    };
    expect(caidaDosFases_V(I, L, R, X, fp)).toBeCloseTo(Math.max(rama(0, rad(-120)), rama(rad(-120), 0)), 9);
  });
});

it('dónde van los medidores según cuántos son (RA8-012, Tabla 6)', () => {
  expect([1, 4, 5, 6, 7, 24, 25].map((n) => lugarTablero(n, EPM))).toEqual(['En la fachada', 'En la fachada', 'En la fachada, empotrado', 'En la fachada, empotrado', 'En la fachada, empotrado, o dentro del edificio', 'En la fachada, empotrado, o dentro del edificio', 'En un cuarto técnico']);
  const forma = (seccion_mm2: number, servicio: '1f3h' | '3f4h' = '1f3h') => alojamiento({ medidores: 1, medida: 'directa', servicio, seccion_mm2 }, EPM).forma;
  expect([forma(21.15), forma(33.62), forma(53.49), forma(8.37, '3f4h')]).toEqual(['Caja hermética para medidor monofásico', 'Caja para medidor trifásico, o un tablero', 'Tablero para el medidor', 'Caja para medidor trifásico, o un tablero']);
});

describe('acometida completa', () => {
  const casa: PedidoAcometida = { servicio: '1f3h', instalada_kVA: 12, demanda_kVA: 8, uso: 'residencial', factorPotencia: 0.95, material: 'cobre', longitud_m: 20, terminales_C: 60, tendido: 'aerea', medidores: 1, zona: 'urbana' };
  it('una casa urbana aérea cumple, con interruptor de dos polos y 6 kA', () => {
    const r = acometida(casa, EPM), v = r.valor!;
    expect(v).toMatchObject({ estado: 'cumple', polos: 2, ruptura_kA: 6, tierra: '8', alojamiento: { forma: 'Caja hermética para medidor monofásico' } });
    expect(v.tuberia).toBeUndefined();
    expect(r.advertencias).toEqual([]);
    expect(r.referencias.map((x) => x.norma)).toEqual(expect.arrayContaining(['EPM RA8-020', 'EPM RA8-030', 'EPM RA8-012', 'RETIE L3', 'NTC 2050']));
  });
  it('sobre una vía exige 5,5 m', () => {
    const altura = (alturaVia_m: number) => acometida({ ...casa, alturaVia_m }, EPM).valor!;
    expect([altura(5).estado, altura(5.5).estado]).toEqual(['no-cumple', 'cumple']);
    expect(altura(5).requisitos.find((x) => x.estado === 'no-cumple')!.ref.numeral).toBe('Título 26, a');
  });
  it('subterránea lleva tubería de 1 pulgada, o de 1½ si es la de varias cuentas', () => {
    expect(acometida({ ...casa, tendido: 'subterranea' }, EPM).valor!.tuberia!.designacion_mm).toBe(27);
    const edificio = acometida({ ...casa, servicio: '3f4h', tendido: 'subterranea', medidores: 8, demanda_kVA: 30 }, EPM).valor!;
    expect(edificio.tuberia!.designacion_mm).toBe(41);
    expect(edificio).toMatchObject({ polos: 3, ruptura_kA: 10, alojamiento: { totalizador: true } });
    expect(acometida({ ...casa, medidores: 6, demanda_kVA: 30 }, EPM).valor!.alojamiento.totalizador).toBe(false);
  });
  it('el cortocircuito del sitio sube la capacidad del interruptor', () => expect(acometida({ ...casa, corto_kA: 13.4 }, EPM).valor!.ruptura_kA).toBe(13.4));
  it('la bajante a tierra sale de la Tabla 250.66, y nunca es menor que 8 AWG', () => {
    const tierra = (demanda_kVA: number) => acometida({ ...casa, instalada_kVA: 60, demanda_kVA }, EPM).valor!.tierra;
    expect([tierra(3), tierra(23), tierra(40)]).toEqual(['8', '6', '6']);
  });
  it('sin la demanda no calcula nada', () => expect(acometida({ ...casa, demanda_kVA: NaN }, EPM).valor).toBeNull());
});
