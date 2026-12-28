import { describe, expect, it } from 'vitest';
import tabla from '../../norms/tables/ntc-2050-392.json';
import { TABLAS } from '../../data/retie/tablas';
import { bandeja, corrienteEnBandeja, escogerAncho, type CableEnBandeja, type PedidoBandeja } from './bandeja';

const PULG = 25.4;
/** Un cable de tres conductores, con el diámetro en pulgadas. */
const tres = (calibre: string, d_pulg: number, cantidad: number): CableEnBandeja => ({ calibre, conductores: 3, diametro_mm: d_pulg * PULG, cantidad });
const uno = (calibre: string, d_pulg: number, cantidad: number): CableEnBandeja => ({ calibre, conductores: 1, diametro_mm: d_pulg * PULG, cantidad });
const pide = (cables: CableEnBandeja[], x: Partial<PedidoBandeja> = {}) => bandeja({ tipo: 'escalera', reserva_pct: 0, cables, ...x });

/** Ejemplos de Cooper B-Line, Cable Tray Manual, sobre el NEC, que tiene las mismas reglas y las tablas en pulgadas. */
describe('ejemplos publicados con cables multiconductores', () => {
  it('todos de 4/0 AWG o más: la suma de diámetros', () => {
    // 4 × 2,26 + 3 × 1,76 + 10 × 1,55 = 29,82 pulgadas. El manual escoge 30 pulgadas, 762 mm. La NTC redondea esa bandeja a 750 mm, y 757,4 no caben.
    const v = pide([tres('500', 2.26, 4), tres('250', 1.76, 3), tres('4/0', 1.55, 10)]).valor!;
    expect(v.grupos).toMatchObject([{ regla: 'capa', numeral: '392.22(A)(1)(a)' }]);
    expect(v.ocupado_mm / PULG).toBeCloseTo(29.82, 6);
    expect(v).toMatchObject({ ancho_mm: 900, niveles: 1 });
  });
  it('grandes y pequeños juntos: 24 pulgadas, 600 mm', () => {
    // Grandes: 3 × 2,26 + 4 × 1,55 = 12,98 pulgadas. Los demás suman 10,6 pulgadas²: 20 de 0,17, 20 de 0,20 y 4 de 0,80. El manual pide 22,07 pulgadas y escoge 24.
    const d = (area: number) => Math.sqrt((4 * area) / Math.PI);
    const v = pide([tres('500', 2.26, 3), tres('4/0', 1.55, 4), tres('12', d(0.17), 20), tres('10', d(0.2), 20), tres('2', d(0.8), 4)]).valor!;
    expect(v.grupos[0]).toMatchObject({ regla: 'mixta', numeral: '392.22(A)(1)(c)' });
    expect(v.grupos[0].sumaDiametros_mm / PULG).toBeCloseTo(12.98, 6);
    expect(v.grupos[0].area_mm2 / PULG ** 2).toBeCloseTo(10.6, 6);
    // La tabla métrica viene redondeada: 22,07 pulgadas son 560,6 mm.
    expect(Math.abs(v.ocupado_mm - 22.07 * PULG)).toBeLessThan(5);
    expect(v.ancho_mm).toBe(600);
  });
});

