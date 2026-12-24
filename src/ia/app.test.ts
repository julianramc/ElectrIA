import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buscarLugar } from './app';

interface Caso { id: string; pregunta: string; espera: { vista?: string[] } }
const de = (f: string): Caso[] => JSON.parse(readFileSync(`tools/ia/${f}.json`, 'utf8')).casos.filter((c: Caso) => c.espera.vista);

describe('qué pantalla abrir', () => {
  it('encuentra la pantalla en las preguntas de los bancos', () => {
    // Con las palabras solas eran 50 de las 57 del tercer examen; con lo aprendido de los otros bancos, 55.
    for (const f of ['banco', 'practica', 'examen2', 'examen3', 'practica4', 'examen4']) {
      const casos = de(f), mal = casos.filter((c) => !c.espera.vista!.includes(buscarLugar(c.pregunta, 1)[0]?.vista ?? ''));
      expect(mal.length / casos.length, `${f}: ${mal.map((c) => `${c.id} ${c.pregunta}`).join('\n')}`).toBeLessThan(0.06);
    }
  });
  it('lo que no es de la app no abre una pantalla por parecerse', () => {
    expect(buscarLugar('hola, qué tal', 1)).toEqual([]);
  });
});
