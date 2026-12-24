import { describe, expect, it } from 'vitest';
import colores from '../norms/tables/retie-3-5-a.json';
import { montar } from '../equipos3d/montar';
import type { Elegido, Guia } from './tipos';
import { GUIAS } from '.';

/** Las guías las lee alguien que nunca lo ha hecho: un hilo que no llega a su punto o un paso que resalta algo que no existe
 * lo manda a conectar mal. Aquí no hay cálculos; los colores esperados salen de los instructivos que cita cada guía. */

const combinaciones = (g: Guia): Elegido[] => g.opciones.reduce<Elegido[]>((todas, o) => todas.flatMap((e) => o.valores.map((v) => ({ ...e, [o.id]: v.id }))), [{}]);
const casos = GUIAS.flatMap((g) => combinaciones(g).map((e) => ({ nombre: `${g.id} ${Object.values(e).join(' ')}`, g, e, c: g.armar(e) })));

describe.each(casos)('$nombre', ({ c }) => {
  const pasos = c.etapas.flatMap((e) => e.pasos);
  const { hilos, empalmes, aparatos } = c.esquema;

  it('cada paso resalta algo que está en el esquema', () => {
    const ids = [...hilos, ...empalmes].map((x) => x.id);
    for (const p of pasos) if (p.resalta) expect(p.resalta.some((r) => ids.includes(r)), p.id).toBe(true);
  });

  it('todos los hilos y empalmes se conectan en algún paso, en el orden de su número', () => {
    const pasoDe = (id: string) => pasos.findIndex((p) => p.resalta?.includes(id));
    for (const x of [...hilos, ...empalmes]) expect(pasoDe(x.id), x.id).toBeGreaterThanOrEqual(0);
    const orden = [...empalmes].sort((a, b) => a.numero - b.numero).map((e) => pasoDe(e.id));
    expect(orden).toEqual([...orden].sort((a, b) => a - b));
    expect(new Set(empalmes.map((e) => e.numero)).size).toBe(empalmes.length);
  });

  it('cada punta de un hilo llega a un aparato o a un empalme, salvo la tierra de las partes metálicas', () => {
    const enBorde = ([x, y]: [number, number]) => aparatos.some((a) => x >= a.x && x <= a.x + a.ancho && y >= a.y && y <= a.y + a.alto) || empalmes.some((e) => e.x === x && e.y === y);
    for (const h of hilos) if (h.id !== 'tierra-metal') for (const p of [h.puntos[0], h.puntos[h.puntos.length - 1]]) expect(enBorde(p), `${h.id} ${p}`).toBe(true);
  });

  it('la tierra es verde y nada más lo es (RETIE, Tabla 3.5.a)', () => {
    expect(colores.sistemas[0].tierraProteccion).toContain('verde');
    for (const h of hilos) expect(h.color === 'verde', h.id).toBe(h.id.startsWith('tierra'));
  });

  it('primero se quita la corriente y se mide, y la fase se conecta de última', () => {
    expect(pasos.slice(0, 3).map((p) => p.id)).toEqual(['probador', 'cortar', 'medir']);
    const conectar = pasos.filter((p) => p.resalta).map((p) => p.id);
    expect(conectar[0]).toBe('tierra');
    expect(conectar[conectar.length - 1]).toBe('fase');
  });

  it('el 3D arma sin bornes sueltos y dice lo mismo que el esquema plano: mismos hilos, colores y números', () => {
    const { montaje } = c;
    expect(montar(montaje).cables.size).toBe(montaje.cables.length);
    for (const h of hilos) expect(montaje.cables.find((x) => x.id === h.id)?.color, h.id).toBe(h.color);
    for (const x of montaje.cables) expect(pasos.some((p) => p.resalta?.includes(x.id)), x.id).toBe(true);
    const numeros = (l: { id: string; numero?: number }[]) => Object.fromEntries(l.flatMap((x) => (x.numero ? [[x.id, x.numero]] : [])));
    expect(numeros(montaje.piezas)).toEqual(numeros(empalmes));
  });

  it('al verlo funcionar, los cables y las piezas existen, y con el breaker abajo no pasa corriente', () => {
    const { piezas, cables, funciona } = c.montaje;
    if (!funciona) return;
    for (const e of combinaciones({ opciones: funciona.controles.map((x) => ({ ...x, valores: x.valores.map((v) => ({ ...v, ayuda: '' })) })) } as Guia)) {
      const s = funciona.ver(e);
      for (const id of s.conCorriente) expect(cables.some((x) => x.id === id), id).toBe(true);
      for (const id of [...s.encendidas, ...Object.keys(s.posiciones ?? {})]) expect(piezas.some((x) => x.id === id), id).toBe(true);
      // Por la tierra solo pasa corriente en una falla.
      expect(s.conCorriente.filter((id) => id.startsWith('tierra'))).toEqual([]);
      if (e.breaker === 'abajo') expect([s.conCorriente, s.encendidas]).toEqual([[], []]);
    }
  });

  it('no repite pasos y dice cuándo parar', () => {
    expect(new Set(pasos.map((p) => p.id)).size).toBe(pasos.length);
    expect(c.parar.length).toBeGreaterThan(2);
  });
});

