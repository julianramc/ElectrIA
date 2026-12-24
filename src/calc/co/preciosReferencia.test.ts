// Los valores esperados salen a mano de los precios de src/data/precios-co.json, y el contraste, de la lista oficial de Boyacá.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import P from '../../data/precios-co.json';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { Project } from '../../types';
import { buildBom } from '../bom';
import { setPerfil } from '../perfilActivo';
import { avisoVigencia, etiquetaOrigen, precioReferencia, textoOrigen, valorHora } from './preciosReferencia';

const de = (key: string, x: Partial<Parameters<typeof precioReferencia>[0]> = {}, o = {}) => precioReferencia({ key, description: '', ...x }, o).valor;
const suministro = (key: string, x = {}, o = {}) => de(key, x, o)?.suministro;

describe('valor de la hora', () => {
  // (1.927.746 + 294.254) / 30 / 8 = 9.258,33; con prestaciones, por 1,7281 = 15.999,33; oficial por 1,8 y ayudante por 1,2.
  it('sale del salario mínimo de 2027, las prestaciones y el factor del oficio', () => {
    const r = valorHora();
    expect(r.valor.oficial).toBeCloseTo(28_798.8, 0);
    expect(r.valor.ayudante).toBeCloseTo(19_199.2, 0);
    expect(r.referencias[0].norma).toBe('Decreto 1985 de 2026');
  });
});

describe('precio de referencia', () => {
  it('si una tienda lo publica, es ese, con su fuente y su fecha', () => {
    const s = suministro('wire-conductor:3.31')!;
    expect(s).toMatchObject({ valor: 2700, origen: 'publicado', iva: 'incluido' });
    expect(s.fuentes[0]).toMatchObject({ nombre: 'Electrificadora Capital', fecha: '2026-12-24' });
    expect(suministro('conduit:pvc40:16')?.valor).toBe(2226); // tubo de 3 m a 6.678
    expect(suministro('co-varilla:2.4:15.9')).toMatchObject({ valor: 141_526, origen: 'publicado' }); // 59.600 + 7.551 + 74.375
  });
  it('si no, lo estima y dice cómo', () => {
    // 3 AWG, entre 4 y 2 AWG: 16.750 + (22.727 − 16.750) · (26,67 − 21,15) / (33,62 − 21,15) = 19.395,8.
    expect(suministro('wire-conductor:26.67')).toMatchObject({ valor: 19_400, origen: 'estimado' });
    expect(suministro('wire-conductor:26.67')!.detalle).toContain('entre el de 4 AWG ($ 16.750) y el de 2 AWG ($ 22.727)');
    expect(suministro('mcb:C:25:1P:10')).toMatchObject({ valor: 17_350, origen: 'estimado' }); // el de 30 A
    expect(suministro('gen:300')!.valor).toBeCloseTo(93_000_000 * 2 ** 0.6, -2); // el doble de 150 kVA
  });
  it('lo que no tiene de dónde salir queda sin precio, y lo dice', () => {
    expect(suministro('ats:100:open:AC-33')).toBeUndefined();
    expect(suministro('gen:2000')).toBeUndefined(); // más de cuatro veces la mayor con precio
    expect(suministro('panel:MDB:800:-:Cu:-:-', { datosPrecio: { polos: 24, corriente_A: 800 } })).toBeUndefined();
    expect(precioReferencia({ key: 'ats:100:open:AC-33', description: '' }).advertencias[0]).toContain('Pide una cotización');
    expect(de('manual:x')).toBeNull();
  });
  it('el tablero va por polos y fases', () => {
    const t = (polos: number, trifilar: boolean, corriente_A = 100) => suministro('panel:DB:100:-:Cu:-:-', { datosPrecio: { polos, trifilar, corriente_A } });
    expect(t(10, true)).toMatchObject({ valor: 99_300, origen: 'publicado' });
    expect(t(18, false)).toMatchObject({ valor: 154_750, origen: 'publicado' });
    expect(t(18, true)).toMatchObject({ valor: 154_750, origen: 'estimado' }); // no hay bifásico de 18
    expect(t(24, false, 200)).toMatchObject({ valor: 313_630, origen: 'publicado' }); // con espacio para totalizador
  });
  it('la instalación siempre es estimada', () => {
    // 0,2 h por polo · (28.798,8 + 19.199,2) = 9.599,6 por polo.
    expect(de('mcb:C:20:1P:10')?.instalacion).toMatchObject({ valor: 9600, origen: 'estimado', iva: 'no aplica' });
    expect(de('mcb:C:20:3P:10')?.instalacion?.valor).toBe(28_800);
    for (const [k] of P.contraste.filas as [string, number][]) expect(de(k)?.instalacion?.origen).toBe('estimado');
  });
  it('con el IVA sobre todo, el material va sin IVA; lo que la ley excluye queda igual', () => {
    expect(suministro('wire-conductor:3.31', {}, { sinIva: true })).toMatchObject({ valor: 2269, iva: 'descontado' }); // 2.700 / 1,19
    expect(suministro('pv-module:550:x', {}, { sinIva: true })).toMatchObject({ valor: 550_000, iva: 'excluido' });
    expect(de('wire-conductor:3.31', {}, { sinIva: true })?.instalacion?.valor).toBe(de('wire-conductor:3.31')?.instalacion?.valor);
  });
  it('dice de dónde sale cada parte', () => {
    const r = de('mcb:C:20:1P:10')!;
    expect(etiquetaOrigen(r)).toBe('Suministro publicado, instalación estimada');
    expect(textoOrigen(r)[0]).toMatch(/^Suministro publicado\. Interruptor enchufable de 1 polo, 20 A\. Electrificadora Capital, Legrand, 24 .* 2026, con IVA\.$/);
    expect(textoOrigen(r)[1]).toContain('lista oficial de Boyacá');
  });
  it('avisa cuando los precios ya están viejos', () => {
    expect(avisoVigencia(new Date('2027-03-01'))).toBeUndefined();
    expect(avisoVigencia(new Date('2027-09-01'))).toContain('más de seis meses');
  });
});