/** Cooper B-Line, tabla de cables de un solo conductor que caben en una capa: cuántos admite la bandeja de 24 pulgadas. */
describe('tabla publicada de cables de un solo conductor, bandeja de 600 mm', () => {
  it.each([['1/0', 0.58, 40], ['2/0', 0.62, 38], ['3/0', 0.68, 34], ['4/0', 0.73, 32]])('%s AWG: por diámetros, %d pulgadas', (calibre, d, caben) => {
    // El manual da 41, 38, 35 y 32 en 609,6 mm; en los 600 mm de la NTC cabe uno menos en dos calibres.
    expect(pide([uno(calibre, d, caben)]).valor).toMatchObject({ ancho_mm: 600, grupos: [{ regla: 'capa', numeral: '392.22(B)(1)(d)' }] });
    expect(pide([uno(calibre, d, caben + 1)]).valor!.ancho_mm).toBe(750);
  });
  it.each([['250', 0.55, 47], ['350', 0.69, 37], ['500', 0.9, 28], ['750', 1.29, 20]])('%s kcmil: por sección, %d pulgadas²', (calibre, area, caben) => {
    // El manual da 47, 38, 29 y 20. La tabla métrica admite 16.800 mm², 26,04 pulgadas² contra 26: la diferencia de uno es de la sección redondeada del manual.
    const c = (n: number) => pide([uno(calibre, Math.sqrt((4 * area) / Math.PI), n)]).valor!;
    expect(c(caben)).toMatchObject({ ancho_mm: 600, grupos: [{ regla: 'area', numeral: '392.22(B)(1)(b)' }] });
    expect(c(caben + 1).ancho_mm).toBe(750);
  });
});

