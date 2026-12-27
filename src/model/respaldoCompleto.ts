import type JSZip from 'jszip';
import type { Project } from '../types';
import { pushLibrary } from '../database/librarySync';
import { checkpointsFor, checkZipDirectory, isCheckpoint, isObj, isProject, readBackup, safe, sha256, unpack } from './projectBackup';
import { idbStore, newCheckpoint, saveCheckpoint, type Checkpoint, type CheckpointStore } from './checkpoints';
import { planLinkOf, withoutPlanLink } from './planLink';
import { legacyIdFor, newProjectId } from './projectMigrate';
import { checkProjectShape } from './projectValidate';
import { listProjects, loadProject, saveRestoredProject, type ProjectMeta } from './projectStore';
import { packRevisions, unpackRevisions } from './revisionStore';

/** Todo lo que la persona guardó en este equipo, en un solo .zip: sus proyectos con sus puntos de control, sus listas de precios y sus otras
 * bibliotecas, y sus datos. Cada archivo lleva su suma SHA-256 en el índice.
 *
 *   indice.json                   qué trae, con el tamaño y la suma de cada archivo
 *   proyectos/<nombre>.lvds       el mismo archivo de «Descargar archivo»: también se abre suelto
 *   puntos/<nombre>/<id>.json     los puntos de control de ese proyecto
 *   listas/<clave>.json           listas de precios, componentes, plantillas y preferencias
 *
 * Importar va en tres pasos: leer (revisa cada archivo; uno dañado se nombra y no detiene el resto), comparar con lo que hay aquí, y
 * escribir. Solo se reemplaza lo que la persona decidió, y de un proyecto reemplazado queda un punto de control. */
const FORMATO = 'electria-respaldo', VERSION = 1, INDICE = 'indice.json';
const MB = 1024 * 1024;
const MAX_ZIP = 200 * MB, MAX_ARCHIVO = 512 * MB, MAX_INDICE = 10 * MB, MAX_ARCHIVOS = 20_000, MAX_RAZON = 100;

/** Lo que se guarda además de los proyectos, con el nombre con el que se le muestra a la persona. */
export const LISTAS: Record<string, string> = {
  'lvds.priceLists': 'Listas de precios',
  'lvds.boqMakeLists': 'Listas de marcas aprobadas',
  'lvds.components': 'Componentes propios',
  'lvds.feederPresets': 'Circuitos predefinidos',
  'lvds.assemblies': 'Grupos de tableros',
  'lvds.sldNotes': 'Notas del unifilar',
  'lvds.titleTemplates': 'Rótulos de plano',
  'lvds.sheetTemplates': 'Plantillas de hoja',
  'lvds.layoutTemplates': 'Plantillas de plano',
  'lvds.pageSetups': 'Configuraciones de página',
  'lvds.cadLayerTemplates': 'Plantillas de capas CAD',
  'lvds.cadPatterns.computer': 'Tramas CAD',
  'lvds.scheduleFormats': 'Formatos de cuadro de cargas',
  'lvds.scheduleTemplate': 'Plantilla de Excel del cuadro de cargas',
  'lvds.specTemplates': 'Plantillas de especificaciones',
  'lvds.setupTemplates': 'Plantillas de proyecto',
  'lvds.enclosureCatalogues': 'Catálogos de gabinetes',
  'lvds.deviceDims': 'Medidas de aparatos',
  'lvds.designReferences': 'Referencias de diseño',
  'lvds.buildingPresets': 'Edificios predefinidos',
  'lvds.unitTypes': 'Tipos de apartamento',
  'lvds.roomTypes': 'Tipos de espacio',
  'lvds.loadAssessmentLibrary': 'Densidades de carga',
  'lvds.lightningRiskPresets': 'Factores de riesgo por rayos',
  'lvds.preferences': 'Tus datos y preferencias'
};

