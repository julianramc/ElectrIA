import { describe, expect, it } from 'vitest';
import { desnudo, DESNUDOS } from './conductoresDesnudos';
import { anguloMaximo, catalogo, columnaDe, elegir, empotramiento_m, estructurasDe, estructurasDeRed, opcionesDeFin, opcionesDePaso, vanoDeCurva, type PuntoRed } from './estructuras';
import type { RedAerea, TramoRed } from './redAerea';
import { pedidoRed, RAMAL_EJEMPLO } from './redAereaProyecto';
import { EPM } from '../../norms/operadores';

const ESTRUCTURAS = estructurasDe(EPM), Raven = desnudo('Raven')!;
const punto = (x: Partial<PuntoRed> = {}): PuntoRed => ({ disposicion: 'delta', cable: 'ninguno', conductor: Raven, angulo_deg: 0, vanoViento_m: 100, vanoMayor_m: 100, terreno: 'plano', ...x });
const red = (tramos: TramoRed[], x: Partial<RedAerea> = {}): RedAerea => ({ ...pedidoRed(undefined, EPM), tramos, ...x });
const que = (p: PuntoRed) => { const o = elegir(opcionesDePaso(p, EPM)); return o && `${o.estructura.codigo} ${o.montaje} ${o.cabe}`; };

describe('tablas de estructuras de EPM', () => {
  it('trae 13 de paso y 5 terminales, con curvas que no crecen al girar más, salvo donde la norma lo dice', () => {
    expect(ESTRUCTURAS.filter((e) => e.montajes)).toHaveLength(13);
    expect(ESTRUCTURAS.filter((e) => e.terminales)).toHaveLength(5);
    const suben = new Set<string>();
    for (const e of ESTRUCTURAS) for (const m of e.montajes ?? []) for (const curva of Object.values(m.curvas)) curva.forEach(([a, v], i) => { if (!i) return; expect(a, `${e.codigo} ${m.id}`).toBeGreaterThan(curva[i - 1][0]); if (v > curva[i - 1][1]) suben.add(e.codigo); });
    // La hache de retención aguanta más con un giro pequeño, porque la retenida trabaja (NC-RA2-532, tablas 9 a 11), y la de
    // ángulo en delta sube de 4° a 5° (NC-RA2-122, tablas 9 a 12).
    expect([...suben]).toEqual(['NC-RA2-122', 'NC-RA2-532']);
  });
  it('un conductor más grueso nunca acepta más vano en la misma estructura', () => {
    // Las hache traen también el 336,4, que EPM tensa menos (12 % contra 17,5 % de la rotura, GM-12 tabla 5) y por eso llega más lejos.
    for (const e of ESTRUCTURAS) for (const m of e.montajes ?? []) { const cs = Object.entries(m.curvas).filter(([c]) => c !== 'Linnet'); for (let i = 1; i < cs.length; i++) for (const a of [5, 8]) expect(vanoDeCurva(cs[i][1], a), `${e.codigo} ${m.id} ${cs[i][0]} ${a}°`).toBeLessThanOrEqual(vanoDeCurva(cs[i - 1][1], a)); }
  });
  it('cada conductor toma su columna, la que manda EPM o ninguna', () => {
    const curvas = ESTRUCTURAS[0].montajes![0].curvas, col = (c: string) => columnaDe(desnudo(c)!, curvas, EPM);
    // NC-RA2-111, nota 8: el 2 AWG va con la curva del 1/0. Tabla 1: 123,3 kcmil equivale a 1/0.
    expect([col('Sparrow'), col('Raven'), col('Azusa'), col('Butte'), col('Pigeon')]).toEqual(['Raven', 'Raven', 'Raven', 'Waxwing', 'Penguin']);
    expect([col('Hawk'), col('Partridge'), col('Linnet')]).toEqual([undefined, undefined, undefined]);
    expect(columnaDe(desnudo('Linnet')!, ESTRUCTURAS.find((e) => e.codigo === 'NC-RA2-511')!.montajes![0].curvas, EPM)).toBe('Linnet');
    expect(DESNUDOS.filter((d) => columnaDe(d, curvas, EPM)).length).toBe(12);
  });
});

describe('curva de utilización', () => {
  const curva = ESTRUCTURAS[0].montajes![0].curvas.Raven;
  it('da los puntos de la tabla y va recta entre ellos', () => {
    // NC-RA2-111, tabla 7, Raven: 185 m a 3° y 150 m a 4°.
    expect(vanoDeCurva(curva, 3)).toBe(185);
    expect(vanoDeCurva(curva, 3.5)).toBeCloseTo(167.5, 6);
    expect(vanoDeCurva(curva, 5)).toBe(120);
  });
  it('pasado el último ángulo no sirve ningún vano', () => { expect(vanoDeCurva(curva, 5.1)).toBe(0); });
  it('dice hasta qué ángulo llega un vano', () => {
    expect(anguloMaximo(curva, 100)).toBe(5);
    expect(anguloMaximo(curva, 167.5)).toBeCloseTo(3.5, 6);
    expect(anguloMaximo(curva, 300)).toBeUndefined();
  });
});