describe('contraste con la lista oficial de Boyacá', () => {
  // Costo directo instalado de la Resolución 0033 de 2026. El tubo oficial es DB, más barato que el cédula 40.
  it.each(P.contraste.filas as [string, number][])('%s queda cerca', (clave, oficial) => {
    const r = de(clave)!, total = r.suministro!.valor + r.instalacion!.valor;
    expect(Math.abs(total / oficial - 1)).toBeLessThan(clave.startsWith('conduit:pvc') ? 0.55 : 0.2);
  });
});

describe('datos de los precios', () => {
  it('cada precio tiene fuente con enlace, fecha e IVA', () => {
    const fuentes = P.fuentes as Record<string, { url: string; fecha: string; iva: string }>;
    for (const t of Object.values(P.tablas)) for (const f of t.filas as unknown as [unknown, number, string?][]) {
      const x = fuentes[f[2] ?? t.fuente];
      expect(f[1]).toBeGreaterThan(0);
      expect(x.url).toMatch(/^https:\/\//);
      expect(x.fecha).toMatch(/^2026-\d\d-\d\d$/);
      expect(['incluido', 'excluido']).toContain(x.iva);
    }
  });
});

describe('la vivienda de ejemplo', () => {
  let p: Project;
  beforeAll(() => { p = viviendaEjemplo(); });
  afterAll(() => setPerfil(undefined));
  it('todos sus ítems tienen suministro e instalación', () => {
    const sin = buildBom(p).filter((x) => { const r = precioReferencia(x).valor; return !r?.suministro || !r.instalacion; });
    expect(sin.map((x) => x.key)).toEqual([]);
  });
});