/** De dónde sale y a dónde llega lo guardado: este equipo, o la memoria en las pruebas. */
export interface Almacen {
  proyectos(): Promise<Pick<ProjectMeta, 'file' | 'id' | 'name' | 'updatedAt'>[]>;
  abrir(archivo: string): Promise<Project>;
  /** Sobre un archivo que ya está, o en uno nuevo. */
  guardar(archivo: string | undefined, p: Project): Promise<unknown>;
  puntos?: CheckpointStore;
  lista(clave: string): string | null;
  guardarLista(clave: string, texto: string): void;
  /** Al final, si cambió alguna lista (en el PC, el archivo que se sincroniza). */
  sincronizar?(): Promise<void>;
}
export const almacenDeAqui = (): Almacen => ({
  proyectos: listProjects, abrir: loadProject, guardar: saveRestoredProject, puntos: idbStore(),
  lista: (k) => localStorage.getItem(k), guardarLista: (k, v) => localStorage.setItem(k, v), sincronizar: pushLibrary
});

type Avance = (hechos: number, total: number) => void;
const motivo = (e: unknown) => (e instanceof Error ? e.message : String(e));
const idDe = (p: Pick<ProjectMeta, 'id' | 'file'>) => p.id ?? legacyIdFor(p.file);

// ---- Comparar -------------------------------------------------------------------

/** Con las claves en orden y sin las vacías: dos copias iguales dan el mismo texto. */
const enOrden = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(enOrden)
    : isObj(v) ? Object.fromEntries(Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => [k, enOrden(v[k])]))
      : v;
const mismo = (a: unknown, b: unknown) => JSON.stringify(enOrden(a)) === JSON.stringify(enOrden(b));

/** La huella del proyecto sin lo que cambia con solo volver a guardarlo: dice si dos copias son la misma. */
async function huellaDe(p: Project): Promise<string> {
  const { format: _f, updatedAt: _a, updatedBy: _b, ...resto } = p as Project & { format?: string };
  return sha256(new TextEncoder().encode(JSON.stringify(enOrden(resto))));
}

// ---- Crear ----------------------------------------------------------------------

interface EnIndice { ruta: string; bytes: number; sha256: string; tipo: 'proyecto' | 'punto' | 'lista'; nombre: string; /** De un proyecto: cómo se llamaba su archivo. De un punto: la ruta de su proyecto. De una lista: su clave. */ de: string }
interface Indice { formato: typeof FORMATO; version: number; app: string; creado: string; archivos: EnIndice[] }

export interface RespaldoHecho { bytes: Uint8Array; nombre: string; proyectos: number; puntos: number; listas: number; /** Lo que no pudo ir, con su nombre y el motivo. */ fallos: string[] }

