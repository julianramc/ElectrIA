import { Packer } from 'docx';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cortoTablero } from '../calc/co/cortocircuitoProyecto';
import { acometidaDeProyecto } from '../calc/co/acometidaProyecto';
import { revisarTuberias } from '../calc/co/canalizacionProyecto';
import { estructurasDeRed } from '../calc/co/estructuras';
import { pedidoRed, RAMAL_EJEMPLO } from '../calc/co/redAereaProyecto';
import { regulacionCircuito } from '../calc/co/regulacionProyecto';
import { setPerfil } from '../calc/perfilActivo';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { juntarCircuitos } from '../model/tuberias';
import type { Project } from '../types';
import { AVISO, capitulosCon, memoria, valorPaso, type Memoria } from './memoria';
import { memoriaHtml, secciones } from './memoriaHtml';
import { memoriaDocx } from './memoriaWord';
import { EPM } from '../norms/operadores';

let p: Project;
beforeEach(() => { p = { ...viviendaEjemplo(), puestaTierra: { resistividad_ohm_m: 100 } }; });
afterEach(() => setPerfil(undefined));
const cap = (m: Memoria, id: string) => m.capitulos.find((c) => c.id === id)!;

describe('memoria de cálculo', () => {
  it('trae los capítulos que el proyecto tiene, y el solar solo si hay paneles', () => {
    expect(capitulosCon(p)).toEqual(['parametros', 'cargas', 'acometida', 'cortocircuito', 'circuitos', 'regulacion', 'protecciones', 'tierra']);
    expect(capitulosCon({ ...p, pv: {} as Project['pv'] })).toContain('solar');
    expect(memoria(p, { capitulos: ['tierra', 'solar'] }).capitulos.map((c) => c.id)).toEqual(['tierra']);
  });
  it('no calcula nada: muestra el mismo Resultado de cada módulo', () => {
    const m = memoria(p);
    expect(cap(m, 'cortocircuito').calculos[0].resultado).toEqual(cortoTablero(p, 'MEDIDOR'));
    expect(cap(m, 'acometida').calculos[0].resultado).toEqual(acometidaDeProyecto(p).resultado);
    const r = cap(m, 'regulacion').calculos[0], f = p.feeders.find((x) => r.titulo.includes(x.id))!;
    expect(r.resultado).toEqual(regulacionCircuito(p, f));
  });
  it('cada circuito sale una vez en la tabla, y con «todos» sus pasos', () => {
    const c = cap(memoria(p), 'circuitos'), t = cap(memoria(p, { todos: true }), 'circuitos');
    expect(c.tablas[0].filas).toHaveLength(p.feeders.length);
    expect([c.calculos.length, t.calculos.length]).toEqual([1, p.feeders.length]);
    expect(cap(memoria(p, { todos: true }), 'regulacion').calculos).toHaveLength(p.feeders.length - 1); // todos menos la acometida
  });
  it('una tubería compartida sale en su tabla y con sus pasos, y el circuito dice en cuál va', () => {
    const j = juntarCircuitos(p, 'TD-1', ['TD-1-Y1', 'TD-1-R3', 'TD-1-R4']), c = cap(memoria(j), 'circuitos');
    // 20, 10 y 12 m: van juntos 10. 3 × 2 = 6 conductores, factor 0,80.
    expect(c.tablas[1]).toMatchObject({ titulo: 'Tuberías compartidas', filas: [['T1 de TD-1, 10 m', '3, 5 y 6', '6', '0,8', expect.stringContaining('PVC cédula 40 de 16 mm (1/2")'), expect.anything()]] });
    const tubo = (id: string) => c.tablas[0].filas.find((f) => String(f[0]).startsWith(id))![5];
    expect([tubo('TD-1-R3 '), tubo('TD-1-Y1 ')]).toEqual(['T1', expect.stringMatching(/^T1 y luego PVC cédula 40 de 16 mm/)]);
    expect(c.calculos.find((x) => x.titulo === 'Tubería T1 de TD-1')).toMatchObject({ estado: 'cumple', resultado: revisarTuberias(j)[0].resultado });
  });
  it('junta las normas sin repetir numerales', () => {
    const { normas } = memoria(p), nombres = normas.map((x) => x.norma);
    expect(nombres).toEqual(expect.arrayContaining(['NTC 2050', 'RETIE L3', 'EPM RA8-020', 'IEEE 142']));
    for (const x of normas) expect(new Set(x.numerales).size).toBe(x.numerales.length);
  });
  it('lo que no cumple llega al final: una varilla en 100 Ω·m no alcanza y un interruptor corto se señala', () => {
    const { pendientes } = memoria({ ...p, feeders: p.feeders.map((f, i) => (i === 1 ? { ...f, breakerIcuKa: 1 } : f)) });
    expect(pendientes.some((x) => x.donde === 'Varillas de puesta a tierra')).toBe(true);
    expect(pendientes.some((x) => x.donde === 'Cortocircuito' && x.texto.endsWith('no cumple.'))).toBe(true);
  });
  it('sin el dato de la red lo dice, y no inventa el cortocircuito', () => {
    const sinRed = { ...p, boards: p.boards.map((b) => ({ ...b, supply: undefined })) }, m = memoria(sinRed);
    expect(cap(m, 'cortocircuito').notas[0]).toContain('Falta el transformador');
    expect(cap(m, 'parametros').datos!.find(([k]) => k === 'Cortocircuito en la entrada')![1]).toBe('Sin dato de la red');
  });
  it('con red aérea y transformador salen sus capítulos, con las tablas de estructuras y retenidas', () => {
    const conMt: Project = { ...p, redAerea: RAMAL_EJEMPLO, transformadorCo: {} }, m = memoria(conMt), red = cap(m, 'redAerea');
    expect(capitulosCon(conMt)).toEqual(expect.arrayContaining(['transformador', 'redAerea']));
    expect(red.tablas.map((t) => [t.titulo, t.filas.length])).toEqual([['Tramos', 4], ['Estructuras', 6], ['Retenidas', 4]]);
    expect(red.calculos[1].resultado).toEqual(estructurasDeRed(pedidoRed(RAMAL_EJEMPLO, EPM), EPM));
    expect(cap(m, 'transformador').calculos.length).toBeGreaterThan(1);
    expect(memoriaHtml(conMt, m)).not.toMatch(/undefined|NaN|\[object/);
  });
  it('los números pequeños no se vuelven cero', () => expect([valorPaso(0.000317), valorPaso(12.345), valorPaso(0), valorPaso(NaN)]).toEqual(['0,000317', '12,35', '0', 'Sin dato']));
});

describe('en papel', () => {
  it('el PDF lleva portada, contenido, capítulos, normas y el aviso de prediseño', () => {
    const m = memoria(p), html = memoriaHtml(p, m, 'MC-01'), titulos = secciones(m);
    titulos.forEach((t, i) => { expect(html).toContain(`href="#cap-${i + 1}">${t}`); expect(html).toContain(`id="cap-${i + 1}"`); });
    expect(html.split(AVISO)).toHaveLength(3); // portada y final
    expect(html).toContain('Matrícula profesional');
    expect(html).toContain('"Página " counter(page) " de " counter(pages)');
    expect(html).not.toMatch(/undefined|NaN|\[object/);
  });
  it('escapa lo que escribió el usuario', () => expect(memoriaHtml({ ...p, name: '<img src=x>' }, memoria(p))).not.toContain('<img src=x>'));
  it('el Word dice lo mismo', async () => {
    const m = memoria(p), zip = await JSZip.loadAsync(await Packer.toBuffer(memoriaDocx(p, m, 'MC-01'))), xml = await zip.file('word/document.xml')!.async('string');
    for (const t of [...secciones(m), 'Memoria de cálculo', p.name]) expect(xml).toContain(t);
    expect(xml.split(AVISO)).toHaveLength(3);
    expect(xml).toContain(m.capitulos.flatMap((c) => c.calculos)[1].titulo);
    expect(xml).not.toMatch(/undefined|NaN|\[object/);
  });
});