describe('las demás reglas de 392.22', () => {
  const chico = (cantidad: number): CableEnBandeja => ({ calibre: '2', conductores: 3, diametro_mm: 20, cantidad }), grande = (cantidad: number): CableEnBandeja => ({ calibre: '250', conductores: 3, diametro_mm: 45, cantidad });
  it('solo cables menores de 4/0 AWG: la columna 1', () => {
    // 28 cables de 20 mm son 8.796 mm²: caben en 300 mm (9.000). Con 29 son 9.111 y pide 400.
    expect(pide([chico(28)]).valor).toMatchObject({ ancho_mm: 300, grupos: [{ regla: 'area', numeral: '392.22(A)(1)(b)' }] });
    expect(pide([chico(29)]).valor!.ancho_mm).toBe(400);
  });
  it('columna 2: 4.500 − 30 × Sd, como el ejemplo de la nota de la tabla', () => {
    // Bandeja de 150 mm con Sd = 90: quedan 1.800 mm², 5 cables de 20 mm (1.571) y no 6 (1.885).
    expect(pide([grande(2), chico(5)]).valor!.ancho_mm).toBe(150);
    expect(pide([grande(2), chico(6)]).valor!.ancho_mm).toBe(200);
  });
  it('fondo sólido: 90 % del ancho, y las columnas 3 y 4', () => {
    // 6 × 45 = 270 mm: 270 ÷ 0,9 = 300. Con 7, 350 mm.
    expect(pide([grande(6)], { tipo: 'solido' }).valor).toMatchObject({ ancho_mm: 300, grupos: [{ numeral: '392.22(A)(3)(a)' }] });
    expect(pide([grande(7)], { tipo: 'solido' }).valor!.ancho_mm).toBe(400);
    // Columna 3 en 300 mm: 7.100 mm², 22 cables de 20 mm (6.912).
    expect(pide([chico(22)], { tipo: 'solido' }).valor!.ancho_mm).toBe(300);
    expect(pide([chico(23)], { tipo: 'solido' }).valor!.ancho_mm).toBe(400);
  });
  it('canales: un cable o varios, y si no cabe lo dice', () => {
    // Un cable de 40 mm son 1.257 mm²: cabe en 75 mm (1.500). Dos son 2.513 y pasan de 2.450.
    const c = (cantidad: number, tipo: PedidoBandeja['tipo']) => pide([{ calibre: '1/0', conductores: 3, diametro_mm: 40, cantidad }], { tipo });
    expect(c(1, 'canalVentilado').valor!.ancho_mm).toBe(75);
    expect(c(2, 'canalVentilado').valor).toBeNull();
    expect(c(1, 'canalSolido').valor!.ancho_mm).toBe(75);
    expect(pide([uno('1/0', 0.58, 3)], { tipo: 'canalVentilado' }).valor).toMatchObject({ ancho_mm: 50, grupos: [{ numeral: '392.22(B)(2)' }] });
    expect(pide([uno('1/0', 0.58, 3)], { tipo: 'canalSolido' }).valor).toBeNull();
  });
  it('la reserva y los niveles', () => {
    expect(pide([grande(6)], { reserva_pct: 25 }).valor).toMatchObject({ ocupado_mm: 270, necesario_mm: 337.5, ancho_mm: 400 });
    expect(pide([grande(20)], { anchoMaximo_mm: 600 }).valor).toMatchObject({ necesario_mm: 900, ancho_mm: 450, niveles: 2 });
    expect(escogerAncho(1000, [300, 600])).toEqual({ ancho_mm: 600, niveles: 2 });
  });
  it('de las dos clases juntas, suma los anchos y pide un divisor', () => {
    const r = pide([grande(2), uno('4/0', 0.73, 3)]);
    expect(r.valor!.ocupado_mm).toBeCloseTo(90 + 3 * 0.73 * PULG, 6);
    expect(r.advertencias.join(' ')).toContain('divisor');
  });
  it('sin un dato no hay resultado', () => {
    expect(pide([]).valor).toBeNull();
    expect(pide([{ ...grande(1), diametro_mm: 0 }]).valor).toBeNull();
    expect(pide([{ ...grande(1), calibre: '7' }]).valor).toBeNull();
    expect(pide([uno('4/0', 0.73, 3)], { tipo: 'solido' }).valor).toBeNull();
    for (const c of ['2', '4/0']) expect(pide([uno(c, 0.4, 3)]).advertencias.join(' ')).toMatch(/industriales.*392\.10\(B\)\(1\).*pared rígida/);
    expect(pide([tres('4/0', 1.55, 3)]).advertencias).toEqual([]);
  });
  it('las tablas son las mismas del RETIE, salvo la errata de 900 mm', () => {
    const de = (id: string) => TABLAS.find((t) => t.id === id)!.filas.map((f) => [Number(f.en.mm), ...Object.values(f.valores).map((x) => Math.round(1000 * Number(String(x).replace(',', '.').split(' ')[0])))]);
    const multi = de('3.17.6.2.a'), solo = de('3.17.6.2.b');
    expect(tabla.multiconductor.filas.map((f) => [f.ancho_mm, f.ventilado_mm2])).toEqual(multi.map((f) => [f[0], f[1]]));
    expect(tabla.multiconductor.filas.map((f) => f.solido_mm2)).toEqual(multi.map((f) => f[3]));
    expect(tabla.unSoloConductor.filas.slice(0, -1).map((f) => [f.ancho_mm, f.ventilado_mm2])).toEqual(solo.slice(0, -1).map((f) => [f[0], f[1]]));
    expect(solo[solo.length - 1].slice(0, 3)).toEqual([900, 25000, 25200]);
  });
});

describe('corriente en bandeja, 392.80(A)', () => {
  const pideI = { calibre: '4/0', material: 'cobre', portadores: 3, ambiente_C: 30, aislamiento_C: 75, conTapa: false } as const;
  it('multiconductor: la Tabla 310.15(B)(16), sin contar los demás cables', () => {
    expect(corrienteEnBandeja(pideI).valor).toBe(230); // 4/0 AWG de cobre a 75 °C
    expect(corrienteEnBandeja({ ...pideI, conTapa: true }).valor).toBeCloseTo(0.95 * 230, 9);
    expect(corrienteEnBandeja({ ...pideI, portadores: 4 }).valor).toBeCloseTo(0.8 * 230, 9); // 310.15(B)(3)(a), de 4 a 6
  });
  it('un solo conductor: falta su tabla, y no se inventa', () => {
    const r = corrienteEnBandeja({ ...pideI, portadores: 1 });
    expect(r.valor).toBeNull();
    expect(r.advertencias[0]).toContain('310.15(B)(17)');
    expect(tabla.ampacidad.unSoloConductor.pendiente).toBe(true);
  });
});