/** El respaldo de todo. Un proyecto que no se puede leer se dice y no detiene a los demás. Antes de entregarlo se vuelve a leer completo. */
export async function crearRespaldo(a: Almacen, app: string, ahora = new Date(), avance?: Avance): Promise<RespaldoHecho> {
  const Zip = (await import('jszip')).default, zip = new Zip(), archivos: EnIndice[] = [], fallos: string[] = [], rutas = new Set<string>();
  const agregar = async (tipo: EnIndice['tipo'], ruta: string, valor: unknown, nombre: string, de: string) => {
    const datos = new TextEncoder().encode(JSON.stringify(valor));
    archivos.push({ ruta, bytes: datos.length, sha256: await sha256(datos), tipo, nombre, de });
    zip.file(ruta, datos);
  };
  const todos = await a.proyectos();
  for (const [i, m] of todos.entries()) {
    avance?.(i, todos.length);
    try {
      const p = await a.abrir(m.file), contenido = { format: 'lvds.project', ...packRevisions(p) };
      comoProyecto(contenido, m.file); // lo que después no se podría importar no se guarda como si sirviera
      const base = safe(m.name.normalize('NFD').replace(/\p{M}/gu, '')).toLowerCase();
      let ruta = `proyectos/${base}.lvds`;
      for (let n = 2; rutas.has(ruta); n++) ruta = `proyectos/${base}-${n}.lvds`;
      const puntos = p.id && a.puntos ? await a.puntos.list(p.id) : [];
      await agregar('proyecto', ruta, contenido, p.name, m.file);
      rutas.add(ruta);
      for (const [n, c] of puntos.entries()) await agregar('punto', `puntos/${ruta.slice(10, -5)}/${n + 1}-${safe(c.id)}.json`, c, c.label, ruta);
      if (planLinkOf(p)) fallos.push(`«${m.name}» va sin sus dibujos de CAD: el archivo que los guarda no está en este equipo`);
    } catch (e) { fallos.push(`«${m.name}» no se pudo leer y no va en el respaldo: ${motivo(e)}`); }
  }
  for (const [clave, nombre] of Object.entries(LISTAS)) {
    const texto = a.lista(clave);
    if (!texto) continue;
    try {
      const v: unknown = JSON.parse(texto);
      if (v !== null && !(Array.isArray(v) && !v.length)) await agregar('lista', `listas/${safe(clave)}.json`, v, nombre, clave);
    } catch { fallos.push(`${nombre}: lo que hay guardado no se puede leer y no va en el respaldo`); }
  }
  const indice: Indice = { formato: FORMATO, version: VERSION, app, creado: ahora.toISOString(), archivos };
  zip.file(INDICE, JSON.stringify(indice, null, 1));
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  const leido = await leerRespaldo(bytes, 'El respaldo');
  if (leido.fallos.length) throw new Error(leido.fallos.join('. '));
  avance?.(todos.length, todos.length);
  const cuantos = (t: EnIndice['tipo']) => archivos.filter((x) => x.tipo === t).length;
  const dia = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;
  return { bytes, nombre: `ElectrIA-respaldo-${dia}.zip`, proyectos: cuantos('proyecto'), puntos: cuantos('punto'), listas: cuantos('lista'), fallos };
}

// ---- Leer -----------------------------------------------------------------------

export interface ProyectoLeido {
  nombre: string; id: string; fecha?: string; huella: string; /** Los de sus puntos de control. */ puntos: string[];
  /** El contenido se saca del .zip cuando se va a guardar: así no quedan todos en memoria a la vez. */
  cargar(): Promise<{ proyecto: Project; puntos: Checkpoint[] }>;
}
export interface RespaldoLeido { creado?: string; app?: string; proyectos: ProyectoLeido[]; listas: { clave: string; valor: unknown }[]; /** Cada archivo que no pasó la revisión, por su nombre. */ fallos: string[] }

const conId = (p: Project, archivo: string): Project => (p.id ? p : { ...p, id: legacyIdFor(archivo) });
const comoProyecto = (v: unknown, archivo: string): Project => {
  if (!isProject(v)) throw new Error('no es un proyecto de ElectrIA');
  const { format: _f, ...p } = checkProjectShape(v, archivo) as Project & { format?: string };
  return conId(unpackRevisions(p as Project), archivo);
};
const leido = async (p: Project, puntos: string[], cargar: ProyectoLeido['cargar']): Promise<ProyectoLeido> =>
  ({ nombre: p.name, id: p.id!, ...(p.updatedAt ? { fecha: p.updatedAt } : {}), huella: await huellaDe(p), puntos, cargar });

const esIndice = (v: unknown): v is Indice => isObj(v) && v.formato === FORMATO && typeof v.version === 'number' && Array.isArray(v.archivos)
  && v.archivos.every((x) => isObj(x) && ['ruta', 'sha256', 'nombre', 'de'].every((k) => typeof x[k] === 'string') && ['proyecto', 'punto', 'lista'].includes(x.tipo as string)
    && Number.isSafeInteger(x.bytes) && (x.bytes as number) >= 0 && (x.bytes as number) <= MAX_ARCHIVO)
  && new Set(v.archivos.map((x) => (x as EnIndice).ruta)).size === v.archivos.length;

