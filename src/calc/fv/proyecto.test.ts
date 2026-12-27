import { afterEach, describe, expect, it } from 'vitest';
import { cargarCiudad } from '../../data/radiacion';
import { sampleProject } from '../../data/sampleProject';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import { memoria } from '../../docs/memoria';
import { buildPvReportHtml } from '../../docs/upsSolarReport';
import { pvToSld } from '../../model/pvFeeder';
import type { Project } from '../../types';
import { buildBom } from '../bom';
import { calibreDe } from '../co/cables';
import { setPerfil } from '../perfilActivo';
import { acConnection, PV_DEFAULTS, sizePv, type PvSystem } from '../solar';
import referencia from './medellin.anual.json';
import { BATERIA_INICIAL } from './bateria';
import type { AlmacenamientoFv } from './flujos';
import { costoSolarDelPresupuesto } from './costoPresupuesto';
import { disenoFv } from './proyecto';

const MEDELLIN = await cargarCiudad('medellin');
const casa = (): Project => { const p = viviendaEjemplo(); setPerfil(p.perfil); return p; };
/** 5 kWp justos (10 × 500 W) con el inversor de la referencia de pvlib. */
const cincoKwp = (x: Partial<PvSystem> = {}): Project => {
  const p = casa(), { pv } = disenoFv(p);
  return { ...p, radiacion: MEDELLIN, pv: { ...pv, targetKwp: 5, panel: { ...pv.panel, pmaxW: 500 }, ...x } };
};
afterEach(() => setPerfil(undefined));

describe('punto de partida de la vivienda 120/240 V', () => {
  it('propone 5 kWp con inversor monofásico de 5 kW, sin tarifa ni factor de emisión inventados', () => {
    const { pv, r, anio, hayEnergia } = disenoFv(casa());
    expect([pv.targetKwp, pv.inverter.acKw, pv.inverter.phases, pv.tariff, pv.gridKgPerKwh]).toEqual([5, 5, 1, undefined, 0]);
    expect(r.kwp).toBeGreaterThanOrEqual(5);
    expect([anio, hayEnergia]).toEqual([undefined, false]);
  });
  it('toma las temperaturas del sitio de los datos de Medellín', () => {
    // Mínima, máxima y media diurna del archivo de la NSRDB (medellin.json, columna de temperatura).
    const { pv } = disenoFv({ ...casa(), radiacion: MEDELLIN }), t = [pv.tMinC, pv.tAvgC, pv.tMaxC];
    expect(t).toEqual([...t].sort((a, b) => a - b));
    expect(pv.tMinC).toBeLessThan(15);
    expect(pv.tMaxC).toBeLessThan(35);
  });
  it('sin sitio no dimensiona por energía con horas de sol de otra parte', () => {
    const p = casa(), r = disenoFv({ ...p, pv: { ...disenoFv(p).pv, mode: 'energy', dailyKwh: 20 } }).r;
    expect([r.panels, r.status]).toEqual([0, 'bad']);
    expect(r.notes.join()).toContain('Radiación del sitio');
  });
});

