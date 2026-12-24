import { describe, expect, it } from 'vitest';
import { impedanciaConductor, type Tuberia } from './conductores';
import { caidaTramo, CONEXIONES, regulacion, regulacionSuelta, type PedidoCaida } from './regulacion';

const PIE_m = 0.3048;
const conductorEn = (calibre: string, tuberia: Tuberia) => {
  const { valor } = impedanciaConductor({ calibre, material: 'cobre', tuberia, temperatura_C: 75 });
  return { resistencia_ohm_km: valor.resistencia_ohm_km!, reactancia_ohm_km: valor.reactancia_ohm_km! };
};
const caida = (p: PedidoCaida) => caidaTramo(p).valor!;

describe('caída de un tramo: casos de libro', () => {
  // PDHonline E426, "Voltage Drop Calculations" (tabla 9 del capítulo 9 del NEC, cobre en tubería de acero, 75 °C). El libro usa
  // ohmios por mil pies y la app la columna por kilómetro de la misma tabla, redondeada aparte: de ahí el 1,5 % de tolerancia.
  it.each([
    ['10 AWG, 10 A a 120 V, FP 0,9, 100 pies', { fases: 1, tension_V: 120, corriente_A: 10, factorPotencia: 0.9, longitud_m: 100 * PIE_m }, '10', 2.215, 1.85],
    ['3/0 AWG, 150 A a 480 V trifásicos, FP 0,8, 500 pies', { fases: 3, tension_V: 480, corriente_A: 150, factorPotencia: 0.8, longitud_m: 500 * PIE_m }, '3/0', 12.26, 2.55],
    ['4/0 AWG, el mismo circuito', { fases: 3, tension_V: 480, corriente_A: 150, factorPotencia: 0.8, longitud_m: 500 * PIE_m }, '4/0', 10.52, 2.19],
    ['500 kcmil, 302 A a 480 V trifásicos, FP 0,9, 200 pies', { fases: 3, tension_V: 480, corriente_A: 302, factorPotencia: 0.9, longitud_m: 200 * PIE_m }, '500', 4.93, 1.03]
  ] as const)('%s', (_nombre, circuito, calibre, caida_V, caida_pct) => {
    const v = caida({ ...circuito, ...conductorEn(calibre, 'acero') });
    expect(Math.abs(v.caida_V / caida_V - 1)).toBeLessThan(0.015);
    expect(Math.abs(v.caida_pct / caida_pct - 1)).toBeLessThan(0.015);
  });
  it('dos conductores por fase dejan la mitad de la caída', () => {
    const uno: PedidoCaida = { fases: 3, tension_V: 208, corriente_A: 200, factorPotencia: 0.9, longitud_m: 40, ...conductorEn('1/0', 'pvc') };
    expect(caida({ ...uno, conductoresPorFase: 2 }).caida_pct).toBeCloseTo(caida(uno).caida_pct / 2, 10);
  });
  it('sin datos no inventa un resultado', () => {
    const bien: PedidoCaida = { fases: 1, tension_V: 120, corriente_A: 10, factorPotencia: 0.9, longitud_m: 20, resistencia_ohm_km: 6.6, reactancia_ohm_km: 0.177 };
    expect(caidaTramo(bien).valor).not.toBeNull();
    for (const mal of [{ corriente_A: NaN }, { longitud_m: 0 }, { factorPotencia: 1.2 }, { factorPotencia: 0 }, { conductoresPorFase: 1.5 }, { tension_V: -120 }]) {
      const r = caidaTramo({ ...bien, ...mal });
      expect(r.valor).toBeNull();
      expect(r.advertencias).toHaveLength(1);
    }
  });
});