/** Lee y revisa un respaldo completo. Se detiene solo si el .zip o su índice no sirven; un archivo dañado se nombra en `fallos`. */
export async function leerRespaldo(bytes: Uint8Array, nombre = 'El archivo', avance?: Avance): Promise<RespaldoLeido> {
  if (bytes.length > MAX_ZIP) throw new Error(`${nombre} pesa más de ${MAX_ZIP / MB} MB`);
  const Zip = (await import('jszip')).default;
  let zip: JSZip;
  try { checkZipDirectory(bytes, MAX_ARCHIVOS + 1); zip = await Zip.loadAsync(bytes); } catch { throw new Error(`${nombre} está incompleto o dañado: no se puede abrir como .zip`); }
  const entrada = zip.file(INDICE);
  if (!entrada) {
    if (!zip.file('manifest.json')) throw new Error(`${nombre} no es un respaldo de ElectrIA`);
    const b = await readBackup(bytes), p = conId(b.project, nombre); // el respaldo de un solo proyecto (.lvds-backup)
    return { creado: b.manifest.exportedAt, app: b.manifest.appVersion, proyectos: [await leido(p, b.checkpoints.map((c) => c.id), async () => ({ proyecto: p, puntos: b.checkpoints }))], listas: [], fallos: [] };
  }
  let indice: unknown;
  try { indice = JSON.parse(new TextDecoder().decode(await unpack(entrada, MAX_INDICE))); } catch { /* se dice abajo */ }
  if (!esIndice(indice)) throw new Error(`El índice de ${nombre} está dañado: sin él no se puede comprobar lo que trae`);
  if (indice.version > VERSION) throw new Error(`${nombre} se hizo con una versión más nueva de ElectrIA (${indice.app}). Actualiza la app para abrirlo`);
  const { archivos } = indice;
  if (archivos.reduce((s, x) => s + x.bytes, 0) > MAX_RAZON * bytes.length + MB) throw new Error(`El índice de ${nombre} está dañado: dice traer mucho más de lo que cabe`);

  const abrir = async (x: EnIndice): Promise<unknown> => {
    const f = zip.file(x.ruta);
    if (!f) throw new Error('falta en el archivo');
    const datos = await unpack(f, x.bytes).catch(() => undefined);
    if (!datos || datos.length !== x.bytes || (await sha256(datos)) !== x.sha256) throw new Error('está dañado o alterado, su suma de verificación no coincide');
    return JSON.parse(new TextDecoder().decode(datos));
  };
  const r: RespaldoLeido = { creado: indice.creado, app: indice.app, proyectos: [], listas: [], fallos: [] };
  let hechos = 0;
  const revisar = async <T,>(x: EnIndice, que: string, f: (v: unknown) => T | Promise<T>): Promise<T | undefined> => {
    avance?.(hechos++, archivos.length);
    try { return await f(await abrir(x)); } catch (e) { r.fallos.push(`${que} (${x.ruta}): ${motivo(e)}`); return undefined; }
  };
  for (const x of archivos.filter((y) => y.tipo === 'proyecto')) {
    const p = await revisar(x, `Proyecto «${x.nombre}»`, (v) => comoProyecto(v, x.de));
    const suyos: EnIndice[] = [], ids: string[] = [];
    for (const y of archivos.filter((z) => z.tipo === 'punto' && z.de === x.ruta)) {
      if (await revisar(y, `Punto de control «${y.nombre}» de «${x.nombre}»`, (v) => { if (p && !isCheckpoint(v, p.id)) throw new Error('no es de este proyecto'); ids.push((v as Checkpoint).id); return true; })) suyos.push(y);
    }
    if (p) r.proyectos.push(await leido(p, ids, async () => ({ proyecto: comoProyecto(await abrir(x), x.de), puntos: (await Promise.all(suyos.map(abrir))) as Checkpoint[] })));
  }
  for (const x of archivos.filter((y) => y.tipo === 'lista')) {
    const valor = await revisar(x, LISTAS[x.de] ?? x.nombre, (v) => { if (!Object.keys(LISTAS).includes(x.de)) throw new Error('esta versión de la app no la conoce'); return v; });
    if (valor !== undefined) r.listas.push({ clave: x.de, valor });
  }
  const conocidas = new Set([INDICE, ...archivos.map((x) => x.ruta)]);
  for (const f of Object.values(zip.files)) if (!f.dir && !conocidas.has(f.name)) r.fallos.push(`${f.name}: no está en el índice y no se importa`);
  return r;
}

