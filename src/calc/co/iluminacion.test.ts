import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import tabla from '../../norms/tables/retilap-iluminancia.json';
import tablaVeei from '../../norms/tables/retilap-veei.json';
import { lumenMethod } from '../lighting';
import { alumbrado, GRUPOS_LUGAR, LUGARES, lugar, planoTrabajo_m, USOS_VEEI, usoVeei, veei, type PedidoAlumbrado } from './iluminacion';

/** RETILAP, Resolución 40286 de 2026, Libro 3: Tabla 3.2.2.6 a (páginas 27 a 49) y Tabla 3.2.5 a (página 63). Los resultados se hicieron a mano. */

const pide = (x: Partial<PedidoAlumbrado>) => alumbrado({ lugar: '26.2', area_m2: 80, flujo_lm: 72000, potencia_W: 720, utilizacion: 0.75, mantenimiento: 0.8, ...x });

describe('VEEI', () => {
  it('son los W/m² por cada 100 lux (3.2.5, ecuación 3)', () => {
    expect(veei(720, 80, 540)).toBeCloseTo(1.6667, 4); // 72.000 ÷ 43.200
    expect(veei(600, 40, 500)).toBe(3); // 15 W/m² con 500 lux
    expect(veei(108, 40, 108)).toBe(2.5);
  });
});

