// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { torreColombia } from '../../../tests/fixtures/torreColombia';
import TrayScheduleView from '../../components/docs/TrayScheduleView';
import { sampleProject } from '../../data/sampleProject';
import { memoria } from '../../docs/memoria';
import { buildTrayReportHtml } from '../../docs/trayReport';
import { traySectionSvg } from '../../docs/traySection';
import { buildTrayWorkbook } from '../../docs/trayWorkbook';
import { checkLvContainment } from '../../model/cadContainmentCheck';
import type { Feeder, Project, TrayCable, TraySettings } from '../../types';
import { esMonoconductor, sizeAll, TRAY_DEFAULTS, trayPlanOf } from '../cableTray';
import { feederRating } from '../electrical';
import { setPerfil } from '../perfilActivo';
import { conductor } from './conductores';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));

const mm2 = (c: string) => conductor(c)!.seccion_mm2;
const cable = (id: string, calibre: string, odMm: number, qty: number, cores = 3): TrayCable => ({ id, cores, csaMm2: mm2(calibre), odMm, qty });
/** Un proyecto con una ruta A y esos cables, sin circuitos en ella. */
const con = (cables: TrayCable[], settings: Partial<TraySettings> = {}, p: Project = torreColombia()): Project => ({ ...p, trays: { settings: { ...TRAY_DEFAULTS, ...settings }, routes: [{ id: 'r', name: 'A', lengthM: 20, cables }] } });
const ruta = (p: Project) => sizeAll(p, trayPlanOf(p))[0];
/** El primer circuito de la torre, con ese cable y en la ruta A. */
const conCircuito = (cambios: Partial<Feeder>, settings: Partial<TraySettings> = {}) => {
  const p = con([], settings), f0 = p.feeders.find((f) => !f.busduct && !f.feedsBoardId)!, f = { ...f0, parallel: undefined, tuberia: undefined, installMethod: undefined, cores: 3, cableCsaMm2: mm2('4/0'), trayRoute: 'A', ...cambios };
  return { p: { ...p, ambientC: 30, feeders: p.feeders.map((x) => (x.id === f.id ? f : x)) } as Project, f: f as Feeder };
};

describe('el ancho de una ruta en Colombia', () => {
  it('cables de 4/0 AWG en una sola capa: 6 × 40 = 240 mm, y con 25 % son 300', () => {
    const r = ruta(con([cable('a', '4/0', 40, 6)]));
    expect(r).toMatchObject({ occupiedMm: 240, requiredMm: 300, widthMm: 300, tiers: 1, status: 'ok', ntc: { grupos: [{ regla: 'capa', numeral: '392.22(A)(1)(a)' }], faltaCorriente: false } });
    // Con la IEC, los mismos cables van separados un diámetro: 6 × 40 + 5 × 40 = 440 mm.
    const iec = con([cable('a', '4/0', 40, 6)], {}, sampleProject);
    expect(ruta(iec).occupiedMm).toBe(440);
    expect(ruta(iec).ntc).toBeUndefined();
  });
  it('cables menores: por sección, con la tabla de 392.22(A)', () => {
    // 22 cables de 20 mm son 6.912 mm². La tabla admite 6.800 en 225 mm y 9.000 en 300: ocupan 225 + 112 × 75 ÷ 2.200 = 228,8 mm, y con 25 %, 286.
    const r = ruta(con([cable('a', '2', 20, 22)]));
    expect(r.occupiedMm).toBeCloseTo(228.8, 1);
    expect(r).toMatchObject({ widthMm: 300, ntc: { grupos: [{ regla: 'area' }] } });
  });
  it('si no caben en el ancho máximo, van en varios niveles; si la escogida es angosta, no cumple', () => {
    const p = con([cable('a', '4/0', 40, 20)], { maxWidthMm: 600 }); // 800 mm, con 25 % son 1.000: dos de 500
    expect(ruta(p)).toMatchObject({ widthMm: 500, tiers: 2, status: 'ok' });
    const angosta = { ...p, trays: { ...p.trays!, routes: [{ ...p.trays!.routes[0], widthMm: 600, tiers: 1 }] } };
    expect(ruta(angosta).status).toBe('bad');
  });
  it('los anchos son los de la norma, y en perfil IEC todo sigue igual', () => {
    expect(trayPlanOf(torreColombia()).settings).toMatchObject({ norma: 'ntc', widths: [50, 100, 150, 200, 225, 300, 400, 450, 500, 600, 750, 900] });
    const iec = trayPlanOf({ ...sampleProject, trays: { routes: [], settings: { ...TRAY_DEFAULTS, kind: 'solid', norma: 'ntc' } } }).settings;
    expect(iec.norma).toBeUndefined();
    expect(iec.kind).toBe('perforated');
  });
  it('fondo sólido con cables de un solo conductor: la norma no da la ocupación', () => {
    const r = ruta(con([cable('a', '4/0', 18, 3, 1)], { kind: 'solid' }));
    expect(r.status).toBe('bad');
    expect(r.notes.join(' ')).toContain('392.22(B)');
  });
});