describe('escoger la estructura', () => {
  it('va de la más sencilla a la más fuerte cuando crece el ángulo', () => {
    // Raven con 100 m, sin neutro: suspensión hasta 5°, ángulo y retención después (tablas de NC-RA2-111, 122 y 133).
    expect(que(punto())).toBe('NC-RA2-111 c true');
    expect(que(punto({ angulo_deg: 5 }))).toBe('NC-RA2-111 c true');
    expect(que(punto({ angulo_deg: 8 }))).toMatch(/^NC-RA2-122 . true$/);
    expect(que(punto({ angulo_deg: 27 }))).toBe('NC-RA2-133 a true');
    expect(que(punto({ angulo_deg: 60 }))).toMatch(/false$/);
  });
  it('en terreno plano manda la flecha: 140 m en delta', () => {
    const [o] = opcionesDePaso(punto({ vanoViento_m: 150, vanoMayor_m: 150 }), EPM);
    expect([o.limite_m, o.motivo, o.cabe]).toEqual([140, 'flecha', false]);
    // En ondulado manda la separación entre fases, 250 m, igual que la curva a 0°.
    expect(opcionesDePaso(punto({ vanoViento_m: 150, vanoMayor_m: 150, terreno: 'ondulado' }), EPM)[0]).toMatchObject({ limite_m: 250, cabe: true });
  });
  it('en terreno plano el vano peso nunca limita antes que la curva o la flecha', () => {
    for (const e of ESTRUCTURAS) for (const m of e.montajes ?? []) for (const [c, curva] of Object.entries(m.curvas)) expect(m.peso_m[c] ?? Infinity, `${e.codigo} ${m.id} ${c}`).toBeGreaterThanOrEqual(Math.min(m.plano_m, ...[Math.max(...curva.map(([, v]) => v))]));
  });
  it('el vano viento promedia los dos lados, pero la flecha mira el más largo', () => {
    expect(opcionesDePaso(punto({ vanoViento_m: 120, vanoMayor_m: 160 }), EPM)[0].cabe).toBe(false);
  });
  it('el terminal sale de los puntos de diseño', () => {
    // NC-RA2-244: el 4/0 en el montaje a llega a 56 m; el b, con poste auxiliar, a 65 m.
    const p = { disposicion: 'semibandera' as const, cable: 'ninguno' as const, conductor: desnudo('Penguin')!, terreno: 'plano' as const };
    expect(elegir(opcionesDeFin({ ...p, vanoMayor_m: 50 }, EPM))).toMatchObject({ montaje: 'a', cabe: true, terminal: { vano_m: 56, cable_pulg: '3/8', angulo_deg: 40 } });
    expect(elegir(opcionesDeFin({ ...p, vanoMayor_m: 60 }, EPM))).toMatchObject({ montaje: 'b', cabe: true, auxiliar: { alto_m: 8, carga_kgf: 1050 } });
    expect(elegir(opcionesDeFin({ ...p, vanoMayor_m: 80 }, EPM))).toMatchObject({ montaje: 'b', cabe: false, limite_m: 65 });
  });
  it('entierra el poste la décima parte más 60 cm', () => { expect([empotramiento_m(12, EPM), empotramiento_m(10, EPM)].map((x) => +x.toFixed(3))).toEqual([1.8, 1.6]); });
});

