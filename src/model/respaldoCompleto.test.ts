import JSZip from 'jszip';
import { beforeEach, describe, expect, it } from 'vitest';
import { LIBRARY_KEYS } from '../database/librarySync';
import { sampleProject } from '../data/sampleProject';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import type { Project } from '../types';
import { MemoryStore, newCheckpoint } from './checkpoints';
import { buildBackup } from './projectBackup';
import { listProjects, loadProject, metaOf, saveProjectFile, saveRestoredProject } from './projectStore';
import { comparar, crearRespaldo, importar, leerArchivos, leerRespaldo, LISTAS, type Almacen } from './respaldoCompleto';

const cuando = (min: number) => new Date(Date.UTC(2026, 11, 24, 15, min));
const casa = (n: number, extra: Partial<Project> = {}): Project => ({ ...viviendaEjemplo(), id: `casa-${n}`, name: `Casa ${n}`, updatedAt: cuando(n).toISOString(), ...extra });

/** Un equipo en memoria: guarda los proyectos como texto, igual que los de verdad. */
function equipo(proyectos: Project[] = [], listas: Record<string, unknown> = {}) {
  const archivos = new Map(proyectos.map((p) => [`${p.name}.json`, JSON.stringify(p)])), otras = new Map(Object.entries(listas).map(([k, v]) => [k, JSON.stringify(v)]));
  const puntos = new MemoryStore();
  let n = 0;
  const a: Almacen & { archivos: typeof archivos; puntos: MemoryStore; todos(): Project[]; de(k: string): unknown } = {
    archivos, puntos,
    proyectos: async () => [...archivos].map(([f, t]) => { try { return metaOf(f, JSON.parse(t) as Project); } catch { return { file: f, name: f, updatedAt: 0 }; } }),
    abrir: async (f) => JSON.parse(archivos.get(f)!) as Project,
    guardar: async (f, p) => { archivos.set(f ?? `nuevo-${++n}.json`, JSON.stringify(p)); },
    lista: (k) => otras.get(k) ?? null, guardarLista: (k, v) => void otras.set(k, v),
    todos: () => [...archivos.values()].map((t) => JSON.parse(t) as Project), de: (k) => JSON.parse(otras.get(k) ?? 'null')
  };
  return a;
}
const precios = (id: string, valor: number, name = `Lista ${id}`) => ({ id, name, date: '2026-12-01', currency: 'COP', markupPct: 0, rates: { 'cable:12': { rate: valor } } });
/** El mismo .zip con un archivo cambiado, quitado o agregado; el índice queda como estaba. */
async function alterar(bytes: Uint8Array, ruta: string, cambio: (t: string) => string | null): Promise<Uint8Array> {
  const z = await JSZip.loadAsync(bytes), nuevo = cambio(await (z.file(ruta)?.async('string') ?? ''));
  if (nuevo === null) z.remove(ruta); else z.file(ruta, nuevo);
  return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
const archivo = (nombre: string, datos: Uint8Array | string) => new File([datos as BlobPart], nombre);

describe('respaldo completo: crear', () => {
  it('guarda 20 proyectos, sus puntos y las listas, y abre igual en un equipo vacío', async () => {
    const a = equipo(Array.from({ length: 20 }, (_, i) => casa(i + 1)), { 'lvds.priceLists': [precios('pl-1', 3900)], 'lvds.preferences': { profile: { name: 'Ana Gómez' } } });
    await a.puntos.put(newCheckpoint(casa(1), 'Antes de los comentarios', { now: cuando(1) }));
    await a.puntos.put(newCheckpoint(casa(20), 'Automático', { auto: true, now: cuando(2) }));
    const r = await crearRespaldo(a, '2.559', cuando(30));
    expect({ ...r, bytes: 0 }).toEqual({ bytes: 0, nombre: 'ElectrIA-respaldo-2026-12-24.zip', proyectos: 20, puntos: 2, listas: 2, fallos: [] });

    const b = equipo(), leido = await leerRespaldo(r.bytes), c = await comparar(b, leido);
    expect([leido.app, leido.creado, leido.fallos]).toEqual(['2.559', cuando(30).toISOString(), []]);
    expect(c.proyectos.every((p) => p.estado === 'nuevo')).toBe(true);
    expect(await importar(b, c, () => undefined)).toEqual({ nuevos: 20, reemplazados: 0, copias: 0, saltados: 0, puntos: 2, listas: 2, fallos: [] });
    expect(b.todos()).toEqual(a.todos()); // iguales, con su fecha y todo
    expect((await b.puntos.list('casa-1')).map((x) => x.label)).toEqual(['Antes de los comentarios']);
    expect(b.de('lvds.priceLists')).toEqual([precios('pl-1', 3900)]);
    // Importar otra vez no hace nada: todo está igual.
    expect(await importar(b, await comparar(b, leido), () => 'reemplazar')).toEqual({ nuevos: 0, reemplazados: 0, copias: 0, saltados: 0, puntos: 0, listas: 0, fallos: [] });
  });

  it('cada proyecto va como .lvds, el mismo que se abre suelto, y dos con el mismo nombre no se pisan', async () => {
    const { bytes } = await crearRespaldo(equipo([casa(1, { name: 'Casa Peñón' }), { ...casa(2, { name: 'Casa Penon' }) }]), '2.559');
    const z = await JSZip.loadAsync(bytes);
    expect(Object.keys(z.files).filter((f) => f.endsWith('.lvds'))).toEqual(['proyectos/casa-penon.lvds', 'proyectos/casa-penon-2.lvds']);
    const suelto = await z.file('proyectos/casa-penon.lvds')!.async('uint8array');
    expect((await leerArchivos([archivo('casa-penon.lvds', suelto)])).proyectos.map((p) => [p.nombre, p.id])).toEqual([['Casa Peñón', 'casa-1']]);
  });

  it('un proyecto que no se puede leer se nombra, y los demás van', async () => {
    const a = equipo([casa(1), casa(2), casa(3), casa(4)], { 'lvds.components': [] });
    a.archivos.set('Casa 2.json', '{"boards": [');
    a.archivos.set('Casa 4.json', JSON.stringify({ ...casa(4), feeders: [{}] })); // un proyecto que la app tampoco abre
    const r = await crearRespaldo(a, '2.559');
    expect([r.proyectos, r.listas]).toEqual([2, 0]);
    expect(r.fallos.map((f) => f.split(':')[0])).toEqual(['«Casa 2.json» no se pudo leer y no va en el respaldo', '«Casa 4» no se pudo leer y no va en el respaldo']);
  });

  it('lleva todas las bibliotecas que la app sincroniza, más los datos de la persona, sin el permiso de la IA externa', async () => {
    expect(LIBRARY_KEYS.filter((k) => !(k in LISTAS))).toEqual([]);
    const { bytes } = await crearRespaldo(equipo([], { 'lvds.preferences': { profile: { name: 'Ana Gómez' }, app: { autosaveMin: 2, liveLink: true } } }), '2.559');
    const b = equipo();
    await importar(b, await comparar(b, await leerRespaldo(bytes)), () => 'reemplazar');
    expect(b.de('lvds.preferences')).toEqual({ profile: { name: 'Ana Gómez' }, app: { autosaveMin: 2 } });
  });
});

describe('respaldo completo: archivos dañados', () => {
  const base = async () => {
    const a = equipo([casa(1), casa(2), casa(3)], { 'lvds.priceLists': [precios('pl-1', 3900)] });
    await a.puntos.put(newCheckpoint(casa(3), 'Entrega', { now: cuando(1) }));
    return (await crearRespaldo(a, '2.559')).bytes;
  };

  it('uno alterado se rechaza por su nombre y los otros se importan', async () => {
    // Un solo dígito distinto: el archivo sigue siendo un proyecto válido, pero su suma ya no coincide.
    const r = await leerRespaldo(await alterar(await base(), 'proyectos/casa-2.lvds', (t) => t.replace('"voltageV":240', '"voltageV":440')));
    expect(r.proyectos.map((p) => p.nombre)).toEqual(['Casa 1', 'Casa 3']);
    expect(r.fallos).toEqual(['Proyecto «Casa 2» (proyectos/casa-2.lvds): está dañado o alterado, su suma de verificación no coincide']);
    const b = equipo();
    expect((await importar(b, await comparar(b, r), () => undefined)).nuevos).toBe(2);
  });

  it('dice cuál falta, cuál sobra y qué punto de control se dañó', async () => {
    let z = await alterar(await base(), 'proyectos/casa-1.lvds', () => null);
    z = await alterar(z, 'proyectos/otro.lvds', () => '{}');
    z = await alterar(z, 'puntos/casa-3/1-' + (Object.keys((await JSZip.loadAsync(z)).files).find((f) => f.startsWith('puntos/casa-3/1-'))!.slice('puntos/casa-3/1-'.length)), (t) => t.replace('Entrega', 'Cambiado'));
    const r = await leerRespaldo(z);
    expect(r.proyectos.map((p) => [p.nombre, p.puntos.length])).toEqual([['Casa 2', 0], ['Casa 3', 0]]);
    expect(r.fallos.map((f) => f.replace(/cp-[^)]*/, 'cp'))).toEqual([
      'Proyecto «Casa 1» (proyectos/casa-1.lvds): falta en el archivo',
      'Punto de control «Entrega» de «Casa 3» (puntos/casa-3/1-cp): está dañado o alterado, su suma de verificación no coincide',
      'proyectos/otro.lvds: no está en el índice y no se importa'
    ]);
  });

  it('una lista que esta versión no conoce no se escribe', async () => {
    for (const clave of ['lvds.projects', 'toString']) {
      const r = await leerRespaldo(await alterar(await base(), 'indice.json', (t) => t.replace('"de": "lvds.priceLists"', `"de": "${clave}"`)));
      expect([r.listas, r.fallos]).toEqual([[], [expect.stringContaining('esta versión de la app no la conoce')]]);
    }
  });

  it('sin índice, cortado a la mitad o de otra cosa no se abre, y dice por qué', async () => {
    const bien = await base();
    await expect(leerRespaldo(bien.slice(0, bien.length / 2), 'r.zip')).rejects.toThrow('r.zip está incompleto o dañado: no se puede abrir como .zip');
    await expect(leerRespaldo(await alterar(bien, 'indice.json', (t) => t.slice(0, 200)), 'r.zip')).rejects.toThrow('El índice de r.zip está dañado');
    await expect(leerRespaldo(await alterar(bien, 'indice.json', (t) => t.replace('"version": 1', '"version": 2')), 'r.zip')).rejects.toThrow('versión más nueva de ElectrIA (2.559)');
    await expect(leerRespaldo(await new JSZip().file('foto.txt', 'x').generateAsync({ type: 'uint8array' }), 'fotos.zip')).rejects.toThrow('fotos.zip no es un respaldo de ElectrIA');
    await expect(leerRespaldo(await alterar(bien, 'indice.json', (t) => t.replace(/"bytes": \d+/, '"bytes": 400000000')), 'r.zip')).rejects.toThrow('dice traer mucho más de lo que cabe');
  });
});

