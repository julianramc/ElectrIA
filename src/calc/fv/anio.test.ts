import { describe, expect, it } from 'vitest';
import { cargarCiudad } from '../../data/radiacion';
import { simularAnio, type SistemaFv } from './anio';
import type { DatosSolares } from './datosSolares';
import referencia from './medellin.anual.json';
import { PERDIDAS } from './perdidas';
import { vientoAAltura_ms } from './potencia';

// Valores esperados: pvlib 0.16.2 con el año típico completo de Medellín (tools/solar/referencia_anual.py).
const MEDELLIN = await cargarCiudad('medellin');
const base: SistemaFv = { plano: { inclinacion_deg: 10, azimut_deg: 180 }, montaje: 'sobreTecho', pico_W: 5000, gammaPmax_pct: -0.35, nominalAC_W: 5000, rendimientoInversor_pct: 97 };
const SISTEMAS = [
  { id: 'sur10' as const, sistema: base },
  { id: 'oeste35' as const, sistema: { ...base, plano: { inclinacion_deg: 35, azimut_deg: 270 }, montaje: 'abierto' as const } }
];
const simular = (x: Partial<SistemaFv> = {}, d = MEDELLIN) => simularAnio(d, { ...base, ...x });

describe.each(SISTEMAS)('5 kWp en Medellín, $id', ({ id, sistema }) => {
  const r = simularAnio(MEDELLIN, sistema).valor!, e = referencia[id];
  it('coincide con pvlib en el año y en cada mes', () => {
    // El plan pide menos de 3 %. Es el mismo modelo con los mismos datos: la diferencia es de redondeo.
    expect(r.ac_kWh / e.ac_kWh).toBeCloseTo(1, 8);
    expect(r.dc_kWh / e.dc_kWh).toBeCloseTo(1, 8);
    expect(r.plano_kWhm2 / e.plano_kWhm2).toBeCloseTo(1, 8);
    expect(r.celdaMax_C).toBeCloseTo(e.celdaMax_C, 6);
    r.mensual_kWh.forEach((m, i) => expect(m / e.mensual_kWh[i]).toBeCloseTo(1, 8));
  });
  it('las partes suman el todo', () => {
    expect(r.mensual_kWh.reduce((a, b) => a + b)).toBeCloseTo(r.ac_kWh, 6);
    expect(r.ac_W.reduce((a, b) => a + b) / 1000).toBeCloseTo(r.ac_kWh, 6);
    expect(r.diario_kWh * 365).toBeCloseTo(r.ac_kWh, 6);
    expect(r.especifico_kWhkWp).toBeCloseTo(r.ac_kWh / 5, 6);
    expect(r.pr_pct).toBeCloseTo((100 * r.ac_kWh) / (r.plano_kWhm2 * 5), 6);
  });
});

describe('viento', () => {
  it('sube con la altura: 1 m/s a 2 m son 1,42 m/s a 10 m', () => {
    expect(vientoAAltura_ms(1, 2, 10)).toBeCloseTo(5 ** 0.219, 10); // 1,4226
    expect(vientoAAltura_ms(3, 10, 10)).toBe(3);
  });
  it('corregirlo cambia la energía de Medellín en 0,08 %: casi no hay viento', () => {
    const e = referencia.sur10;
    expect(100 * (e.ac_kWh / e.acVientoSinCorregir_kWh - 1)).toBeCloseTo(0.078, 3);
    // Con los datos dados a 10 m no se corrige nada.
    expect(simular({}, { ...MEDELLIN, alturaMedida_m: 10 }).valor!.ac_kWh).toBeCloseTo(e.acVientoSinCorregir_kWh, 5);
  });
});

describe('pérdidas e inversor', () => {
  it('las de PVWatts suman 14,08 % y se ven en los pasos', () => {
    // pvlib.pvsystem.pvwatts_losses() = 14,0757 %.
    const r = simular();
    expect(referencia.perdidas_pct).toBeCloseTo(14.0757, 4);
    expect(1 - r.valor!.dc_kWh / r.pasos[3].valor).toBeCloseTo(referencia.perdidas_pct / 100, 10);
    expect(r.pasos[4].sustitucion).toContain('-14,1 %');
  });
  it('sin pérdidas la energía en DC sube justo lo que se quitó', () => {
    const cero = Object.fromEntries(PERDIDAS.map((p) => [p.id, 0]));
    expect(simular({ perdidas_pct: cero }).valor!.dc_kWh * (1 - referencia.perdidas_pct / 100)).toBeCloseTo(referencia.sur10.dc_kWh, 5);
  });
  it('dos sistemas iguales dan el doble', () => {
    expect(simular({ pico_W: 10000, nominalAC_W: 10000 }).valor!.ac_kWh).toBeCloseTo(2 * referencia.sur10.ac_kWh, 5);
  });
  it('un inversor de 2,5 kW recorta lo mismo que en pvlib, y se avisa', () => {
    const r = simular({ nominalAC_W: 2500 });
    expect(r.valor!.ac_kWh / referencia.sur10.acInversor2500_kWh).toBeCloseTo(1, 8);
    expect(r.valor!.recorte_kWh).toBeGreaterThan(0);
    expect(Math.max(...r.valor!.ac_W)).toBe(2500);
    expect(r.advertencias.join(' ')).toContain('se queda corto');
    expect(simular().valor!.recorte_kWh).toBe(0);
    expect(simular().advertencias).toEqual([]);
  });
});

describe('datos que no sirven', () => {
  it.each([[{ pico_W: 0 }, 'potencia de los paneles'], [{ nominalAC_W: NaN }, 'inversor'], [{ rendimientoInversor_pct: 120 }, 'inversor'], [{ plano: { inclinacion_deg: 95, azimut_deg: 0 } }, 'inclinación'],
    [{ plano: { inclinacion_deg: 10, azimut_deg: -20 } }, 'orientación'], [{ gammaPmax_pct: 0.35 }, 'negativo'], [{ perdidas_pct: { sombras: 100 } }, 'pérdida']])('%j', (x, motivo) => {
    const r = simular(x);
    expect(r.valor).toBeNull();
    expect(r.advertencias[0]).toContain(motivo);
  });
  it('sin datos del sitio no hay energía', () => {
    expect(simular({}, { ...MEDELLIN, series: {} } as DatosSolares).valor).toBeNull();
  });
});
