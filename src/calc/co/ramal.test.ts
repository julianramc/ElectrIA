import { describe, expect, it } from 'vitest';
import { verificarRamal } from './ramal';

// Fuente: NTC 2050 segunda actualización, Tabla 210.24, página 64.
describe('verificarRamal', () => {
  it('da el calibre mínimo de cada circuito', () => {
    const minimos = [15, 20, 30, 40, 50].map((proteccion_A) => verificarRamal({ proteccion_A, calibre: '6', carga_A: 10 }).valor.calibreMinimo);
    expect(minimos).toEqual(['14', '12', '10', '8', '6']);
  });

  it('acepta el calibre mínimo o uno más grueso y rechaza uno más delgado', () => {
    expect(verificarRamal({ proteccion_A: 20, calibre: '12', carga_A: 16, tomacorriente_A: 15 }).estado).toBe('cumple');
    expect(verificarRamal({ proteccion_A: 20, calibre: '1/0', carga_A: 16 }).estado).toBe('cumple');
    const r = verificarRamal({ proteccion_A: 20, calibre: '14', carga_A: 16 });
    expect(r.estado).toBe('no-cumple');
    expect(r.advertencias).toEqual(['Un circuito de 20 A necesita como mínimo 12 AWG en cobre.']);
  });

  it('rechaza la sobrecarga y el tomacorriente que no corresponde', () => {
    expect(verificarRamal({ proteccion_A: 15, calibre: '14', carga_A: 15.1 }).estado).toBe('no-cumple');
    expect(verificarRamal({ proteccion_A: 15, calibre: '14', carga_A: 10, tomacorriente_A: 20 }).estado).toBe('no-cumple');
    expect(verificarRamal({ proteccion_A: 40, calibre: '8', carga_A: 30, tomacorriente_A: 50 }).estado).toBe('cumple');
  });

  it('no opina fuera de la tabla', () => {
    expect(verificarRamal({ proteccion_A: 25, calibre: '10', carga_A: 10 })).toMatchObject({ estado: 'revisar', valor: { calibreMinimo: null, cargaMaxima_A: null } });
    expect(verificarRamal({ proteccion_A: 20, calibre: '11', carga_A: 10 }).estado).toBe('revisar');
    expect(verificarRamal({ proteccion_A: 20, calibre: '12', carga_A: NaN }).estado).toBe('revisar');
  });
});