describe('toma', () => {
  const g = GUIAS.find((x) => x.id === 'toma')!;
  const borne = (e: Elegido, id: string) => g.armar(e).montaje.cables.find((c) => c.id === id);

  it('negro al dorado, blanco al plateado y verde al verde (Leviton 5320), también en 3D', () => {
    for (const cables of ['tres', 'seis']) {
      const c = g.armar({ lugar: 'seco', cables }), al = (id: string) => c.etapas.flatMap((x) => x.pasos).find((p) => p.id === id)!.detalle;
      expect(al('fase')).toMatch(/negros? .*dorado/);
      expect(al('neutro')).toMatch(/blancos? .*plateado/);
      expect(al('tierra')).toMatch(/verdes? .*verde/);
    }
    const e = { lugar: 'seco', cables: 'tres' };
    expect([borne(e, 'fase')?.a, borne(e, 'neutro')?.de, borne(e, 'tierra')?.a]).toEqual(['toma.fase', 'toma.neutro', 'toma.tierra']);
  });

  it('cerca del agua va con GFCI, por LINE, y se prueba con TEST y RESET (RETIE 3.28.1 g; Leviton GFTA1)', () => {
    const c = g.armar({ lugar: 'agua', cables: 'seis' }), texto = JSON.stringify(c.etapas);
    expect(c.materiales[0]).toContain('GFCI');
    expect(texto).toContain('LINE');
    expect(texto).toContain('TEST');
    expect(c.referencias.some((r) => r.numeral === '3.28.1')).toBe(true);
    expect(c.montaje.funciona!.ver({ uso: 'fuga', breaker: 'arriba' }).conCorriente).toEqual([]);
  });
});

describe('luz con suiche', () => {
  const g = GUIAS.find((x) => x.id === 'suiche')!;
  const dos = g.armar({ sitios: 'dos' }).montaje;

  it('con dos conmutables, mover cualquiera siempre cambia la luz', () => {
    const luz = (s1: string, s2: string) => dos.funciona!.ver({ s1, s2, breaker: 'arriba' }).encendidas.length === 1;
    expect([luz('a', 'a'), luz('a', 'b'), luz('b', 'b'), luz('b', 'a')]).toEqual([true, false, true, false]);
  });

  it('la fase entra por un común, la lámpara sale del otro y el neutro no pasa por los suiches (Leviton 5603; RETIE 3.17.20 a y b)', () => {
    const c = Object.fromEntries(dos.cables.map((x) => [x.id, x]));
    expect([c.fase.a, c.salida.de]).toEqual(['suiche1.comun', 'suiche2.comun']);
    expect([c.neutro.de, c.neutro.a]).toEqual(['lampara.neutro', 'tablero.neutro']);
    const viajeros = ['viajero-1', 'viajero-2'].flatMap((id) => [c[id].de, c[id].a]);
    expect(new Set(viajeros)).toEqual(new Set(['suiche1.v1', 'suiche1.v2', 'suiche2.v1', 'suiche2.v2']));
  });
});

