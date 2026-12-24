import { describe, expect, it } from 'vitest';
import { numeroEs } from './numeroEs';

describe('Números como se escriben en Colombia', () => {
  it('da lo mismo que toLocaleString, con cualquier cantidad de decimales', () => {
    for (const n of [0, -0, 0.005, 1.005, 12.3456789, 1234.5, -98765.4321, 1e12, 1e-9, NaN, Infinity])
      for (const d of [0, 1, 2, 4, 9]) {
        expect(numeroEs(n, d)).toBe(n.toLocaleString('es-CO', { maximumFractionDigits: d }));
        expect(numeroEs(n, d, true)).toBe(n.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d }));
      }
  });

  it('punto de miles y coma decimal', () => expect(numeroEs(1234.567, 2)).toBe('1.234,57'));
});
