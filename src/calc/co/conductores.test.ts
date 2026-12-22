import { describe, expect, it } from 'vitest';
import { CONDUCTORES, conductor, impedanciaConductor, type Tuberia } from './conductores';

const TUBOS: Tuberia[] = ['pvc', 'aluminio', 'acero'];
const KCMIL_MM2 = 0.506707; // 1 kcmil = π/4 · (25,4 mm)² / 1000

// La tabla se leyó de una imagen: estas pruebas buscan dígitos mal leídos con relaciones que no salen de esa lectura.
describe('tabla de conductores NTC 2050', () => {
  it('trae los 30 calibres de la tabla 8 y los 21 de la tabla 9', () => {
    expect(CONDUCTORES).toHaveLength(30);
    expect(CONDUCTORES.filter((c) => c.ca)).toHaveLength(21);
  });

  it('la sección corresponde al calibre', () => {
    for (const c of CONDUCTORES) expect(Math.abs((c.area_kcmil * KCMIL_MM2) / c.seccion_mm2 - 1), c.calibre).toBeLessThan(0.006);
  });

  it('el área AWG sigue la progresión geométrica del calibre', () => {
    // Definición AWG: d = 0,127 · 92^((36 − n) / 39) mm.
    for (const c of CONDUCTORES.filter((k) => k.unidad === 'AWG')) {
      const n = c.calibre.includes('/') ? 1 - +c.calibre.split('/')[0] : +c.calibre;
      const d = 0.127 * 92 ** ((36 - n) / 39);
      expect(Math.abs((Math.PI / 4) * d * d / c.seccion_mm2 - 1), c.calibre).toBeLessThan(0.006);
    }
  });

  it('resistencia en continua por área da la resistividad de cada material a 75 °C', () => {
    // Cobre 100 % IACS: 17,241 · (1 + 0,00393 · 55) = 20,97 Ω·mm²/km. Aluminio 61 %: 28,264 · (1 + 0,00403 · 55) = 34,53. Trenzado: hasta 3 % más.
    for (const c of CONDUCTORES) for (const f of c.cc) {
      const a = c.area_kcmil * KCMIL_MM2, k = `${c.calibre} ${f.hilos} hilos`;
      expect(f.cobre * a / 20.97, k).toBeGreaterThan(0.99); expect(f.cobre * a / 20.97, k).toBeLessThan(1.035);
      expect(f.aluminio * a / 34.53, k).toBeGreaterThan(0.99); expect(f.aluminio * a / 34.53, k).toBeLessThan(1.035);
      expect(f.cobreRecubierto, k).toBeGreaterThanOrEqual(f.cobre);
    }
  });

  it('la Z eficaz impresa sale de la R y la X impresas', () => {
    // Nota 2 de la tabla 9: Ze = R · FP + X · sen(arccos FP), con FP 0,85. 6 %: redondeo de la norma a dos cifras.
    const sen = Math.sin(Math.acos(0.85));
    for (const c of CONDUCTORES) if (c.ca) for (const t of TUBOS) {
      for (const [r, z] of [[c.ca.rCobre, c.ca.zCobre], [c.ca.rAluminio, c.ca.zAluminio]]) {
        if (r && z) expect(Math.abs((r[t] * 0.85 + c.ca.x[t] * sen) / z[t] - 1), `${c.calibre} ${t}`).toBeLessThan(0.06);
      }
    }
  });
});

describe('impedanciaConductor', () => {
  const pedir = (calibre: string, mas = {}) => impedanciaConductor({ calibre, material: 'cobre', tuberia: 'pvc', temperatura_C: 75, ...mas });

  // Fuente: NTC 2050 segunda actualización, capítulo 9, tabla 9, página 963.
  it('a 75 °C devuelve los valores de la tabla', () => {
    expect(pedir('12').valor).toEqual({ resistencia_ohm_km: 6.6, reactancia_ohm_km: 0.177 });
    expect(pedir('4/0', { tuberia: 'acero' }).valor).toEqual({ resistencia_ohm_km: 0.207, reactancia_ohm_km: 0.167 });
    expect(pedir('250', { material: 'aluminio' }).valor).toEqual({ resistencia_ohm_km: 0.279, reactancia_ohm_km: 0.135 });
  });

  it('corrige la resistencia por temperatura', () => {
    // Nota 2 de la tabla 8, a mano: 6,6 · (1 + 0,00323 · (60 − 75)) = 6,28023; 0,279 · (1 + 0,0033 · 15) = 0,2928105.
    expect(pedir('12', { temperatura_C: 60 }).valor.resistencia_ohm_km).toBeCloseTo(6.28023, 5);
    expect(pedir('250', { material: 'aluminio', temperatura_C: 90 }).valor.resistencia_ohm_km).toBeCloseTo(0.2928105, 6);
    expect(pedir('12', { temperatura_C: 60 }).valor.reactancia_ohm_km).toBe(0.177);
  });

  it('avisa donde la tabla 9 queda por debajo de la resistencia en continua', () => {
    expect(pedir('10').advertencias.join()).toContain('por debajo de su resistencia en continua');
    expect(pedir('12').advertencias.join()).not.toContain('por debajo');
  });

  it('no inventa lo que la norma no trae', () => {
    for (const r of [pedir('14', { material: 'aluminio' }), pedir('700'), pedir('11'), pedir('12', { temperatura_C: NaN })]) {
      expect(r.valor).toEqual({ resistencia_ohm_km: null, reactancia_ohm_km: null });
      expect(r.advertencias).toHaveLength(1);
    }
    expect(conductor('700')!.ca).toBeNull();
  });
});
