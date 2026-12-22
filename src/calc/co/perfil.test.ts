import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import colores from '../../norms/tables/retie-3-5-a.json';
import { PERFIL_CO, SISTEMAS_BT, sirveMotorTrifasico, sistemaBt } from './perfil';

describe('perfil Colombia', () => {
  // Fuente: RETIE (Resolución 40284 de 2026), Libro 3, Título 9, página 30.
  it('trae la frecuencia y las tensiones del RETIE', () => {
    expect(PERFIL_CO.frecuencia_Hz).toBe(60);
    expect(PERFIL_CO.tensionesMt_kV).toEqual([13.2, 44]);
    expect(SISTEMAS_BT.map((s) => [s.fases, s.hilos, s.tensionFaseNeutro_V, s.tensionFaseFase_V])).toEqual([[1, 3, 120, 240], [3, 4, 120, 208], [3, 4, 277, 480]]);
  });

  it('las dos tensiones de cada sistema son coherentes', () => {
    // Trifásico: fase-fase = √3 · fase-neutro. Trifilar: el neutro es el punto medio, fase-fase = 2 · fase-neutro.
    for (const s of SISTEMAS_BT) expect(s.tensionFaseFase_V / s.tensionFaseNeutro_V, s.id).toBeCloseTo(s.fases === 3 ? Math.sqrt(3) : 2, 2);
  });

  it('cada sistema tiene su fila de colores con la misma tensión y los mismos hilos', () => {
    for (const s of SISTEMAS_BT) {
      const fila = colores.sistemas.find((c) => c.id === s.coloresId)!;
      expect(fila.tension_V, s.id).toContain(`${s.tensionFaseFase_V}/${s.tensionFaseNeutro_V}`);
      expect(fila.conductores).toContain(`${s.hilos} hilos`);
    }
  });

  it('no deja pasar el 120/240 V a los estudios trifásicos', () => {
    expect(SISTEMAS_BT.filter(sirveMotorTrifasico).map((s) => s.id)).toEqual(['3f4h-120-208', '3f4h-277-480']);
    expect(sirveMotorTrifasico(sistemaBt('1f3h-120-240'))).toBe(false);
    expect(sirveMotorTrifasico({ fases: 3, tensionFaseFase_V: 240, tensionFaseNeutro_V: 120 })).toBe(false);
  });

  // Solo en un equipo con las normas: los PDF no están en el repositorio.
  const dir = process.env.NORMAS_DIR;
  const hay = !!dir && existsSync(dir) && readdirSync(dir).some((f) => /^Libro-3-Resolucion-40284/.test(f));
  it.skipIf(!hay)('coincide con el Título 9 del PDF', async () => {
    // @ts-expect-error — script ESM sin declaraciones de tipos
    const { FUENTES, leerFuente } = await import('../../../tools/ingest/ingest.mjs');
    const libro = await leerFuente(dir, FUENTES[2]);
    const a = libro.articulos.find((x: { numeral: string }) => x.numeral === '3.9');
    const t = a.texto.replace(/\s+/g, ' ');
    expect(a.pagina).toBe(30);
    expect(t).toContain(`frecuencia estándar del sistema eléctrico colombiano es de ${PERFIL_CO.frecuencia_Hz} Hz`);
    expect(t).toMatch(/sistemas trifásicos 120 V fase tierra, 208 V fase-fase; para sistemas monofásicos trifilares 120 V fase- ?tierra, 240 V/);
    const mt = /Media tensión.*?nominales de ([^.]+)\./.exec(t)![1];
    for (const kv of PERFIL_CO.tensionesMt_kV) expect(mt).toContain(`${kv.toLocaleString('es-CO')} kV`);
  }, 60000);
});
