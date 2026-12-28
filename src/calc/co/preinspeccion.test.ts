import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Buscador } from '../../consulta/buscador';
import { articuloDeReferencia, cargarBuscador } from '../../consulta/cargar';
import { GRUPOS_INSPECCION, ITEMS_INSPECCION, type TipoObra } from '../../data/retie/preinspeccion';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { Feeder, Project } from '../../types';
import { setPerfil } from '../perfilActivo';
import { PV_DEFAULTS, type PvSystem } from '../solar';
import { aceptarPropuestas, CON_PROPUESTA, marcar, preinspeccion, preinspeccionLista, refDe, tiposDe } from './preinspeccion';

beforeEach(() => setPerfil('co'));
const casa = (x: Partial<Project> = {}): Project => ({ ...viviendaEjemplo(), ...x });
const cambia = (nombre: string, x: Partial<Feeder>, p = casa()): Project => ({ ...p, feeders: p.feeders.map((f) => (f.name === nombre ? { ...f, ...x } : f)) });
const solar = (x: Partial<PvSystem> = {}) => casa({ pv: { ...PV_DEFAULTS, ...x } });
const ids = (p: Project) => preinspeccion(p).valor.items.map((i) => i.item.id);
const con = (p: Project, id: string) => preinspeccion(p).valor.items.find((i) => i.item.id === id)!;

describe('los puntos de la lista', () => {
  let b: Buscador;
  beforeAll(async () => { b = await cargarBuscador(); });

  // Fuente: RETIE, Resolución 40284 del 23 de junio de 2026, el mismo texto que abre la app.
  it('cada punto abre un numeral que existe', () => {
    expect(ITEMS_INSPECCION.map(refDe).filter((r) => !articuloDeReferencia(r, b)?.numeral)).toEqual([]);
    for (const i of ITEMS_INSPECCION) expect(articuloDeReferencia(refDe(i), b)!.numeral, i.id).toBe(i.numeral);
  });
  it('ningún nombre se repite, y todos los grupos tienen puntos', () => {
    expect(new Set(ITEMS_INSPECCION.map((i) => i.id)).size).toBe(ITEMS_INSPECCION.length);
    expect(new Set(ITEMS_INSPECCION.map((i) => i.grupo))).toEqual(new Set(Object.keys(GRUPOS_INSPECCION)));
    expect(CON_PROPUESTA.filter((id) => !ITEMS_INSPECCION.some((i) => i.id === id))).toEqual([]);
  });
  // L3, 3.17.8 r; L3, 3.26 f; L3, Tabla 3.17.3.a: los números que más se usan en la obra.
  it.each([['espacio', '0,9 m de fondo, 0,76 m de ancho y 2 m de alto'], ['caida', '3 % en la acometida ni del 5 %'], ['altura', '2 m del piso'], ['enterrado', '60 cm más el 10 %'], ['electrodo', '30 × 30 cm'], ['isla', '2 segundos']])('%s lleva el valor del reglamento', (id, texto) => {
    expect(ITEMS_INSPECCION.find((i) => i.id === id)!.texto).toContain(texto);
  });
});