describe('ducha', () => {
  const g = GUIAS.find((x) => x.id === 'ducha')!;
  const cable = (e: Elegido, id: string) => g.armar(e).montaje.cables.find((c) => c.id === id)!;

  it('sin resistencia blindada lleva diferencial, y el neutro sale de él y no del barraje (RETIE 3.17.15 c; Square D HOM115GFI)', () => {
    const c = g.armar({ red: 'fn', resistencia: 'desnuda' });
    expect(c.materiales.join()).toContain('Breaker diferencial');
    expect(c.montaje.piezas.find((p) => p.id === 'tablero')?.opciones?.diferencial).toBe(true);
    expect(c.etapas.flatMap((x) => x.pasos).find((p) => p.id === 'neutro')?.cuidado).toContain('no al barraje');
    expect(c.montaje.funciona!.ver({ llave: 'fuga', breaker: 'arriba' })).toMatchObject({ conCorriente: [], posiciones: { tablero: 'abajo' } });
    expect(g.armar({ red: 'fn', resistencia: 'blindada' }).materiales.join()).not.toContain('diferencial');
  });

  it('se llena de agua antes de conectar la corriente (Lorenzetti; Truper 49491)', () => {
    const ids = g.armar({ red: 'fn', resistencia: 'desnuda' }).etapas.flatMap((x) => x.pasos).map((p) => p.id);
    expect(ids.indexOf('llenar')).toBeLessThan(ids.indexOf('subir'));
  });

  it('con dos fases no hay neutro, y el calibre es el de la NTC 2050: 10, 8 y 6 AWG con 30, 40 y 50 A', () => {
    expect(cable({ red: 'ff', resistencia: 'blindada' }, 'neutro')).toMatchObject({ color: 'azul', de: 'tablero.fase2' });
    const texto = g.armar({ red: 'fn', resistencia: 'desnuda' }).materiales.join();
    for (const x of ['10 AWG si el breaker es de 30 A', '8 AWG si el breaker es de 40 A', '6 AWG si el breaker es de 50 A']) expect(texto).toContain(x);
  });
});

describe('motor', () => {
  const g = GUIAS.find((x) => x.id === 'motor')!;
  const cables = (conexion: string) => Object.fromEntries(g.armar({ conexion }).montaje.cables.map((c) => [c.id, [c.de, c.a].map((x) => x.replace(/^motor\.(.*)p$/, '$1'))]));
  const puentes = (conexion: string) => Object.entries(cables(conexion)).filter(([id]) => id.startsWith('puente')).map(([, x]) => x.join('-'));

  it('en triángulo une U1-W2, V1-U2 y W1-V2; en estrella, W2-U2-V2 (Siemens 1LG0)', () => {
    expect(puentes('triangulo')).toEqual(['U1-W2', 'V1-U2', 'W1-V2']);
    expect(puentes('estrella')).toEqual(['W2-U2', 'U2-V2']);
  });

  it('las fases entran por 1, 3 y 5 y salen por 2, 4 y 6 a U1, V1 y W1, cada una con su color (RETIE, Tabla 3.5.a, 208 V)', () => {
    const c = cables('triangulo');
    expect([c.fase, c['fase-2'], c['fase-3']].map((x) => x[1])).toEqual(['guardamotor.1', 'guardamotor.3', 'guardamotor.5']);
    expect([c['salida-1'], c['salida-2'], c['salida-3']]).toEqual([['guardamotor.2', 'motor.U1'], ['guardamotor.4', 'motor.V1'], ['guardamotor.6', 'motor.W1']]);
    const color = (id: string) => g.armar({ conexion: 'triangulo' }).esquema.hilos.find((h) => h.id === id)?.color;
    const y208 = colores.sistemas.find((s) => s.id === '3fy-208-120')!.fases;
    expect(['fase', 'fase-2', 'fase-3'].map(color)).toEqual(y208);
    expect(['salida-1', 'salida-2', 'salida-3'].map(color)).toEqual(y208);
  });

  it('el monofásico pasa por los tres polos en serie y su neutro no toca el guardamotor (Siemens; RETIE 3.17.20)', () => {
    const c = cables('mono');
    expect([c.fase[1], ...c['serie-1'], ...c['serie-2'], c.salida[0]]).toEqual([1, 2, 3, 4, 5, 6].map((n) => `guardamotor.${n}`));
    expect(c.neutro).toEqual(['motor.N', 'tablero.neutro']);
  });

  it('trabado o apagado no le llega corriente, y avisa que no es para una primera vez', () => {
    const c = g.armar({ conexion: 'estrella' });
    for (const perilla of ['apagado', 'disparado']) expect(c.montaje.funciona!.ver({ perilla, breaker: 'arriba' })).toMatchObject({ conCorriente: [], encendidas: [] });
    expect(c.aviso).toContain('primera vez');
  });
});

