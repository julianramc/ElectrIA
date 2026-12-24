import { beforeEach, describe, expect, it } from 'vitest';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { Feeder, Project } from '../../types';
import { buildDashboard } from '../dashboard';
import { setPerfil } from '../perfilActivo';
import { paresCoordinados } from './coordinacionProyecto';
import { datosTierra, tierraCircuito, tierraExigida, usoDe } from './fallaTierraProyecto';

beforeEach(() => setPerfil('co'));
const cocina = viviendaEjemplo().feeders.find((f) => f.name === 'Tomas cocina')!.id;
const con = (cambios: Partial<Feeder>, id = cocina, p: Project = viviendaEjemplo()): Project => ({ ...p, feeders: p.feeders.map((f) => (f.id === id ? { ...f, ...cambios } : f)) });
const de = (p: Project, id = cocina) => tierraCircuito(p, p.feeders.find((f) => f.id === id)!)!;
const datos = (cambios: Partial<Feeder>, id?: string) => { const p = con(cambios, id); return datosTierra(p, p.feeders.find((f) => f.id === (id ?? cocina))!); };

describe('protección contra falla a tierra en un proyecto', () => {
  it('la casa de ejemplo la exige en la cocina y en las ropas, y la tiene', () => {
    const p = viviendaEjemplo();
    expect(tierraExigida(p).map((x) => [x.f.name, x.resultado.valor.estado])).toEqual([['Tomas cocina', 'cumple'], ['Lavadora y plancha', 'cumple']]);
    expect(buildDashboard(p).todo.some((t) => t.text.includes('GFCI'))).toBe(false);
  });
  it('sin protección sale en los pendientes, con el nombre del circuito', () => {
    const p = con({ tierra: undefined });
    expect(de(p).resultado.valor.estado).toBe('no-cumple');
    expect(buildDashboard(p).todo.find((t) => t.text.includes('GFCI'))).toMatchObject({ status: 'bad', go: { view: 'coordination' } });
    expect(buildDashboard(p).todo.find((t) => t.text.includes('GFCI'))!.text).toContain('Tomas cocina');
  });
  it('sirve el diferencial propio del circuito', () => expect(de(con({ tierra: undefined, rcdMa: 30 })).resultado.valor.estado).toBe('cumple'));
  it('sugiere el lugar por el nombre y respeta lo que ponga el usuario', () => {
    expect(datos({ name: 'Tomas baños', room: 'Tomas baños', claseDemanda: undefined, loadItems: undefined }).lugares).toEqual(['bano']);
    expect(datos({ name: 'Toma balcón y patio de ropas', room: '', claseDemanda: undefined, loadItems: undefined }).lugares).toEqual(['lavanderia', 'exterior']);
    expect(datos({ tierra: { lugares: [] } })).toEqual({ carga: 'tomas', lugares: [], sugerido: false });
    expect(de(con({ tierra: { lugares: [] } })).resultado.valor.exige).toBe(false);
  });
  it('una ducha eléctrica la exige aunque vaya a 240 V; el calentador de tanque no', () => {
    const id = viviendaEjemplo().feeders.find((f) => f.name === 'Calentador de agua')!.id;
    expect(datos({}, id).carga).toBe('otra');
    const p = con({ name: 'Ducha eléctrica', room: 'Ducha eléctrica' }, id);
    expect(de(p, id).datos.carga).toBe('ducha');
    expect(de(p, id).resultado.valor).toMatchObject({ exige: true, estado: 'no-cumple' });
    expect(datos({ name: 'Tomas baño, lado ducha', room: '', loadItems: undefined }).carga).toBe('tomas');
  });
  it('el uso sale del proyecto, del tablero o es vivienda; en IEC no se revisa', () => {
    const p = viviendaEjemplo();
    expect(usoDe(p)).toBe('vivienda');
    expect(usoDe({ ...p, boards: p.boards.map((b) => ({ ...b, demanda: { metodo: 'general' as const, uso: 'oficina' } })) })).toBe('otro');
    expect(usoDe({ ...p, usoInstalacion: 'otro' })).toBe('otro');
    expect(tierraExigida({ ...p, perfil: undefined })).toEqual([]);
  });
});

describe('coordinación en un proyecto', () => {
  it('cada interruptor con el de encima: 80 A sobre los ocho del tablero', () => {
    const casa = viviendaEjemplo(), pares = paresCoordinados({ ...casa, boards: casa.boards.map((b) => ({ ...b, supply: undefined })) });
    expect(pares).toHaveLength(8);
    expect(new Set(pares.map((p) => p.arriba.id))).toEqual(new Set(['ACOMETIDA']));
    // Caja moldeada con magnético en 10 × 80 A y 20 % de tolerancia. Sin cortocircuito de la red no dice si alcanza.
    expect(pares[0].resultado.valor).toMatchObject({ sobrecarga: 'cumple', limite_A: 640, cortocircuito: 'sin-dato' });
  });
});
