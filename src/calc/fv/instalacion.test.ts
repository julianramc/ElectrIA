import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import { setPerfil } from '../perfilActivo';
import { BATERIA_INICIAL } from './bateria';
import { instalacionFv } from './instalacion';
import { disenoFv, pvDe } from './proyecto';

beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));

describe('los números del proyecto para la guía de instalación', () => {
  const p = () => viviendaEjemplo();
  const con = (almacenamiento: object) => { const x = p(); return { ...x, pv: { ...pvDe(x), almacenamiento: { consumo: { mensual_kWh: 200 }, ...almacenamiento } } } as ReturnType<typeof p>; };

  it('son los mismos de la página Solar', () => {
    const { r, pv } = disenoFv(p()), g = instalacionFv(p())!, valor = (n: string) => g.numeros.find((x) => x.nombre === n)!.valor;
    expect(valor('Paneles')).toContain(`${r.panels} de 550 W`);
    expect(valor('Voltaje al medir cada cadena')).toContain(`cerca de ${Math.round(r.perString * pv.panel.vocV)} V`);
    // 5 kW entre las dos fases de 240 V son 20,8 A, y con el 125 % el breaker es de 30 A (NTC 2050, 705.60(B)).
    expect(valor('Salida de alterna')).toBe('20,8 A en total, breaker de 30 A');
    expect(valor('Inversor')).toContain('240 V entre las dos fases');
  });

  it('escoge la guía según tenga batería o trabaje sin red', () => {
    expect(instalacionFv(p())!.guia).toBe('solar-red');
    expect(instalacionFv(con({ bateria: BATERIA_INICIAL }))!.guia).toBe('solar-hibrido');
    expect(instalacionFv(con({ bateria: BATERIA_INICIAL, aislado: true }))!.guia).toBe('solar-aislado');
  });

  it('sin paneles no ofrece guía', () => {
    const x = p();
    expect(instalacionFv({ ...x, pv: { ...pvDe(x), targetKwp: 0 } })).toBeUndefined();
  });
});
