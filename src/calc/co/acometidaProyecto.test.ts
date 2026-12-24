import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { Project } from '../../types';
import { setPerfil } from '../perfilActivo';
import { evaluateFeeder } from '../electrical';
import { boardDemandKva } from '../sizing';
import { tramosDe } from './regulacionProyecto';
import { acometidaDeProyecto, cableDeAcometida, datosDeProyecto } from './acometidaProyecto';

describe('acometida de un proyecto', () => {
  let p: Project;
  beforeEach(() => { p = viviendaEjemplo(); });
  afterEach(() => setPerfil(undefined));

  it('toma del proyecto el servicio, las cargas, el cable y el cortocircuito', () => {
    const d = datosDeProyecto(p);
    expect(d).toMatchObject({ servicio: '1f3h', material: 'cobre', longitud_m: 12, ambiente_C: p.ambientC });
    expect(d.demanda_kVA).toBeCloseTo(boardDemandKva(p, 'MEDIDOR'), 2);
    // Los ocho circuitos suman 12.280 W: 800 + 700 + 1440 + 1440 + 1500 + 1500 + 3500 + 1400.
    expect(d.instalada_kVA).toBeCloseTo(12.28 / 0.95, 2);
    // 25 kVA al 3 % entregan 3,47 kA entre fases en sus bornes (tarea 3.2).
    expect(d.corto_kA).toBeGreaterThan(3.4);
  });
  it('la vivienda de ejemplo queda con medida directa y su cable alcanza', () => {
    const { resultado, cable, otraTension_V } = acometidaDeProyecto(p);
    expect(resultado.valor).toMatchObject({ estado: 'cumple', medida: { tipo: 'directa' } });
    expect(cable).toMatchObject({ calibre: cableDeAcometida(p)!.calibre, estado: 'cumple' });
    expect(otraTension_V).toBeUndefined();
  });
  it('dimensiona con la fase más cargada, como el resto de la app: 80 A y 3 AWG, no los 70 A de las fases parejas', () => {
    const { resultado } = acometidaDeProyecto(p), ib = evaluateFeeder(p, p.feeders.find((f) => f.id === 'ACOMETIDA')!).ib;
    expect(resultado.valor!.demanda_A).toBeCloseTo(ib, 1);
    expect(resultado.valor!.demanda_A).toBeGreaterThan((boardDemandKva(p, 'MEDIDOR') * 1000) / 240);
    expect(resultado.valor!.cable).toMatchObject({ proteccion_A: 80, calibre: '3' });
    expect(resultado.pasos[1].nombre).toBe('Corriente de la fase más cargada');
    // Casi la misma caída que da el motor de la app para ese cable, que suma el factor de potencia de cada circuito.
    expect(Math.abs(resultado.valor!.cable.caida_pct - tramosDe(p, p.feeders.find((f) => f.id === 'ACOMETIDA')!)[0].caida_pct)).toBeLessThan(0.02);
  });
  it('lo que la persona escribe manda sobre lo del proyecto', () => {
    const r = acometidaDeProyecto({ ...p, acometidaEpm: { demanda_kVA: 40, instalada_kVA: 45, longitud_m: undefined } });
    expect(r.resultado.valor).toMatchObject({ medida: { tipo: 'semidirecta' } });
    expect(r.resultado.valor!.demanda_A).toBeCloseTo(40000 / 240, 9);
    expect(r.cable!.estado).toBe('revisar');
  });
  it('avisa si el proyecto usa una tensión que EPM no entrega en baja tensión', () => {
    expect(acometidaDeProyecto({ ...p, supplySystem: undefined, voltageV: 480 }).otraTension_V).toBe(480);
    expect(acometidaDeProyecto({ ...p, supplySystem: undefined, voltageV: 208 }).otraTension_V).toBeUndefined();
  });
});
