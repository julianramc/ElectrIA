import { describe, expect, it } from 'vitest';
import { calibreMinimo, ordenar, redAerea, type RedAerea, type TramoRed } from './redAerea';
import { EPM } from '../../norms/operadores';

const red = (tramos: TramoRed[], mas: Partial<RedAerea> = {}): RedAerea =>
  ({ tramos, sistema: 'trifasica', conductor: 'Raven', disposicion: 'delta', clima: 'templado', factorPotencia: 0.9, factorCarga: 0.7, conductor_C: 75, operador: 'EPM', caidaMaxima_pct: 5, ...mas });

/** GM-01, 7.2: 5 MVA repartidos en 5 tramos de 1,1 km, cada uno con su calibre. */
const guia: TramoRed[] = ['Waxwing', 'Penguin', 'Quail', 'Raven', 'Sparrow'].map((conductor, i) => ({ id: String(i + 1), ...(i ? { desde: String(i) } : {}), longitud_m: 1100, carga_kVA: 1000, conductor }));

describe('red aérea de 13,2 kV', () => {
  // GM-01, tabla 13: 1,1267, 1,0515, 1,0703, 0,8446 y 0,6077 %, y 4,7007 % en total. La guía usa la resistencia en frío.
  it('la regulación del ejemplo de la GM-01, a menos de 2,5 %', () => {
    const v = redAerea(red(guia, { conductor_C: 20 }), EPM).valor!;
    [1.1267, 1.0515, 1.0703, 0.8446, 0.6077].forEach((caida, i) => expect(Math.abs(v.tramos[i].caida_pct / caida - 1), `tramo ${i + 1}`).toBeLessThan(0.025));
    expect(Math.abs(v.peor.caida_pct / 4.7007 - 1)).toBeLessThan(0.015);
    expect(v.peor.id).toBe('5');
  });
  // GM-01, tabla 10: 218,69, 174,95, 131,22, 87,48 y 43,74 A.
  it('las corrientes del ejemplo de la GM-01', () => {
    const v = redAerea(red(guia), EPM).valor!;
    [218.69, 174.95, 131.22, 87.48, 43.74].forEach((I, i) => expect(v.tramos[i].corriente_A).toBeCloseTo(I, 1));
    expect(v.tramos[0].potencia_kVA).toBe(5000);
  });
  // A mano: 3.012,5 kVA, 166 m, Partridge a 75 °C (0,255 Ω/km), DMG 0,99 m: X = 0,0754 · ln(990 / 6,62) = 0,3776.
  // I = 131,76 A; caída = 500,075 · (0,255 · 0,9 + 0,3776 · 0,43589) / 1.742,4 = 0,1131 %; pérdidas = 3 · 131,76² · 0,255 · 0,166 = 2.204,8 W.
  it('un tramo hecho a mano', () => {
    const v = redAerea(red([{ id: '1', longitud_m: 166, carga_kVA: 3012.5 }], { conductor: 'Partridge' }), EPM).valor!;
    expect(v.tramos[0].corriente_A).toBeCloseTo(131.76, 2);
    expect(v.peor.caida_pct).toBeCloseTo(0.1131, 4);
    expect(v.tramos[0].perdidas_W).toBeCloseTo(2204.8, 0);
    // Fp = 0,7 · 0,49 + 0,21 = 0,553. Energía = 8.760 · 2,2048 · 0,553. Pérdidas = 2,2048 · 0,553 / (3.012,5 · 0,9 · 0,7).
    expect(v.energia_kWh).toBeCloseTo(8760 * 2.2048 * 0.553, -1);
    expect(v.perdidas_pct).toBeCloseTo(0.06424, 4);
  });
  // Monofásica: 25 kVA a 7,62 kV y 2 km, Sparrow a 75 °C (1,1 Ω/km), 0,8 m: X = 0,0754 · ln(800 / 2,58) = 0,4325. 3,281 A.
  // Caída = 50 · 2 · (1,1 · 0,9 + 0,4325 · 0,43589) / (10 · 7,62²) = 0,2030 %. Pérdidas = 2 · 3,281² · 2,2 = 47,4 W.
  it('un ramal monofásico cuenta la ida y el regreso', () => {
    const v = redAerea(red([{ id: '1', longitud_m: 2000, carga_kVA: 25 }], { sistema: 'monofasica', conductor: 'Sparrow' }), EPM).valor!;
    expect(v.tramos[0].corriente_A).toBeCloseTo(3.281, 3);
    expect(v.peor.caida_pct).toBeCloseTo(0.203, 3);
    expect(v.tramos[0].perdidas_W).toBeCloseTo(47.4, 1);
  });
  it('en una derivación cada rama suma solo su recorrido', () => {
    const v = redAerea(red([{ id: 'A', longitud_m: 1000, carga_kVA: 0 }, { id: 'B', desde: 'A', longitud_m: 500, carga_kVA: 300 }, { id: 'C', desde: 'A', longitud_m: 800, carga_kVA: 100 }]), EPM).valor!;
    const [a, b, c] = v.tramos;
    expect([a.potencia_kVA, b.potencia_kVA, c.potencia_kVA]).toEqual([400, 300, 100]);
    expect(b.acumulada_pct).toBeCloseTo(a.caida_pct + b.caida_pct, 12);
    expect(c.acumulada_pct).toBeCloseTo(a.caida_pct + c.caida_pct, 12);
  });
  // GM-01, 7.2.4: 8 kA durante 0,2 s piden 38,47 mm²: 1/0 AWG alcanza y 2 AWG no.
  it('la sección por cortocircuito del ejemplo de la GM-01', () => {
    const con = (conductor: string) => redAerea(red([{ id: '1', longitud_m: 500, carga_kVA: 500 }], { conductor, corto_kA: 8, despeje_s: 0.2 }), EPM);
    expect(con('Raven').valor!.minima_mm2).toBeCloseTo(38.47, 2);
    expect(con('Raven').valor!.estado).toBe('cumple');
    expect(con('Sparrow').valor!.estado).toBe('revisar');
    expect(calibreMinimo(red([{ id: '1', longitud_m: 500, carga_kVA: 500 }], { corto_kA: 8 }), EPM)?.codigo).toBe('Raven');
  });
  it('avisa cuando pasa del 80 % del conductor, de la caída o de las pérdidas', () => {
    const r = redAerea(red([{ id: '1', longitud_m: 6000, carga_kVA: 4200 }]), EPM);
    expect(r.valor!.estado).toBe('no-cumple');
    expect(r.advertencias.join(' ')).toMatch(/La caída llega a .*80 % de lo que aguanta.*Las pérdidas pasan del 1,12 %/);
  });
  it('los tramos en círculo, sin longitud o sin carga no se calculan', () => {
    expect(ordenar([{ id: '1', desde: '2', longitud_m: 1, carga_kVA: 1 }, { id: '2', desde: '1', longitud_m: 1, carga_kVA: 1 }])).toBeNull();
    expect(redAerea(red([]), EPM).valor).toBeNull();
    expect(redAerea(red([{ id: '1', longitud_m: 0, carga_kVA: 5 }]), EPM).advertencias[0]).toContain('longitud');
    expect(redAerea(red([{ id: '1', longitud_m: 10, carga_kVA: 0 }]), EPM).advertencias[0]).toContain('carga');
  });
});