describe('respaldo completo: importar sobre lo que ya hay', () => {
  const deAntes = casa(1, { notes: 'versión del respaldo' } as Partial<Project>), deAhora = casa(1, { updatedAt: cuando(50).toISOString(), voltageV: 208 });
  const leido = async () => { const a = equipo([deAntes, casa(2)]); await a.puntos.put(newCheckpoint(deAntes, 'Viejo', { now: cuando(3) })); return leerRespaldo((await crearRespaldo(a, '2.559')).bytes); };

  it('muestra qué choca, y sin una decisión no toca nada', async () => {
    const b = equipo([deAhora]), c = await comparar(b, await leido());
    expect(c.proyectos.map((p) => [p.de.nombre, p.estado, p.aqui])).toEqual([['Casa 1', 'choca', { archivo: 'Casa 1.json', nombre: 'Casa 1', fecha: cuando(50).getTime() }], ['Casa 2', 'nuevo', undefined]]);
    expect(await importar(b, c, () => undefined)).toMatchObject({ nuevos: 1, reemplazados: 0, saltados: 1 });
    expect(b.todos()[0]).toEqual(deAhora);
  });

  it('volver a guardar sin cambios no cuenta como choque, y si faltan sus puntos de control se suman', async () => {
    const aqui = { ...deAntes, updatedAt: cuando(55).toISOString(), updatedBy: 'Otra persona' }, b = equipo([aqui]), c = await comparar(b, await leido());
    expect(c.proyectos[0]).toMatchObject({ estado: 'igual', puntosQueFaltan: 1 });
    expect(await importar(b, c, () => undefined)).toMatchObject({ nuevos: 1, reemplazados: 0, puntos: 1 });
    expect(b.todos()[0]).toEqual(aqui);
  });

  it('reemplazar deja un punto de control de lo que había', async () => {
    const b = equipo([deAhora]);
    expect(await importar(b, await comparar(b, await leido()), () => 'reemplazar')).toMatchObject({ nuevos: 1, reemplazados: 1, puntos: 1 });
    expect(b.todos()[0]).toEqual(deAntes);
    const puntos = await b.puntos.list('casa-1');
    expect(puntos.map((p) => p.label).sort()).toEqual(['Antes de importar el respaldo', 'Viejo']);
    expect(puntos.find((p) => p.auto)!.project).toEqual(deAhora);
  });

  it('si no se puede guardar ese punto, no reemplaza y lo dice', async () => {
    const b = equipo([deAhora]);
    b.puntos.put = async () => { throw new Error('no hay espacio'); };
    const r = await importar(b, await comparar(b, await leido()), () => 'reemplazar');
    expect([r.reemplazados, r.fallos, b.todos()[0]]).toEqual([0, ['«Casa 1» no se pudo importar: no hay espacio'], deAhora]);
  });

  it('conservar los dos trae el del respaldo como otro proyecto, con sus puntos, y el de aquí queda como estaba', async () => {
    const b = equipo([deAhora]);
    await b.puntos.put(newCheckpoint(deAhora, 'De aquí', { now: cuando(51) }));
    expect(await importar(b, await comparar(b, await leido()), () => 'ambos')).toMatchObject({ nuevos: 1, copias: 1, puntos: 1 });
    const [aqui, copia] = b.todos();
    expect(aqui).toEqual(deAhora);
    expect([copia.name, copia.updatedAt, copia.origin?.copiedFromId]).toEqual(['Casa 1 (respaldo)', deAntes.updatedAt, 'casa-1']);
    expect(copia.id).not.toBe('casa-1');
    expect((await b.puntos.list('casa-1')).map((p) => p.label)).toEqual(['De aquí']);
    expect((await b.puntos.list(copia.id!)).map((p) => p.label)).toEqual(['Viejo']);
  });

  it('un proyecto dañado aquí choca, y se puede reemplazar por el bueno', async () => {
    const b = equipo([deAhora]), abrir = b.abrir;
    b.abrir = async (f) => { if (f === 'Casa 1.json') throw new Error('dañado'); return abrir(f); };
    const c = await comparar(b, await leido());
    expect(c.proyectos[0].estado).toBe('choca');
    expect((await importar(b, c, () => 'reemplazar')).reemplazados).toBe(1);
  });
});

