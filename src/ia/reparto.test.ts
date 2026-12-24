import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Buscador } from '../consulta/buscador';
import { armarBuscador } from '../consulta/cargar';
import { cargarAprendido } from '../data/retie/aprendido';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { AGENTES } from './agentes';
import { primerPaso } from './directo';
import { loQueNoSabe, repartirPorReglas, revisarReparto } from './reparto';

interface Espera { numerales?: string[]; herramienta?: string[]; datos?: Record<string, unknown>; cambio?: unknown; vista?: string[]; pregunta?: string; concepto?: string; noSabe?: boolean }
interface Caso { id: string; grupo: string; pregunta: string; espera: Espera }
const casos: Caso[] = ['ajuste', 'banco'].flatMap((f) => JSON.parse(readFileSync(`tools/ia/${f}.json`, 'utf8')).casos).filter((c: Caso) => c.grupo !== 'seguida');

let buscador: Buscador;
beforeAll(async () => { buscador = await armarBuscador(); });
const reglas = (q: string) => repartirPorReglas(q, viviendaEjemplo(), async () => buscador.buscar(q, 1)[0]?.seguro === true);
const DE_PROYECTO = AGENTES.proyecto.herramientas.map((h) => h.nombre);

/** Si quien atiende puede dar lo que el caso espera. */
const sirve = ({ espera: e }: Caso, r: string[]) => (e.pregunta ? ['calculo', 'proyecto'].includes(r[0]) : e.concepto ? ['charla', 'norma'].includes(r[0]) : e.noSabe ? true
  : [e.numerales && 'norma', e.herramienta && (DE_PROYECTO.includes(e.herramienta[0]) ? 'proyecto' : 'calculo'), e.cambio ? 'proyecto' : undefined, e.vista && 'app'].every((x) => !x || r.includes(x)));

describe('quién atiende', () => {
  it('las reglas reparten todas las preguntas de desarrollo, y ninguna mal', async () => {
    const dadas = await Promise.all(casos.map(async (c) => ({ c, r: await reglas(c.pregunta) })));
    expect(dadas.filter(({ c, r }) => !r.length || !sirve(c, r)).map(({ c, r }) => `${c.id} ${r}: ${c.pregunta}`)).toEqual([]);
  });

  it('una pregunta del RETIE no se va a los cálculos ni a las pantallas', async () => {
    // Una de cada quince de las 12.408 que escribió un modelo leyendo la norma. Antes se perdía una de cada nueve.
    const { preguntas } = await cargarAprendido(), muestra = preguntas.flat().filter((_, i) => i % 15 === 0), mal: string[] = [];
    for (const q of muestra) { const r = await reglas(q); if (!r.includes('norma')) mal.push(`${r}: ${q}`); }
    expect(muestra.length).toBeGreaterThan(800);
    expect(mal.length / muestra.length, mal.join('\n')).toBeLessThan(0.02);
  }, 60000);

  it('lo que la IA no sabe, como un precio o una marca, no sale de un cálculo', async () => {
    expect(await reglas('¿Cuánto cuesta un metro de cable 12 AWG?')).toEqual(['charla']);
    expect(await reglas('¿Qué marca de breaker me recomiendas?')).toEqual(['charla']);
    expect(await reglas('¿cuánto vale el proyecto?')).toEqual(['app']);
    expect(await reglas('¿cuánto valen los materiales?')).toEqual(['app']);
    expect(await reglas('¿cuánto cuesta dejar prendido un aire de 1500 W 8 horas al día?')).toEqual(['calculo']);
  });

  it('lo que no tiene de dónde saber lo dice, sin inventar ni pedir más datos', () => {
    expect(loQueNoSabe('¿Qué marca de breaker me recomiendas?')).toMatch(/^No tengo precios, tarifas ni marcas/);
    expect(loQueNoSabe('¿Cómo conecto el inversor al wifi?')).toMatch(/manual, que no tengo/);
    expect(loQueNoSabe('¿Qué certificado pide la norma para una marca nueva?')).toBeUndefined();
    expect(loQueNoSabe('¿para qué sirve el neutro?')).toBeUndefined();
  });

  it('entiende la norma aunque la pregunten con rodeos', async () => {
    expect(await reglas('¿Qué se pide que no hagan compartir los circuitos de los sistemas de emergencia con otras fuentes?')).not.toEqual(['proyecto']);
    expect(await reglas('¿Qué deben cumplir los diseños de una estructura en las líneas de transmisión?')).not.toEqual(['proyecto']);
    expect(await reglas('¿todo está cumpliendo?')).toEqual(['proyecto']);
    expect(await reglas('una casa que gasta 360 kWh al mes en Bogotá, ¿cuántos paneles solares se necesitan?')).toEqual(['calculo']);
  });

  it('la eñe no estorba', async () => {
    expect(await reglas('¿en qué parte diseño las bandejas portacables?')).toEqual(['app']);
    expect(await reglas('añade una estufa de 6 kW a 9 metros')).toEqual(['proyecto']);
    expect(await reglas('el dueño es Carlos Ríos')).toEqual(['proyecto']);
  });

  it('un límite es norma y el tamaño de algo es cuenta', async () => {
    expect(await reglas('¿Qué resistencia debe tener el poste para colgar un transformador de 75 kVA?')).toEqual(['norma']);
    expect(await reglas('¿para qué sirve el neutro?')).toEqual(['charla']);
    expect(await reglas('¿Cuántos tomas puede tener un circuito de la cocina?')).toEqual(['norma']);
    // «Dentro de la casa» es un lugar; «la casa», el proyecto.
    expect(await reglas('¿la corriente que pasa por dentro de la casa es peligrosa?')).not.toEqual(['proyecto']);
    expect(await reglas('¿cuánta carga tiene la casa?')).toEqual(['proyecto']);
  });

  it('lo que escoge el modelo se corrige cuando las palabras lo desmienten', async () => {
    const revisar = (id: 'app' | 'proyecto' | 'calculo' | 'charla', q: string) => revisarReparto([id], q, false, async () => buscador.buscar(q, 1)[0]?.seguro === true);
    expect(await revisar('app', '¿La ducha eléctrica necesita un circuito para ella sola?')).toEqual(['norma']);
    expect(await revisar('proyecto', '¿Cuándo basta con un esquema constructivo y no hace falta diseño?')).toEqual(['norma']);
    expect(await revisar('calculo', '¿qué calibre uso para una estufa eléctrica?')).toEqual(['calculo']);
    expect(await revisar('charla', '¿Quién ganó el último mundial de fútbol?')).toEqual(['charla']);
  });
});

