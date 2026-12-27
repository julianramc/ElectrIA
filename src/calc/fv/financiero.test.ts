import { describe, expect, it } from 'vitest';
import { analisisFinanciero, tasaInterna, tiempoRetorno, valorPresente, type RenglonId, type SupuestosFinancieros } from './financiero';

/** Un flujo hecho a mano, por la misma puerta que usa la app: la inversión en el año 0 y lo mismo cada año. */
const parejo = (inversion_COP: number, ahorro_COP: number, vida_anios: number, descuento_pct: number) => analisisFinanciero({ inversion_COP, ahorro_COP, vida_anios, descuento_pct }).valor!;

describe('un ejemplo publicado', () => {
  // Short, Packey y Holt, «A Manual for the Economic Evaluation of Energy Efficiency and Renewable Energy Technologies», NREL/TP-462-5173 (1995), p. 31.
  const r = parejo(250000, 40000, 15, 6);
  it('da el valor presente neto del manual de NREL', () => expect(Math.abs(r.vpn_COP! - 138490)).toBeLessThan(5)); // el manual usa el factor 9,7122 redondeado
  it('y su tiempo de retorno: 250.000 ÷ 40.000', () => expect(r.retorno_anios).toBeCloseTo(6.25, 10));
  it('con descuento se recupera en el año 9: en el 8 faltan 1.608', () => {
    // 40.000 × (1 − 1,06⁻⁸) ÷ 0,06 = 248.392; faltan 1.608 y el año 9 trae 40.000 ÷ 1,06⁹ = 23.676.
    expect(r.retornoDescontado_anios).toBeCloseTo(8 + 1608 / 23676, 3);
  });
});

describe('tasa interna de retorno, con los ejemplos de Microsoft para IRR', () => {
  const f = [-70000, 12000, 15000, 18000, 21000, 26000];
  it.each([[6, 8.7], [5, -2.1], [3, -44.4]])('los primeros %i valores', (n, esperado) => expect(tasaInterna(f.slice(0, n)).valor).toBeCloseTo(esperado, 1));
});

describe('tres flujos resueltos a mano', () => {
  it('−1.000, 600 y 600 al 10 %', () => {
    const r = parejo(1000, 600, 2, 10);
    expect(r.vpn_COP).toBeCloseTo(-1000 + 600 / 1.1 + 600 / 1.21, 9); // 41,32
    // 600x² + 600x − 1.000 = 0, con x = 1 ÷ (1 + i): x = 0,884437 → i = 13,066 %.
    expect(r.tir_pct).toBeCloseTo((1 / ((-1 + Math.sqrt(1 + 4000 / 600)) / 2) - 1) * 100, 6);
    expect(r.retorno_anios).toBeCloseTo(1 + 400 / 600, 10);
  });
  it('−1.000, 0 y 1.210: rinde justo el 10 %', () => {
    const f = [-1000, 0, 1210];
    expect([valorPresente(f, 10), tasaInterna(f).valor]).toEqual([expect.closeTo(0, 9), expect.closeTo(10, 6)]);
    expect(tiempoRetorno(f)).toBeCloseTo(1 + 1000 / 1210, 10);
  });
  it('un cambio de equipo vuelve a dejar el flujo por debajo: cuenta el último cruce', () => {
    // Acumulado: −1.000, −500, 0, −300, 200.
    expect(tiempoRetorno([-1000, 500, 500, -300, 500])).toBeCloseTo(3.6, 10);
  });
});

describe('cuando no hay una tasa', () => {
  it('con dos tasas (10 y 20 %) no escoge ninguna', () => {
    const r = tasaInterna([-100, 230, -132]);
    expect(r.valor).toBeNull();
    expect(r.advertencias[0]).toContain('más de una');
  });
  it.each([[[-100, -5]], [[100, 5]]])('sin plata en los dos sentidos: %j', (f) => expect(tasaInterna(f).valor).toBeNull());
});

const CASO: SupuestosFinancieros = { inversion_COP: 10e6, iva_COP: 1.9e6, ahorro_COP: 2e6, vida_anios: 12, descuento_pct: 8, degradacion_pct: 0.5, alzaTarifa_pct: 5, mantenimiento_COP: 100000, alzaCostos_pct: 4, inversor_COP: 2e6, inversor_anios: 6, contribuyente: 'negocio', renta_pct: 35, rentaLiquida_COP: 4e6 };
const calcula = (x: Partial<SupuestosFinancieros> = {}) => analisisFinanciero({ ...CASO, ...x });
const renglon = (r: ReturnType<typeof analisisFinanciero>, id: RenglonId) => r.valor!.renglones.find((x) => x.id === id)?.valores_COP;