describe('constante de regulación K', () => {
  const K = (fases: 1 | 3, tension_V: number, resistencia_ohm_km: number, reactancia_ohm_km: number, factorPotencia = 0.9) =>
    caida({ fases, tension_V, corriente_A: 100, longitud_m: 100, factorPotencia, resistencia_ohm_km, reactancia_ohm_km }).constante_pct_kVAm;

  // Hoja K REG de HE-01-1: aluminio en PVC, R y X en Ω/km, 381,05 V entre fases y 220 V de fase.
  it.each([
    ['4 AWG', 1.53048, 0.10783, 9.8101515654834678e-4],
    ['2 AWG', 0.96252, 0.1023, 6.2731373016006978e-4],
    ['2/0 AWG', 0.48005, 0.09754, 3.2683312692513485e-4]
  ])('da la de HE-01-1 para %s con FP 0,9', (_c, r, x, k) => {
    const linea_V = 220 * Math.sqrt(3);
    expect(K(3, linea_V, r, x) / k).toBeCloseTo(1, 6);
    expect(K(1, linea_V, r, x) / (2 * k)).toBeCloseTo(1, 6); // columna K 2Φ
    expect(K(1, 220, r, x) / (6 * k)).toBeCloseTo(1, 6); // columna K 1Φ
  });

  // Dos filas de esa hoja traen, con FP 0,9, un número pegado de otra fila. Con las demás columnas de la misma fila dan otra cosa.
  it('no da las dos filas dañadas de HE-01-1 (1/0 y 4/0 con FP 0,9)', () => {
    const linea_V = 220 * Math.sqrt(3);
    expect(K(3, linea_V, 0.60527, 0.10005)).toBeCloseTo(4.052e-4, 7); // la hoja dice 2,10535e-3, que es la de 2 AWG a 208 V
    expect(K(3, 208, 0.96252, 0.1023)).toBeCloseTo(2.10535e-3, 7);
    expect(K(3, linea_V, 0.3019, 0.09311)).toBeCloseTo(2.1508e-4, 7); // la hoja parte de 1,0969e-3 Ω/m, que es la K de 2/0 a 208 V
    expect(K(3, 208, 0.48005, 0.09754)).toBeCloseTo(1.0969e-3, 6);
    // Con FP 0,85 la misma fila sí cuadra.
    expect(K(3, linea_V, 0.60527, 0.10005, 0.85) / 3.9062266384204267e-4).toBeCloseTo(1, 6);
    expect(K(3, linea_V, 0.3019, 0.09311, 0.85) / 2.1051221490799309e-4).toBeCloseTo(1, 6);
  });

  // SOP-01-2, media tensión en ACSR con FP 0,9. La columna K está calculada con la tensión en voltios y la fórmula la pide en
  // kilovoltios, así que hay que multiplicarla por 10⁶ para tener por ciento por kVA·km.
  it.each([
    ['44 kV, 266 kcmil', 44000, 0.214, 0.37447009800689329, 1.83795315836251e-11],
    ['44 kV, 1/0 AWG', 44000, 0.538, 0.41055567564275358, 3.4253980892685047e-11],
    ['13,2 kV, 266 kcmil', 13200, 0.214, 0.37261943860520802, 2.0375404483924243e-10],
    ['13,2 kV, 1/0 AWG', 13200, 0.538, 0.40870501624106842, 3.8013681493990861e-10]
  ])('da la de SOP-01-2 para %s', (_c, tension_V, r, x, k) => {
    expect((K(3, tension_V, r, x) * 1000) / (k * 1e6)).toBeCloseTo(1, 6);
  });
});

