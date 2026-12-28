import { describe, expect, it } from 'vitest';
import colores from '../norms/tables/retie-3-5-a.json';
import continua from '../norms/tables/retie-3-5-b.json';
import { circuitoCompleto } from '../calc/co/circuitoCompleto';
import { circuitoMotorCompleto, type PedidoMotorCompleto } from '../calc/co/circuitoMotorCompleto';
import { areaConductor_mm2 } from '../calc/co/tuberia';
import { montar } from '../equipos3d/montar';
import { ejemploBombeo } from './solarBombeo';
import { microsPorRamal } from './solarMicro';
import { barrajeEjemplo, ejemplo5kW } from './solarRed';
import type { Elegido, Guia } from './tipos';
import { GUIAS } from '.';

/** Las guías las lee alguien que nunca lo ha hecho: un hilo que no llega a su punto o un paso que resalta algo que no existe
 * lo manda a conectar mal. Aquí no hay cálculos; los colores esperados salen de los instructivos que cita cada guía. */

const combinaciones = (g: Guia): Elegido[] => g.opciones.reduce<Elegido[]>((todas, o) => todas.flatMap((e) => o.valores.map((v) => ({ ...e, [o.id]: v.id }))), [{}]);
/** Con números que cada guía sabe armar: el esquema calculado pasa las mismas pruebas que el general. */
const CON_NUMEROS: Record<string, Elegido> = { ducha: { potencia: '5,5', distancia: '18' }, motor: { 'potencia-hp': '1', 'potencia-kw': '0,75', distancia: '12', placa: '6,3' } };
const casos = GUIAS.flatMap((g) => combinaciones(g).flatMap((e) => (CON_NUMEROS[g.id] ? [e, { ...e, ...CON_NUMEROS[g.id] }] : [e])).map((e) => ({ nombre: `${g.id} ${Object.values(e).join(' ')}`, g, e, c: g.armar(e) })));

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

  it('en continua el positivo es rojo y el negativo negro (RETIE, Tabla 3.5.b, inversor sin transformador)', () => {
    const { positivo, negativo } = continua.sistemas.find((s) => s.id === 'tn-s')!;
    for (const h of hilos) {
      if (/^mas(-|$)/.test(h.id)) expect(positivo, h.id).toContain(h.color);
      if (/^(menos|serie)(-|$)/.test(h.id)) expect([h.color, negativo.includes(h.color)], h.id).toEqual(['negro', true]);
    }
  });

  it('primero se quita la corriente y se mide, y la fase se conecta de última', () => {
    const conectar = pasos.filter((p) => p.resalta).map((p) => p.id), ids = pasos.map((p) => p.id);
    const con = (tipo: string) => c.montaje.piezas.some((p) => p.tipo === tipo);
    // En las solares antes se arma el techo, que no toca ningún cable.
    const desde = con('panel') ? ids.indexOf('probador') : 0;
    expect(ids.slice(desde, desde + 3)).toEqual(['probador', 'cortar', 'medir']);
    expect(ids.indexOf(conectar[0])).toBeGreaterThan(desde + 2);
    expect(conectar[0]).toBe('tierra');
    // Después de la fase solo van las fuentes que no se pueden apagar: la batería y, de últimos, los paneles (Growatt MIN TL-X; Victron SmartSolar).
    expect(conectar.slice(conectar.indexOf('fase') + 1)).toEqual([...(con('bateria') ? ['bateria'] : []), ...(con('panel') ? ['paneles'] : [])]);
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

describe('ducha y motor calculados', () => {
  const guia = (id: string) => GUIAS.find((x) => x.id === id)!;
  const sitio = { material: 'cobre', tramo: 'ramal', tipoTuberia: 'pvc40', ambiente_C: 40 } as const;
  /** Lo que se lee en la tarjeta, en el plano, en el 3D y en los materiales. */
  const leer = (id: string, e: Elegido) => {
    const c = guia(id).armar(e), parte = (n: string) => c.calculo!.partes.find((p) => p.nombre === n)?.valor ?? '';
    return { c, cable: c.calculo!.principal.texto, breaker: parseInt(parte('Breaker')), tierra: parte('Tierra'), caida: c.calculo!.limite?.valor, plano: c.esquema.rotulos.map((r) => r.texto).join(' | '), materiales: c.materiales.join(' | ') };
  };

  // Una ducha a 120 V, una a dos fases y una lejos del tablero.
  it.each([
    [{ red: 'fn', potencia: '3,5', distancia: '8' }, { tension_V: 120, activa_kW: 3.5, longitud_m: 8 }],
    [{ red: 'ff', potencia: '5,5', distancia: '15' }, { tension_V: 220, activa_kW: 5.5, longitud_m: 15 }],
    [{ red: 'ff', potencia: '7,5', 'tension-ff': '240', distancia: '45' }, { tension_V: 240, activa_kW: 7.5, longitud_m: 45 }]
  ])('la ducha %j da lo mismo que el cálculo suelto, en la tarjeta, el plano, el 3D y los materiales', (e, p) => {
    const v = circuitoCompleto({ ...sitio, ...p, fases: 1, factorPotencia: 1, continua: false }).valor!, x = leer('ducha', { resistencia: 'desnuda', ...e });
    expect(x).toMatchObject({ cable: `${v.calibre} AWG`, breaker: v.proteccion_A, tierra: `${v.tierra} AWG`, caida: v.regulacion.total_pct });
    for (const t of [x.plano, x.materiales]) for (const y of [`${v.calibre} AWG`, `de ${v.proteccion_A} A`]) expect(t).toContain(y);
    expect(x.c.montaje.piezas.find((y) => y.id === 'tablero')!.rotulo!.texto).toContain(`${v.proteccion_A} A`);
    expect(Object.fromEntries(x.c.montaje.cables.map((y) => [y.id, y.calibre]))).toEqual({ fase: v.calibre, neutro: v.calibre, tierra: v.tierra });
  });

  // Una bomba a 120 V, un trifásico con placa en kW y uno a 440 V.
  it.each<[Elegido, Partial<PedidoMotorCompleto>]>([
    [{ conexion: 'mono', 'potencia-hp': '1', distancia: '25', placa: '13,4' }, { fases: 1, tension_V: 120, potencia: 1, unidad: 'hp', longitud_m: 25, placa_A: 13.4 }],
    [{ conexion: 'triangulo', unidad: 'kw', 'potencia-kw': '2,2', distancia: '20' }, { fases: 3, tension_V: 208, potencia: 2.2, unidad: 'kw', longitud_m: 20 }],
    [{ conexion: 'estrella', 'potencia-hp': '7,5', 'tension-tres': '440', distancia: '60' }, { fases: 3, tension_V: 440, potencia: 7.5, unidad: 'hp', longitud_m: 60 }]
  ])('el motor %j da lo mismo que el cálculo suelto, en la tarjeta, el plano, el 3D y los materiales', (e, p) => {
    const v = circuitoMotorCompleto({ ...sitio, dispositivo: 'interruptor', factorServicio: false, ...p } as PedidoMotorCompleto).valor!, x = leer('motor', e), dial = `${v.ajuste_A}`.replace('.', ',');
    expect(x).toMatchObject({ cable: `${v.calibre} AWG`, breaker: v.proteccion_A, tierra: `${v.tierra} AWG`, caida: v.regulacion.total_pct });
    for (const t of [x.plano, x.materiales]) for (const y of [`${v.calibre} AWG`, `de ${v.proteccion_A} A`, `${dial} A`]) expect(t).toContain(y);
    expect(x.c.montaje.piezas.find((y) => y.id === 'guardamotor')!.rotulo!.texto).toBe(`Guardamotor en ${dial} A`);
    for (const y of x.c.montaje.cables) if (!y.id.startsWith('puente')) expect(y.calibre, y.id).toBe(y.id === 'tierra' ? v.tierra : v.calibre);
  });

  it('al alejar el tablero el calibre sube, y lo explica', () => {
    const e = { red: 'fn', resistencia: 'blindada', potencia: '3,5' }, cerca = leer('ducha', { ...e, distancia: '5' }), lejos = leer('ducha', { ...e, distancia: '25' });
    expect([cerca.cable, lejos.cable, cerca.breaker, lejos.breaker]).toEqual(['10 AWG', '6 AWG', 30, 30]);
    expect(lejos.c.calculo!.advertencias.join()).toContain('la caída de tensión obliga a subir');
    const m = { conexion: 'mono', 'potencia-hp': '0,5' };
    expect([leer('motor', { ...m, distancia: '10' }).cable, leer('motor', { ...m, distancia: '40' }).cable]).toEqual(['14 AWG', '10 AWG']);
  });

  it('sin la etiqueta de la ducha calcula con 30 A (RETIE 3.17.15 b): breaker de 30 A y 10 AWG', () => {
    const x = leer('ducha', { red: 'ff', resistencia: 'desnuda', distancia: '10' });
    expect(x).toMatchObject({ cable: '10 AWG', breaker: 30 });
    expect(x.c.calculo!.advertencias[0]).toContain('30 A');
  });

  it('si pasa de lo que sabe armar lo dice, y el plano no lleva esos números', () => {
    const grande = leer('ducha', { red: 'fn', resistencia: 'desnuda', potencia: '7', distancia: '10' }); // 58 A
    expect(grande.c.calculo!.fuera).toContain('60 A');
    expect(grande.plano).not.toContain('60 A');
    expect(guia('motor').armar({ conexion: 'mono', 'potencia-hp': '1', distancia: '30' }).calculo!.fuera).toContain('8 AWG'); // no entra en los bornes de un GV2ME: hasta 6 mm²
    expect(guia('motor').armar({ conexion: 'triangulo', 'potencia-hp': '15', 'tension-tres': '440', distancia: '10', placa: '36' }).calculo!.fuera).toContain('32 A');
    expect(guia('motor').armar({ conexion: 'triangulo', 'potencia-hp': '5', 'tension-tres': '380', distancia: '10' }).calculo!.fuera).toContain('380 V');
  });

  it('sin números dice qué falta y deja la guía general; uno fuera de rango se explica', () => {
    for (const id of ['ducha', 'motor']) expect(guia(id).armar({}).calculo).toMatchObject({ principal: { valor: null }, advertencias: [] });
    expect(guia('ducha').armar({ red: 'ff', potencia: '5500', distancia: '10' }).calculo).toMatchObject({ principal: { valor: null }, advertencias: ['Potencia de la ducha: escribe un número entre 1 y 12 kW.'] });
  });

  it('el motor trifásico ya no avisa que su tabla está por confirmar', () => {
    const avisos = (hp: string) => guia('motor').armar({ conexion: 'triangulo', 'potencia-hp': hp, distancia: '10', placa: '5' }).calculo!.advertencias.join();
    expect([avisos('2').includes('pendiente'), avisos('3').includes('pendiente')]).toEqual([false, false]);
  });

  it('en 3D el cable se ve más grueso en la proporción real de su calibre', () => {
    const radio = (e: Elegido) => montar(guia('ducha').armar({ red: 'fn', resistencia: 'blindada', potencia: '3,5', ...e }).montaje).cables.get('fase')!.malla.geometry.parameters.radius;
    expect(radio({ distancia: '25' }) / radio({ distancia: '5' })).toBeCloseTo(Math.sqrt(areaConductor_mm2('6', 'THHN')! / areaConductor_mm2('10', 'THHN')!), 9);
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

describe('sistemas solares', () => {
  const guia = (id: string) => GUIAS.find((x) => x.id === id)!;
  const cables = (id: string, e: Elegido) => Object.fromEntries(guia(id).armar(e).montaje.cables.map((c) => [c.id, c]));
  const solares = GUIAS.filter((g) => g.id.startsWith('solar')).flatMap((g) => combinaciones(g).map((e) => ({ nombre: `${g.id} ${Object.values(e).join(' ')}`, c: g.armar(e) })));

  it.each(solares)('$nombre: avisa que un panel no se apaga, mide antes de encender y lleva el rótulo del RETIE', ({ c }) => {
    const pasos = c.etapas.flatMap((x) => x.pasos), ids = pasos.map((p) => p.id);
    expect(c.aviso).toContain('siempre tiene voltaje');
    // Con microinversores no hay cadena: se mide cada panel antes de enchufarlo.
    const cadena = c.montaje.cables.some((x) => x.id === 'serie-1');
    if (cadena) expect([ids[ids.indexOf('paneles') + 1], ids.includes('mc4')]).toEqual(['medir-cadena', true]);
    else expect(ids[ids.indexOf('paneles') - 1]).toBe('medir-panel');
    expect(ids.indexOf('encender')).toBeGreaterThan(ids.indexOf('paneles') + (cadena ? 1 : 0));
    // RETIE 3.17.23 b): el rótulo va con estas palabras.
    expect(pasos.find((p) => p.id === 'rotulos')!.detalle).toContain('ADVERTENCIA: FUENTE DE ALIMENTACIÓN FOTOVOLTAICA');
    expect(c.salvedad).toContain('NTC 2050');
  });

  // Leído en la NTC 2050 de Julián el 27 dic 2026. Con microinversores la continua no sale de cada panel.
  it.each(solares)('$nombre: arco, falla a tierra, tierra junto a sus cables y apagado rápido (NTC 2050, 690.11, 690.12, 690.41(B) y 690.43(C))', ({ nombre, c }) => {
    const compra = c.materiales.join(' '), todo = [...c.previo!.flatMap((x) => x.puntos), ...c.materiales].join(' '), tierra = c.etapas.flatMap((x) => x.pasos).find((p) => p.id === 'tierra')!.detalle;
    const micro = nombre.startsWith('solar-micro'), enPiso = nombre === 'solar-bombeo placa';
    if (!micro) expect(compra).toMatch(/arco.*falla a tierra/);
    expect(tierra).toMatch(micro ? /por el mismo camino/ : /por el mismo tubo/);
    // En el piso los cables no entran a ninguna edificación.
    expect(/apagado rápido/i.test(todo)).toBe(!enPiso);
    expect(c.referencias.map((r) => r.numeral)).toEqual(expect.arrayContaining(['690.12', '690.43']));
  });

  it('el que entrega a la red da las dos reglas del barraje: 120 % en extremos contrarios y 100 % si no (NTC 2050, 705.12(B)(2)(3))', () => {
    for (const [id, e] of [['solar-red', { red: '240', techo: 'teja' }], ['solar-micro', { red: '208', techo: 'teja' }], ['solar-hibrido', { entrega: 'si', techo: 'teja' }]] as [string, Elegido][]) {
      expect(guia(id).armar(e).previo![0].puntos.find((p) => p.startsWith('Barraje')), id).toMatch(/120 %.*extremos contrarios.*100 %/);
    }
    expect(guia('solar-hibrido').armar({ entrega: 'no', techo: 'teja' }).previo![0].puntos.some((p) => p.startsWith('Barraje'))).toBe(false);
    // El ejemplo: barraje y principal de 100 A dejan 20 A, y 5 kW a 240 V piden 26 A.
    expect(1.25 * 5000 / 240).toBeGreaterThan(1.2 * 100 - 100);
  });

  it.each(solares)('$nombre: ni el + ni el − de continua van a tierra, y la cadena suma sus voltajes', ({ c }) => {
    for (const x of c.montaje.cables) if (x.id.startsWith('tierra')) expect(`${x.de} ${x.a}`, x.id).not.toMatch(/mas|menos/i);
    for (const x of c.montaje.cables.filter((y) => /^serie/.test(y.id))) expect([x.de.split('.')[1], x.a.split('.')[1]], x.id).toEqual(['mas', 'menos']);
  });

  it('conectado a la red va entre las dos fases, sin neutro: 20,8 A y 30 A a 240 V; 24 A a 208 V (Growatt MIN; NTC 2050, 705.60(B))', () => {
    const c = cables('solar-red', { red: '240', techo: 'teja' });
    expect([c.fase.a, c['fase-2'].a, c.neutro]).toEqual(['tablero.fase', 'tablero.fase2', undefined]);
    expect(ejemplo5kW(240)).toEqual({ corriente: '20,8', breaker: 30, calibre: '10' });
    expect(ejemplo5kW(208)).toMatchObject({ corriente: '24', breaker: 35 });
    // Barraje y principal de 100 A dejan 20 A; 5 kW piden 1,25 × 20,8 = 26 A (NTC 2050, 705.12(B)(2)(3)(b)).
    expect(barrajeEjemplo(240)).toMatchObject({ quedan_A: 20, cumple: false });
    expect(barrajeEjemplo(240).pide_A).toBeCloseTo(26.04, 2);
    expect(JSON.stringify(guia('solar-red').armar({ red: '240', techo: 'teja' }).previo)).toContain('quedan 20 A, y uno de 5 kW pide 26: no cabe');
    const y208 = colores.sistemas.find((s) => s.id === '3fy-208-120')!.fases!, d = cables('solar-red', { red: '208', techo: 'teja' });
    for (const id of ['fase', 'fase-2']) expect(y208).toContain(d[id].color);
  });

  it('conectado a la red se apaga sin red, aunque haya sol (RETIE 3.17.21 j, anti-isla)', () => {
    const { ver } = guia('solar-red').armar({ red: '240', techo: 'teja' }).montaje.funciona!;
    expect(ver({ sol: 'dia', red: 'cayo', breaker: 'arriba' })).toMatchObject({ conCorriente: [], encendidas: [] });
    expect(ver({ sol: 'dia', red: 'hay', breaker: 'arriba' }).conCorriente).toEqual(expect.arrayContaining(['mas', 'serie-1', 'menos', 'fase', 'fase-2']));
    expect(ver({ sol: 'noche', red: 'hay', breaker: 'arriba' }).conCorriente).toEqual([]);
  });

  it('aislado: la batería antes que los paneles, y el neutro se une a tierra una sola vez (Victron SmartSolar y Phoenix)', () => {
    for (const bateria of ['litio', 'plomo']) {
      const e = { bateria, techo: 'teja' }, ids = guia('solar-aislado').armar(e).etapas.flatMap((x) => x.pasos).map((p) => p.id);
      expect(ids.indexOf('despertar')).toBeGreaterThan(ids.indexOf('bateria'));
      expect(ids.indexOf('despertar')).toBeLessThan(ids.indexOf('paneles'));
      const puentes = Object.values(cables('solar-aislado', e)).filter((c) => /puente/.test(`${c.de}${c.a}`));
      expect(puentes.map((c) => [c.de, c.a])).toEqual([['tablero.puenteN', 'tablero.puenteT']]);
    }
    const plomo = cables('solar-aislado', { bateria: 'plomo', techo: 'teja' });
    expect([plomo['serie-bateria'].de, plomo['serie-bateria'].a]).toEqual(['bateria2.mas', 'bateria1.menos']);
  });

  it('aislado: de noche la casa vive de la batería, y descargada el inversor corta', () => {
    const { ver } = guia('solar-aislado').armar({ bateria: 'litio', techo: 'teja' }).montaje.funciona!;
    const noche = ver({ sol: 'noche', carga: 'media', casa: 'arriba' });
    expect(noche.conCorriente).toEqual(expect.arrayContaining(['mas-bateria', 'mas-inversor', 'fase']));
    expect(noche.conCorriente).not.toContain('mas');
    expect(noche.alReves).toEqual([]);
    expect(ver({ sol: 'dia', carga: 'media', casa: 'arriba' }).alReves).toContain('mas-bateria');
    expect(ver({ sol: 'noche', carga: 'vacia', casa: 'arriba' }).conCorriente).toEqual([]);
  });

  it('híbrido: la red y la casa van en bornes distintos, y sin red solo sigue el respaldo (Deye SG05LP2; Growatt SPF ES)', () => {
    for (const entrega of ['si', 'no']) {
      const e = { entrega, techo: 'teja' }, c = cables('solar-hibrido', e), { ver } = guia('solar-hibrido').armar(e).montaje.funciona!;
      expect([c.fase.de, c.fase.a, c['fase-casa'].de, c['fase-casa'].a]).toEqual(['principal.fase', 'inversor.red1', 'inversor.casa1', 'respaldo.fase']);
      expect(c.neutro.a).toBe('principal.neutro');
      for (const sol of ['dia', 'noche']) {
        const { conCorriente } = ver({ sol, red: 'cayo' });
        expect(conCorriente).toContain('fase-casa');
        expect(conCorriente).not.toContain('fase');
      }
    }
    // Solo el que entrega manda corriente hacia la red.
    const dia = (entrega: string) => guia('solar-hibrido').armar({ entrega, techo: 'teja' }).montaje.funciona!.ver({ sol: 'dia', red: 'hay' });
    expect(dia('si').alReves).toContain('fase');
    expect(dia('no').conCorriente).not.toContain('fase');
  });

  it('microinversores: los que caben en un ramal de 20 A son los de la tabla de Enphase IQ8 a 240 V', () => {
    // Potencia continua de cada modelo y su máximo por ramal, según la ficha.
    for (const [va, maximo] of [[240, 16], [290, 13], [325, 11], [349, 11], [380, 10]]) expect(microsPorRamal(240, va), `${va} VA`).toBe(maximo);
    expect(guia('solar-micro').armar({ red: '240', techo: 'teja' }).previo![0].puntos[0]).toContain('caben 12');
  });

  it('microinversores: la sombra apaga solo un panel, y sin red se apagan todos', () => {
    const { ver } = guia('solar-micro').armar({ red: '240', techo: 'teja' }).montaje.funciona!;
    const sombra = ver({ sol: 'sombra', breaker: 'arriba' });
    expect(sombra.conCorriente).toEqual(expect.arrayContaining(['mas-1', 'mas-3', 'troncal', 'fase']));
    expect(sombra.conCorriente).not.toContain('mas-2');
    expect(ver({ sol: 'dia', breaker: 'abajo' }).encendidas).toEqual([]);
  });

  it('bombeo: 5 m³ a 40 m son 545 Wh en el agua, y con 45 % de aprovechamiento y 4,5 h de sol, unos 360 W de paneles', () => {
    const e = ejemploBombeo(5, 40, 4.5);
    // ρ·g·V·h ÷ 3.600: 1.000 × 9,81 × 5 × 40 ÷ 3.600.
    expect(e.hidraulica_Wh).toBeCloseTo(1000 * 9.81 * 5 * 40 / 3600, 0);
    expect(e.paneles_W).toBeCloseTo(359, 0);
  });

  it('bombeo: para con el tanque lleno, con el pozo bajo o de noche, y nada corta entre el controlador y la bomba (Lorentz PS2)', () => {
    const c = guia('solar-bombeo').armar({ techo: 'placa' }), ver = c.montaje.funciona!.ver, motor = ['fase', 'fase-2', 'fase-3'];
    expect(ver({ sol: 'dia', tanque: 'bajo', pozo: 'agua' }).conCorriente).toEqual(expect.arrayContaining(motor));
    for (const e of [{ sol: 'dia', tanque: 'lleno', pozo: 'agua' }, { sol: 'dia', tanque: 'bajo', pozo: 'seco' }, { sol: 'noche', tanque: 'bajo', pozo: 'agua' }]) expect(ver(e).conCorriente).toEqual([]);
    for (const x of c.montaje.cables.filter((y) => motor.includes(y.id))) expect([x.de.split('.')[0], x.a.split('.')[0]]).toEqual(['controlador', 'pozo']);
  });

  it('en el tablero de respaldo el neutro y la tierra van separados', () => {
    const c = guia('solar-hibrido').armar({ entrega: 'si', techo: 'teja' });
    expect(c.montaje.piezas.find((p) => p.id === 'respaldo')?.opciones?.puente).toBeUndefined();
    expect(c.etapas.flatMap((x) => x.pasos).find((p) => p.id === 'separar')!.detalle).toContain('separados');
  });
});