describe('alumbrado de un recinto frente al RETILAP', () => {
  it('oficina de 10 × 8 m con 20 paneles de 36 W: 538 lux y VEEI de 1,67', () => {
    // Hm = 3 − 0,75 = 2,25; K = 80 ÷ (2,25 × 18) = 1,975; FU = 0,70 + 0,951 × 0,05 = 0,7475; N = 40.000 ÷ 2.152,9 = 18,6, que en filas parejas son 20.
    const r = lumenMethod({ lengthM: 10, widthM: 8, ceilingM: 3, workPlaneM: planoTrabajo_m(lugar('26.2')!), suspensionM: 0, targetLux: lugar('26.2')!.minima_lux!, lumens: 3600, watts: 36, mf: 0.8, reflectance: '753' });
    expect(r.count).toBe(20);
    expect(r.uf).toBeCloseTo(0.7475, 4);
    const v = pide({ flujo_lm: r.count * 3600, potencia_W: r.totalW, utilizacion: r.uf }).valor!;
    expect(v.iluminancia_lux).toBeCloseTo(538.2, 1);
    expect(v.iluminancia_lux).toBeCloseTo(r.achievedLux, 9);
    expect(v.minima_lux).toBe(500);
    expect(v.veei).toBeCloseTo(1.672, 3);
    expect(v.veei).toBeCloseTo(r.wPerM2Per100Lux, 9);
    expect(v.veeiMaximo).toBe(3);
    expect(v).toMatchObject({ cumpleIluminancia: true, cumpleVeei: true, falta_lux: 0, diseno: 'basico', estado: 'cumple' });
  });

  it('aula de 63 m² con 14 paneles: da 448 lux y le faltan 52', () => {
    const r = pide({ lugar: '36.1', area_m2: 63, flujo_lm: 50400, potencia_W: 504, utilizacion: 0.7 }), v = r.valor!; // 50.400 × 0,56 ÷ 63
    expect(v.iluminancia_lux).toBeCloseTo(448, 9);
    expect(v.falta_lux).toBeCloseTo(52, 9);
    expect(v.veei).toBeCloseTo(1.7857, 4); // 50.400 ÷ 28.224
    expect(v).toMatchObject({ cumpleIluminancia: false, cumpleVeei: true, veeiMaximo: 3.5, estado: 'no-cumple' });
    expect(r.advertencias[0]).toBe('No cumple la iluminancia mínima: da 448 lux y se piden 500. Faltan 52.');
  });

  it('corredor de 40 m²: con 5 luminarias no llega a 100 lux y con 6 sí, al nivel del suelo', () => {
    const con = (n: number) => pide({ lugar: '1.1', area_m2: 40, flujo_lm: n * 1800, potencia_W: n * 18, utilizacion: 0.5 }).valor!;
    expect(planoTrabajo_m(lugar('1.1')!)).toBe(0);
    expect(con(5)).toMatchObject({ iluminancia_lux: 90, cumpleIluminancia: false, estado: 'no-cumple' });
    expect(con(6)).toMatchObject({ iluminancia_lux: 108, veei: 2.5, veeiMaximo: 4, cumpleIluminancia: true, cumpleVeei: true, estado: 'cumple' });
  });

  it('si gasta de más, dice el VEEI, el máximo y los vatios que caben', () => {
    const r = pide({ area_m2: 40, flujo_lm: 33334, potencia_W: 800 }), v = r.valor!; // 500 lux con 800 W: 4,0; el máximo deja 3 × 40 × 500 ÷ 100 = 600 W
    expect(v.veei).toBeCloseTo(4, 3);
    expect(v.potenciaMaxima_W).toBeCloseTo(600, 1);
    expect(v).toMatchObject({ cumpleIluminancia: true, cumpleVeei: false, estado: 'no-cumple' });
    expect(r.advertencias[0]).toBe('No cumple la eficiencia: gasta 4 W/m² por cada 100 lux y el máximo es 3. Con este promedio, el alumbrado puede consumir hasta 600 W y tiene 800.');
  });

  it('por encima de 600 lux el máximo baja a 2,5, y no sube donde ya era menor', () => {
    const tienda = (flujo_lm: number) => pide({ lugar: '27.1', flujo_lm }).valor!;
    expect(tienda(80000).iluminancia_lux).toBeCloseTo(600, 9);
    expect(tienda(80000).veeiMaximo).toBe(8);
    expect(tienda(80200).veeiMaximo).toBe(2.5);
    expect(pide({ lugar: '27.1', flujo_lm: 80200 }).advertencias.join(' ')).toContain('el VEEI máximo baja de 8 a 2,5');
  });

  it('la vivienda no tiene exigencia en sus áreas privadas (3.1.4.2)', () => {
    const r = pide({ lugar: 'vivienda', propia_lux: 150 });
    expect(r.valor).toMatchObject({ estado: 'sin-exigencia', veeiMaximo: null, cumpleVeei: null, diseno: 'no-aplica' });
    expect(r.advertencias).toEqual([]);
  });

  it('lo que la tabla no trae queda por revisar, con el valor de quien diseña', () => {
    expect(pide({ lugar: '29.3' }).valor).toMatchObject({ minima_lux: null, cumpleIluminancia: null, veeiMaximo: 8, estado: 'revisar' });
    const r = pide({ lugar: 'hotel', propia_lux: 200 });
    expect(r.valor).toMatchObject({ minima_lux: 200, cumpleIluminancia: true, veeiMaximo: 10 });
    expect(r.advertencias[0]).toContain('Los 200 lux los pusiste tú');
    // El valor propio no reemplaza el de la tabla.
    expect(pide({ propia_lux: 100 }).valor!.minima_lux).toBe(500);
  });

  it('no da por cumplido un valor vertical ni un lugar que la tabla de VEEI deja por fuera', () => {
    expect(pide({ lugar: '36.4' }).valor).toMatchObject({ cumpleIluminancia: null, estado: 'revisar' });
    expect(pide({ lugar: '46.3', flujo_lm: 200000 }).valor).toMatchObject({ minima_lux: 1000, cumpleIluminancia: true, veeiMaximo: null, cumpleVeei: null, estado: 'revisar' });
  });

  it('diseño detallado: 100 m², 50 personas, industria, deporte o la obra completa (3.1.4.3)', () => {
    expect(pide({ area_m2: 99.9 }).valor!.diseno).toBe('basico');
    expect(pide({ area_m2: 100 }).valor!.diseno).toBe('detallado');
    expect(pide({ personas: 50 }).valor!.diseno).toBe('detallado');
    expect(pide({ areaObra_m2: 240 }).valor!.diseno).toBe('detallado');
    expect(pide({ lugar: '18.3' }).valor!.diseno).toBe('detallado');
    expect(pide({ lugar: '2.3' }).valor!.diseno).toBe('detallado');
    expect(pide({}).advertencias.slice(-1)[0]).toBe('Falta el diseño básico, o el detallado si la obra completa llega a 100 m². Se hace con un programa de iluminación y demuestra uniformidad de 0,6 o más, UGR de 19 o menos y reproducción cromática de 80 o más.');
  });

  it('se puede escoger otra fila de VEEI: el corredor de un edificio residencial sube a 6', () => {
    expect(pide({ lugar: '1.1', uso: 'comunesResidencial' }).valor!.veeiMaximo).toBe(6);
    expect(pide({ lugar: '1.1', uso: 'no-existe' }).valor!.veeiMaximo).toBe(4);
  });

  it('sin un dato dice cuál falta', () => {
    expect(pide({ area_m2: 0 })).toMatchObject({ valor: null, advertencias: ['Escribe el área, mayor que cero.'] });
    expect(pide({ mantenimiento: 1.4 }).valor).toBeNull();
    expect(pide({ lugar: 'nada' }).valor).toBeNull();
  });
});