describe('qué puntos le tocan a cada obra', () => {
  it('salen de lo que ya hay en el proyecto', () => {
    expect(tiposDe(casa())).toEqual(['vivienda']);
    expect(tiposDe(casa({ usoInstalacion: 'otro' }))).toEqual(['comercial']);
    expect(tiposDe(solar())).toEqual(['vivienda', 'solar']);
    expect(tiposDe(casa({ transformadorCo: {} }))).toEqual(['vivienda', 'mt']);
    expect(tiposDe(casa({ redAerea: { tramos: [{ id: '1', longitud_m: 100 }] } as Project['redAerea'] }))).toEqual(['vivienda', 'mt']);
  });
  it('una casa no pregunta por postes ni por paneles, y un local no pregunta por la ducha', () => {
    const grupos = (tipos: TipoObra[]) => new Set(preinspeccion(casa({ preinspeccion: { tipos } })).valor.items.map((i) => i.item.grupo));
    expect(grupos(['vivienda']).has('mt') || grupos(['vivienda']).has('solar')).toBe(false);
    expect([...grupos(['mt'])].sort()).toEqual(['mt', 'papeles', 'pruebas', 'tierra']);
    expect(ids(casa({ preinspeccion: { tipos: ['comercial'] } }))).not.toContain('ducha');
    expect(ids(casa({ preinspeccion: { tipos: ['comercial'] } }))).toContain('halogenos');
    expect(ids(casa({ preinspeccion: { tipos: ['vivienda'] } }))).not.toContain('halogenos');
  });
  it('lo de la batería solo sale si hay batería', () => {
    expect(ids(solar())).not.toContain('bateria');
    expect(ids(solar({ almacenamiento: { bateria: { capacidad_kWh: 12 } } } as Partial<PvSystem>))).toContain('bateria');
  });
  it('lo que escoge la persona manda, aunque quite todo', () => {
    expect(preinspeccion(casa({ preinspeccion: { tipos: ['mt'] } })).valor.tipos).toEqual(['mt']);
    const vacia = preinspeccion(casa({ preinspeccion: { tipos: [] } }));
    expect(vacia.valor.items).toEqual([]);
    expect(vacia.advertencias).toEqual(['Escoge qué tipo de obra es para armar la lista.']);
    expect(preinspeccionLista(casa({ preinspeccion: { tipos: [] } }))).toBe(false);
  });
});

describe('lo que propone el diseño', () => {
  it('la casa de ejemplo cumple en lo que se calcula, y nada queda marcado solo', () => {
    const v = preinspeccion(casa()).valor;
    expect(v.items.filter((i) => i.propuesta?.estado === 'cumple').map((i) => i.item.id)).toEqual(['caida', 'interruptores', 'ruptura', 'cobre', 'llenado']);
    expect(v.sinRevisar).toBe(v.items.length);
    // 240 V × 80 A = 19,2 kVA: pasa de los 15 kVA del L4, 4.3.2.1, literal c.
    expect(con(casa(), 'dictamen').propuesta).toEqual({ razon: expect.stringContaining('da 19,2 kVA') });
  });
  it('dice cuál circuito no pasa, y por qué', () => {
    const sin = cambia('Tomas cocina', { tierra: undefined });
    expect(con(sin, 'gfci').propuesta).toEqual({ estado: 'no-cumple', razon: expect.stringContaining('Tomas cocina') });
    // Con la protección puesta todavía falta probarla: el diseño no lo da por hecho.
    expect(con(casa(), 'gfci').propuesta!.estado).toBeUndefined();
    expect(con(cambia('Tomas cocina', { breakerRatingA: 100 }), 'interruptores').propuesta).toEqual({ estado: 'no-cumple', razon: expect.stringContaining('Tomas cocina') });
    expect(con(cambia('Tomas alcobas', { lengthM: 120 }), 'caida').propuesta).toEqual({ estado: 'no-cumple', razon: expect.stringContaining('Tomas alcobas') });
  });
  it('la ducha se reconoce por el circuito', () => {
    expect(con(casa(), 'ducha').propuesta!.estado).toBe('no-aplica');
    expect(con(cambia('Calentador de agua', { name: 'Ducha eléctrica', room: 'Ducha eléctrica' }), 'ducha').propuesta!.estado).toBe('cumple');
    expect(con(cambia('Calentador de agua', { name: 'Ducha eléctrica', room: 'Ducha eléctrica' }), 'conector').propuesta).toBeUndefined();
  });
  // L3, Tabla 3.17.3.a: 20 kWh en litio, 70 en plomo y 10 en lo que no está en la tabla.
  it.each([[8, 'no-aplica'], [10, 'no-aplica'], [12, undefined], [25, undefined]])('una batería de %d kWh', (capacidad_kWh, estado) => {
    expect(con(solar({ almacenamiento: { bateria: { capacidad_kWh } } } as Partial<PvSystem>), 'bateriaGrande').propuesta!.estado).toBe(estado);
  });
  // La misma tabla, cuando se sabe la química.
  it.each([['litio', 12, 'no-aplica'], ['litio', 25, undefined], ['plomo', 60, 'no-aplica'], ['otra', 12, undefined]])('una batería de %s de %d kWh', (quimica, capacidad_kWh, estado) => {
    expect(con(solar({ almacenamiento: { bateria: { capacidad_kWh }, conexion: { quimica } } } as Partial<PvSystem>), 'bateriaGrande').propuesta!.estado).toBe(estado);
  });
  // L3, Tabla 3.23.3.a.
  it.each([[75, '510 kgf'], [112.5, '510 kgf'], [150, '750 kgf'], [225, '1.050 kgf'], [400, 'llega a 250 kVA']])('el poste de un transformador de %d kVA', (potencia_kVA, texto) => {
    expect(con(casa({ transformadorCo: { fases: 3, potencia_kVA } }), 'cargaPoste').propuesta!.razon).toContain(texto);
  });
});

