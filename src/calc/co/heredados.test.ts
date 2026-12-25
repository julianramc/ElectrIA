import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { torreColombia } from '../../../tests/fixtures/torreColombia';
import { sampleProject } from '../../data/sampleProject';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import { newMakeList } from '../../model/boqMakes';
import { tipoEnCuadro } from '../../model/cableTypes';
import { BUILT_IN_REFERENCES, OPERADOR_DE_RED, supplyAuthorityOf, type DesignReference } from '../../model/designReference';
import { addGridSource, newIntakeTx } from '../../model/hvSupply';
import { newTxKva } from '../../model/transformers';
import { DEWA_GENERAL_NOTES, NOTAS_COLOMBIA, notasGenerales } from '../../docs/sldNotes';
import { buildVdReportHtml } from '../../docs/voltageDropReport';
import type { Feeder, Project } from '../../types';
import { DEFAULT_SUPPLY, laSizeList } from '../loadAssessment';
import { ESE_EN_COLOMBIA, lightningProtection, metodosDe, type LpsInputs } from '../lightningProtection';
import { setPerfil } from '../perfilActivo';
import { ratingBasis } from '../installation';
import { runCalculations } from '../runs';
import { DEWA_TX_KVA, MARKET_TX_KVA, txSizeChoices, txSizeList, txSizeListLabel, txSizeListText } from '../sizeLists';
import { sintonia_Hz } from '../sintonia';
import { mvDefaultKv, mvVoltagesKv, transformerPrimaryKv } from '../transformerVoltage';
import { inicialEPM_kVA, TRANSFORMADORES_EPM_kVA } from './tamanosTransformador';
import { conductor } from './conductores';

/** Valores que el programa original traía de Dubái o de la IEC y que un proyecto de Colombia usaba sin avisar. */

beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));

describe('los tamaños de transformador', () => {
  it('son los de la Tabla 5 de la GM-02 de EPM, de 15 a 3.750 kVA', () => {
    expect(txSizeList('dewa')).toEqual([15, 30, 45, 75, 112.5, 150, 225, 300, 400, 500, 630, 750, 800, 1000, 1250, 1600, 2000, 2500, 3000, 3750]);
    expect(txSizeList('dewa')).toEqual([...TRANSFORMADORES_EPM_kVA]);
    expect(txSizeList('catalogue')).toEqual([...TRANSFORMADORES_EPM_kVA]);
    expect(txSizeList('market')).toEqual(MARKET_TX_KVA);
    setPerfil(undefined);
    expect(txSizeList('dewa')).toEqual(DEWA_TX_KVA);
    expect(txSizeList('catalogue')).toEqual(MARKET_TX_KVA);
  });
  it('la lista se llama EPM en los menús y en los informes', () => {
    expect([txSizeListLabel('dewa'), txSizeChoices()[0].label]).toEqual(['EPM, de 15 a 3.750 kVA', 'EPM, de 15 a 3.750 kVA']);
    expect(txSizeListText('dewa')).toContain('GM-02');
    setPerfil(undefined);
    expect(txSizeListLabel('dewa')).toMatch(/^DEWA/);
  });
  it('uno nuevo empieza en 1.250 kVA, o en lo que tenga la lista', () => {
    expect(inicialEPM_kVA(TRANSFORMADORES_EPM_kVA)).toBe(1250);
    expect(inicialEPM_kVA([75, 112.5, 150])).toBe(150);
    expect(inicialEPM_kVA([1600, 2000])).toBe(1600);
    expect(newTxKva(torreColombia())).toBe(1250);
    setPerfil(undefined);
    expect(newTxKva(sampleProject)).toBe(1500);
  });
  it('la evaluación de carga también usa la de EPM mientras no haya catálogo', () => {
    expect(laSizeList(DEFAULT_SUPPLY)).toBe('dewa');
    expect(laSizeList({ ...DEFAULT_SUPPLY, sizeList: 'market' })).toBe('market');
    setPerfil(undefined);
    expect(laSizeList(DEFAULT_SUPPLY)).toBe('market');
  });
});

describe('la media tensión', () => {
  // Tensiones de la red de EPM en la app (PRIMARIOS_KV): 13,2, 33 y 44 kV.
  it('empieza en 13,2 kV, no en 11', () => {
    const co = torreColombia({ gridSources: undefined }), principal = { ...co.boards.find((b) => !b.upstreamId)!, sourcePrimaryKv: undefined };
    expect([mvDefaultKv(co), mvDefaultKv(sampleProject)]).toEqual([13.2, 11]);
    expect(transformerPrimaryKv(co, principal)).toBe(13.2);
    expect(addGridSource(co).gridSources![0]).toMatchObject({ kv: 13.2 });
    expect(addGridSource({ ...sampleProject, gridSources: undefined }).gridSources![0].kv).toBe(11);
  });
  it('el menú ofrece 13,2, 33 y 44 kV', () => {
    expect(mvVoltagesKv({ perfil: 'co' })).toEqual([13.2, 33, 44]);
    expect(mvVoltagesKv({})).toEqual([3.3, 6.6, 11, 13.8, 22, 33]);
  });
  it('lo que alguien escribió no cambia', () => {
    const co = torreColombia(), principal = co.boards.find((b) => !b.upstreamId)!;
    expect(transformerPrimaryKv(co, { ...principal, sourcePrimaryKv: 34.5 })).toBe(34.5);
  });
  it('la subestación de entrada parte de 110 o de 44 kV', () => {
    const co = addGridSource(torreColombia({ gridSources: undefined })), id = co.gridSources![0].id;
    expect([newIntakeTx(co, id).hvKv, newIntakeTx(co, id, 'mv-mv').hvKv]).toEqual([110, 44]);
    expect(newIntakeTx({ ...co, perfil: undefined }, id).hvKv).toBe(132);
  });
});