describe('tablas del RETILAP', () => {
  it('cada lugar tiene su grupo, su fila de VEEI y valores posibles', () => {
    const refs = LUGARES.map((x) => x.ref);
    expect(new Set(refs).size).toBe(refs.length);
    for (const x of LUGARES) {
      expect(GRUPOS_LUGAR.some((g) => g.id === x.grupo), x.ref).toBe(true);
      if (x.uso && x.uso !== 'especial') expect(usoVeei(x.uso), x.ref).toBeDefined();
      if (x.minima_lux !== null) expect([30, 50, 75, 100, 150, 200, 220, 300, 500, 550, 750, 1000, 1500], x.ref).toContain(x.minima_lux);
      if (x.uniformidad !== null) expect([0.25, 0.4, 0.5, 0.6, 0.7], x.ref).toContain(x.uniformidad);
      if (x.reproduccionCromatica !== null) expect([40, 60, 80, 90], x.ref).toContain(x.reproduccionCromatica);
      if (x.deslumbramientoUgrl !== null) expect([16, 19, 22, 25, 28], x.ref).toContain(x.deslumbramientoUgrl);
    }
    expect(USOS_VEEI.map((x) => x.maximo).sort((a, b) => a - b)).toEqual([3, 3, 3, 3.5, 3.5, 4, 4, 4, 4, 4, 4, 5, 5, 5, 6, 6, 8, 8, 8, 8, 10]);
  });

  it('las filas van en orden de página dentro de cada número de grupo', () => {
    const pagina = new Map<string, number>();
    for (const [id, , , , , , , , , pag] of tabla.filas as [string, string, string, number, number, number, number, string, string, number][]) {
      expect(pag, id).toBeGreaterThanOrEqual(27); expect(pag, id).toBeLessThanOrEqual(49);
      pagina.set(id, pag);
    }
    const partes = (r: string) => r.split('.').map(Number), orden = [...pagina.keys()].sort((a, b) => { const x = partes(a), y = partes(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0); return 0; });
    for (let i = 1; i < orden.length; i++) expect(pagina.get(orden[i])!, `${orden[i - 1]} y ${orden[i]}`).toBeGreaterThanOrEqual(pagina.get(orden[i - 1])!);
  });

  // Solo en un equipo con las normas: el PDF no está en el repositorio. Se baja del Ministerio y se deja en la misma carpeta que los demás.
  const dir = process.env.NORMAS_DIR, archivo = dir && existsSync(dir) ? readdirSync(dir).find((f) => /RETILAP/i.test(f) && /libro[- _]?3/i.test(f) && /\.pdf$/i.test(f)) : undefined;
  it.skipIf(!archivo)('las filas coinciden con el PDF', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path.join(dir!, archivo!))) }).promise;
    const leida = async (n: number) => (await (await doc.getPage(n)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ').replace(/\s+/g, ' ');
    const paginas = new Map<number, string>(), de = async (n: number) => { if (!paginas.has(n)) paginas.set(n, await leida(n)); return paginas.get(n)!; };
    const celda = (v: number | null, d?: number) => (v === null ? '[-–]' : d ? `${v.toFixed(d).replace('.', ',').replace(/0$/, '0?')}` : v >= 1000 ? `${Math.floor(v / 1000)} ?${String(v % 1000).padStart(3, '0')}` : String(v));
    for (const [id, , , lux, uo, ra, ugrl, , , pag] of tabla.filas as [string, string, string, number | null, number | null, number | null, number | null, string, string, number][]) {
      const numero = id.replace(/\./g, '[.,] ?');
      expect(await de(pag), `fila ${id}, página ${pag}`).toMatch(new RegExp(`(?:^| )${numero} \\D*?${celda(lux)} ${celda(uo, 2)} ${celda(ra)} ${celda(ugrl)}(?: |$)`));
    }
    const eficiencia = await de(tablaVeei.pagina);
    for (const v of new Set(USOS_VEEI.map((x) => x.maximo))) expect(eficiencia).toContain(v.toFixed(1).replace('.', ','));
  }, 60000);
});
