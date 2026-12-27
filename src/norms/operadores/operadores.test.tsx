// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { acometidaDeProyecto } from '../../calc/co/acometidaProyecto';
import { cajaMedidor } from '../../calc/co/cantidades';
import { demandaTablero } from '../../calc/co/demandaTablero';
import { RAMAL_EJEMPLO, redDeProyecto } from '../../calc/co/redAereaProyecto';
import { transformadorCalculado } from '../../calc/co/transformadorProyecto';
import { setPerfil } from '../../calc/perfilActivo';
import AcometidaNormas from '../../components/AcometidaNormas';
import DemandaTablero from '../../components/DemandaTablero';
import { SelectorOperador } from '../../components/OperadorRed';
import RedAereaNormas from '../../components/RedAereaNormas';
import TransformadorNormas from '../../components/TransformadorNormas';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import { memoria } from '../../docs/memoria';
import type { Project } from '../../types';
import { EPM, operadorDe, OPERADORES_RED, sinDatos, tiene, type Con, type Operador, type TemaOperador } from './index';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const TEMAS: readonly TemaOperador[] = ['acometida', 'demanda', 'red', 'estructuras', 'retenidas', 'transformador'];

/** Un operador inventado: las tablas de EPM con otro nombre de norma en todas partes y algunos valores distintos. */
function inventado(): Con<TemaOperador> {
  const otraNorma = (v: unknown): unknown => (typeof v === 'string' ? v.replace(/\bEPM\b/g, 'Lucerna') : Array.isArray(v) ? v.map(otraNorma) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k.replace(/^EPM$/, 'Lucerna'), otraNorma(x)])) : v);
  const o = otraNorma(structuredClone(EPM)) as Con<TemaOperador>, distinto = <T extends TemaOperador>(tema: T, cambia: (t: Con<TemaOperador>[T]) => Con<TemaOperador>[T]) => { o[tema] = cambia(o[tema]) as (typeof o)[T]; };
  distinto('demanda', (d) => ({ ...d, curvas: d.curvas.map((c) => ({ ...c, total_kVA: c.total_kVA.map((x) => 2 * x) })) }));
  distinto('red', (r) => ({ ...r, caidaMaxima_pct: { ...r.caidaMaxima_pct, valor: 0.05 } }));
  distinto('retenidas', (r) => ({ ...r, cables: { ...r.cables, uso_pct: 20 } }));
  distinto('estructuras', (e) => ({ ...e, estructuras: e.estructuras.map((x) => ({ ...x, codigo: x.codigo.replace('NC-', 'LU-') })) }));
  distinto('transformador', (t) => ({ ...t, ejemplo: { tasa_pct: 12, factorCarga: 0.4 }, crecimiento: { ...t.crecimiento, numeralCrece: '77.7' } }));
  distinto('acometida', (a) => ({ ...a, acometidas: { ...a.acometidas, numerales: { ...a.acometidas.numerales, cable: '88.8' } } }));
  return { ...o, id: 'lucerna', nombre: 'Lucerna', zona: 'Inventada' };
}
const base = (): Project => {
  const p = viviendaEjemplo(), raiz = p.boards.find((b) => !b.upstreamId)!;
  return { ...p, redAerea: RAMAL_EJEMPLO, transformadorCo: { demanda_kVA: 60, fases: 3 }, boards: p.boards.map((b) => (b.id === raiz.id ? { ...b, demanda: { metodo: 'epm', curva: 'e234', viviendas: 20, locales: 0 } } : b)) };
};
const raiz = (p: Project) => p.boards.find((b) => !b.upstreamId)!;
/** Todo lo que un operador toca: páginas, tarjeta de demanda, memoria y cantidades. */
const PAGINAS = {
  acometida: (p: Project) => <AcometidaNormas project={p} onChange={() => undefined} />,
  transformador: (p: Project) => <TransformadorNormas project={p} onChange={() => undefined} />,
  red: (p: Project) => <RedAereaNormas project={p} onChange={() => undefined} />
};