describe('estructuras de una red', () => {
  it('cuenta los postes de un tramo recto con su terminal', () => {
    const { valor: v } = estructurasDeRed(red([{ id: '1', longitud_m: 1000, carga_kVA: 100 }], { cable: 'ninguno' }), EPM);
    expect(v!.vanos['1']).toEqual({ cantidad: 10, largo_m: 100 });
    expect(v!.resumen).toEqual([
      { codigo: 'NC-RA2-111', montaje: 'c', configuracion: 'suspension', cantidad: 9, postes: 9, poste: '12 m y 750 kgf', retenidas: 0 },
      { codigo: 'NC-RA2-144', montaje: 'a', configuracion: 'terminal', cantidad: 1, postes: 1, poste: '12 m y 1.350 kgf', retenidas: 2 }
    ]);
    expect([v!.postes, v!.retenidas, v!.tierras, v!.estado]).toEqual([10, 2, 0, 'cumple']);
  });
  it('con neutro pone a tierra cada 3 apoyos y el terminal', () => {
    // 9 en línea: 3 puestas a tierra, y la del final.
    expect(estructurasDeRed(red([{ id: '1', longitud_m: 1000, carga_kVA: 100 }], { cable: 'neutro' }), EPM).valor!.tierras).toBe(4);
  });
  it('donde la línea gira usa el ángulo y el promedio de los dos vanos', () => {
    const { valor: v } = estructurasDeRed(red([{ id: '1', longitud_m: 200, carga_kVA: 0, angulo_deg: 15 }, { id: '2', desde: '1', longitud_m: 120, carga_kVA: 75, vano_m: 60 }], { cable: 'ninguno' }), EPM);
    const giro = v!.apoyos.find((a) => a.tramo === '1' && a.lugar === 'fin')!;
    expect(giro).toMatchObject({ angulo_deg: 15, vanoViento_m: 80, estado: 'cumple' });
    expect(giro.opcion).toMatchObject({ montaje: 'a', retenidas: 1, estructura: { codigo: 'NC-RA2-122' } });
  });
  it('un ramal monofásico sale con un terminal vertical en el mismo poste', () => {
    const { valor: v, advertencias } = estructurasDeRed(red([{ id: '1', longitud_m: 100, carga_kVA: 0 }, { id: '2', desde: '1', longitud_m: 100, carga_kVA: 45 }, { id: '3', desde: '1', longitud_m: 80, carga_kVA: 15, sistema: 'monofasica', conductor: 'Sparrow' }]), EPM);
    expect(v!.apoyos.filter((a) => a.lugar === 'derivacion').map((a) => a.opcion!.estructura.codigo)).toEqual(['NC-RA3-444']);
    expect(v!.postes).toBe(3);
    expect(advertencias.join(' ')).toMatch(/derivaciones se toman como un terminal/);
  });
  it('dice el vano que sí sirve cuando el pedido es muy largo', () => {
    const { valor: v, advertencias } = estructurasDeRed(red([{ id: '1', longitud_m: 400, carga_kVA: 45, vano_m: 200 }], { cable: 'ninguno' }), EPM);
    expect(v!.estado).toBe('no-cumple');
    expect(advertencias[0]).toBe('Para los apoyos en línea del tramo 1, el vano más largo que sirve es 140 m, por la flecha en terreno plano.');
  });
  it('propone repartir un giro que ninguna aguanta, y avisa del cambio de conductor', () => {
    const { advertencias } = estructurasDeRed(red([{ id: '1', longitud_m: 100, carga_kVA: 0, angulo_deg: 80 }, { id: '2', desde: '1', longitud_m: 100, carga_kVA: 45, conductor: 'Quail' }]), EPM);
    expect(advertencias.join(' ')).toMatch(/cambia el conductor/);
    expect(advertencias.join(' ')).toMatch(/Ninguna estructura aguanta 80° en el final del tramo 1/);
  });
  it('sin vano escrito no pasa del que acepta la estructura: 80 m en hache con neutro', () => {
    expect(estructurasDeRed(red([{ id: '1', longitud_m: 400, carga_kVA: 45 }], { disposicion: 'hache', cable: 'neutro' }), EPM).valor!.vanos['1']).toEqual({ cantidad: 5, largo_m: 80 });
  });
  it('el ramal de ejemplo sale completo y cumple', () => {
    const { valor: v } = estructurasDeRed(pedidoRed(RAMAL_EJEMPLO, EPM), EPM);
    expect(v!.estado).toBe('cumple');
    // El ramal monofásico parte de 90 m, lo que acepta el terminal vertical: 800 m en 9 vanos.
    expect(v!.vanos['4'].cantidad).toBe(9);
    expect(v!.resumen.map((x) => `${x.cantidad} ${x.codigo}`)).toEqual(['29 NC-RA2-111', '1 NC-RA2-122', '2 NC-RA3-444', '1 NC-RA2-133', '1 NC-RA2-144', '8 NC-RA3-411']);
    expect(v!.postes).toBe(12 + 9 + 11 + 9);
  });
  it('el catálogo dice el vano y el ángulo de cada montaje', () => {
    const c = catalogo(Raven, 100, 'plano', EPM);
    expect(c).toHaveLength(18);
    // NC-RA2-111, tabla 9: 120 m a 2° y 96 m a 3°; 100 m caen en 2,8°.
    expect(c[0].montajes[2]).toEqual({ id: 'd', cables: ['neutro'], retenidas: 0, limite_m: 140, angulo_deg: expect.closeTo(2.833, 3) });
    expect(catalogo(desnudo('Hawk')!, 100, 'plano', EPM)).toEqual([]);
  });
  it('lo que EPM no trae queda por revisar', () => {
    expect(estructurasDeRed(red([{ id: '1', longitud_m: 100, carga_kVA: 45 }], { sistema: 'bifasica' }), EPM).valor!.estado).toBe('revisar');
    expect(estructurasDeRed(red([{ id: '1', longitud_m: 100, carga_kVA: 45 }], { conductor: 'Hawk' }), EPM).valor!.estado).toBe('revisar');
    expect(estructurasDeRed(red([]), EPM).valor).toBeNull();
  });
});
