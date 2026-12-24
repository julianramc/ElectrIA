import { describe, expect, it } from 'vitest';
import { callTool, groupOf, toolByName, type ToolContext } from './tools';
import { CO_TOOLS } from './coTools';

const ctx: ToolContext = { folder: '.', anywhere: false };
const llamar = (nombre: string, entradas: Record<string, unknown>) => Promise.resolve(callTool(toolByName(nombre)!, entradas, ctx)) as Promise<Record<string, unknown>>;

describe('Herramientas de Colombia en el servidor MCP', () => {
  it('van en su propio grupo, no cambian proyectos y no necesitan uno', () => {
    expect(CO_TOOLS.every((t) => groupOf(t) === 'co' && !t.writes && !t.usesProject)).toBe(true);
    expect(CO_TOOLS.map((t) => t.name)).toEqual(expect.arrayContaining(['buscar_retie', 'leer_retie', 'co_caida_de_tension', 'co_calibre_de_circuito']));
  });

  it('busca en el RETIE y cita el numeral', async () => {
    const r = await llamar('buscar_retie', { pregunta: '¿Cuántos ohmios puede tener la puesta a tierra de una casa?' }) as { hallazgos: { cita: string; texto: string }[] };
    expect(r.hallazgos.map((h) => h.cita)).toContain('RETIE L3 · 3.12.3');
    expect(await llamar('buscar_retie', { pregunta: '¿Quién ganó el mundial de fútbol?' })).toEqual({ hallazgos: [], aviso: 'No lo encontré en el RETIE.' });
  });

  it('lee un numeral completo, por partes si es largo', async () => {
    const a = await llamar('leer_retie', { numeral: '3.12.3' });
    expect(a).toMatchObject({ cita: 'RETIE L3 · 3.12.3', pagina: 47 });
    expect(a.texto).toContain('25 Ω');
    const largo = await llamar('leer_retie', { numeral: '1.2.1' });
    expect((largo.texto as string).length).toBe(6000);
    expect(await llamar('leer_retie', { numeral: '1.2.1', desde: largo.sigueEn as number })).toMatchObject({ sigueEn: 12000 });
    await expect((async () => llamar('leer_retie', { numeral: '9.9' }))()).rejects.toThrow('El RETIE no tiene el numeral 9.9.');
  });

  it('un cálculo responde corto: el resultado, si cumple, las advertencias y las normas', async () => {
    expect(await llamar('co_caida_de_tension', { corriente_A: 20, longitud_m: 30, calibre: '12', tension_V: 120 })).toEqual({
      resultado: '30 m en 12 AWG: 6,017 %', estado: 'no-cumple', datos: { 'En voltios': '7,22 V' },
      advertencias: expect.arrayContaining([expect.stringContaining('máximo obligatorio de 5 % del RETIE')]),
      normas: expect.arrayContaining(['RETIE L3, Título 26, literal f'])
    });
  });

  it('un dato que la herramienta no conoce es un error, no algo que se ignore', () => {
    expect(() => callTool(toolByName('co_ampacidad')!, { calibre: '12', altura_m: 3 }, ctx)).toThrow(/altura_m/);
  });
});