describe('el primer paso', () => {
  it('hace la cuenta que trae sus datos, con los mismos que escribió la persona', () => {
    const mal: string[] = [];
    let hechas = 0;
    for (const c of casos.filter((x) => x.espera.herramienta && !DE_PROYECTO.includes(x.espera.herramienta[0]))) {
      const p = primerPaso('calculo', c.pregunta, false);
      if (!p) continue;
      hechas++;
      const bien = c.espera.herramienta!.includes(p.nombre) && Object.entries(c.espera.datos ?? {}).every(([k, v]) => {
        const r = p.datos[k.replace('~', '')];
        return k.endsWith('~') ? String(r).toLowerCase().includes(String(v)) : typeof v === 'number' ? Math.abs(Number(r) - v) <= 0.01 * v : String(r) === String(v);
      });
      if (!bien) mal.push(`${c.id} ${JSON.stringify(p)}`);
    }
    expect(mal).toEqual([]);
    expect(hechas).toBeGreaterThanOrEqual(30);
  });

  it('dos cifras iguales son dos datos', () => {
    expect(primerPaso('calculo', '3 varillas de 2,4 m separadas 3 m en un terreno de 150 ohm-metro, ¿qué resistencia dan?', false)?.datos).toMatchObject({ cantidad: 3, longitud_m: 2.4, separacion_m: 3 });
    // La segunda no se sabe de qué es: no la da por leída.
    expect(primerPaso('calculo', '3 varillas de 2,4 m a 3 m de la casa en un terreno de 150 ohm-metro', false)).toBeUndefined();
  });

  it('si falta un dato o sobra una cifra, lo decide el modelo', () => {
    expect(['cuántos amperios consume un horno de 4 kW', 'calcula la caída de tensión de un cable 10 a 30 metros', 'cuánto suman 12 bombillos de 9 W, 6 tomas de 180 W y una nevera de 350 W', '¿cuántos paneles necesito?'].map((q) => primerPaso('calculo', q, false))).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('cambia un circuito cuando se nombra uno solo con su medida nueva, o con la longitud y la potencia', () => {
    const p = viviendaEjemplo(), paso = (q: string) => primerPaso('proyecto', q, false, p);
    const aire = p.feeders.find((f) => /aire/i.test(f.name))!;
    expect(paso('el aire acondicionado quedó a 28 metros, corrígelo')).toEqual({ nombre: 'cambiar_circuito', datos: { circuito: aire.id, longitud_m: 28 } });
    expect(paso(`cambia ${aire.id} a 31 m`)).toEqual({ nombre: 'cambiar_circuito', datos: { circuito: aire.id, longitud_m: 31 } });
    expect(paso('el aire ahora es de 1,8 kW')).toEqual({ nombre: 'cambiar_circuito', datos: { circuito: aire.id, potencia_W: 1800 } });
    expect(paso('el aire quedó a 28 m y es de 1800 W')).toEqual({ nombre: 'cambiar_circuito', datos: { circuito: aire.id, longitud_m: 28, potencia_W: 1800 } });
    // Relativo, una pregunta, uno nuevo o algo que no está: lo lee el modelo.
    for (const q of ['súbele 2 metros más al aire', '¿y si el aire quedara a 40 m?', 'agrega un aire nuevo a 12 m', 'la piscina quedó a 40 metros']) expect(paso(q), q).toBeUndefined();
  });

  it('lee un tablero nuevo entero, o se lo deja al modelo', () => {
    const p = viviendaEjemplo(), paso = (q: string) => primerPaso('proyecto', q, false, p);
    expect(paso('crea el tablero TD-2 desde el TD-1 a 25 metros')).toEqual({ nombre: 'agregar_tablero', datos: { codigo: 'TD-2', alimentado_desde: 'TD-1', longitud_m: 25 } });
    expect(paso('agrega un tablero TD-3 alimentado del TD-1')).toEqual({ nombre: 'agregar_tablero', datos: { codigo: 'TD-3', alimentado_desde: 'TD-1' } });
    expect(paso('crea el tablero TD-2 desde el TD-1 con los mismos circuitos')).toBeUndefined();
    expect(paso('el circuito de la lavadora pásalo a 20 metros y 2000 W')).toMatchObject({ nombre: 'cambiar_circuito', datos: { longitud_m: 20, potencia_W: 2000 } });
    expect(paso('el circuito de la lavadora pásalo de 1500 W a 2000 W')).toBeUndefined();
  });

  it('un cambio dicho al final también es del proyecto, y un programa es la app', async () => {
    expect(await reglas('necesito otro circuito en el TD-1 para una nevera de 350 W a 8 metros')).toEqual(['proyecto']);
    expect(await reglas('el circuito de la lavadora pásalo a 20 metros y 2000 W')).toEqual(['proyecto']);
    expect(await reglas('un aire de 4000 W a 208 V y 18 metros del tablero, ¿qué calibre y qué breaker debo ponerle en ese circuito?')).toEqual(['calculo']);
    expect(await reglas('¿Dónde le doy clic para comparar dos versiones del proyecto?')).toEqual(['app']);
    expect(await reglas('quiero que el programa use mis equipos, ¿cómo subo ese archivo?')).toEqual(['app']);
    expect(await reglas('En conexiones de puesta a tierra donde no se ven, ¿qué método de unión se puede usar?')).toEqual(['norma']);
    expect(await reglas('¿cuántos paneles caben en un techo de 40 metros cuadrados?')).toEqual(['charla']);
    expect(loQueNoSabe('¿cuántos paneles caben en un techo de 40 metros cuadrados?')).toMatch(/Todavía no calculo/);
  });

  it('«cuánto vale en milímetros» es una cuenta, no un precio', async () => {
    expect(await reglas('¿Cuánto vale en milímetros cuadrados el calibre 10 AWG?')).toEqual(['calculo']);
    expect(await reglas('¿Cuánto vale un rollo de cable 12?')).toEqual(['charla']);
  });

  it('de una conexión abre su guía', () => {
    const cual = (q: string) => primerPaso('app', q, false)?.datos.cual;
    expect(['¿cómo conecto un toma?', 'enséñame a conectar una luz con fotocelda', '¿cómo se conecta un suiche conmutable?', 'cómo instalo la ducha', '¿dónde está el unifilar?'].map(cual)).toEqual(['toma', 'fotocelda', 'suiche', 'ducha', undefined]);
  });

  it('de un sistema solar abre la guía de su tipo', async () => {
    const cual = (q: string) => primerPaso('app', q, false)?.datos.cual;
    expect(['¿cómo instalo paneles solares?', '¿cómo conecto un sistema solar aislado?', '¿cómo conecto las baterías de los paneles al inversor?', 'cómo se instala un inversor híbrido con paneles', '¿cómo conecto los microinversores?', '¿cómo instalo una bomba solar en el pozo de la finca?'].map(cual)).toEqual(['solar-red', 'solar-aislado', 'solar-aislado', 'solar-hibrido', 'solar-micro', 'solar-bombeo']);
    expect(await reglas('¿cómo instalo paneles solares en mi casa?')).toEqual(['app']);
    expect(await reglas('¿Qué debe cumplir la instalación de paneles solares según el RETIE?')).toEqual(['norma']);
  });

  it('en la norma busca con las palabras de la persona, menos cuando sigue otra pregunta', () => {
    expect(primerPaso('norma', '¿De qué color es el neutro?', false)).toEqual({ nombre: 'buscar_retie', datos: { consulta: '¿De qué color es el neutro?' } });
    expect(primerPaso('norma', '¿y en el baño?', true)).toBeUndefined();
  });
});
