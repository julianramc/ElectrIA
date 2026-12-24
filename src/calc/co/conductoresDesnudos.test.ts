import { describe, expect, it } from 'vitest';
import { corrienteDesnudo_A, desnudo, DESNUDOS, reactanciaDesnudo_ohmkm, resistenciaDesnudo_ohmkm } from './conductoresDesnudos';

const d = (codigo: string) => desnudo(codigo)!;

describe('conductores desnudos', () => {
  it('las filas son coherentes: al subir de calibre baja la resistencia y suben el peso y la carga de rotura', () => {
    for (const tipo of ['acsr', 'aaac'] as const) {
      const filas = DESNUDOS.filter((x) => x.tipo === tipo && x.codigo !== 'Waxwing'); // con un solo hilo de acero, es más liviano que el que le sigue
      filas.slice(1).forEach((x, i) => {
        expect(x.r20_ohmkm, x.codigo).toBeLessThan(filas[i].r20_ohmkm);
        expect(x.rotura_kgf, x.codigo).toBeGreaterThan(filas[i].rotura_kgf);
        expect(x.peso_kgkm, x.codigo).toBeGreaterThan(filas[i].peso_kgkm);
      });
    }
  });
  // La columna de reactancia del catálogo es con los conductores a 0,3048 m: Raven 0,3423, Penguin 0,3161, Linnet 0,2800 Ω/km.
  it('la reactancia da la del catálogo a 0,3048 m', () => {
    expect(reactanciaDesnudo_ohmkm(d('Raven'), 0.3048)).toBeCloseTo(0.3423, 3);
    expect(reactanciaDesnudo_ohmkm(d('Penguin'), 0.3048)).toBeCloseTo(0.3161, 3);
    expect(reactanciaDesnudo_ohmkm(d('Linnet'), 0.3048)).toBeCloseTo(0.28, 3);
  });
  it('la resistencia pasa por los dos valores de la tabla', () => {
    expect(resistenciaDesnudo_ohmkm(d('Raven'), 20)).toBe(0.521);
    expect(resistenciaDesnudo_ohmkm(d('Raven'), 75)).toBeCloseTo(0.717, 12);
  });
});

describe('corriente que aguantan', () => {
  // Catálogo ACSR: 40 °C de ambiente, 80 °C en el conductor, a nivel del mar.
  it('ACSR: la del catálogo, a menos de 2,5 %', () => {
    for (const x of DESNUDOS.filter((y) => y.tipo === 'acsr')) expect(Math.abs(corrienteDesnudo_A(x, { ambiente_C: 40, altitud_m: 0, conductor_C: 80 }) / x.corrienteCatalogo_A - 1), x.codigo).toBeLessThan(0.025);
  });
  // Catálogo AAAC: 25 °C de ambiente, 75 °C en el conductor.
  it('AAAC: la del catálogo, a menos de 0,5 %', () => {
    for (const x of DESNUDOS.filter((y) => y.tipo === 'aaac')) expect(Math.abs(corrienteDesnudo_A(x, { ambiente_C: 25, altitud_m: 0 }) / x.corrienteCatalogo_A - 1), x.codigo).toBeLessThan(0.005);
  });
  // GM-09, tabla 2: Raven 208,3 A en clima cálido, 211,6 en templado y 219,3 en frío; Waxwing 384,2, 390,2 y 404,6.
  it('la de la guía GM-09 de EPM por clima, a menos de 3 %', () => {
    const climas = [{ ambiente_C: 34, altitud_m: 1000 }, { ambiente_C: 30, altitud_m: 2000 }, { ambiente_C: 24, altitud_m: 3000 }];
    const guia: Record<string, number[]> = { Raven: [208.337, 211.628, 219.27], Waxwing: [384.21, 390.198, 404.64], Linnet: [451.752, 458.761, 475.94] };
    for (const [codigo, valores] of Object.entries(guia)) valores.forEach((I, i) => expect(Math.abs(corrienteDesnudo_A(d(codigo), climas[i]) / I - 1), `${codigo} ${i}`).toBeLessThan(0.03));
  });
  it('sin diferencia de temperatura no aguanta nada', () => expect(corrienteDesnudo_A(d('Raven'), { ambiente_C: 75, altitud_m: 0 })).toBe(0));
});