describe('la corriente de un circuito en bandeja', () => {
  // Tabla 310.15(B)(16), cobre: 4/0 AWG da 230 A a 75 °C y 260 A a 90 °C.
  it('multiconductor sin tapa: la de la tabla; con tapa, el 95 %', () => {
    const sin = conCircuito({ cableType: 'XLPE/PVC' });
    expect(feederRating(sin.p, sin.f).iz).toBeCloseTo(230, 6);
    const tapa = conCircuito({ cableType: 'XLPE/PVC' }, { covers: true }), r = feederRating(tapa.p, tapa.f);
    expect(r.iz).toBeCloseTo(0.95 * 230, 6);
    expect(r.factors.map((x) => x.label)).toContain('bandeja con tapa');
  });
  it('dos cables en paralelo no se agrupan entre sí: 2 × 230', () => {
    const { p, f } = conCircuito({ cableType: 'XLPE/PVC', parallel: 2 });
    expect(feederRating(p, f).iz).toBeCloseTo(460, 6);
  });
  it('en conductores sueltos se cuentan uno a uno, con su diámetro de la Tabla 5, y falta su corriente', () => {
    const { p, f } = conCircuito({ cableType: undefined }), r = ruta(p);
    expect(esMonoconductor(p, f)).toBe(true);
    // THHN de 4/0 AWG: 208,8 mm², que son 16,3 mm de diámetro.
    expect(r.lines).toMatchObject([{ cores: 1, qty: 3, description: '1 × 4/0 AWG Cu THWN-2' }]);
    expect(r.lines[0].odMm).toBeCloseTo(16.3, 1);
    expect(r).toMatchObject({ status: 'warn', ntc: { faltaCorriente: true, grupos: [{ clase: 'unSoloConductor', regla: 'capa' }] } });
    expect(r.notes.join(' ')).toContain('Tabla 310.15(B)(17)');
  });
});

