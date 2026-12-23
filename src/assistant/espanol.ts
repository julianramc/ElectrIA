import { DEFAULT_MAX_BOARDS, MAX_PANEL_NAME_LEN, MSG_ENGINEERING_VALUE, MSG_PANEL_NAME_INVALID_CHARS, MSG_PANEL_NAME_TOO_LONG, readCommand, tooManyBoardsMessage, type Question, type Reading, type SetupCommand } from './reader';
import { normalizeSpaces, type BoardType } from './terms';
import { tr } from '../idioma';

/** Lo que el asistente entiende en español. Cada frase da la misma lectura que daría en inglés y pasa por los mismos
 * límites (policy.ts) y la misma vista previa: aquí no se calcula ni se elige nada. Lo que no se reconoce sigue al
 * lector en inglés. */

/** Patrón que acepta las vocales con o sin tilde. «T» es el nombre de un tablero, «N» un número y «X» texto libre. */
const patron = (fuente: string) => new RegExp(`^${fuente
  .replace(/n/g, '[nñ]').replace(/a/g, '[aá]').replace(/e/g, '[eé]').replace(/i/g, '[ií]').replace(/o/g, '[oó]').replace(/u/g, '[uúü]')
  .replace(/«T»/g, '([\\p{L}][\\p{L}\\d]*(?:[-_.][\\p{L}\\d]+)*)').replace(/«N»/g, '(\\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)').replace(/«P»/g, '(\\d+(?:[.,]\\d+)?)').replace(/«X»/g, '(.+?)')}$`, 'iu');

const CUENTA: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
const cuenta = (t: string) => CUENTA[t.toLowerCase()] ?? Number(t);
const decimal = (t: string) => Number(t.replace(',', '.'));
const tablero = (t: string) => t.toUpperCase();

const EL = '(?:el |al |del |la )?', TABLERO = `${EL}(?:tablero )?«T»`;
const NIVELES: [RegExp, (m: RegExpExecArray) => string][] = [
  [patron('(?:sotano|s)(?: |-)?([1-3])?'), (m) => `B${m[1] ?? 1}`],
  [patron('semisotano'), () => 'LG'],
  [patron('(?:primer piso|piso 1|planta baja|primera planta)'), () => 'GF'],
  [patron('mezanine?'), () => 'M'],
  [patron('(?:cubierta|terraza|azotea|techo)'), () => 'RF'],
  // En Colombia el primer piso es la planta baja: el piso 2 es el 1F del motor.
  [patron('(?:piso |p)?(\\d{1,2})'), (m) => (Number(m[1]) === 1 ? 'GF' : `${Number(m[1]) - 1}F`)],
  [patron('(segundo|tercer|cuarto|quinto|sexto|septimo|octavo|noveno|decimo) piso'), (m) => `${1 + ['se', 'te', 'cu', 'qu', 'sx', 'sp', 'oc', 'no', 'de'].indexOf(ordinal(m[1]))}F`]
];
const ordinal = (t: string) => { const s = t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); return s === 'segundo' ? 'se' : s === 'sexto' ? 'sx' : s === 'septimo' ? 'sp' : s.slice(0, 2); };
export function nivel(texto: string): string | null {
  const t = normalizeSpaces(texto).replace(/^(?:el|la) /i, '');
  for (const [re, f] of NIVELES) { const m = re.exec(t); if (m) return f(m); }
  return null;
}

/** «sótano, piso 1, piso 2 y cubierta» o «sótano, pisos 1 a 5 y cubierta». */
function niveles(texto: string): string[] | null {
  const out: string[] = [];
  for (const parte of texto.split(/\s*,\s*|\s+y\s+/).filter(Boolean)) {
    const rango = patron('(?:del )?pisos? (?:del )?(\\d{1,2}) (?:a|al) (?:piso )?(\\d{1,2})').exec(parte);
    if (rango) {
      const [a, b] = [Number(rango[1]), Number(rango[2])];
      if (a < 1 || b < a) return null;
      for (let i = a; i <= b; i++) out.push(nivel(String(i))!);
      continue;
    }
    const uno = nivel(parte);
    if (!uno) return null;
    out.push(uno);
  }
  return out.length ? out : null;
}

const TIPOS: [RegExp, BoardType][] = [
  [patron('tablero(?:s)? general(?:es)?'), 'MDB'],
  [patron('(?:tablero(?:s)? intermedio(?:s)?|subtablero(?:s)?)'), 'SMDB'],
  [patron('(?:ccm|centro(?:s)? de control de motores)'), 'MCC'],
  [patron('tablero(?:s)?(?: de distribucion)?'), 'DB']
];
const tipo = (t: string) => TIPOS.find(([re]) => re.test(t.trim()))?.[1];