describe('respaldo completo: listas de precios y bibliotecas', () => {
  const leido = async (v: Record<string, unknown>) => leerRespaldo((await crearRespaldo(equipo([], v), '2.559')).bytes);
  const aqui = [precios('a', 100), precios('solo-aqui', 7)], respaldo = [precios('a', 200), precios('b', 300)];

  it('lo que falta se suma sin preguntar; lo que choca se dice por su nombre', async () => {
    const b = equipo([], { 'lvds.priceLists': aqui }), c = await comparar(b, await leido({ 'lvds.priceLists': respaldo }));
    expect(c.listas).toMatchObject([{ nombre: 'Listas de precios', estado: 'choca', nuevos: 1, chocan: ['Lista a'], puedeAmbos: true }]);
    await importar(b, c, () => 'saltar');
    expect(b.de('lvds.priceLists')).toEqual([...aqui, precios('b', 300)]);
  });

  it('reemplazar cambia solo la que choca; las que solo están aquí se quedan', async () => {
    const b = equipo([], { 'lvds.priceLists': aqui });
    await importar(b, await comparar(b, await leido({ 'lvds.priceLists': respaldo })), () => 'reemplazar');
    expect(b.de('lvds.priceLists')).toEqual([precios('a', 200), precios('solo-aqui', 7), precios('b', 300)]);
  });

  it('conservar las dos agrega la del respaldo con otro nombre', async () => {
    const b = equipo([], { 'lvds.priceLists': aqui });
    await importar(b, await comparar(b, await leido({ 'lvds.priceLists': respaldo })), () => 'ambos', undefined, cuando(0));
    const l = b.de('lvds.priceLists') as { id: string; name: string }[];
    expect(l.map((x) => x.name)).toEqual(['Lista a', 'Lista solo-aqui', 'Lista a - respaldo', 'Lista b']);
    expect(new Set(l.map((x) => x.id)).size).toBe(4);
  });

  it('en los datos de la persona completa lo vacío, y lo distinto solo cambia si lo escoge', async () => {
    const de = { 'lvds.preferences': { profile: { name: 'Ana Gómez', company: 'Montajes' }, app: { theme: 'light' } } };
    for (const [que, nombre] of [['saltar', 'A. Gómez'], ['reemplazar', 'Ana Gómez']] as const) {
      const b = equipo([], { 'lvds.preferences': { profile: { name: 'A. Gómez' } } }), c = await comparar(b, await leido(de));
      expect(c.listas[0]).toMatchObject({ estado: 'choca', puedeAmbos: false });
      await importar(b, c, () => que);
      expect(b.de('lvds.preferences')).toEqual({ profile: { name: nombre, company: 'Montajes' }, app: { theme: 'light' } });
    }
  });
});

