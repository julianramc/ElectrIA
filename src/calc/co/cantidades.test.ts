import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { Project } from '../../types';
import { buildBom } from '../bom';
import { setPerfil } from '../perfilActivo';
import { esCajaMedidor, polosTablero, puestaTierraCantidades, salidasTablero } from './cantidades';

let p: Project;
beforeAll(() => { p = viviendaEjemplo(); });
afterAll(() => setPerfil(undefined));
const tablero = (id: string) => p.boards.find((b) => b.id === id)!;
const cantidad = (q: Project, clave: string) => buildBom(q).find((x) => x.key === clave)?.qty;

describe('cantidades de una vivienda en Colombia', () => {
  it('el medidor es una caja con su medidor, no un tablero general con instrumentos', () => {
    expect(esCajaMedidor(p, tablero('MEDIDOR'))).toBe(true);
    expect(esCajaMedidor(p, tablero('TD-1'))).toBe(false);
    const claves = buildBom(p).map((x) => x.key).join(' ');
    expect(claves).toContain('co-caja-medidor:directa');
    expect(claves).not.toMatch(/ammeter|voltmeter|lamps|incomer|met:/);
    expect(buildBom(p).find((x) => x.key.startsWith('co-medidor'))?.description).toBe('Medidor electrónico monofásico trifilar, 240 V, 10(100) A, clase 1 en activa');
  });
  // Seis circuitos de un polo y dos de dos polos: 6 + 2 · 2 = 10.
  it('el tablero se pide por polos', () => {
    expect(polosTablero(p, tablero('TD-1'))).toBe(10);
    expect(buildBom(p).find((x) => x.key.startsWith('panel:'))?.description).toMatch(/ monofásico trifilar 120\/240 V, 125 A, barraje en cobre, para 10 polos o más$/);
  });
  // Del cuadro: 8 + 7 de alumbrado; 8 + 8 + 3 + 1 tomas, con GFCI en la primera de la cocina y en la de ropas.
  it('cuenta las salidas, y una toma GFCI por cada circuito que la lleva', () => {
    expect(cantidad(p, 'co-salida:alumbrado')).toBe(15);
    expect(cantidad(p, 'co-salida:toma-gfci')).toBe(2);
    expect(cantidad(p, 'co-salida:toma')).toBe(18);
    expect(salidasTablero(p, tablero('TD-1')).filter((x) => x.clave.startsWith('co-salida:equipo')).map((x) => x.descripcion)).toEqual(['Salida para calentador de agua: caja y conexión, sin el equipo', 'Salida para aire acondicionado: caja y conexión, sin el equipo']);
    expect(buildBom({ ...p, boq: { includeSchedulePoints: false } }).some((x) => x.key.startsWith('co-salida'))).toBe(false);
  });
  it('las varillas son las de la página Puesta a tierra', () => {
    expect(cantidad(p, 'co-varilla:2.4:15.9')).toBe(1);
    const tres = { ...p, puestaTierra: { resistividad_ohm_m: 200, cantidad: 3, separacion_m: 4 } };
    expect(cantidad(tres, 'co-varilla:2.4:15.9')).toBe(3);
    expect(cantidad(tres, 'co-entre-varillas')).toBe(8);
  });
  // Malla de 20 × 10 m con cuadros de 5 m: 5 cables de 10 m y 3 de 20 m = 110 m; 15 cruces y 4 varillas = 19 uniones.
  it('mide el cable y las uniones de una malla', () => {
    const l = puestaTierraCantidades({ ...p, puestaTierra: { tipo: 'malla', largo_m: 20, ancho_m: 10, cuadro_m: 5, varillasMalla: 4 } }, tablero('MEDIDOR'));
    expect(l.map((x) => x.cantidad)).toEqual([110, 19, 4]);
  });
});
