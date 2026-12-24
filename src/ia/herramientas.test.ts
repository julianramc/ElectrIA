import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runCalculations } from '../calc/runs';
import { crearBuscador } from '../consulta/buscador';
import { cargarRetie } from '../data/retie';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { AGENTES } from './agentes';
import { buscarLugar, pidePantalla } from './app';
import { separarTabla } from './norma';
import { arreglar, correrHerramienta, esquemaDe, type HerramientaIA, type Sesion } from './herramienta';
import { LUGARES } from './mapa';
import { medidasDe, numerosDe } from './numeros';
import { circuitoDe, nombraAlgoDe, tableroDe } from './proyecto';

const todas = Object.values(AGENTES).flatMap((a) => a.herramientas);
const h = (n: string): HerramientaIA => todas.find((x) => x.nombre === n)!;
const casa = (): Sesion => ({ proyecto: viviendaEjemplo(), cambios: [], buscador: () => Promise.reject(new Error()) });
/** Corre una herramienta como si la persona hubiera dicho todos los números. */
const usar = (n: string, datos: Record<string, unknown>, s = casa()) => correrHerramienta(h(n), JSON.stringify(datos), s, numerosDe(JSON.stringify(datos))).then((r) => ({ ...r, s }));

describe('las herramientas de la IA', () => {
  it('una medida que dijo la persona no se cambia por la que se iba a suponer', async () => {
    const q = '3 varillas de 2,4 m separadas 3 m en un terreno de 150 ohm-metro, ¿qué resistencia dan?', con = (datos: object, pregunta = q) => correrHerramienta(h('varillas_de_tierra'), JSON.stringify(datos), { ...casa(), pregunta }, numerosDe(pregunta), medidasDe(pregunta));
    expect((await con({ resistividad_ohm_m: 150, cantidad: 3, longitud_m: 2.4 })).datos).toMatchObject({ separacion_m: 3, longitud_m: 2.4 });
    // Con dos medidas sueltas no se adivina, y sin ninguna queda el supuesto.
    expect((await con({ resistividad_ohm_m: 150, cantidad: 3 }, '3 varillas separadas 3 m, a 40 m de la casa, en 150 ohm-metro')).datos).toMatchObject({ separacion_m: 5 });
    expect((await con({ resistividad_ohm_m: 150, cantidad: 3 }, '3 varillas en 150 ohm-metro')).datos).toMatchObject({ separacion_m: 5 });
  });

  it('si el modelo dejó por fuera un dato que la persona sí dijo, se lo recuerda en vez de volver a preguntarlo', async () => {
    const q = 'Agrega al TD-1 6 lámparas de 20 W a 30 m y una motobomba de 750 W a 40 m', pedir = (datos: object) => correrHerramienta(h('agregar_circuito'), JSON.stringify(datos), casa(), numerosDe(q), medidasDe(q));
    const olvido = await pedir({ tablero: 'TD-1', nombre: 'Alumbrado', tipo: 'alumbrado', cantidad: 6, longitud_m: 30, conexion: '120' });
    expect(olvido.hecho).toMatchObject({ error: true });
    expect(olvido.hecho.faltan).toBeUndefined();
    expect(olvido.hecho.paraModelo).toContain('la persona dijo 20 y 750');
    // El total que sacó el modelo (6 × 20) tampoco lo dijo nadie.
    expect((await pedir({ tablero: 'TD-1', nombre: 'Alumbrado', tipo: 'alumbrado', cantidad: 6, potencia_W: 120, longitud_m: 30, conexion: '120' })).hecho.paraModelo).toContain('la persona dijo 20 y 750');
    expect((await pedir({ tablero: 'TD-1', nombre: 'Alumbrado', tipo: 'alumbrado', cantidad: 6, potencia_W: 20, longitud_m: 30, conexion: '120' })).hecho.error).toBeFalsy();
  });

  it('cada una le llega al modelo con nombre propio, descripción y un esquema corto', () => {
    expect(new Set(todas.map((x) => x.nombre)).size).toBe(todas.length);
    for (const x of todas) {
      const e = esquemaDe(x).function;
      expect(e.name).toMatch(/^[a-z_0-9]{3,40}$/);
      expect(e.description.length).toBeGreaterThan(20);
      expect(JSON.stringify(e).length, x.nombre).toBeLessThan(1900);
      expect((e.parameters as { type: string }).type).toBe('object');
    }
  });

  it('entiende lo que un modelo pequeño escribe parecido', () => {
    expect(arreglar(h('caida_de_tension'), { tension_V: '220V', fases: 'monofásico', calibre: '12 AWG', material: 'Cobre', longitud_m: '25,5 m', inventado: 1 })).toEqual({ tension_V: 220, fases: 1, calibre: '12', material: 'cobre', longitud_m: 25.5 });
  });

  it('encuentra un tablero y un circuito como los nombra la gente', () => {
    const p = viviendaEjemplo();
    expect(['TD-1', 'td1', 'tablero TD-1'].map((x) => tableroDe(p, x).id)).toEqual(['TD-1', 'TD-1', 'TD-1']);
    expect(circuitoDe(p, 'el del aire').name).toBe('Aire acondicionado');
    expect(circuitoDe(p, 'tomas de la cocina').name).toBe('Tomas cocina');
    expect(() => tableroDe(p, 'TD-9')).toThrow(/TD-1/);
  });

  it('cambia el borrador, nunca el proyecto, y los cambios se acumulan', async () => {
    const s = casa(), antes = JSON.stringify(s.proyecto);
    await usar('cambiar_circuito', { circuito: 'calentador', longitud_m: 30 }, s);
    await usar('agregar_tablero', { codigo: 'TD-2', nombre: 'Taller', alimentado_desde: 'TD-1', longitud_m: 15 }, s);
    await usar('eliminar', { que: 'circuito', cual: 'aire acondicionado' }, s);
    expect(JSON.stringify(s.proyecto)).toBe(antes);
    expect(s.cambios).toHaveLength(3);
    expect(s.borrador!.feeders.find((f) => f.name === 'Calentador de agua')!.lengthM).toBe(30);
    expect(s.borrador!.boards.find((b) => b.id === 'TD-2')).toMatchObject({ name: 'Taller', upstreamId: 'TD-1' });
    expect(s.borrador!.feeders.some((f) => f.name === 'Aire acondicionado')).toBe(false);
  });

  it('sabe si una pregunta nombra algo del proyecto', () => {
    const p = viviendaEjemplo();
    expect(['los tomas de la cocina quedaron a 16 m', 'agrega en el TD-1 una nevera', 'súbele la potencia al aire acondicionado'].map((q) => nombraAlgoDe(p, q))).toEqual([true, true, true]);
    expect(['¿qué cable para una ducha de 5 kW?', '¿a qué altura va el medidor?', '¿dónde está el cuadro de cargas?'].map((q) => nombraAlgoDe(p, q))).toEqual([false, false, false]);
  });

  it('un cero en una medida es que no se sabe: queda el supuesto y se avisa', async () => {
    const { hecho, s } = await usar('agregar_tablero', { codigo: 'TD-3', alimentado_desde: 'TD-1', longitud_m: 0 });
    expect(hecho.paraModelo).toMatch(/20 m \(supuesto: corrígelo\)/);
    expect(s.borrador!.boards.some((b) => b.id === 'TD-3')).toBe(true);
  });

  it('copia un tablero con sus circuitos', async () => {
    const { s } = await usar('copiar_tablero', { tablero: 'TD-1', codigo_nuevo: 'TD-2', alimentado_desde: 'MEDIDOR' });
    const de = (id: string) => s.borrador!.feeders.filter((f) => f.boardId === id).map((f) => f.name).sort();
    expect(de('TD-2')).toEqual(de('TD-1'));
  });

  it('en un proyecto monofásico no acepta una carga trifásica', async () => {
    const r = await usar('agregar_circuito', { tablero: 'TD-1', nombre: 'Motor', tipo: 'motor', potencia_W: 2000, longitud_m: 10, conexion: 'trifásico' });
    expect(r.hecho).toMatchObject({ error: true });
    expect(r.s.borrador).toBeUndefined();
  });

  it('los números que lee del proyecto son los del motor', async () => {
    const { hecho } = await usar('ver_tablero', { tablero: 'TD-1' }), r = runCalculations(viviendaEjemplo()).results.find((x) => x.feeder.name === 'Aire acondicionado')!;
    expect(hecho.paraModelo).toMatch(new RegExp(`Aire acondicionado: .*interruptor de ${r.feeder.breakerRatingA} A`));
  });

  it('cada pantalla del mapa existe y se encuentra por su nombre', () => {
    const vistas = readFileSync('src/views.ts', 'utf8');
    for (const l of LUGARES) {
      expect(l.vista === 'settings' || vistas.includes(`'${l.vista}'`), l.vista).toBe(true);
      expect(buscarLugar(l.nombre)[0]?.vista, l.nombre).toBe(l.vista);
    }
    expect(buscarLugar('dónde saco el presupuesto')[0].vista).toBe('boq');
    expect(buscarLugar('cómo hago la malla de tierra')[0].vista).toBe('earthing');
  });

  it('sabe cuándo piden una pantalla por su nombre', () => {
    expect(['¿Dónde está el cuadro de cargas?', 'Ábreme la memoria de cálculo', 'llévame a la red aérea'].map(pidePantalla)).toEqual([true, true, true]);
    expect(['¿Dónde se pone el DPS?', '¿Qué es la puesta a tierra?', '¿Dónde exige el RETIE diferencial?'].map(pidePantalla)).toEqual([false, false, false]);
  });

  it('dice cómo se hace y deja el botón de la pantalla', async () => {
    expect((await usar('ayuda_de_la_app', { tema: 'exportar el unifilar a PDF' })).hecho).toMatchObject({ muestra: { tipo: 'abrir', vista: 'design' } });
    const deshacer = (await usar('ayuda_de_la_app', { tema: 'me equivoqué, deshacer' })).hecho;
    expect(deshacer.paraModelo).toMatch(/flecha de deshacer/);
    expect(deshacer.muestra).toBeUndefined();
  });
});