describe('respaldo completo: archivos sueltos', () => {
  it('recibe varios .lvds a la vez; uno repetido no se suma dos veces y uno distinto se pregunta', async () => {
    const texto = (p: Project) => JSON.stringify({ ...p, format: 'lvds.project' }, null, 2); // lo que baja «Descargar archivo»
    const una = casa(1);
    const r = await leerArchivos([archivo('casa-1.lvds', texto(una)), archivo('casa-1 (1).lvds', texto(una)), archivo('casa-1 (2).lvds', texto(casa(1, { voltageV: 208 }))), archivo('casa-2.lvds', texto(casa(2))),
      archivo('cortado.lvds', texto(casa(3)).slice(0, 500)), archivo('otra-cosa.json', '{"a": 1}')]);
    expect(r.fallos).toEqual(['cortado.lvds está incompleto o dañado: no se puede leer', 'otra-cosa.json: no es un proyecto de ElectrIA']);
    const b = equipo(), c = await comparar(b, r);
    expect(c.proyectos.map((p) => p.estado)).toEqual(['nuevo', 'igual', 'choca', 'nuevo']);
    expect(await importar(b, c, () => 'reemplazar')).toMatchObject({ nuevos: 2, copias: 1, reemplazados: 0, fallos: [] }); // no hay otro que reemplazar: queda aparte
    expect(b.todos().map((p) => p.name)).toEqual(['Casa 1', 'Casa 1 (respaldo)', 'Casa 2']);
  });

  it('también abre el respaldo de un solo proyecto', async () => {
    const p: Project = { ...sampleProject, id: 'p-1', schemaVersion: 1 };
    const r = await leerArchivos([archivo('villa.lvds-backup', await buildBackup(p, [newCheckpoint(p, 'Uno', { now: cuando(1) })], '1.69', cuando(2)))]);
    expect([r.app, r.proyectos.map((x) => [x.nombre, x.puntos.length])]).toEqual(['1.69', [[p.name, 1]]]);
    const b = equipo();
    expect(await importar(b, await comparar(b, r), () => undefined)).toMatchObject({ nuevos: 1, puntos: 1 });
    expect(b.todos()[0]).toEqual(p);
  });
});

describe('guardar un proyecto restaurado en la web', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    (globalThis as { localStorage?: Storage }).localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage;
  });

  it('conserva la fecha en que se guardó, y uno nuevo nunca pisa a otro', async () => {
    expect(await saveRestoredProject(undefined, casa(1))).toBe('casa-1-casa1.json');
    expect((await listProjects())[0].updatedAt).toBe(cuando(1).getTime());
    expect(await saveRestoredProject(undefined, casa(1, { voltageV: 208 }))).toBe('casa-1-casa1-2.json');
    expect((await loadProject('casa-1-casa1.json')).voltageV).toBe(casa(1).voltageV);
    await saveRestoredProject('casa-1-casa1.json', casa(1, { voltageV: 220 }));
    expect([(await loadProject('casa-1-casa1.json')).voltageV, (await listProjects()).length]).toEqual([220, 2]);
    expect((await saveProjectFile(undefined, casa(9))).file).toBe('casa-9-casa9.json'); // el guardado de siempre, igual
  });
});