describe('luz con fotocelda', () => {
  const g = GUIAS.find((x) => x.id === 'fotocelda')!;
  const color = (e: Elegido, id: string) => g.armar(e).esquema.hilos.find((h) => h.id === id)?.color;

  it('negro a la fase, blanco al neutro y rojo a la lámpara (Truper 47228 y 47229)', () => {
    const e = { red: 'fn', base: 'cables' };
    expect(['fase-base', 'neutro-base', 'salida-base'].map((id) => color(e, id))).toEqual(['negro', 'blanco', 'rojo']);
    expect(color(e, 'neutro')).toBe('blanco');
  });

  it('de noche la corriente sale por el rojo; de día no (así trabaja una fotocelda: Truper 47228)', () => {
    const { ver } = g.armar({ red: 'fn', base: 'cables' }).montaje.funciona!;
    expect(ver({ hora: 'dia', breaker: 'arriba' }).conCorriente).not.toContain('salida-base');
    const noche = ver({ hora: 'noche', breaker: 'arriba' });
    expect(noche.conCorriente).toEqual(expect.arrayContaining(['fase', 'fase-base', 'salida-base', 'salida-luz', 'neutro-luz', 'neutro']));
    expect(noche.encendidas).toEqual(['luminaria']);
  });

  it('con dos fases el blanco de la base va a la otra fase, y lo advierte (Intermatic K121: 208, 240 y 480 V)', () => {
    const e = { red: 'ff', base: 'cables' };
    expect(color(e, 'neutro-base')).toBe('blanco');
    expect(color(e, 'neutro')).toBe('azul');
    expect(g.armar(e).etapas.flatMap((x) => x.pasos).find((p) => p.id === 'neutro')?.cuidado).toContain('lleva corriente');
  });

  it('en los tres casos se ve una luminaria de alumbrado público, con lo que cada una lleva encima', () => {
    const encima = Object.fromEntries(['cables', 'luminaria', 'integrada'].map((base) => [base, g.armar({ red: 'fn', base }).montaje.piezas.filter((p) => p.id === 'luminaria').map((p) => [p.tipo, p.opciones?.fotocelda])]));
    expect(encima).toEqual({ cables: [['luminariaVial', 'aparte']], luminaria: [['luminariaVial', 'base']], integrada: [['luminariaVial', 'sensor']] });
  });

  it('con el sensor integrado son tres cables: café a la fase, azul al neutro y sin fotocelda aparte (Truper 45862 y 29937, Macroled Lumax)', () => {
    const e = { red: 'fn', base: 'integrada' }, c = g.armar(e);
    expect(['fase-luz', 'neutro-luz', 'tierra-luz'].map((id) => color(e, id))).toEqual(['cafe', 'azul', 'verde']);
    expect(['fase', 'neutro'].map((id) => color(e, id))).toEqual(['negro', 'blanco']);
    expect(c.materiales.some((m) => m.startsWith('Fotocelda'))).toBe(false);
    expect(c.montaje.piezas.some((p) => p.tipo === 'fotocelda')).toBe(false);
    expect(c.etapas.flatMap((x) => x.pasos).some((p) => p.id === 'encajar')).toBe(false);
  });

  it('con el sensor integrado y dos fases, el azul va a la otra fase, y lo advierte', () => {
    const e = { red: 'ff', base: 'integrada' };
    expect([color(e, 'neutro'), color(e, 'neutro-luz')]).toEqual(['azul', 'azul']);
    expect(g.armar(e).etapas.flatMap((x) => x.pasos).find((p) => p.id === 'neutro')?.cuidado).toContain('el azul lleva corriente');
  });

  it('el calibre es el de la NTC 2050, Tabla 210.24: 14 AWG con 15 A y 12 AWG con 20 A', () => {
    const cable = g.armar({ red: 'fn', base: 'cables' }).materiales.find((m) => m.startsWith('Cable de cobre'));
    expect(cable).toContain('14 AWG si el breaker es de 15 A');
    expect(cable).toContain('12 AWG si el breaker es de 20 A');
  });
});
