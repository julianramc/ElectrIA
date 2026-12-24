import { beforeAll, describe, expect, it } from 'vitest';
import { cargarCiudad } from '../../data/radiacion';
import type { DatosSolares } from './datosSolares';
import { energiaDeSistema, sistemaParaConsumo } from './rapido';

describe('solar sin abrir un proyecto', () => {
  let medellin: DatosSolares;
  beforeAll(async () => { medellin = await cargarCiudad('medellin'); });

  // 5 kWp en Medellín, 10° al sur y sobre el techo: 6.613 kWh al año con pvlib 0.16.2 (tools/solar/referencia_anual.py, tarea 2.3), a menos de 3 %.
  it('da la misma energía que la página Solar', () => {
    const v = energiaDeSistema(medellin, 5).valor!;
    expect(Math.abs(v.anual_kWh / 6613 - 1)).toBeLessThan(0.03);
    expect(v.mensual_kWh).toBeCloseTo(v.anual_kWh / 12, 9);
    expect(v.peorMes_kWh).toBeLessThan(v.mensual_kWh);
  });

  // Con 1.323 kWh/kWp (6.613 ÷ 5), 300 kWh al mes son 3.600 ÷ 1.323 = 2,72 kWp: cinco paneles de 550 W, 2,75 kWp.
  it('paneles para un consumo', () => expect(sistemaParaConsumo(medellin, 300, 550).valor).toMatchObject({ paneles: 5, pico_kW: 2.75 }));
  // El doble de consumo pide el doble de energía: 5,44 kWp, diez paneles.
  it('crece con el consumo', () => expect(sistemaParaConsumo(medellin, 600, 550).valor!.paneles).toBe(10));

  it('sin datos no inventa', () => {
    expect(energiaDeSistema(medellin, 0).valor).toBeNull();
    expect(sistemaParaConsumo(medellin, 0, 550).valor).toBeNull();
  });
});