describe('el banco de condensadores con reactancias', () => {
  // f ÷ √p: 60 ÷ √0,07 = 226,8 y 60 ÷ √0,14 = 160,4; en 50 Hz, 189,0 y 133,6.
  it('resuena según la frecuencia de la red', () => {
    expect([sintonia_Hz(7), sintonia_Hz(14)]).toEqual([227, 160]);
    expect([sintonia_Hz(7, 50), sintonia_Hz(14, 50)]).toEqual([189, 134]);
    setPerfil(undefined);
    expect(sintonia_Hz(7)).toBe(189);
  });
});

describe('el pararrayos con cebado', () => {
  // RETIE, Libro 3, 3.13.1.3.2: todo terminal cuenta como uno tipo Franklin, y las bajantes no son menos de dos.
  const base: LpsInputs = { lengthM: 30, widthM: 20, heightM: 12, method: 'sphere', sphereRadiusM: 30, rodHeightM: 2, downSpacingM: 10, eseMastM: 5, eseDeltaTUs: 60, eseDownPerTerminal: 1 };
  it('no se ofrece en Colombia', () => {
    expect(metodosDe('sphere').map((m) => m.id)).toEqual(['mesh', 'angle', 'sphere']);
    expect(lightningProtection(base).methods.map((m) => m.method)).toEqual(['mesh', 'angle', 'sphere']);
  });
  it('si el proyecto ya lo traía, sale en rojo y pide al menos dos bajantes', () => {
    const r = lightningProtection({ ...base, method: 'ese' });
    expect(r.checks).toContainEqual({ status: 'bad', text: ESE_EN_COLOMBIA });
    expect(r.downConductors).toBeGreaterThanOrEqual(2);
    expect(metodosDe('ese')).toHaveLength(4);
  });
  it('en perfil IEC sigue como estaba', () => {
    setPerfil(undefined);
    const r = lightningProtection({ ...base, method: 'ese' });
    expect([metodosDe('sphere').length, r.methods.length, r.checks.some((c) => c.text === ESE_EN_COLOMBIA)]).toEqual([4, 4, false]);
    expect(r.downConductors).toBe(r.selected.terminals);
  });
});

describe('el tipo de cable en los cuadros', () => {
  const p = viviendaEjemplo(), f = p.feeders.find((x) => x.id === 'TD-1-Y1')!;
  it('es el conductor del circuito, y el que se escogió a mano manda', () => {
    expect(tipoEnCuadro(p, f)).toBe('THHN/THWN-2');
    expect(tipoEnCuadro(p, { ...f, tuberia: { ...f.tuberia, aislamiento: 'XHHW' } } as Feeder)).toContain('XHHW');
    expect(tipoEnCuadro(p, { ...f, cableType: 'XLPE/PVC/SWA' })).toBe('XLPE/PVC/SWA');
  });
  it('en perfil IEC sigue siendo el cable armado', () => expect(tipoEnCuadro({ ...p, perfil: undefined }, f)).toBe('XLPE/PVC/SWA'));
});

describe('los textos que se imprimen', () => {
  const DE_AFUERA = /\bIEC\b|\bBS\b|DEWA|TN-S|50 Hz|SWA/;
  it('las notas del plano son del RETIE y la NTC 2050, a 60 Hz', () => {
    expect(notasGenerales({ perfil: 'co' })).toBe(NOTAS_COLOMBIA);
    expect(notasGenerales({})).toBe(DEWA_GENERAL_NOTES);
    expect(NOTAS_COLOMBIA.join(' ')).toMatch(/RETIE.*NTC 2050.*60 Hz/);
    expect(NOTAS_COLOMBIA.join(' ')).not.toMatch(DE_AFUERA);
  });
  it('los preámbulos del presupuesto no piden normas de afuera', () => {
    const co = Object.values(newMakeList().preambles).join(' ');
    expect(co).toMatch(/RETIE/);
    expect(co).not.toMatch(DE_AFUERA);
    setPerfil(undefined);
    expect(Object.values(newMakeList().preambles).join(' ')).toMatch(/IEC 61439/);
  });
  it('quien conecta es el operador de red, aunque el proyecto viniera con los valores de DEWA', () => {
    const dewa = { id: 'builtin-dewa', name: 'DEWA (Dubai)', version: 1 } as Project['designReference'];
    expect(supplyAuthorityOf({ perfil: 'co', designReference: dewa }, BUILT_IN_REFERENCES)).toBe(OPERADOR_DE_RED);
    expect(supplyAuthorityOf({ designReference: dewa }, BUILT_IN_REFERENCES)).toBe('DEWA');
    const epm = { ...BUILT_IN_REFERENCES[0], id: 'mia', name: 'EPM', builtIn: false } as DesignReference;
    expect(supplyAuthorityOf({ perfil: 'co', designReference: { id: 'mia', name: 'EPM', version: 1 } as Project['designReference'] }, [...BUILT_IN_REFERENCES, epm])).toBe('EPM');
  });
  it('el informe de caída de una casa a 120/240 V dice 120 V a neutro, no 139', () => {
    const p = runCalculations(viviendaEjemplo()).project, html = buildVdReportHtml(p, [], 'Todo');
    expect(html).toContain('240 V entre fases o de 120 V a neutro');
    expect(html).not.toContain('139 V');
  });
  it('el agrupamiento en bandeja dice que es de la IEC', () => {
    const p = viviendaEjemplo(), r = ratingBasis(p, conductor('4/0')!.seccion_mm2, 'E', 1, 0.7);
    expect(r.factors.find((x) => x.value === 0.7)?.label).toBe('agrupamiento en la bandeja (IEC)');
  });
});
