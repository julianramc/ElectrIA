import { describe, expect, it } from 'vitest';
import { huellaDe, partirEnPasajes } from '../../consulta/buscador';
import { cargarAprendido } from './aprendido';
import { cargarRetie } from './index';

describe('Lo que aprendió el buscador', () => {
  it('corresponde al texto del RETIE que trae la app: si cambia, hay que correr npm run ia:entrenar', async () => {
    const pasajes = partirEnPasajes((await cargarRetie()).filter((a) => a.texto.length)), a = await cargarAprendido();
    expect(a.huella).toBe(huellaDe(pasajes));
    expect(a.preguntas).toHaveLength(pasajes.length);
    expect(a.preguntas.filter((p) => p.length).length / pasajes.length).toBeGreaterThan(0.6);
  });
});
