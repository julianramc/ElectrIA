import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Buscador } from './buscador';
import { camposDe, correrConTextos, textosIniciales } from './campos';
import { articuloDeReferencia, cargarBuscador, tieneTexto } from './cargar';
import { HERRAMIENTAS, herramientaPorNombre } from './herramientas';
import { leerPedido } from './leerPedido';

const con = (pregunta: string) => {
  const p = leerPedido(pregunta)!, h = herramientaPorNombre(p.herramienta)!, campos = camposDe(h);
  return { h, campos, textos: textosIniciales(campos, p.datos) };
};

describe('Los campos de cada herramienta', () => {
  it('todos tienen nombre, y sus listas, texto', () => {
    for (const h of HERRAMIENTAS) for (const c of camposDe(h)) {
      expect(c.etiqueta, `${h.nombre}.${c.clave}`).not.toBe(c.clave);
      for (const [v, t] of c.opciones ?? []) expect(t, `${h.nombre}.${c.clave}.${v}`).toMatch(/^\p{Lu}|\d/u);
    }
  });

  it('la pregunta llena el formulario y lo demás queda a la vista como supuesto', () => {
    const { h, campos, textos } = con('caída de tensión con 20 A a 30 m en 12 AWG a 120 V');
    expect(textos).toMatchObject({ corriente_A: '20', longitud_m: '30', calibre: '12', tension_V: '120', material: 'cobre', factor_potencia: '0,9', tramo: 'ramal' });
    const { calculo } = correrConTextos(h, campos, textos);
    // El mismo número que da la herramienta si se llama directo.
    expect(calculo!.principal.valor).toBe(h.correr({ corriente_A: 20, longitud_m: 30, calibre: '12', tension_V: 120 }).principal.valor);
  });

  it('dice qué falta y no inventa el dato', () => {
    const { h, campos, textos } = con('caída de tensión a 30 m');
    expect(correrConTextos(h, campos, textos).faltan).toEqual(['Corriente', 'Calibre', 'Tensión']);
  });

  it('una tensión que la herramienta no acepta queda vacía', () => {
    const { textos } = con('caída de tensión con 20 A a 30 m a 13,2 kV en 2 AWG');
    expect(textos.tension_V).toBe('');
  });

  it('un número mal escrito se señala, no se redondea', () => {
    const { h, campos, textos } = con('motor de 5 hp a 220 V');
    expect(correrConTextos(h, campos, { ...textos, potencia_hp: '5..' }).faltan).toEqual(['Potencia']);
  });
});

describe('Del chip al artículo', () => {
  let b: Buscador;
  beforeAll(async () => { b = await cargarBuscador(); });

  it.each([
    ['Título 26, literal f', '3.26'], ['Artículo 3.8.1, literal a', '3.8.1'], ['Tabla 3.5.a', '3.5'], ['3.12.2.2, Tabla 3.12.2.2.a', '3.12.2.2']
  ])('%s', (numeral, esperado) => expect(articuloDeReferencia({ norma: 'RETIE L3', numeral, edicion: '' }, b)?.numeral).toBe(esperado));

  it('cada cita del RETIE que hay en los cálculos y en las guías abre un artículo', () => {
    const archivos = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f)).map((f) => readFileSync(`src/${f}`, 'utf8'));
    const citas = archivos.flatMap((t) => [
      ...[...t.matchAll(/norma: '(RETIE L\d)', numeral: '([^']+)'/g)].map((m) => ({ norma: m[1], numeral: m[2] })),
      ...[...t.matchAll(/\bretie(?:L3)?\('([^']+)'\)/g)].map((m) => ({ norma: 'RETIE L3', numeral: m[1] })),
      ...[...t.matchAll(/\bretie26\('([^']+)'\)/g)].map((m) => ({ norma: 'RETIE L3', numeral: `Título 26, ${m[1]}` }))
    ]);
    expect(citas.length).toBeGreaterThan(20);
    expect(citas.filter((r) => !tieneTexto({ ...r, edicion: '' }) || !articuloDeReferencia({ ...r, edicion: '' }, b))).toEqual([]);
  });
});
