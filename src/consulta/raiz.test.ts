import { describe, expect, it } from 'vitest';
import { raiz, sinTildes } from './raiz';

const r = (p: string) => raiz(sinTildes(p.toLowerCase()));

describe('Raíz de una palabra en español', () => {
  // 42 palabras del RETIE al azar, con la raíz que da snowballstemmer 3.2.1. En todo el vocabulario de la norma (6.926 palabras sin
  // tilde) coinciden 6.910; las otras 16 se apartan a propósito, para que valga igual escribir con tildes o sin ellas.
  it.each(Object.entries({
    tejidos: 'tej', encendido: 'encend', indefinidamente: 'indefinid', utilizado: 'utiliz', realizan: 'realiz', agruparse: 'agrup', pasacables: 'pasac',
    emitidas: 'emit', uniformes: 'uniform', aparecen: 'aparec', construyan: 'constru', circuito: 'circuit', inseguro: 'insegur', pelusas: 'pelus', elevadoras: 'elev',
    interconectarse: 'interconect', refuerzos: 'refuerz', cartas: 'cart', robustos: 'robust', emitidos: 'emit', actualizaciones: 'actualiz', diagramas: 'diagram',
    magnesio: 'magnesi', establecerse: 'establec', cuidados: 'cuid', involuntaria: 'involuntari', contaminantes: 'contamin', auriculares: 'auricular',
    conducente: 'conducent', suscritos: 'suscrit', suscribir: 'suscrib', objeto: 'objet', compartimento: 'compartiment', comprobable: 'comprob',
    absolutamente: 'absolut', accione: 'accion', despeje: 'despej', determinar: 'determin', contravenga: 'contraveng', controla: 'control',
    evidencian: 'evidenci', filtros: 'filtr'
  }))('%s → %s', (palabra, esperada) => expect(r(palabra)).toBe(esperada));

  it('las formas de una misma palabra dan la misma raíz, con tilde o sin ella', () => {
    for (const grupo of [['instalar', 'instalación', 'instalacion', 'instalaciones', 'instaladas', 'instalarlo'], ['electrodo', 'electrodos'], ['transformador', 'transformadores'],
      ['tubería', 'tuberia', 'tuberías'], ['protección', 'protecciones'], ['conductor', 'conductores'], ['reutilizar', 'reutilizarlos', 'reutilizado'], ['primario', 'primaria']]) {
      expect(new Set(grupo.map(r)).size, grupo.join(', ')).toBe(1);
    }
  });

  it('no toca siglas cortas ni números', () => {
    for (const p of ['dps', 'awg', 'kva', '13,2', '3.12.3', 'pvc']) expect(raiz(p)).toBe(p);
  });
});