type Orden = [RegExp, (m: RegExpExecArray) => SetupCommand | null];
const DATO: Record<string, 'name' | 'number' | 'plot' | 'owner' | 'consultant' | 'contractor'> = { nombre: 'name', numero: 'number', lote: 'plot', cliente: 'owner', propietario: 'owner', disenador: 'consultant', interventoria: 'consultant', contratista: 'contractor' };
const ORDENES: Orden[] = [
  [patron(`(?:elimina|eliminar|borra|borrar|quita|quitar) (?:el )?circuito «T»`), (m) => ({ kind: 'deleteCircuit', circuit: m[1].toUpperCase() })],
  [patron(`(?:elimina|eliminar|borra|borrar|quita|quitar) (?:el )?(?:tablero )?«T»`), (m) => ({ kind: 'deleteBoard', panel: tablero(m[1]) })],
  [patron(`(?:mueve|mover|pasa|pasar) ${TABLERO} (?:debajo de|bajo|a|al|hacia) (?:el )?(?:tablero )?«T»`), (m) => ({ kind: 'moveBoard', panel: tablero(m[1]), to: tablero(m[2]) })],
  [patron(`(?:copia|copiar|duplica|duplicar) ${TABLERO} (?:como|en|a) «T»`), (m) => ({ kind: 'copyBoard', from: tablero(m[1]), to: tablero(m[2]) })],
  [patron(`(?:renombra|renombrar|cambia el nombre de|cambia el nombre) ${TABLERO} (?:a|por|como) «T»`), (m) => ({ kind: 'rename', mode: 'one', from: tablero(m[1]), to: tablero(m[2]) })],
  [patron('(?:renombra|renombrar) (?:todos )?(?:los )?tableros por (?:nivel|piso)'), () => ({ kind: 'rename', mode: 'byLevel' })],
  [patron(`(?:agrega|agregar|anade|crea) «N» (circuitos?|reservas?) (?:a|al|en|en el|para) (?:el )?(?:tablero )?«T»`), (m) => ({ kind: 'addCircuits', panel: tablero(m[3]), count: cuenta(m[1]), spare: /^r/i.test(m[2]) })],
  [patron(`(?:agrega|agregar|anade|crea|crear) (?:el |un )?tablero «T» (?:alimentado desde|alimentado por|debajo de|bajo|en) (?:el )?(?:tablero )?«T»`), (m) => ({ kind: 'addBoard', name: tablero(m[1]), under: tablero(m[2]) })],
  [patron('(?:usa|usar|prepara|crea) la carpeta (?:de trabajo )?(?:del? )?(?:consultoria|consultor|disenador)'), () => ({ kind: 'jobFolder', template: 'consultant' })],
  [patron('(?:emite|emitir) (?:una |la )?revision[: ]+«X»'), (m) => ({ kind: 'issueRevision', description: m[1] })],
  [patron('(?:el )?(nombre|numero|lote|cliente|propietario|disenador|interventoria|contratista)(?: del proyecto)?(?: es|:) «X»'), (m) => { const k = DATO[m[1].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()]; return k ? { kind: 'projectDetails', [k]: m[2] } : null; }],
  [patron('((?:edificio|torre|bloque|casa|vivienda) .+?) con «X»'), (m) => { const levels = niveles(m[2]); return levels && { kind: 'building', name: m[1], levels }; }],
  [patron('«N» (.+?) (?:que alimenta|que alimentan|alimentando|con) «N» (.+?)'), (m) => {
    const padre = tipo(m[2]), hijo = tipo(m[4]);
    return padre && hijo ? { kind: 'boards', groups: [{ type: padre, count: cuenta(m[1]), basis: 'total' }, { type: hijo, count: cuenta(m[3]), basis: 'total', under: padre }] } : null;
  }],
  [patron(`«N» (.+?) (?:debajo de|bajo|alimentados desde|alimentado desde) ${TABLERO}`), (m) => { const t = tipo(m[2]); return t ? { kind: 'boards', groups: [{ type: t, count: cuenta(m[1]), basis: 'total', under: tablero(m[3]) }] } : null; }]
];

