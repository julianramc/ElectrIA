import { describe, expect, it } from 'vitest';
import { coordinar } from './coordinacion';

const v = (p: Parameters<typeof coordinar>[0]) => coordinar(p).valor!;

describe('coordinación por corriente', () => {
  // Reglas de la guía de selectividad de Schneider: razón de 1,6 o más en sobrecarga.
  it('sobrecarga por la razón de corrientes', () => {
    expect(v({ arriba_A: 80, abajo_A: 20 })).toMatchObject({ razon: 4, sobrecarga: 'cumple' });
    expect(v({ arriba_A: 32, abajo_A: 20 }).sobrecarga).toBe('cumple'); // 1,6 justo
    expect(v({ arriba_A: 30, abajo_A: 20 }).sobrecarga).toBe('revisar');
    expect(v({ arriba_A: 20, abajo_A: 20 }).sobrecarga).toBe('no-cumple');
  });
  it('cortocircuito hasta donde el de arriba no dispara al instante', () => {
    // Caja moldeada de 80 A con magnético en 10 × In y 20 % de tolerancia: 640 A.
    const p = { arriba_A: 80, abajo_A: 20, sinDisparo_A: 640 };
    expect(v({ ...p, falla_A: 600 })).toMatchObject({ cortocircuito: 'total', estado: 'cumple' });
    expect(v({ ...p, falla_A: 5000 })).toMatchObject({ cortocircuito: 'parcial', limite_A: 640, estado: 'revisar' });
    expect(coordinar({ ...p, falla_A: 5000 }).advertencias[0]).toContain('640');
    expect(v(p)).toMatchObject({ cortocircuito: 'sin-dato', estado: 'revisar' });
    expect(v({ ...p, falla_A: NaN }).cortocircuito).toBe('sin-dato');
  });
  it('sin corrientes no hay resultado, y siempre cita el RETIE', () => {
    expect(coordinar({ arriba_A: NaN, abajo_A: 20 }).valor).toBeNull();
    expect(coordinar({ arriba_A: 80, abajo_A: 20 }).referencias[0]).toMatchObject({ norma: 'RETIE L3', numeral: 'Artículo 3.8.1, literal a' });
  });
});