describe('energía del proyecto', () => {
  it('5 kWp en Medellín dan lo mismo que pvlib', () => {
    const { r, anio } = disenoFv(cincoKwp());
    expect([r.panels, r.kwp, r.inverters]).toEqual([10, 5, 1]);
    expect(anio!.valor!.ac_kWh / referencia.sur10.ac_kWh).toBeCloseTo(1, 8); // 6.612,8 kWh
    expect(r.annualKwh).toBe(anio!.valor!.ac_kWh);
  });
  it('por energía diaria pone los paneles que la cubren, y uno menos no alcanza', () => {
    const { r } = disenoFv(cincoKwp({ mode: 'energy', dailyKwh: 18 }));
    // 6.612,8 kWh / 365 / 10 paneles = 1,812 kWh al día por panel: hacen falta 10.
    expect(r.panels).toBe(10);
    expect(r.dailyKwh).toBeGreaterThanOrEqual(18);
  });
  it('con tarifa y factor de emisión escritos calcula ahorro y CO₂', () => {
    const { r } = disenoFv(cincoKwp({ tariff: 1000, gridKgPerKwh: 0.2 }));
    expect(r.savings! / (referencia.sur10.ac_kWh * 1000)).toBeCloseTo(1, 8);
    expect(r.co2Tonnes).toBeCloseTo((referencia.sur10.ac_kWh * 0.2) / 1000, 6);
  });
  it('un proyecto IEC sin datos del sitio queda como estaba', () => {
    expect(disenoFv(sampleProject).r).toEqual(sizePv({ ...PV_DEFAULTS, ...sampleProject.pv }, sampleProject.voltageV));
  });
  it('el reporte lleva el sitio, la energía de cada mes y las pérdidas, sin horas de sol pico', () => {
    const p = cincoKwp(), { pv, r, anio } = disenoFv(p), html = buildPvReportHtml(p, pv, r, anio);
    for (const t of ['Medellín', '6.613 kWh al año', 'Suciedad 2,0 %', 'Ene', '240 V entre las dos fases']) expect(html).toContain(t);
    expect(html).not.toMatch(/Peak sun hours|phase not set/);
  });
});

describe('consumo y batería del proyecto', () => {
  const con = (x: Partial<AlmacenamientoFv> = {}, pv: Partial<PvSystem> = {}) => cincoKwp({ ...pv, almacenamiento: { consumo: { mensual_kWh: 300 }, ...x } });
  it('sin el consumo escrito no hay reparto', () => {
    expect(disenoFv(cincoKwp()).flujos).toBeUndefined();
    expect(disenoFv(con({ consumo: { mensual_kWh: 0 } })).flujos).toBeUndefined();
  });
  it('el ahorro cuenta solo lo que se deja de comprar, y sin red no hay ahorro', () => {
    const { r, flujos } = disenoFv(con({}, { tariff: 1000 })), v = flujos!.valor!;
    expect(r.savings).toBeCloseTo((3600 - v.falta_kWh) * 1000, 3);
    expect(r.savings!).toBeLessThan(referencia.sur10.ac_kWh * 1000);
    expect(disenoFv(con({ aislado: true, bateria: BATERIA_INICIAL }, { tariff: 1000 })).r.savings).toBeUndefined();
  });
  it('el reporte y las cantidades llevan la batería', () => {
    const p = con({ bateria: BATERIA_INICIAL }), { pv, r, anio, flujos } = disenoFv(p), html = buildPvReportHtml(p, pv, r, anio, flujos);
    for (const t of ['Consumo y batería', '12,5 kWh y 5,0 kW', 'Universidad Distrital', 'Energía de la red en cada mes']) expect(html).toContain(t);
    expect(buildBom(p).filter((x) => x.key.startsWith('pv-battery:')).map((x) => x.qty)).toEqual([1]);
    expect(buildBom(con()).some((x) => x.key.startsWith('pv-battery:'))).toBe(false);
  });
});

