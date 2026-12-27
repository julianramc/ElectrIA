import { describe, expect, it } from 'vitest';
import { recinto, type PedidoRecinto } from './alumbradoRecinto';

/** Método de los lúmenes con los lux de la Tabla 3.2.2.6 a del RETILAP. FU: la tabla indicativa de src/calc/lighting.ts. Cuentas a mano. */
const pide = (x: Partial<PedidoRecinto> = {}) => recinto({ lugar: '26.2', largo_m: 10, ancho_m: 8, altura_m: 3, flujo_lm: 3600, potencia_W: 36, mantenimiento: 0.8, reflectancias: '753', ...x });

describe('alumbrado de un recinto rectangular', () => {
  it('oficina de 10 × 8 m: 18,6 luminarias, que son 4 filas de 5', () => {
    const r = pide(), v = r.valor!;
    expect(r.pasos[0].valor).toBeCloseTo(1.9753, 4); // 80 ÷ (2,25 × 18)
    expect(r.pasos[1].valor).toBeCloseTo(18.58, 2); // 40.000 ÷ (3.600 × 0,7475 × 0,8)
    expect(v).toMatchObject({ luminarias: 20, filas: 4, columnas: 5, separacionLargo_m: 2, separacionAncho_m: 2, plano_m: 0.75, estado: 'cumple' });
    expect(v.iluminancia_lux).toBeCloseTo(538.2, 1);
  });
  it('aula de 9 × 7 m con las 12 que ya hay: da 397 lux y le faltan 103', () => {
    // K = 63 ÷ (2,25 × 16) = 1,75; FU = 0,725; 12 × 3.600 × 0,58 ÷ 63 = 397,7.
    const r = pide({ lugar: '36.1', largo_m: 9, ancho_m: 7, luminarias: 12 }), v = r.valor!;
    expect(v.utilizacion).toBeCloseTo(0.725, 9);
    expect(v.iluminancia_lux).toBeCloseTo(397.71, 2);
    expect(v).toMatchObject({ luminarias: 12, cumpleIluminancia: false, estado: 'no-cumple' });
    expect(r.advertencias[0]).toBe('No cumple la iluminancia mínima: da 397 lux y se piden 500. Faltan 103.');
    expect(r.pasos.some((p) => p.nombre.startsWith('Luminarias'))).toBe(false);
  });
  it('corredor de 20 × 2 m: mide desde el suelo y usa 100 lux', () => {
    // K = 40 ÷ (2,6 × 22) = 0,699; FU = 0,46 + 0,4965 × 0,09 = 0,5047; 4.000 ÷ (1.800 × 0,5047 × 0,8) = 5,5.
    const r = pide({ lugar: '1.1', largo_m: 20, ancho_m: 2, altura_m: 2.6, flujo_lm: 1800, potencia_W: 18 }), v = r.valor!;
    expect(v.plano_m).toBe(0);
    expect(r.pasos[1].valor).toBeCloseTo(5.504, 2);
    expect(v).toMatchObject({ luminarias: 6, filas: 1, columnas: 6, veeiMaximo: 4, estado: 'cumple' });
  });
  it('con el factor del fabricante no avisa que es un estimado', () => {
    expect(pide().advertencias.slice(-1)[0]).toContain('es un estimado');
    const r = pide({ utilizacion: 0.9 });
    expect(r.valor).toMatchObject({ utilizacion: 0.9, utilizacionEstimada: false, luminarias: 16 }); // 40.000 ÷ 2.592 = 15,4
    expect(r.advertencias.join(' ')).not.toContain('estimado');
  });
  it('avisa si quedan muy separadas', () => {
    expect(pide({ flujo_lm: 20000, potencia_W: 150 }).advertencias.join(' ')).toContain('la luz puede quedar dispareja');
  });
  it('sin un dato, o con la luminaria por debajo del plano, no calcula', () => {
    expect(pide({ ancho_m: NaN }).advertencias).toEqual(['Escribe el ancho, mayor que cero.']);
    expect(pide({ altura_m: 0.7 }).advertencias[0]).toContain('por encima del plano de trabajo');
    expect(pide({ lugar: 'hotel' }).advertencias[0]).toContain('Escribe los de tu diseño');
    expect(pide({ lugar: 'hotel', propia_lux: 200 }).valor!.minima_lux).toBe(200);
    expect(pide({ luminarias: 0 }).valor).toBeNull();
  });
});