let root: Root, caja: HTMLElement, listos: Operador[] = [];
beforeEach(() => { setPerfil('co'); caja = document.createElement('div'); document.body.append(caja); root = createRoot(caja); });
afterEach(() => { act(() => root.unmount()); caja.remove(); setPerfil(undefined); for (const o of listos) (OPERADORES_RED as Operador[]).splice(OPERADORES_RED.indexOf(o), 1); listos = []; });
const conOperador = (o: Operador) => { (OPERADORES_RED as Operador[]).push(o); listos.push(o); return { ...base(), operadorRed: o.id }; };
/** El texto de la página, sin las opciones del selector: ahí EPM siempre sale. */
const texto = (que: React.ReactNode): string => { act(() => root.render(que)); caja.querySelectorAll('.ed-operador').forEach((x) => x.remove()); const t = caja.textContent!; act(() => root.unmount()); caja.replaceChildren(); root = createRoot(caja); return t; };

describe('la lista de operadores', () => {
  it('EPM va de primero y tiene todos los temas', () => {
    expect(OPERADORES_RED[0]).toBe(EPM);
    expect(tiene(EPM, ...TEMAS)).toBe(true);
  });
  it('trae los que se van a agregar, con nombre y zona, y sin tablas mientras no estén sus normas', () => {
    expect(OPERADORES_RED.map((o) => o.nombre)).toEqual(expect.arrayContaining(['Enel Colombia', 'Celsia', 'Air-e', 'ESSA', 'CENS']));
    expect(new Set(OPERADORES_RED.map((o) => o.id)).size).toBe(OPERADORES_RED.length);
    for (const o of OPERADORES_RED.slice(1)) { expect(o.zona).not.toBe(''); expect(TEMAS.filter((t) => o[t]), o.nombre).toEqual([]); }
  });
  it('un proyecto viejo es de EPM, y un operador desconocido no se cambia por EPM', () => {
    expect(operadorDe({})).toBe(EPM);
    expect(operadorDe({ operadorRed: 'marciano' })).toEqual({ id: 'marciano', nombre: 'marciano', zona: '' });
    expect(acometidaDeProyecto({ ...base(), operadorRed: 'marciano' }).resultado.valor).toBeNull();
  });
});

describe('el selector', () => {
  const escoger = (p: Project, id: string): Project => {
    let queda = p;
    act(() => root.render(<SelectorOperador project={p} onChange={(x) => { queda = x; }} />));
    const lista = caja.querySelector('select')!;
    act(() => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(lista, id); lista.dispatchEvent(new Event('change', { bubbles: true })); });
    return queda;
  };
  it('guarda el operador, y con EPM deja el proyecto como los de siempre', () => {
    const p = base(), con = escoger(p, 'enel');
    expect(con).toEqual({ ...p, operadorRed: 'enel' });
    expect(escoger(con, 'epm')).toEqual(p);
    expect(con.redAerea).toBe(p.redAerea);
  });
  it('no pierde un operador que esta versión no conoce', () => {
    act(() => root.render(<SelectorOperador project={{ ...base(), operadorRed: 'marciano' }} onChange={() => undefined} />));
    expect(caja.querySelector('select')!.value).toBe('marciano');
  });
});