/** Lo que la persona escogió: el respaldo completo, el de un proyecto, o archivos .lvds sueltos, uno o varios. Uno que no sirve no detiene el resto. */
export async function leerArchivos(archivos: readonly File[], avance?: Avance): Promise<RespaldoLeido> {
  const r: RespaldoLeido = { proyectos: [], listas: [], fallos: [] };
  for (const f of archivos) {
    try {
      if (f.size > MAX_ZIP) throw new Error(`${f.name} pesa más de ${MAX_ZIP / MB} MB`);
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (bytes[0] !== 0x7b) { // no empieza por «{»: es un .zip, o no sirve
        const uno = await leerRespaldo(bytes, f.name, avance);
        if (archivos.length === 1) return uno;
        r.proyectos.push(...uno.proyectos); r.listas.push(...uno.listas); r.fallos.push(...uno.fallos);
      } else {
        let v: unknown;
        try { v = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error(`${f.name} está incompleto o dañado: no se puede leer`); }
        let p: Project;
        try { p = comoProyecto(v, f.name); } catch (e) { throw new Error(`${f.name}: ${motivo(e)}`); }
        r.proyectos.push(await leido(p, [], async () => ({ proyecto: p, puntos: [] })));
      }
    } catch (e) { r.fallos.push(motivo(e)); }
  }
  return r;
}

// ---- Decidir --------------------------------------------------------------------

export type Decision = 'reemplazar' | 'ambos' | 'saltar';
export interface ProyectoPorImportar { de: ProyectoLeido; estado: 'nuevo' | 'igual' | 'choca'; /** Si ya está igual: los puntos de control que aquí faltan. Se suman. */ puntosQueFaltan: number; /** El de este equipo. Si choca y no está, es que viene dos veces con contenido distinto. */ aqui?: { archivo: string; nombre: string; fecha: number } }
export interface ListaPorImportar { clave: string; nombre: string; valor: unknown; estado: 'nuevo' | 'igual' | 'choca'; /** Cuántos elementos o datos faltan aquí: se suman aunque los demás choquen. */ nuevos: number; /** Los elementos que aquí son distintos. */ chocan: string[]; /** Se pueden dejar los dos: chocan elementos de una lista, no un dato suelto. */ puedeAmbos: boolean }
export interface Comparacion { proyectos: ProyectoPorImportar[]; listas: ListaPorImportar[] }

