import { beforeAll, describe, expect, it } from 'vitest';
import { cargarRetie } from '../data/retie';
import ajuste from '../../tools/consulta/ajuste.json';
import banco from '../../tools/consulta/banco.json';
import { calificar, revisarBanco } from '../../tools/consulta/calificar.mjs';
import { cita, crearBuscador, palabras, PESOS, type Articulo, type Buscador } from './buscador';

let retie: Buscador;
beforeAll(async () => { retie = crearBuscador(await cargarRetie()); });
const citar = (pregunta: string) => { const h = retie.buscar(pregunta, 10); return { numerales: h.map((x) => x.articulo.numeral), seguro: h[0]?.seguro ?? false, pasaje: h[0] && `${h[0].pasaje}\n${h[0].ademas?.pasaje ?? ''}` }; };

describe('El RETIE dentro de la app', () => {
  it('trae los cuatro libros y los anexos de la edición vigente, y ninguna otra norma', () => {
    expect(retie.articulos).toHaveLength(534);
    expect(new Set(retie.articulos.map((a) => a.libro))).toEqual(new Set([1, 2, 3, 4, null]));
    expect(new Set(retie.articulos.map((a) => a.norma))).toEqual(new Set(['RETIE']));
    expect(new Set(retie.articulos.map((a) => a.edicion))).toEqual(new Set(['Resolución 40284 del 23 de junio de 2026']));
  });

  it('las preguntas citan numerales que existen y respuestas que están en su artículo', () => {
    const texto = (n: string) => retie.articulos.filter((a) => a.numeral === n).flatMap((a) => a.texto.map((t) => t.texto)).join('\n') || null;
    expect(banco.preguntas).toHaveLength(50);
    expect(revisarBanco(banco, texto)).toEqual([]);
    expect(revisarBanco(ajuste, texto)).toEqual([]);
    const repetidas = new Set(ajuste.preguntas.map((p) => p.pregunta));
    expect(banco.preguntas.filter((p) => repetidas.has(p.pregunta))).toEqual([]);
  });

  it('dice en qué numeral, libro y página está', () => {
    const [h] = retie.buscar('¿Cada cuánto hay que revisar la puesta a tierra en baja tensión?');
    expect([cita(h.articulo), h.pagina, h.seguro]).toEqual(['RETIE L3 · 3.12.6', 51, true]);
    expect(cita(retie.articulo('3.12')!)).toBe('RETIE L3 · Título 12');
    expect(cita(retie.articulo('Anexo 5')!)).toBe('RETIE · Anexo 5');
  });

  it('un numeral lleva directo a su artículo', () => {
    expect(retie.buscar('3.12.3').map((h) => h.articulo.titulo)).toEqual(['Valores de referencia de resistencia de puesta a tierra']);
    expect(retie.buscar('artículo 3.17.15')[0].articulo.titulo).toMatch(/^Duchas eléctricas/);
  });

  it('entiende cómo se habla en la obra, con tildes o sin ellas', () => {
    expect(citar('puedo reutilizar un breaker').numerales.slice(0, 2).sort()).toEqual(['3.1.2.2', '3.17.19']);
    expect(citar('¿Dónde va el suiche, en la fase o en el neutro?').numerales[0]).toBe('3.17.20');
    expect(citar('que color es el neutro')).toEqual(citar('¿Qué color es el neutro?'));
  });

  // Medido el 24 dic 2026. Si un cambio baja estos números, se revisa el cambio; no el banco.
  it('acierta al menos lo medido en el banco de 50 preguntas', () => {
    const nota = calificar(banco, citar);
    expect(nota.primero).toBeGreaterThanOrEqual(38);
    expect(nota.tres).toBeGreaterThanOrEqual(47);
    expect(nota.muestra).toBeGreaterThanOrEqual(30);
    expect(nota.bienFuera).toBe(10);
  });
});

describe('Buscar', () => {
  const art = (numeral: string, titulo: string, texto: string): Articulo => ({ norma: 'N', edicion: '1', libro: 1, tipo: 'articulo', numeral, titulo, pagina: 1, texto: texto ? [{ pagina: 1, texto }] : [] });

  it('lee números con coma o con punto, y las unidades', () => {
    expect(palabras('Línea de 13.2 kV y 1.000 V, 25 Ω')).toEqual(['linea', 'de', '13,2', 'kv', 'y', '1.000', 'v', '25', 'ohmio']);
  });

  it('sin palabras que buscar, o si la norma no habla de eso, no devuelve nada', () => {
    const b = crearBuscador([art('1.1', 'Postes', 'Los postes de madera.'), art('1.2', 'Cables', 'Los cables de cobre.')]);
    expect(b.buscar('¿y el de la?')).toEqual([]);
    expect(b.buscar('receta de torta')).toEqual([]);
    expect(b.buscar('')).toEqual([]);
  });

  it('un título que solo agrupa a otros no se cita como respuesta, pero ayuda a los de abajo', () => {
    const b = crearBuscador([art('1.1', 'Postes de madera', ''), art('1.1.1', 'Altura', 'Mide 8 m.'), art('1.2.1', 'Altura', 'Mide 9 m.')], { ...PESOS, minimo: 0 });
    expect(b.buscar('altura de un poste de madera').map((h) => h.articulo.numeral)).toEqual(['1.1.1', '1.2.1']);
  });

  it('un párrafo partido entre dos páginas se muestra completo', () => {
    const b = crearBuscador([{ ...art('1.1', 'Postes', ''), texto: [{ pagina: 1, texto: 'Primero.\nLos postes de madera deben' }, { pagina: 2, texto: 'tener 8 m.\nOtra cosa.' }] }], { ...PESOS, minimo: 0 });
    const [h] = b.buscar('postes de madera');
    expect([h.pasaje, h.pagina]).toEqual(['Primero.\nLos postes de madera deben tener 8 m.', 1]);
  });

  it('marca las palabras de la pregunta y sus sinónimos sin cambiar el texto', () => {
    const texto = 'La regulación (caída de tensión) no supere el 3 %.';
    const trozos = retie.marcar('¿Cuánta caída se permite?', texto);
    expect(trozos.map((t) => t.texto).join('')).toBe(texto);
    expect(trozos.filter((t) => t.marca).map((t) => t.texto)).toEqual(['caída']);
  });

  it('un nombre como «constructor» se busca como cualquier palabra', () => {
    expect(crearBuscador([art('1.1', 'Quién firma', 'Firma el constructor.')]).buscar('constructor')).toHaveLength(1);
  });
});
