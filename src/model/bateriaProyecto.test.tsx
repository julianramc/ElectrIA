import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BATERIA_INICIAL } from '../calc/fv/bateria';
import type { ConexionBateria } from '../calc/fv/proteccionBateria';
import { evaluateProject } from '../calc/electrical';
import { setPerfil } from '../calc/perfilActivo';
import { PV_DEFAULTS, type PvSystem } from '../calc/solar';
import SystemDiagram from '../components/SystemDiagram';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { circuitSymbolOf, legendEntries } from '../diagram/IecSymbols';
import { memoria } from '../docs/memoria';
import type { Project } from '../types';
import { bateriaDe, bateriaEn, circuitoBateria } from './bateriaProyecto';
import { bateriaToSld, pvToSld } from './pvFeeder';

/** La vivienda de ejemplo con su inversor de 5 kW en TD-1 y una batería de 48 V. */
const conexion: ConexionBateria = { acople: 'hibrido', quimica: 'litio', tension_V: 48, tensionMinima_V: 40, corto_kA: 5, distancia_m: 1 };
const pv = (c?: Partial<ConexionBateria>): PvSystem => ({
  ...PV_DEFAULTS, inverter: { ...PV_DEFAULTS.inverter, acKw: 5, phases: 1 }, boardId: 'TD-1',
  almacenamiento: { consumo: { mensual_kWh: 0 }, bateria: BATERIA_INICIAL, ...(c ? { conexion: { ...conexion, ...c } } : {}) }
});
const casa = (c?: Partial<ConexionBateria>): Project => pvToSld(viviendaEjemplo(), pv(c), { inverters: 1, kwp: 6 }, 'TD-1')!.project;
const solar = (p: Project) => memoria(p).capitulos.find((x) => x.id === 'solar')!;
const dibujo = (p: Project) => renderToStaticMarkup(<SystemDiagram project={p} calcProject={p} results={evaluateProject(p)} selectedBoardId={null} selectedFeederId={null} onSelectBoard={() => undefined} onSelectFeeder={() => undefined} onDrawing={() => undefined} />);

beforeEach(() => setPerfil('co'));
afterEach(() => setPerfil(undefined));

describe('la batería de un sistema híbrido', () => {
  it('cuelga del circuito de los paneles, con el cálculo del proyecto', () => {
    const p = casa({}), f = p.feeders.find((x) => x.id === 'PV-TD-1')!;
    expect(circuitoBateria(p)).toBe('PV-TD-1');
    // 5.000 ÷ (√0,85 × 40) = 135,58 A; × 1,25 = 169,5 → 175 A.
    expect(bateriaEn(p, f)!.resultado.valor!.cc!.corriente_A).toBeCloseTo(135.582, 2);
    expect(bateriaEn(p, f)!.resultado.valor!.cc!.proteccion_A).toBe(175);
    expect(bateriaEn(p, p.feeders.find((x) => !x.generation)!)).toBeUndefined();
    expect(bateriaDe({ ...p, perfil: undefined })).toBeUndefined();
    expect(bateriaDe(casa())).toBeUndefined();
  });
  it('sale en el unifilar con la protección, la desconexión y la batería, y los textos bajan', () => {
    const con = dibujo(casa({})), dos = dibujo(casa({ pared: true })), sin = dibujo(casa());
    expect(con).toMatch(/bateria-cc[\s\S]*175 A c\.c\.[\s\S]*2 × 2\/0 AWG[\s\S]*data-sym="battery"[\s\S]*48 V[\s\S]*12,5 kWh/);
    expect(sin).not.toContain('bateria-cc');
    const cuenta = (s: string) => s.split('bateria-cc')[1].split('</g></g></g>')[0].split('data-sym="swdisc"').length - 1;
    expect(cuenta(con)).toBe(0);
    expect(cuenta(dos)).toBe(1);
  });
  it('la memoria trae la cuenta con sus numerales, las dos protecciones y el rótulo', () => {
    const c = solar(casa({ corto_kA: undefined })), cc = c.calculos.find((x) => x.titulo.startsWith('Circuito de la batería'))!, t = c.tablas.find((x) => x.titulo?.startsWith('Batería'))!;
    expect(cc.principal).toBe('175 A, 2 × 2/0 AWG en cobre');
    expect(cc.resultado.pasos.map((x) => x.formula).join(' ')).toMatch(/706\.20\(A\)\(3\).*706\.21\(B\).*240\.6\(A\).*706\.20\(B\)/);
    const fila = (x: string) => t.filas.find((f) => f[0] === x)!;
    expect(fila('Protección en alterna')[1]).toContain('PV-TD-1');
    expect(fila('Desconexión')).toBeTruthy();
    expect(fila('Rótulo: cortocircuito máximo')[1]).toBe('Pendiente');
    expect(solar(casa()).notas.join(' ')).toContain('Falta la conexión de la batería');
  });
});

describe('la batería con su propio inversor', () => {
  it('va en el circuito BAT, calculado como el de cualquier inversor', () => {
    const p = casa({ acople: 'propio' }), r = bateriaToSld(p, p.pv!, 'TD-1')!;
    // 5.000 ÷ 240 = 20,8 A; × 1,25 = 26 → 30 A.
    expect(r.feeder).toMatchObject({ id: 'BAT-TD-1', generation: true, genKind: 'battery', loadKw: 5, cores: 2, phase: 'RYB', breakerRatingA: 30 });
    expect(circuitoBateria(r.project)).toBe('BAT-TD-1');
    expect(circuitSymbolOf(r.feeder)).toBe('bess');
    expect(dibujo(r.project)).toContain('bateria-cc');
    expect(legendEntries(r.project).map((x) => x.key)).toEqual(expect.arrayContaining(['pv', 'bess', 'battery', 'fusecc']));
    const otra = bateriaToSld(r.project, r.project.pv!, 'TD-1')!;
    expect(otra.existing).toBe(true);
    expect(otra.project.feeders.filter((f) => f.id === 'BAT-TD-1')).toHaveLength(1);
  });
  it('integrada no tiene circuito de continua por fuera, y la híbrida no crea circuito', () => {
    const p = casa({ acople: 'integrado', tension_V: undefined }), r = bateriaToSld(p, p.pv!, 'TD-1')!;
    expect(dibujo(r.project)).toContain('data-sym="battery"');
    expect(dibujo(r.project)).not.toContain('A c.c.');
    expect(solar(r.project).calculos.some((x) => x.titulo.startsWith('Circuito de la batería'))).toBe(false);
    expect(bateriaToSld(casa({}), pv({}), 'TD-1')).toBeNull();
  });
  it('un inversor trifásico no se conecta a una red de 120/240 V', () => {
    const p = casa({ acople: 'propio', fases: 3 }), r = bateriaToSld(p, p.pv!, 'TD-1')!;
    expect(r.unresolved).toBeTruthy();
    expect(r.project).toBe(p);
  });
});