describe('las tablas del RETIE', () => {
  it('cada tensión queda con su distancia', () => {
    // Tablas 3.15.6 y 3.10.1 como salen del texto del RETIE.
    expect(separarTabla('Tensión nominal entre fases (kV) Distancia mínima (m) hasta 1 0,80 7,6/11,4/13,2/13,8 0,95 33/34,5 1,10 44 1,20 500 5,5')).toBe(
      'Tensión nominal entre fases (kV) Distancia mínima (m) hasta 1 kV → 0,80 m; 7,6/11,4/13,2/13,8 kV → 0,95 m; 33/34,5 kV → 1,10 m; 44 kV → 1,20 m; 500 kV → 5,5 m.');
    expect(separarTabla('Distancia horizontal “b” a ventanas. (Figura 3.10.1. a.) 66/57,5 2,5 44/34,5/33 2,3 13,8/13,2/11,4/7,6 2,3 <1 1,7 Distancia vertical “c”')).toBe(
      'Distancia horizontal “b” a ventanas. (Figura 3.10.1. a.) 66/57,5 kV → 2,5 m; 44/34,5/33 kV → 2,3 m; 13,8/13,2/11,4/7,6 kV → 2,3 m; <1 kV → 1,7 m. Distancia vertical “c”');
    // Lo que no es una tabla queda igual.
    for (const t of ['Una placa de 10 cm x 20 cm, cada 5 m.', 'calibres menores o iguales a 1/0 en bandejas', 'para tuberías entre 25 y 51 mm; 1,8 m', 'Resolución 40284 23 de junio', 'a 120/240 V', '230/220 3,0 2,4 2,4 2,4 2,5']) expect(separarTabla(t)).toBe(t);
  });

  it('una tabla llega entera, y va el párrafo que trae la cifra de la pregunta', async () => {
    const b = crearBuscador(await cargarRetie());
    const lee = async (consulta: string) => (await correrHerramienta(h('buscar_retie'), JSON.stringify({ consulta }), { pregunta: consulta, cambios: [], buscador: () => Promise.resolve(b) }, [])).hecho.paraModelo;
    // RETIE, Libro 3, Tabla 3.19.1.a: torres de 110/115 kV, 20 m. La tabla sigue en la página de al lado.
    expect(await lee('¿Qué ancho tiene la servidumbre de una línea de 110 kV en torres?')).toMatch(/Tabla 3\.19\.1\.a\.[^]*Torres, 110\/115 kV, dos circuitos: 20 m\nTorres, 110\/115 kV, un circuito: 20 m/);
    // RETIE, Libro 3, Tabla 3.12.6.a: baja tensión, visual 1 año y con mediciones 5; críticos, 1.
    expect(await lee('¿Cada cuánto hay que revisar la puesta a tierra en baja tensión?')).toMatch(/Baja: inspección visual: 1 año; inspección visual y mediciones: 5 años; sistemas críticos, inspección visual y mediciones: 1 año/i);
    // RETIE, Libro 3, Tabla 3.15.6.a: 13,2 kV, 0,95 m.
    expect(await lee('¿Qué tanto se puede acercar un trabajador a una línea viva de 13,2 kV?')).toMatch(/Tabla 3\.15\.6\.a\.[^\n]*\n7,6\/11,4\/13,2\/13,8 kV: 0,95 m\n/);
  });
});