describe('los renglones', () => {
  const r = calcula();
  it('el ahorro sube con la tarifa y baja con el desgaste', () => expect(renglon(r, 'ahorro')!.slice(0, 3)).toEqual([0, 2e6, expect.closeTo(2e6 * 1.05 * 0.995, 3)]));
  it('el inversor se cambia en el año 6, a precio de ese año, y no en el 12, que es el último', () => {
    const v = renglon(r, 'inversor')!;
    expect(v[6]).toBeCloseTo(-2e6 * 1.04 ** 6, 3);
    expect(v.filter((x) => x !== 0)).toHaveLength(1);
  });
  it('el negocio paga renta por lo que deja de gastar, y deprecia 10 % al año', () => {
    expect(renglon(r, 'rentaAhorro')![1]).toBeCloseTo(-0.35 * (2e6 - 100000), 3);
    expect(renglon(r, 'depreciacion')).toEqual([0, ...Array(10).fill(expect.closeTo(350000, 3)), 0, 0]);
  });
  it('cada año es la suma de sus renglones', () => r.valor!.flujo_COP.forEach((f, k) => expect(f).toBeCloseTo(r.valor!.renglones.reduce((s, x) => s + x.valores_COP[k], 0), 6)));
});

describe('los incentivos', () => {
  it('exclusión de IVA: devuelve justo el IVA escrito', () => expect(renglon(calcula({ incentivos: ['iva'] }), 'exclusionIva')![0]).toBe(1.9e6));
  it('deducción: la mitad de la inversión, sin pasar cada año de la mitad de la renta líquida', () => {
    // 5 millones por restar y un tope de 2 al año: 2, 2 y 1. Al 35 % son 700.000, 700.000 y 350.000.
    expect(renglon(calcula({ incentivos: ['deduccion'], deduccion_anios: 1 }), 'deduccion')!.slice(0, 5)).toEqual([0, 7e5, 7e5, 3.5e5, 0]);
  });
  it('repartida en 5 años son partes iguales', () => expect(renglon(calcula({ incentivos: ['deduccion'], deduccion_anios: 5 }), 'deduccion')!.slice(1, 7)).toEqual([...Array(5).fill(expect.closeTo(3.5e5, 3)), 0]));
  it('avisa lo que no se alcanza a restar', () => {
    // Tope de 100.000 al año por 12 años: quedan 3,8 millones.
    expect(calcula({ incentivos: ['deduccion'], rentaLiquida_COP: 200000 }).advertencias.join()).toContain('No alcanzas a restar $ 3.800.000');
  });
  it('depreciación acelerada: el mismo total, antes', () => {
    const v = renglon(calcula({ incentivos: ['depreciacion'] }), 'depreciacionAcelerada')!;
    expect(v[1]).toBeCloseTo(0.35 * 10e6 * (0.3333 - 0.1), 3);
    expect(v.reduce((s, x) => s + x, 0)).toBeCloseTo(0, 3);
  });
  it('no deja depreciar más del 33,33 %', () => expect(renglon(calcula({ incentivos: ['depreciacion'], depreciacion_pct: 50 }), 'depreciacionAcelerada')).toEqual(renglon(calcula({ incentivos: ['depreciacion'] }), 'depreciacionAcelerada')));
  it('apagar un incentivo cambia solo su renglón', () => {
    const todos = ['iva', 'deduccion', 'depreciacion'] as const, suyo = { iva: 'exclusionIva', deduccion: 'deduccion', depreciacion: 'depreciacionAcelerada' } as const;
    const con = calcula({ incentivos: todos }).valor!.renglones;
    for (const i of todos) expect(calcula({ incentivos: todos.filter((x) => x !== i) }).valor!.renglones).toEqual(con.filter((x) => x.id !== suyo[i]));
  });
  it('a quien no declara renta solo le sirve el IVA, y se lo dice', () => {
    const r = calcula({ contribuyente: 'no-declara', incentivos: ['iva', 'deduccion', 'depreciacion'] });
    expect(r.valor!.renglones.map((x) => x.id)).toEqual(['inversion', 'iva', 'exclusionIva', 'ahorro', 'mantenimiento', 'inversor']);
    expect(r.advertencias.join()).toMatch(/lleva contabilidad.*quien declara/);
  });
  it('sin la renta líquida no cuenta la deducción', () => expect(renglon(calcula({ incentivos: ['deduccion'], rentaLiquida_COP: undefined }), 'deduccion')).toBeUndefined());
});

describe('lo que falta o no da', () => {
  it.each([[{ inversion_COP: 0 }, 'cuánto cuesta'], [{ ahorro_COP: undefined }, 'ahorro del primer año'], [{ vida_anios: 0 }, 'de 1 a 40']] as const)('%j', (x, texto) => {
    const r = calcula(x);
    expect(r.valor).toBeNull();
    expect(r.advertencias[0]).toContain(texto);
  });
  it('sin tasa de descuento hay tasa interna y retorno, pero no valor presente', () => {
    const { valor: v, advertencias } = calcula({ descuento_pct: undefined });
    expect([v!.vpn_COP, v!.retornoDescontado_anios]).toEqual([null, null]);
    expect(v!.tir_pct).not.toBeNull();
    expect(advertencias.join()).toContain('tasa de descuento');
  });
  it('si no se recupera, dice cuánto falta', () => {
    const r = analisisFinanciero({ inversion_COP: 1000, ahorro_COP: 100, vida_anios: 5, descuento_pct: 5 });
    expect(r.valor!.retorno_anios).toBeNull();
    expect(r.advertencias.join()).toContain('En 5 años no se recupera la inversión: al final faltan $ 500.');
  });
});
