import { describe, expect, it } from 'vitest';
import { calificar, resumen, revisarBanco } from '../tools/consulta/calificar.mjs';
// @ts-expect-error — script ESM sin declaraciones de tipos
import { reunir } from '../tools/consulta/reunir.mjs';

// Los textos de estas pruebas son inventados: ninguno sale de una norma.
describe('volver párrafos las líneas del PDF', () => {
  it('une las líneas de un párrafo y separa los literales', () => {
    expect(reunir([{ pagina: 4, texto: 'La casa debe\ntener puerta:\na. De madera\nmaciza.\nb. De hierro.' }])).toEqual([[4, 'La casa debe tener puerta:\na. De madera maciza.\nb. De hierro.']]);
  });

  it('una página nueva empieza otro trozo, para citar la página exacta', () => {
    expect(reunir([{ pagina: 4, texto: 'La casa debe' }, { pagina: 5, texto: 'tener puerta.' }, { pagina: 5, texto: 'Y ventana.' }])).toEqual([[4, 'La casa debe'], [5, 'tener puerta.\nY ventana.']]);
  });

  it('cada fila de una tabla queda en su renglón hasta la fuente', () => {
    expect(reunir([{ pagina: 1, texto: 'Tabla 1.2. a. Alturas\nPuerta 2 m\nVentana 1 m\nFuente: propia.\nEl resto sigue\nigual.' }])[0][1].split('\n')).toEqual(['Tabla 1.2. a. Alturas', 'Puerta 2 m', 'Ventana 1 m', 'Fuente: propia.', 'El resto sigue igual.']);
  });
});

describe('calificar una consulta', () => {
  const banco = { que_es: '', preguntas: [{ pregunta: 'uno', numerales: ['1.1'], comprobar: '2 m' }, { pregunta: 'dos', numerales: ['1.2', '1.3'] }, { pregunta: 'tres', numerales: ['1.4'] }], fuera: ['x', 'y'] };
  const nota = calificar(banco, (p) => ({ uno: { numerales: ['1.1'], seguro: true }, dos: { numerales: ['9', '1.3'], seguro: true }, tres: { numerales: [], seguro: false }, x: { numerales: ['1.1'], seguro: false }, y: { numerales: ['1.1'], seguro: true } })[p]!);

  it('cuenta la primera cita, las tres primeras y lo que no está en la norma', () => {
    expect([nota.primero, nota.tres, nota.total, nota.bienFuera]).toEqual([1, 2, 3, 1]);
    expect(resumen(nota)).toMatch(/de primera: 1 de 3\nEntre las tres primeras: {2}2 de 3\nNo la da por respondida cuando no está en la norma: 1 de 2/);
  });

  it('avisa si el banco dice algo que la norma no dice', () => {
    expect(revisarBanco(banco, (n) => (n === '1.4' ? null : 'mide 3 m'))).toEqual(['1.1 no dice "2 m": uno', '1.4 no existe: tres']);
    expect(revisarBanco(banco, () => 'mide\n2 m')).toEqual([]);
  });
});
