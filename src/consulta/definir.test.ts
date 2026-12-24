import { beforeAll, describe, expect, it } from 'vitest';
import { cargarRetie } from '../data/retie';
import { definicionCorta, definiciones, definir, pideDefinicion, type Definicion } from './definir';

let de: Map<string, Definicion>;
beforeAll(async () => { de = definiciones(await cargarRetie()); });
const que = (q: string) => definir(q, de)?.termino;

describe('las definiciones del RETIE', () => {
  it('encuentra el término por su nombre, su sigla o como se dice en obra', () => {
    expect(['¿Qué es una acometida?', '¿qué es un DPS?', '¿Qué es un breaker?', '¿qué significa interruptor de falla a tierra?', 'define cable blindado', '¿qué es polo a tierra?', '¿Qué se entiende por persona competente según el RETIE?'].map(que)).toEqual([
      'Acometida', 'Dispositivo de protección contra sobretensiones transitorias – DPS', 'Interruptor automático', 'Interruptor de falla a tierra', 'Cable apantallado o cable blindado', 'Puesta a tierra', 'Persona competente']);
  });

  it('no inventa: lo que no define, o lo que pide más, queda sin respuesta', () => {
    expect(['¿qué es un transformador?', '¿qué es el factor de potencia?', '¿qué es lo que exige el RETIE para una ducha?', '¿qué diferencia hay entre un breaker y un diferencial?', '¿Qué cable lleva una ducha?'].map(que)).toEqual(Array(5).fill(undefined));
    expect(pideDefinicion('¿dónde se pone el DPS?')).toBe(false);
  });

  it('la respuesta corta termina en una frase entera de la norma', () => {
    for (const d of new Set(de.values())) { const c = definicionCorta(d); expect(d.texto.startsWith(c), d.termino).toBe(true); expect(c.length, d.termino).toBeGreaterThan(10); }
  });
});