describe('excedentes del proyecto (CREG 174)', () => {
  const con = (x: Partial<PvSystem> = {}) => cincoKwp({ almacenamiento: { consumo: { mensual_kWh: 300 } }, tarifaCreg: { cuv_COPkWh: 900, cv_COPkWh: 100, bolsa_COPkWh: 300 }, ...x });
  it('liquida los doce meses y el ahorro es el de la factura', () => {
    const { r, flujos, liquidacion } = disenoFv(con()), f = flujos!.valor!, v = liquidacion!.valor!;
    // Todos los meses entrega más de lo que compra: el crédito es todo lo comprado y el resto se vende.
    // Ahorro = 3.600 · 900 − comprado · 100 + (entregado − comprado) · 300
    expect(f.mensualSobra_kWh.every((x, i) => x > f.mensualFalta_kWh[i])).toBe(true);
    expect(v.credito_kWh).toBeCloseTo(f.falta_kWh, 6);
    expect(v.ahorro_COP).toBeCloseTo(3600 * 900 - f.falta_kWh * 100 + (f.sobra_kWh - f.falta_kWh) * 300, 3);
    expect(r.savings).toBe(v.ahorro_COP);
  });
  it('la tarifa que ya tenía un proyecto se conserva como CUv, y lo que falta se dice', () => {
    const { liquidacion } = disenoFv(con({ tariff: 850, tarifaCreg: undefined }));
    expect(liquidacion!.valor).toBeNull();
    expect(liquidacion!.advertencias[0]).toContain('Cv');
    expect(disenoFv(con({ tariff: 850, tarifaCreg: { cv_COPkWh: 100, bolsa_COPkWh: 300 } })).liquidacion!.valor!.sinSolar_COP).toBeCloseTo(3600 * 850, 6);
  });
  it('no aplica sin red ni fuera de Colombia', () => {
    expect(disenoFv(con({ almacenamiento: { consumo: { mensual_kWh: 300 }, aislado: true, bateria: BATERIA_INICIAL } })).liquidacion).toBeUndefined();
    expect(disenoFv({ ...sampleProject, radiacion: MEDELLIN, pv: con().pv }).liquidacion).toBeUndefined();
  });
  it('el reporte trae la liquidación con su tarifa', () => {
    const p = con({ tarifaCreg: { cuv_COPkWh: 900, cv_COPkWh: 100, bolsa_COPkWh: 300, mes: 'EPM, diciembre de 2026' } }), { pv, r, anio, flujos, liquidacion } = disenoFv(p);
    const html = buildPvReportHtml(p, pv, r, anio, flujos, liquidacion);
    for (const t of ['CUv 900,00', 'EPM, diciembre de 2026', 'Resolución CREG 174 de 2021', 'a favor']) expect(html).toContain(t);
  });
});

describe('si el sistema del proyecto se paga', () => {
  const con = (finanzas?: PvSystem['finanzas'], x: Partial<PvSystem> = {}) => cincoKwp({ almacenamiento: { consumo: { mensual_kWh: 300 } }, tarifaCreg: { cuv_COPkWh: 900, cv_COPkWh: 100, bolsa_COPkWh: 300 }, finanzas, ...x });
  it('toma el ahorro de la liquidación CREG 174, sin desgaste ni alzas en el primer año', () => {
    const { liquidacion, finanzas } = disenoFv(con({ inversion_COP: 20e6 }));
    expect(finanzas!.valor!.flujo_COP.slice(0, 2)).toEqual([-20e6, liquidacion!.valor!.ahorro_COP]);
    expect(finanzas!.valor!.flujo_COP).toHaveLength(26);
  });
  it('un ahorro escrito a mano manda, también en un sistema sin red', () => {
    expect(disenoFv(con({ inversion_COP: 20e6, ahorro_COP: 3e6 })).finanzas!.valor!.flujo_COP[1]).toBe(3e6);
    expect(disenoFv(con({ inversion_COP: 20e6, ahorro_COP: 3e6 }, { almacenamiento: { consumo: { mensual_kWh: 300 }, aislado: true, bateria: BATERIA_INICIAL } })).finanzas!.valor!.flujo_COP[1]).toBe(3e6);
  });
  it('sin costo escrito, o fuera de Colombia, no hay análisis', () => {
    expect(disenoFv(con()).finanzas).toBeUndefined();
    expect(disenoFv({ ...sampleProject, radiacion: MEDELLIN, pv: con({ inversion_COP: 20e6 }).pv }).finanzas).toBeUndefined();
  });
  it('trae del presupuesto solo los equipos solares, con su AIU, y cuenta los que no tienen precio', () => {
    const p = con(), clave = buildBom(p).find((x) => x.key.startsWith('pv-module'))!.key;
    expect(costoSolarDelPresupuesto(p)).toBeNull();
    // 10 paneles × 600.000 = 6 millones; con 10 % de administración, 6,6; y el 19 % de IVA, 1.254.000.
    const q: Project = { ...p, priceList: { id: 'x', name: 'x', rates: { [clave]: { rate: 600000, labour: 0 }, 'mcb:20': { rate: 1e6 } } } as unknown as Project['priceList'], boq: { aiu: { administracion_pct: 10, iva: 'total' } } as Project['boq'] };
    const c = costoSolarDelPresupuesto(q)!;
    expect([c.inversion_COP, c.iva_COP]).toEqual([6600000, 1254000]);
    expect(c.faltan).toBeGreaterThan(3);
  });
  it('el reporte y la memoria dicen lo mismo, con sus supuestos', () => {
    const p = con({ inversion_COP: 20e6, descuento_pct: 7, inversor_COP: 4e6, inversor_anios: 12, contribuyente: 'negocio', renta_pct: 35, incentivos: ['deduccion'], rentaLiquida_COP: 50e6 });
    const { pv, r, anio, flujos, liquidacion, finanzas } = disenoFv(p), anios = finanzas!.valor!.retorno_anios!.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const html = buildPvReportHtml(p, pv, r, anio, flujos, liquidacion, finanzas);
    for (const t of ['¿Se paga?', '$ 20.000.000 sin IVA', '$ 4.000.000 cada 12 años', 'Negocio con contabilidad, con renta del 35 %', 'Deducción de renta', 'Renta e incentivos', `<b>${anios} años</b>`]) expect(html).toContain(t);
    const c = memoria(p, { capitulos: ['solar'] }).capitulos[0];
    expect(c.calculos.find((x) => x.titulo === 'Análisis financiero')!.principal).toBe(`Se recupera en ${anios} años`);
    expect(c.tablas.find((x) => x.titulo === 'Flujo de caja')!.filas).toHaveLength(26);
  });
});

