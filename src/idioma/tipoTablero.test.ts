import { afterEach, describe, expect, it } from 'vitest';
import { usarDiccionario } from './index';
import { tipoTablero } from './tipoTablero';

afterEach(() => usarDiccionario(null));

describe('tipoTablero', () => {
  it('deja el código cuando la app está en inglés', () => expect(tipoTablero('MDB')).toBe('MDB'));
  it('muestra el nombre colombiano cuando está en español', () => {
    usarDiccionario({});
    expect(tipoTablero('MDB')).toBe('General');
    expect(tipoTablero('SMDB')).toBe('Subtablero');
    expect(tipoTablero('DB')).toBe('Distribución');
  });
  it('conserva un tipo que no conoce y admite que falte', () => {
    usarDiccionario({});
    expect(tipoTablero('UPS')).toBe('UPS');
    expect(tipoTablero(undefined)).toBe('');
  });
});