/** Qué es nuevo, qué ya está igual y qué choca con lo de este equipo. No cambia nada. */
export async function comparar(a: Almacen, r: RespaldoLeido): Promise<Comparacion> {
  const aqui = await a.proyectos(), huellas = new Map<string, Promise<string>>(), usados = new Set<string>(), vistos = new Map<string, Set<string>>();
  // Un proyecto de aquí que no se puede leer no es igual a ninguno: choca, y la persona decide.
  const huellaDeAqui = (m: ProjectMeta | (typeof aqui)[number]) => huellas.get(m.file) ?? huellas.set(m.file, a.abrir(m.file).then((p) => huellaDe(conId(p, m.file)), () => '')).get(m.file)!;
  const proyectos: ProyectoPorImportar[] = [];
  for (const de of r.proyectos) {
    let estado: ProyectoPorImportar['estado'] = 'nuevo', suyo: (typeof aqui)[number] | undefined;
    for (const m of aqui.filter((x) => idDe(x) === de.id && !usados.has(x.file))) {
      const igual = (await huellaDeAqui(m)) === de.huella;
      if (!suyo || igual) suyo = m;
      estado = igual ? 'igual' : 'choca';
      if (igual) break;
    }
    if (suyo) usados.add(suyo.file);
    // El mismo proyecto dos veces, como al escoger varios .lvds descargados a mano: uno repetido no se suma, y uno distinto lo decide la persona.
    const antes = vistos.get(de.id);
    if (!suyo && antes) estado = antes.has(de.huella) ? 'igual' : 'choca';
    vistos.set(de.id, (antes ?? new Set()).add(de.huella));
    const ya = estado === 'igual' && de.puntos.length && a.puntos ? new Set((await a.puntos.list(de.id)).map((x) => x.id)) : undefined;
    proyectos.push({ de, estado, puntosQueFaltan: ya ? de.puntos.filter((x) => !ya.has(x)).length : 0, ...(suyo ? { aqui: { archivo: suyo.file, nombre: suyo.name, fecha: suyo.updatedAt } } : {}) });
  }
  const listas = r.listas.map(({ clave, valor }): ListaPorImportar => {
    const f = juntar(deAqui(a, clave), valor, 'saltar', '');
    return { clave, nombre: LISTAS[clave], valor, nuevos: f.nuevos, chocan: f.chocan, puedeAmbos: f.chocan.length > 0, estado: f.chocan.length || f.sueltos ? 'choca' : f.nuevos ? 'nuevo' : 'igual' };
  });
  return { proyectos, listas };
}

const deAqui = (a: Almacen, clave: string): unknown => { try { return JSON.parse(a.lista(clave) ?? 'null') ?? undefined; } catch { return undefined; } };
const nombreDe = (v: unknown): string => (isObj(v) ? String(v.name ?? v.supplier ?? v.model ?? v.id ?? 'sin nombre') : String(v));
const claveDe = (v: unknown): string => (isObj(v) ? String(v.id ?? v.name ?? JSON.stringify(enOrden(v))) : JSON.stringify(v));

/** Una lista de aquí con lo del respaldo. Lo que falta aquí se suma y lo que solo está aquí se queda: la decisión es sobre lo que choca. */
function juntar(aqui: unknown, de: unknown, que: Decision, marca: string): { valor: unknown; nuevos: number; chocan: string[]; sueltos: number } {
  if (aqui === undefined) return { valor: de, nuevos: 1, chocan: [], sueltos: 0 };
  if (mismo(aqui, de)) return { valor: aqui, nuevos: 0, chocan: [], sueltos: 0 };
  const r = { valor: aqui, nuevos: 0, chocan: [] as string[], sueltos: 0 };
  if (Array.isArray(aqui) && Array.isArray(de)) {
    const valor: unknown[] = [...aqui];
    for (const x of de as unknown[]) {
      const i = aqui.findIndex((y) => claveDe(y) === claveDe(x));
      if (i < 0) { valor.push(x); r.nuevos++; } else if (!mismo(aqui[i], x)) {
        r.chocan.push(nombreDe(x));
        if (que === 'reemplazar') valor[i] = x;
        if (que === 'ambos' && isObj(x)) valor.push({ ...x, ...(x.id === undefined ? {} : { id: `${String(x.id)}-${marca}` }), ...(typeof x.name === 'string' ? { name: `${x.name} - respaldo` } : {}) });
      }
    }
    return { ...r, valor };
  }
  if (isObj(aqui) && isObj(de)) {
    const valor: Record<string, unknown> = { ...aqui };
    for (const k of Object.keys(de)) {
      const f = juntar(aqui[k], de[k], que, marca);
      valor[k] = f.valor; r.nuevos += f.nuevos; r.chocan.push(...f.chocan); r.sueltos += f.sueltos;
    }
    return { ...r, valor };
  }
  return { ...r, valor: que === 'reemplazar' ? de : aqui, sueltos: 1 };
}

