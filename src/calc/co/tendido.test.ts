import { describe, expect, it } from 'vitest';
import { desnudo, DESNUDOS } from './conductoresDesnudos';
import { cableDesnudo, cableGuarda, cargaConViento_kgm, flecha_m, tablaTendido, tensionDiaria_kgf, tensionEnEstado_kgf, tensionGuarda_kgf, vientoCable_kgm, type Cable } from './tendido';
import { EPM } from '../../norms/operadores';

/** La misma ecuación con la parábola, como sale en los textos: T³ + T²·(E·S·w1²·a²/(24·T1²) + E·S·α·Δt − T1) = E·S·w2²·a²/24. */
function porParabola(c: Cable, a: number, T1: number, w1: number, w2: number, dt: number): number {
  const ES = c.modulo_kgfmm2 * c.seccion_mm2, A = (ES * w1 ** 2 * a ** 2) / (24 * T1 ** 2) + ES * c.dilatacion_porC * dt - T1, B = (ES * w2 ** 2 * a ** 2) / 24;
  let x = T1;
  for (let i = 0; i < 60; i++) x -= (x ** 3 + A * x ** 2 - B) / (3 * x ** 2 + 2 * A * x);
  return x;
}

describe('tensión de los cables', () => {
  const raven = cableDesnudo(desnudo('Raven')!, EPM), diaria = tensionDiaria_kgf(desnudo('Raven')!, EPM)!;
  it('parte del porcentaje de la GM-12', () => {
    // Tabla 5: 14 % de 1.986 kgf en Raven y 17,5 % de 3.122 en Waxwing.
    expect(diaria).toBeCloseTo(278.04, 2);
    expect(tensionDiaria_kgf(desnudo('Waxwing')!, EPM)).toBeCloseTo(546.35, 2);
    expect(tensionDiaria_kgf(desnudo('Hawk')!, EPM)).toBeUndefined();
  });
  it('el viento de 100 km/h empuja 0,73 kgf/m un cable de 15,46 mm a nivel del mar', () => {
    // GM-12, ecuaciones 10 a 12: 0,603 · 27,78² · 0,01546 / 9,81 = 0,7335.
    expect(vientoCable_kgm(15.46, 100, 0, EPM)).toBeCloseTo(0.7335, 3);
    expect(vientoCable_kgm(15.46, 100, 2, EPM)).toBeCloseTo(0.7335 * (0.603 - 0.1028) / 0.603, 3);
  });
  it('la flecha es la de la parábola cuando el cable cuelga poco', () => {
    // w·a²/(8·T): 0,2164 · 100² / (8 · 278,04) = 0,973 m.
    expect(flecha_m(diaria, raven.peso_kgm, 100)).toBeCloseTo(0.973, 3);
  });
  it('sin cambios de clima la tensión no cambia', () => {
    const s = { temperatura_C: 25, carga_kgm: raven.peso_kgm };
    expect(tensionEnEstado_kgf(raven, 100, diaria, s, s)).toBeCloseTo(diaria, 6);
  });
  it('da lo mismo que la ecuación cúbica de los textos', () => {
    for (const codigo of ['Sparrow', 'Raven', 'Penguin', 'Waxwing', 'Azusa', 'Butte']) for (const vano of [60, 140, 250]) {
      const d = desnudo(codigo)!, c = cableDesnudo(d, EPM), T1 = tensionDiaria_kgf(d, EPM)!, w2 = cargaConViento_kgm(c, 100, 0, EPM);
      const T2 = tensionEnEstado_kgf(c, vano, T1, { temperatura_C: 25, carga_kgm: c.peso_kgm }, { temperatura_C: 15, carga_kgm: w2 });
      expect(T2 / porParabola(c, vano, T1, c.peso_kgm, w2, -10), `${codigo} ${vano}`).toBeCloseTo(1, 2);
      expect(T2, `${codigo} ${vano}`).toBeGreaterThan(T1);
    }
  });
  it('el cable de guarda cuelga el 85 % de lo que cuelgan las fases', () => {
    const Tg = tensionGuarda_kgf(diaria, raven, EPM);
    expect(flecha_m(Tg, cableGuarda(EPM).peso_kgm, 100) / flecha_m(diaria, raven.peso_kgm, 100)).toBeCloseTo(0.85, 3);
  });
  it('con más calor el cable afloja y cuelga más', () => {
    const t = tablaTendido(raven, 100, diaria, 25);
    expect(t.find((x) => x.temperatura_C === 25)!.tension_kgf).toBeCloseTo(diaria, 6);
    for (let i = 1; i < t.length; i++) { expect(t[i].tension_kgf).toBeLessThan(t[i - 1].tension_kgf); expect(t[i].flecha_m).toBeGreaterThan(t[i - 1].flecha_m); }
  });
  it('a 140 m y 75 °C cuelga cerca de 3 m, lo que cabe en un poste de 12 m como dice EPM', () => {
    // Las normas NC-RA2-111 a 144 ponen 140 m por flecha en terreno plano para todos los calibres.
    for (const codigo of ['Raven', 'Quail', 'Penguin', 'Waxwing']) { const [t] = tablaTendido(cableDesnudo(desnudo(codigo)!, EPM), 140, tensionDiaria_kgf(desnudo(codigo)!, EPM)!, 25, [75]); expect(t.flecha_m, codigo).toBeGreaterThan(2.9); expect(t.flecha_m, codigo).toBeLessThan(3.3); }
  });
  it('todos los conductores tienen módulo y dilatación', () => { for (const d of DESNUDOS) { const c = cableDesnudo(d, EPM); expect(c.modulo_kgfmm2, d.codigo).toBeGreaterThan(5000); expect(c.dilatacion_porC, d.codigo).toBeGreaterThan(1e-5); } });
});