describe('lo que se ve y se imprime', () => {
  const mixta = () => con([cable('g', '4/0', 40, 3), cable('p', '6', 20, 12)]);
  it('en el corte, los cables pequeños van al lado de los grandes y nunca encima', () => {
    const p = mixta(), r = ruta(p), svg = traySectionSvg(r, trayPlanOf(p));
    expect(r.ntc!.grupos[0].regla).toBe('mixta');
    const c = [...svg.matchAll(/<circle cx="([\d.]+)" cy="[\d.]+" r="([\d.]+)"/g)].map((m) => ({ x: +m[1], r: +m[2] })), grande = Math.max(...c.map((x) => x.r));
    const grandes = c.filter((x) => x.r > grande * 0.9), chicos = c.filter((x) => x.r <= grande * 0.9);
    expect([grandes.length, chicos.length]).toEqual([3, 12]);
    expect(Math.min(...chicos.map((x) => x.x - x.r))).toBeGreaterThan(Math.max(...grandes.map((x) => x.x + x.r)) - 1);
  });
  it('el PDF y el Excel dicen la regla y su numeral, y no nombran la IEC', () => {
    const p = mixta(), plan = trayPlanOf(p), html = buildTrayReportHtml(p, plan, sizeAll(p, plan)), hojas = JSON.stringify(buildTrayWorkbook(p, plan, sizeAll(p, plan)).worksheets.map((w) => w.getSheetValues()));
    for (const t of [html, hojas]) {
      expect(t).toContain('392.22(A)(1)(c)');
      expect(t).toContain('392.80(A)(1)');
      expect(t).not.toMatch(/IEC 60364|B\.52|Selected tray|SELECTED TRAY|Criterio IEC/);
    }
  });
  it('la memoria trae cada ruta con sus pasos, y el circuito dice en qué bandeja va', () => {
    const { p, f } = conCircuito({ cableType: 'XLPE/PVC' }), c = memoria(p, { capitulos: ['circuitos'] }).capitulos[0], t = c.tablas.find((x) => x.titulo === 'Bandejas portacables')!;
    expect(t.filas).toHaveLength(1);
    expect(t.filas[0]).toContain('392.22(A)(1)(a)');
    expect(c.tablas[0].filas.find((x) => String(x[0]).startsWith(f.id))![5]).toBe('Bandeja A');
    expect(c.calculos.find((x) => x.titulo === 'Bandeja A')!.resultado.pasos.length).toBeGreaterThan(1);
    expect(c.notas.join(' ')).toContain('Artículo 3.17.6.2, literal s');
    expect(memoria(con([]), { capitulos: ['circuitos'] }).capitulos[0].tablas.map((x) => x.titulo)).not.toContain('Bandejas portacables');
  });
  it('en el plano, una bandeja angosta no cumple y se dice cuánto del ancho ocupa', () => {
    const p = con([cable('a', '4/0', 40, 6)]), tramo = (widthMm: number) => checkLvContainment(p, [{ id: 't', tray: { widthMm, route: 'A', service: 'lv', kind: 'ladder' }, points: [[0, 0], [5, 0]] } as never]).segments[0];
    expect(tramo(300)).toMatchObject({ method: 'ntc', status: 'within-limit', fillPct: 80 }); // 240 de 300 mm
    expect(tramo(200).status).toBe('overloaded');
  });
});

describe('la página de bandejas en Colombia', () => {
  let caja: HTMLElement, raiz: Root;
  beforeEach(() => { caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); });
  afterEach(() => { act(() => raiz.unmount()); caja.remove(); });
  const ver = (p: Project, onChange = vi.fn()) => { act(() => raiz.render(<TrayScheduleView project={p} onChange={onChange} onStatus={() => {}} />)); return onChange; };
  it('no pregunta el método, ofrece el fondo sólido y escribe la regla', () => {
    const cambio = ver(con([cable('a', '4/0', 40, 6)])), ajustes = caja.querySelector('.plan-settings')!;
    expect(ajustes.textContent).not.toMatch(/Method|Spacing|Max fill/);
    const fondo = [...ajustes.querySelectorAll('select')].find((s) => s.textContent!.includes('Fondo sólido'))!;
    act(() => { fondo.value = 'solid'; fondo.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(cambio.mock.calls[0][0].trays.settings).toMatchObject({ kind: 'solid', trayType: 'Bandeja de fondo sólido, galvanizada' });
    expect(caja.querySelector('.tray-result')!.textContent).toContain('en una sola capa, sin otros encima, suma de diámetros 240 mm (NTC 2050, 392.22(A)(1)(a))');
    expect(caja.querySelector('.tray-calc')!.textContent).toContain('sin contar los demás de la bandeja: NTC 2050, 392.80(A)(1)');
    expect(caja.textContent).not.toContain('IEC 60364');
  });
  it('un cable agregado a mano se escoge por calibre', () => {
    const cambio = ver(con([cable('a', '4/0', 40, 6)])), calibre = caja.querySelector<HTMLSelectElement>('[aria-label="Calibre"]')!;
    expect(calibre.selectedOptions[0].textContent).toBe('4/0 AWG');
    act(() => { calibre.value = String(mm2('250')); calibre.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(cambio.mock.calls[0][0].trays.routes[0].cables[0].csaMm2).toBe(mm2('250'));
  });
});