describe('marcar en la obra', () => {
  it('cuenta lo marcado, con sus notas', () => {
    let p = casa();
    p = { ...p, preinspeccion: marcar(p, 'tapa', { estado: 'cumple' }) };
    p = { ...p, preinspeccion: marcar(p, 'altura', { estado: 'no-cumple', nota: 'Está a 2,2 m' }) };
    p = { ...p, preinspeccion: marcar(p, 'rotulo', { nota: 'Falta el 7' }) };
    const r = preinspeccion(p);
    expect(r.valor).toMatchObject({ cumple: 1, noCumple: 1, noAplica: 0, sinRevisar: r.valor.items.length - 2 });
    expect(con(p, 'altura')).toMatchObject({ estado: 'no-cumple', nota: 'Está a 2,2 m' });
    expect(con(p, 'rotulo')).toMatchObject({ estado: 'sin-revisar', nota: 'Falta el 7' });
    expect(r.advertencias).toEqual([`Faltan ${r.valor.items.length - 2} puntos por revisar.`, 'Hay 1 punto que no cumple.']);
    expect(marcar(p, 'altura', {}).items).toEqual({ tapa: { estado: 'cumple' }, rotulo: { nota: 'Falta el 7' } });
  });
  it('aceptar lo del diseño llena solo lo que falta, y deja escrito de dónde salió', () => {
    const p = casa({ preinspeccion: { items: { cobre: { estado: 'no-cumple', nota: 'Encontré aluminio' }, llenado: { nota: 'Mirar el patio' } } } });
    const q = casa({ preinspeccion: aceptarPropuestas(p) });
    expect(con(q, 'cobre')).toMatchObject({ estado: 'no-cumple', nota: 'Encontré aluminio' });
    expect(con(q, 'llenado')).toMatchObject({ estado: 'cumple', nota: 'Mirar el patio' });
    expect(con(q, 'interruptores')).toMatchObject({ estado: 'cumple', nota: 'En el diseño cumplen los 9 circuitos.' });
    expect(con(q, 'tapa').estado).toBe('sin-revisar');
  });
  it('avisa si se marcó que cumple y el diseño dice que no', () => {
    const p = { ...cambia('Tomas cocina', { tierra: undefined }), preinspeccion: { items: { gfci: { estado: 'cumple' as const } } } };
    expect(con(p, 'gfci').contradice).toBe(true);
    expect(preinspeccion(p).advertencias.slice(-1)[0]).toContain('Marcaste que cumple, y el diseño dice que no');
    expect(con(casa({ preinspeccion: { items: { gfci: { estado: 'cumple' } } } }), 'gfci').contradice).toBe(false);
  });
  it('queda lista cuando todo está revisado y nada falla', () => {
    const todos = (estado: 'cumple' | 'no-cumple') => casa({ preinspeccion: { items: Object.fromEntries(ITEMS_INSPECCION.map((i, n) => [i.id, { estado: n ? 'cumple' as const : estado }])) } });
    expect(preinspeccionLista(todos('cumple'))).toBe(true);
    expect(preinspeccion(todos('cumple')).advertencias).toEqual([]);
    expect(preinspeccionLista(todos('no-cumple'))).toBe(false);
  });
  it('una marca vieja de un punto que ya no toca no estorba', () => {
    expect(preinspeccion(casa({ preinspeccion: { tipos: ['vivienda'], items: { muros: { estado: 'no-cumple' }, 'ya-no-existe': { estado: 'cumple' } } } })).valor).toMatchObject({ cumple: 0, noCumple: 0 });
  });
});