// ---- Importar -------------------------------------------------------------------

export interface Importado { nuevos: number; reemplazados: number; copias: number; saltados: number; puntos: number; listas: number; fallos: string[] }

/** Escribe lo nuevo y, de lo que choca, lo que diga `decision` (por el lugar del proyecto en la lista, o la clave de la lista); lo que no tenga
 * decisión se salta. Lo que falle se nombra y no detiene el resto. */
export async function importar(a: Almacen, c: Comparacion, decision: (cual: number | string) => Decision | undefined, avance?: Avance, ahora = new Date()): Promise<Importado> {
  const r: Importado = { nuevos: 0, reemplazados: 0, copias: 0, saltados: 0, puntos: 0, listas: 0, fallos: [] };
  const total = c.proyectos.length + c.listas.length;
  const sumarPuntos = async (puntos: Checkpoint[], id: string) => {
    if (!a.puntos || !puntos.length) return;
    const ya = new Set((await a.puntos.list(id)).map((x) => x.id));
    for (const x of puntos) if (!ya.has(x.id)) { await a.puntos.put(x); r.puntos++; }
  };
  for (const [i, { de, estado, aqui, puntosQueFaltan }] of c.proyectos.entries()) {
    avance?.(i, total);
    const que = estado === 'choca' ? decision(i) ?? 'saltar' : undefined;
    if (que === 'saltar') { r.saltados++; continue; }
    if (estado === 'igual' && !puntosQueFaltan) continue;
    try {
      const { proyecto, puntos } = await de.cargar();
      if (que === 'ambos' || (que && !aqui)) {
        const id = newProjectId(), en = ahora.toISOString();
        await a.guardar(undefined, { ...withoutPlanLink(proyecto), id, name: `${proyecto.name} (respaldo)`, origin: { copiedFromId: proyecto.id, copiedFromName: proyecto.name, copiedAt: en, kind: 'save-as' } });
        r.copias++;
        await sumarPuntos(checkpointsFor(puntos, id), id);
        continue;
      }
      if (que === 'reemplazar') {
        // Primero queda un punto de control de lo de aquí. Si eso falla, no se reemplaza. Si lo de aquí ya no se puede leer, no hay qué guardar.
        const viejo = await a.abrir(aqui!.archivo).catch(() => undefined);
        if (viejo && a.puntos) await saveCheckpoint(a.puntos, newCheckpoint(conId(viejo, aqui!.archivo), 'Antes de importar el respaldo', { auto: true, now: ahora }));
        await a.guardar(aqui!.archivo, proyecto);
        r.reemplazados++;
      } else if (estado === 'nuevo') { await a.guardar(undefined, proyecto); r.nuevos++; }
      await sumarPuntos(puntos, proyecto.id!);
    } catch (e) { r.fallos.push(`«${de.nombre}» no se pudo importar: ${motivo(e)}`); }
  }
  for (const [i, l] of c.listas.entries()) {
    avance?.(c.proyectos.length + i, total);
    if (l.estado === 'igual') continue;
    try {
      const antes = deAqui(a, l.clave), valor = juntar(antes, sinEnlaceVivo(l.clave, l.valor), decision(l.clave) ?? 'saltar', `r${ahora.getTime().toString(36)}`).valor;
      if (mismo(antes, valor)) continue;
      a.guardarLista(l.clave, JSON.stringify(valor));
      r.listas++;
    } catch (e) { r.fallos.push(`${l.nombre}: no se pudo importar, ${motivo(e)}`); }
  }
  if (r.listas) await a.sincronizar?.();
  avance?.(total, total);
  return r;
}

/** El permiso para que un programa de IA lea el proyecto abierto se da en cada equipo: nunca llega en un archivo. */
function sinEnlaceVivo(clave: string, v: unknown): unknown {
  if (clave !== 'lvds.preferences' || !isObj(v) || !isObj(v.app)) return v;
  const { liveLink: _no, ...app } = v.app;
  return { ...v, app };
}
