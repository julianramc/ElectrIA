/** Reduce una palabra a su raíz, para que «instalar», «instalación» e «instaladas» sean lo mismo al buscar. Es el algoritmo de
 * Snowball para el español (Martin Porter, BSD de 3 cláusulas; ver THIRD_PARTY.md) aplicado sin tildes, porque al preguntar casi
 * nadie las escribe. */

export const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u0302\u0304-\u036f]/g, '').normalize('NFC').replace(/ü/g, 'u');
/** En minúsculas y con las letras del teclado: «Diseño» es «diseno». Para reconocer frases, no para buscar en la norma, donde la eñe distingue. */
export const llano = (t: string) => sinTildes(t).toLowerCase().replace(/ñ/g, 'n');

const vocal = (c: string | undefined) => c !== undefined && 'aeiou'.includes(c);

/** Comienzo de R1 desde `i`: después de la primera consonante que sigue a una vocal. */
function region(p: string, i: number): number {
  for (let k = i + 1; k < p.length; k++) if (!vocal(p[k]) && vocal(p[k - 1])) return k + 1;
  return p.length;
}
function regionVerbo(p: string): number {
  if (p.length < 3) return p.length;
  if (!vocal(p[1])) { for (let k = 2; k < p.length; k++) if (vocal(p[k])) return k + 1; return p.length; }
  if (vocal(p[0])) { for (let k = 2; k < p.length; k++) if (!vocal(p[k])) return k + 1; return p.length; }
  return 3;
}

const porLargo = (lista: string) => lista.split(' ').sort((a, b) => b.length - a.length);
const final = (p: string, lista: string[]) => lista.find((s) => p.endsWith(s));

const PRONOMBRES = porLargo('me se sela selo selas selos la le lo las les los nos');
const BORRAR = porLargo('anza anzas ico ica icos icas ismo ismos able ables ible ibles ista istas oso osa osos osas amiento amientos imiento imientos');
const AGENTES = porLargo('adora ador acion adoras adores aciones ante antes ancia ancias');
const VERBOS_Y = porLargo('ya ye yan yen yeron yendo yo yas yes yais yamos');
const VERBOS = porLargo('arian aran aras ariais areis ariamos aremos ara are erian eriais ereis eriamos eremos irian iran iras iriais ireis iriamos iremos ira ire aba ada ida iera ad ed id ase iese aste iste an aban ieran asen iesen aron ieron ado ido ando iendo ar er ir as abas adas idas ieras ases ieses is ais abais iais arais ierais aseis ieseis asteis isteis ados idos amos abamos iamos imos aramos ieramos iesemos asemos');
// Sin tildes, «-ía», «-ió», «-aría», «-erá» y otras se confunden con el final de «servicio», «primaria» o «carrera»: esas no se quitan.
const VERBOS_E = porLargo('en es eis emos');

const guardadas = new Map<string, string>();

/** `palabra` ya viene en minúsculas y sin tildes. */
export function raiz(palabra: string): string {
  const antes = guardadas.get(palabra);
  if (antes !== undefined) return antes;
  const r = calcular(palabra);
  guardadas.set(palabra, r);
  return r;
}

function calcular(palabra: string): string {
  let p = palabra;
  if (p.length < 4 || /\d/.test(p)) return p;
  const rv = regionVerbo(p), r1 = region(p, 0), r2 = region(p, r1);
  const en = (inicio: number, s: string) => p.length - s.length >= inicio;
  const quitar = (n: number) => { p = p.slice(0, p.length - n); };

  // Pronombre pegado a un infinitivo o un gerundio: «conectarlo», «usándolas».
  const pron = final(p, PRONOMBRES);
  if (pron && en(rv, pron) && /(?:ando|iendo|ar|er|ir|uyendo)$/.test(p.slice(0, -pron.length))) quitar(pron.length);

  const largo = p.length;
  const s = final(p, [...BORRAR, ...AGENTES, 'logia', 'logias', 'ucion', 'uciones', 'encia', 'encias', 'amente', 'mente', 'idad', 'idades', 'iva', 'ivo', 'ivas', 'ivos'].sort((a, b) => b.length - a.length));
  if (s) {
    if (s.startsWith('logia')) { if (en(r2, s)) quitar(s.length - 3); }
    else if (s.startsWith('ucion')) { if (en(r2, s)) quitar(s.length - 1); }
    else if (s.startsWith('encia')) { if (en(r2, s)) { quitar(s.length); p += 'ente'; } }
    else if (s === 'amente') { if (en(r1, s)) { quitar(6); for (const x of ['ativ', 'iv', 'os', 'ic', 'ad']) if (p.endsWith(x) && en(r2, x)) { quitar(x.length); break; } } }
    else if (s === 'mente') { if (en(r2, s)) { quitar(5); for (const x of ['able', 'ible', 'ante']) if (p.endsWith(x) && en(r2, x)) { quitar(4); break; } } }
    else if (s.startsWith('idad')) { if (en(r2, s)) { quitar(s.length); for (const x of ['abil', 'ic', 'iv']) if (p.endsWith(x) && en(r2, x)) { quitar(x.length); break; } } }
    else if (s.startsWith('iv')) { if (en(r2, s)) { quitar(s.length); if (p.endsWith('at') && en(r2, 'at')) quitar(2); } }
    else if (en(r2, s)) { quitar(s.length); if (AGENTES.includes(s) && p.endsWith('ic') && en(r2, 'ic')) quitar(2); }
  }
  if (p.length === largo) {
    const cola = p.slice(rv);
    const y = final(cola, VERBOS_Y);
    if (y && p[p.length - y.length - 1] === 'u') quitar(y.length);
    else {
      const v = final(cola, VERBOS), e = final(cola, VERBOS_E);
      if (v && (!e || v.length >= e.length)) quitar(v.length);
      else if (e) { quitar(e.length); if (p.endsWith('gu') && en(rv, 'u')) quitar(1); }
    }
  }
  if (/os$/.test(p) && en(rv, 'os')) quitar(2);
  else if (/[ao]$/.test(p) && en(rv, 'a')) quitar(1);
  else if (/e$/.test(p) && en(rv, 'e')) { quitar(1); if (p.endsWith('gu') && en(rv, 'u')) quitar(1); }
  return p;
}