const MAS = '(?:con )?(?:mas (?:de|del)|por encima (?:de|del)|sobre|mayor(?:es)? (?:a|de|que))', QUE = '(?:muestra |muestrame |cuales son |que )?(?:los )?';
const PREGUNTAS: [RegExp, (m: RegExpExecArray) => Question][] = [
  [patron('(?:que (?:esta fallando|falla|no cumple|esta mal)|(?:muestra|muestrame) lo que no cumple|(?:hay )?(?:algo|algun problema) (?:que no cumpla|que falle)?|(?:revisa|revisar) (?:el proyecto|todo))'), () => ({ tool: 'run_checks', failing: true })],
  [patron(`${QUE}(?:tableros|circuitos)(?: estan)?(?: cargados)? ${MAS} «P» ?%(?: de (?:carga|su capacidad))?(?: cargados)?`), (m) => ({ tool: 'circuit_results', filter: { field: 'loadingPct', op: '>', value: decimal(m[1]) } })],
  [patron(`${QUE}circuitos ${MAS} «P» ?(?:a|amperios)`), (m) => ({ tool: 'circuit_results', filter: { field: 'currentA', op: '>', value: decimal(m[1]) } })],
  [patron(`${QUE}circuitos (?:con )?(?:una )?(?:caida(?: de tension)?) (?:mayor (?:a|de|que|del|al)|de mas (?:de|del)|superior (?:a|al)) (?:el )?«P» ?%`), (m) => ({ tool: 'circuit_results', filter: { field: 'vdPct', op: '>', value: decimal(m[1]) } })],
  [patron(`${QUE}circuitos (?:superan|pasan|que superan|que pasan)(?: el)? (?:limite de )?(?:la )?caida(?: de tension)?`), () => ({ tool: 'circuit_results', filter: { field: 'vdPct', op: '>', overLimit: true } })],
  [patron('(?:cual es |cuanta es )?(?:la )?(?:demanda|carga)(?: maxima| total)?(?: del proyecto)?'), () => ({ tool: 'load_demand' })],
  [patron(`(?:cual es |cuanta es |que )?(?:la )?(?:demanda|carga)(?: maxima| total)?(?: tiene)? (?:de |en )?${TABLERO}`), (m) => ({ tool: 'load_demand', panel: tablero(m[1]) })],
  [patron('(?:(?:dame |muestra |muestrame )?(?:el |un )?resumen(?: del proyecto)?|como va el proyecto)'), () => ({ tool: 'project_summary' })],
  [patron('(?:cuantos tableros hay|(?:lista|listar|muestra|muestrame|cuales son) (?:todos )?(?:los )?tableros(?: hay)?|que tableros hay)'), () => ({ tool: 'list_panels' })],
  [patron('que (?:cambio|ha cambiado)(?: hoy)?'), () => ({ tool: 'list_changes', since: 'today' })],
  [patron(`(?:que alimenta(?: a)?|de donde se alimenta) ${TABLERO}`), (m) => ({ tool: 'get_panel', panel: tablero(m[1]) })],
  [patron(`(?:como esta|datos de|datos del|informacion de|informacion del) ${TABLERO}`), (m) => ({ tool: 'get_panel', panel: tablero(m[1]) })]
];

/** Pedir que se elija o cambie un valor de ingeniería se rechaza, igual que en inglés. */
const VALOR = new RegExp(`${patron('(?:por favor )?(?:pon|ponle|ponme|coloca|cambia|sube|baja|aumenta|elige|escoge|selecciona|dimensiona|calcula el calibre|que (?:cable|calibre|interruptor|breaker|proteccion)) ?.*').source}`, 'iu');
const MAGNITUD = /(?:calibre|cable|conductor|interruptor|breaker|protecci[oó]n|carga|amperi|\bawg\b|mm2|mm²|\d ?(?:a|kva|kw|w)\b)/iu;
const IR = patron('(?:abre|abrir|abreme|ve|vamos|ir|llevame|muestra|muestrame|ver) (?:a |al |a la |a los |el |la |los |las )?«X»');
const VACIAS = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'a', 'al', 'en', 'un', 'una', 'y', 'por', 'favor']);

/** Los límites de policy.ts que aplican a estas frases: nombres de tablero y cantidades. (policy.ts carga zod, y el
 * asistente no debe pesar en el arranque.) */
function motivo(o: SetupCommand): string | undefined {
  const nombre = o.kind === 'copyBoard' || (o.kind === 'rename' && o.mode === 'one') ? o.to : o.kind === 'addBoard' ? o.name : undefined;
  if (nombre && nombre.length > MAX_PANEL_NAME_LEN) return MSG_PANEL_NAME_TOO_LONG;
  if (nombre && !/^[A-Z0-9 ._-]+$/.test(nombre)) return MSG_PANEL_NAME_INVALID_CHARS;
  if (o.kind === 'addCircuits' && (o.count < 1 || o.count > 24)) return tr`I can add 1 to ${24} circuits at a time.`;
  if (o.kind === 'boards' && o.groups.reduce((n, g) => n + g.count, 0) > DEFAULT_MAX_BOARDS) return tooManyBoardsMessage();
  return undefined;
}

export function leerOrden(texto: string): Reading {
  const linea = normalizeSpaces(texto.split('\n')[0] ?? '').replace(/^[¿¡]+/, '').replace(/[.,;:!?]+$/, '').replace(/^por favor,? /i, '').trim();
  if (linea && linea.length <= 500) {
    if (VALOR.test(linea) && MAGNITUD.test(linea)) return { v: 1, type: 'refused', reason: 'engineering-value', message: MSG_ENGINEERING_VALUE };
    for (const [re, f] of PREGUNTAS) { const m = re.exec(linea); if (m) return { v: 1, type: 'question', question: f(m) }; }
    for (const [re, f] of ORDENES) {
      const m = re.exec(linea), orden = m && f(m);
      if (!orden) continue;
      const mal = motivo(orden);
      return mal ? { v: 1, type: 'unclear', ask: mal } : { v: 1, type: 'setup', command: orden };
    }
    const ir = IR.exec(linea);
    if (ir) {
      const palabras = ir[1].toLowerCase().split(' ').filter((p) => p && !VACIAS.has(p));
      if (palabras.length) return { v: 1, type: 'goto', words: palabras };
    }
  }
  const r = readCommand(texto);
  return r.type === 'unclear' ? { ...r, ask: tr(r.ask) } : r;
}