describe('regulación acumulada y límites', () => {
  // El 4/0 de E426 (2,19 %) alimenta el ramal de 12 AWG del mismo libro: 14 A a 480 V, FP 0,85, 200 pies, 1,76 %.
  const alimentador = { tipo: 'alimentador', nombre: 'TG a TD', caida_pct: 2.19 } as const, ramal = { tipo: 'ramal', nombre: 'Motor', caida_pct: 1.76 } as const;
  const estados = (tramos: Parameters<typeof regulacion>[0]) => Object.fromEntries(regulacion(tramos).valor!.limites.map((l) => [l.id, l.estado]));

  it('suma los tramos en orden', () => {
    const v = regulacion([{ tipo: 'acometida', nombre: 'Red a TG', caida_pct: 1 }, alimentador, ramal]).valor!;
    expect(v.tramos.map((t) => +t.acumulada_pct.toFixed(2))).toEqual([1, 3.19, 4.95]);
    expect(v.total_pct).toBeCloseTo(4.95, 10);
    expect(v.limites.map((l) => [l.id, +l.caida_pct.toFixed(2), l.limite_pct])).toEqual([['acometida', 1, 3], ['interior', 3.95, 5], ['alimentador', 2.19, 3], ['ramal', 1.76, 3]]);
    expect(v.estado).toBe('cumple');
  });
  it('la acometida no gasta del 5 % de la instalación', () => {
    const v = regulacion([{ tipo: 'acometida', nombre: 'Red a TG', caida_pct: 2.9 }, alimentador, { ...ramal, caida_pct: 2.7 }]).valor!;
    expect(v.total_pct).toBeCloseTo(7.79, 10);
    expect(v.estado).toBe('cumple');
  });
  it('pasar del 3 % en la acometida o del 5 % adentro no cumple el RETIE', () => {
    expect(estados([{ tipo: 'acometida', nombre: 'Red a TG', caida_pct: 3.01 }, ramal])).toEqual({ acometida: 'no-cumple', interior: 'cumple', ramal: 'cumple' });
    const r = regulacion([{ ...alimentador, caida_pct: 2.6 }, { ...ramal, caida_pct: 2.6 }]);
    expect(r.valor!.estado).toBe('no-cumple');
    expect(r.advertencias).toHaveLength(1);
    expect(r.advertencias[0]).toContain('RETIE');
  });
  it('pasar del 3 % en un alimentador o en un ramal solo pide revisar, porque es una recomendación', () => {
    const r = regulacion([{ ...ramal, caida_pct: 3.5 }]);
    expect(r.valor!.estado).toBe('revisar');
    expect(r.advertencias[0]).toContain('No es obligatorio');
    expect(r.valor!.limites.filter((l) => l.obligatorio).map((l) => l.ref.norma)).toEqual(['RETIE L3']);
  });
  it('justo en el límite cumple, y sin un dato no hay resultado', () => {
    expect(estados([{ tipo: 'acometida', nombre: 'Red a TG', caida_pct: 3 }])).toEqual({ acometida: 'cumple' });
    expect(regulacion([]).valor).toBeNull();
    expect(regulacion([{ ...ramal, caida_pct: NaN }]).valor).toBeNull();
  });
});

describe('regulación sin proyecto', () => {
  const ramal = { tipo: 'ramal', conexion: 'fn-120', corriente_A: 12, longitud_m: 20, calibre: '12' } as const;
  const base = { material: 'cobre', tuberia: 'pvc', factorPotencia: 0.9 } as const;
  it('las conexiones salen de los sistemas de Colombia, sin repetir', () => {
    expect(CONEXIONES.map((c) => c.nombre)).toEqual(['120 V, fase y neutro', '240 V, dos fases', '208 V, dos fases', '208 V, trifásico', '277 V, fase y neutro', '480 V, dos fases', '480 V, trifásico']);
  });
  it('suma cada tramo con su tensión y se salta el que no tiene longitud', () => {
    const acometida = { tipo: 'acometida', conexion: 'ff-240', corriente_A: 60, longitud_m: 15, calibre: '4' } as const;
    const v = regulacionSuelta({ ...base, tramos: [acometida, { ...ramal, tipo: 'alimentador', longitud_m: NaN }, ramal] }).valor!;
    // 12 AWG en PVC: 6,6 y 0,177 Ω/km. Z = 6,6 · 0,9 + 0,177 · 0,4359 = 6,0172. 2 · 12 · 6,0172 · 20 / 1000 = 2,888 V, 2,407 % de 120 V.
    expect(v.tramos.map((t) => t.tipo)).toEqual(['acometida', 'ramal']);
    expect(v.tramos[1].caida_pct).toBeCloseTo(2.407, 3);
    expect(v.total_pct).toBeCloseTo(v.tramos[0].caida_pct + 2.407, 3);
  });
  it('sin longitudes, o con una corriente en blanco, dice qué falta', () => {
    expect(regulacionSuelta({ ...base, tramos: [{ ...ramal, longitud_m: NaN }] }).advertencias).toEqual(['Escribe la longitud de al menos un tramo.']);
    const r = regulacionSuelta({ ...base, tramos: [{ ...ramal, corriente_A: NaN }] });
    expect(r.valor).toBeNull();
    expect(r.advertencias[r.advertencias.length - 1]).toContain('Ramal: Escribe la tensión');
  });
});