describe('un operador sin tablas', () => {
  const p = () => ({ ...base(), operadorRed: 'celsia' });
  it('no calcula nada, y dice por qué', () => {
    const o = operadorDe(p()), red = redDeProyecto(p()), a = acometidaDeProyecto(p()).resultado, t = transformadorCalculado(p()).capacidad;
    for (const [tema, r] of [['acometida', a], ['transformador', t], ['red', red.calculo], ['red', red.estructuras], ['red', red.retenidas]] as const) {
      expect(r.valor, tema).toBeNull();
      expect(r.advertencias).toEqual([sinDatos(o, tema)]);
      expect(r.referencias).toEqual([]);
    }
  });
  it('un tablero con las curvas de EPM guardadas no las usa: suma cada circuito y lo dice', () => {
    const con = p(), r = demandaTablero(con, raiz(con))!;
    expect(r.resultado.valor).toBeNull();
    expect(r.factor).toBeUndefined();
    expect(r.resultado.advertencias[0]).toContain('Celsia');
  });
  it('la tarjeta de demanda no ofrece curvas de nadie', () => {
    const { demanda: _d, ...tablero } = raiz(p()), t = texto(<DemandaTablero project={p()} board={tablero} onTablero={() => undefined} onClase={() => undefined} />);
    expect(t).toContain('Elige la NTC 2050 para una casa o un local.');
    expect(t).not.toMatch(/EPM|varias viviendas/);
  });
  it.each(Object.entries(PAGINAS))('la página %s muestra el aviso, sin tarjeta y sin hablar de EPM', (_, pagina) => {
    const t = texto(pagina(p()));
    expect(t).toContain('Sin datos de este operador');
    expect(t).toContain('de Celsia');
    expect(t).not.toContain('EPM');
  });
  it('la memoria nombra al operador y no trae valores de EPM', () => {
    const m = JSON.stringify(memoria(p()));
    expect(m).toContain('Sin datos de este operador');
    expect(m).toContain('["Operador de red","Celsia"]');
    expect(m).not.toMatch(/EPM (RA|NC|GM-0[125]|GM-12)/);
  });
  it('las cantidades llevan una caja sin tamaño, no la de EPM', () => expect(cajaMedidor(p()).map((x) => x.clave)).toEqual(['co-caja-medidor']));
});

describe('un operador nuevo con sus tablas', () => {
  it('cambia los resultados de todos los temas', () => {
    const e = base(), l = conOperador(inventado()), R = redDeProyecto(l), E = redDeProyecto(e);
    expect(demandaTablero(l, raiz(l))!.resultado.valor!.demanda_VA).toBeCloseTo(2 * demandaTablero(e, raiz(e))!.resultado.valor!.demanda_VA, 6);
    expect([E.calculo.valor!.estado, R.calculo.valor!.estado]).toEqual(['cumple', 'no-cumple']);
    expect(E.estructuras.valor!.resumen.length).toBeGreaterThan(0);
    expect(R.estructuras.valor!.resumen.map((x) => x.codigo)).toEqual(E.estructuras.valor!.resumen.map((x) => x.codigo.replace('NC-', 'LU-')));
    expect(JSON.stringify(R.retenidas.valor)).not.toBe(JSON.stringify(E.retenidas.valor));
    // 60 kVA cinco años al 3,1 % son 69,9 kVA, y al 12 %, 105,7.
    expect([e, l].map((p) => transformadorCalculado(p).capacidad.valor!.placa.potencia_kVA)).toEqual([75, 112.5]);
    expect(acometidaDeProyecto(l).resultado.referencias).toContainEqual(expect.objectContaining({ norma: expect.stringContaining('Lucerna'), numeral: '88.8' }));
  });
  it.each(Object.entries(PAGINAS))('la página %s habla de él y no de EPM', (_, pagina) => {
    const t = texto(pagina(conOperador(inventado())));
    expect(t).toContain('Lucerna');
    expect(t).not.toMatch(/EPM|NaN|undefined/);
  });
  it('la tarjeta de demanda, la memoria y las cantidades también', () => {
    const p = conOperador(inventado()), t = texto(<DemandaTablero project={p} board={raiz(p)} onTablero={() => undefined} onClase={() => undefined} />), m = JSON.stringify(memoria(p));
    expect(t).toContain('Lucerna, varias viviendas');
    expect(t).not.toContain('EPM');
    expect(m).toContain('["Operador de red","Lucerna"]');
    expect(m).toContain('Norma Lucerna');
    expect(m).not.toMatch(/EPM (RA|NC|GM-0[125]|GM-12)|de EPM/);
    expect(cajaMedidor(p)[0].origen).toBe('Acometida de Lucerna');
  });
  it('puede traer solo un tema: los demás salen sin datos', () => {
    const { demanda, ...resto } = inventado(), solo = conOperador({ id: resto.id, nombre: resto.nombre, zona: resto.zona, demanda });
    expect(demandaTablero(solo, raiz(solo))!.resultado.valor).not.toBeNull();
    expect(acometidaDeProyecto(solo).resultado.advertencias).toEqual([sinDatos(operadorDe(solo), 'acometida')]);
  });
});