describe('conexión en 120/240 V trifilar', () => {
  it('5 kW entre las dos fases: 5000 / 240 = 20,83 A; × 1,25 = 26,04 A; interruptor de 30 A', () => {
    const { r } = disenoFv(cincoKwp());
    expect(r.acCurrentA).toBeCloseTo(20.8333, 3);
    expect(r.acBreakerRequiredA).toBeCloseTo(26.0417, 3);
    expect(r.acBreakerA).toBe(30);
  });
  it('en una sola fase va a 120 V: 41,67 A', () => {
    const p = cincoKwp({ acPhase: 'R' }), { pv, r } = disenoFv(p);
    expect(acConnection(pv, p.voltageV, p).volts).toBe(120);
    expect(r.acCurrentA).toBeCloseTo(41.6667, 3);
  });
  it('un inversor trifásico no sirve, y no se lleva al unifilar', () => {
    const p = cincoKwp(), pv = { ...p.pv!, inverter: { ...p.pv!.inverter, phases: 3 as const } }, { r } = disenoFv({ ...p, pv });
    expect(r.status).toBe('bad');
    expect(pvToSld(p, pv, r, p.boards[0].id)!.unresolved).toContain('trifásico');
  });
  it('al unifilar llega con 2 conductores, entre las dos fases', () => {
    const p = cincoKwp(), { pv, r } = disenoFv(p), res = pvToSld(p, pv, r, p.boards[0].id)!;
    expect(res.unresolved).toBeUndefined();
    expect([res.feeder.cores, res.feeder.phase, res.feeder.loadKw]).toEqual([2, 'RYB', 5]);
  });
  it('el unifilar pone el mismo interruptor de 30 A que la página: 125 % de la corriente (NTC 2050, 705.60(B))', () => {
    // Con la regla general, I ÷ 0,85 = 24,5 A, quedaba en 25 A: menos de los 26,04 A que pide la norma.
    const p = cincoKwp(), { pv, r } = disenoFv(p), { feeder } = pvToSld(p, pv, r, p.boards[0].id)!;
    expect(feeder.breakerRatingA).toBe(r.acBreakerA);
    expect(feeder.breakerRatingA).toBe(30);
    // El conductor también lleva al menos ese 125 %. 10 AWG de cobre: 30 A a 60 °C (tabla 310.15(B)(16)).
    expect(calibreDe(feeder.cableCsaMm2)!.calibre).toBe('10');
  });
});
