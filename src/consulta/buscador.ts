import type { Vectores } from './vectores';
import { raiz, sinTildes } from './raiz';
import { SINONIMOS } from './sinonimos';

/** Busca en una norma por lo que significa la pregunta, sin internet y sin un modelo: raíces de palabras, sinónimos del oficio y la
 * unidad que se está preguntando. Todo lo que devuelve es texto de la norma con su numeral y su página; aquí no se redacta nada. */

export type TipoArticulo = 'capitulo' | 'titulo' | 'articulo' | 'numeral' | 'anexo';
export interface Articulo {
  norma: string; edicion: string; libro: number | null; tipo: TipoArticulo; numeral: string; titulo: string; pagina: number;
  /** Un trozo por página, con un párrafo por renglón. */
  texto: readonly { pagina: number; texto: string }[];
}
export interface Hallazgo {
  articulo: Articulo;
  /** El párrafo que mejor responde y su página. */
  pasaje: string; pagina: number;
  /** Otro párrafo del mismo artículo que responde casi igual de bien: puede ser el que trae el dato. */
  ademas?: { pasaje: string; pagina: number };
  /** Los párrafos del artículo que más se parecen a la pregunta, empezando por el mejor, y el puesto de cada uno en el artículo. */
  orden: { pasaje: string; puesto: number }[];
  puntaje: number;
  /** Qué parte de la pregunta aparece en el artículo, de 0 a 1. */
  cobertura: number;
  /** false: es lo más parecido que hay, pero puede que la norma no hable de eso. */
  seguro: boolean;
}
export interface Buscador {
  /** Lo que contesta la pregunta, del mejor al peor. Nada si ni el mejor alcanza el puntaje mínimo; con `aunqueDude`, lo más parecido que comparta alguna palabra con ella. */
  buscar(pregunta: string, limite?: number, aunqueDude?: boolean): Hallazgo[];
  articulo(numeral: string, libro?: number): Articulo | undefined;
  /** Parte un texto en trozos y marca las palabras que responden a la pregunta. */
  marcar(pregunta: string, texto: string): { texto: string; marca: boolean }[];
  readonly articulos: readonly Articulo[];
}

/** Cómo se cita: «RETIE L3 · Título 12», «RETIE L3 · 3.12.3», «RETIE · Anexo 5». */
export const cita = (a: Articulo) => `${a.norma}${a.libro ? ` L${a.libro}` : ''} · ${a.tipo === 'titulo' ? `Título ${a.numeral.split('.')[1]}` : a.numeral}`;

const VACIAS = new Set(('a al algo algun alguna ahi ante antes aqui asi aun cada como con contra cual cuales cuando cuanto cuanta cuantos cuantas de debe deben deberia del desde donde e el ella en entre era es esa ese eso esta este esto estan'
  + ' etc fue ha hace hacen hacer hago hasta hay haya la las le les lo los mas me mi mis ni no nos o otra otro para pero por porque puede pueden puedo pues que quien quienes se sea ser si sin sobre solo son su sus tal tan tanto te tener tenga'
  + ' pide piden dan obliga obligan obligado obligada ponerle ponerles ponerlo ponerla hacerle hacerlo llevarlo tenerlo tiene tienen toca tocan todo todos tu un una unas uno unos va van ver ya y yo necesita necesitan necesito pone poner ponen pongo queda quedar quedan lleva llevan llevar usa usar uso permite permiten permitida permitido acepta aceptan dejar dejo deja mismo misma'
  + ' minimo minima minimos minimas maximo maxima maximos maximas tipo dice cosa cosas segun aplica existe quiero saber exige normal favor sirve sirven retie reglamento norma normas meter meto mete traer trae traen traigo aguantar aguanta aguantan sacar saco saque mucho mucha muchos muchas poco poca pocos pocas sitio ya todavia bien mal cualquier vez veces parte partes considera consideran habla llama dentro').split(' '));

/** Unidades: cómo se escriben después de un número y cómo se preguntan. */
const UNIDADES: [string, RegExp, string][] = [
  ['ohmio', /\d\s*(?:k|M)?Ω(?!\s*[·.]?\s*m)/, 'ohmio ohmios'], ['voltio', /\d\s*k?V\b/, 'voltio voltios voltaje'], ['amperio', /\d\s*k?A\b/, 'amperio amperios amperaje'], ['miliamperio', /\d\s*mA\b/, 'miliamperio miliamperios'],
  ['metro', /\d\s*(?:m|cm|mm)\b(?!2)/, 'metro metros centimetro centimetros milimetro milimetros altura distancia separacion lejos cerca acercar largo ancho alto tamano profundidad'], ['kva', /\d\s*kVA\b/, 'kva capacidad potencia'], ['kwh', /\d\s*kWh\b/, 'kwh'],
  ['kgf', /\d\s*kgf\b/, 'peso kgf kilos kilogramos'], ['awg', /\d\s*(?:AWG|kcmil|mm2)\b/, 'calibre grueso awg grosor'], ['tiempo', /(?:\d\s*(?:\)\s*)?|\()(?:s|min|h|a[ñn]os?|mes(?:es)?|d[ií]as?|segundos?|minutos?|horas?)\b/, 'ano anos mes meses dia dias segundo segundos minuto minutos hora horas tiempo cada dura durar'],
  ['porcentaje', /\d\s*%/, 'porcentaje caida'], ['ip', /\bIP\s*\d/, 'ip encerramiento'], ['micra', /\d\s*μm|recubrimiento/i, 'micra micras'], ['tesla', /μT|flujo magn/, 'tesla teslas microtesla microteslas']
];

/** El nombre de una unidad dice cómo es la respuesta, no de qué se habla: pesa menos que las demás palabras. */
const NOMBRE_DE_UNIDAD = new Set('ohmio ohmios voltio voltios amperio amperios miliamperio miliamperios metro metros centimetro centimetros milimetro milimetros kilo kilos ano anos mes meses dia dias segundo segundos minuto minutos hora horas microtesla microteslas micra micras'.split(' '));

/** Las palabras de un texto. Los decimales quedan con coma, como en la norma. */
export function palabras(texto: string): string[] {
  const t = sinTildes(texto).toLowerCase().replace(/ω/g, ' ohmio ').replace(/μt/g, ' microtesla ').replace(/(\d)\.(\d{1,2})(?![\d.])/g, '$1,$2');
  return t.match(/\d+(?:[.,]\d+)*|[a-zñ]+/g) ?? [];
}
/** «Entierra» y «enterrar», «prueba» y «probar», «cruza» y «cruce»: lo que cambia al conjugar se iguala. */
const sinDiptongo = (r: string) => (r.length > 4 ? r.replace(/ie/g, 'e').replace(/(?<![qg])ue/g, 'o') : r).replace(/(?<=...)z$/, 'c');
const IRREGULARES = new Map([['mido', 'medir'], ['mide', 'medir'], ['miden', 'medir'], ['midiendo', 'medir']]);
const raices = (texto: string) => palabras(texto).filter((p) => !VACIAS.has(p)).map((p) => sinDiptongo(raiz(IRREGULARES.get(p) ?? p)));
/** Las palabras seguidas dicen más que sueltas: «muy baja tensión» no es «baja» y «tensión» cada una por su lado. */
const parejas = (r: string[]) => r.slice(1).map((p, i) => `${r[i]} ${p}`);

const sinonimos = new Map<string, string[][]>();
const expresiones: [RegExp, string][] = [];
for (const [de, a] of SINONIMOS) {
  if (de.includes(' ')) { expresiones.push([new RegExp(`\\b${sinTildes(de)}\\b`, 'g'), a.join(' ')]); continue; }
  const k = raices(de)[0];
  if (k) sinonimos.set(k, [...(sinonimos.get(k) ?? []), ...a.map(raices)]);
}

const expandir = (pregunta: string) => expresiones.reduce((t, [re, por]) => t.replace(re, por), sinTildes(pregunta).toLowerCase());

interface Documento { largo: number; veces: Map<string, number> }
function conParejas(texto: string): Documento {
  const r = raices(texto), veces = new Map<string, number>();
  for (const p of r) veces.set(p, (veces.get(p) ?? 0) + 1);
  for (const p of parejas(r)) veces.set(p, (veces.get(p) ?? 0) + 1);
  return { largo: r.length, veces };
}

/** Un conjunto de textos con BM25: cuánto pesa cada palabra según qué tan rara es y cuánto se repite. */
class Indice {
  private readonly en = new Map<string, number>();
  private readonly medio: number;
  constructor(readonly docs: readonly Documento[], private readonly b: number, private readonly k = 1.2) {
    for (const d of docs) for (const p of d.veces.keys()) this.en.set(p, (this.en.get(p) ?? 0) + 1);
    this.medio = docs.reduce((s, d) => s + d.largo, 0) / Math.max(1, docs.length);
  }
  rareza(p: string): number { const n = this.en.get(p) ?? 0; return Math.log(1 + (this.docs.length - n + 0.5) / (n + 0.5)); }
  tiene(p: string): boolean { return this.en.has(p); }
  /** De 0 a la rareza de la palabra. */
  peso(p: string, i: number): number {
    const d = this.docs[i], f = d.veces.get(p) ?? 0;
    return f ? this.rareza(p) * (f * (this.k + 1)) / (f + this.k * (1 - this.b + this.b * d.largo / this.medio)) / (this.k + 1) : 0;
  }
}

export interface Pasaje { de: number; pagina: number; texto: string; unidades: Set<string> }
/** Los trozos en que se busca. Un literal corto no dice de qué habla: los renglones se juntan hasta tener con qué comparar. Una tabla va entera. */
export function partirEnPasajes(utiles: readonly Articulo[]): Pasaje[] {
  const pasajes: Pasaje[] = [];
  utiles.forEach((a, de) => {
    for (const { pagina, texto } of a.texto) {
      let junto = '', tabla = false;
      const cerrar = () => { if (junto) pasajes.push({ de, pagina, texto: junto, unidades: new Set(UNIDADES.filter(([, re]) => re.test(junto)).map(([u]) => u)) }); junto = ''; };
      for (const r of texto.split('\n')) {
        if (/^Tabla \d/.test(r)) { cerrar(); tabla = true; }
        junto = junto ? `${junto}\n${r}` : r;
        if (/^Fuente:/.test(r)) tabla = false;
        if (junto.length > (tabla ? 1200 : 220)) cerrar();
      }
      cerrar();
    }
  });
  return pasajes;
}

/** Pesos ajustados con tools/consulta/ajuste.json; el banco de preguntas no se usó para ajustarlos. */
export const PESOS = { titulo: 0.9, contexto: 0.25, articulo: 0.55, pasaje: 1, sinonimo: 0.75, unidad: 0.12, unidadVista: 0.35, segundo: 0.6, nombreUnidad: 0.35, pareja: 0.5, cobertura: 1.2, junto: 0.5, ensayos: 0.7, anexos: 0.6, minimo: 0.2, seguro: 0.45, pregunta: 1, entrenado: 1, coberturaAprendido: 0.8, minimoAprendido: 0.82, seguroAprendido: 1.1 };

/** Lo que se aprendió de cada pasaje, para encontrarlo aunque la persona no use las palabras de la norma: las preguntas que contesta y la red entrenada con ellas (tools/ia/entrenar.mjs). */
export interface Aprendido { /** De qué pasajes es; si no son estos, no se usa. */ huella?: string; preguntas: readonly (readonly string[])[]; vectores?: Vectores }
const NADA: Aprendido = { preguntas: [] };

/** FNV-1a sobre el comienzo de cada pasaje. */
export function huellaDe(pasajes: readonly Pick<Pasaje, 'texto'>[]): string {
  let h = 0x811c9dc5;
  for (const p of pasajes) for (const c of p.texto.slice(0, 40)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return `${pasajes.length}-${h.toString(16)}`;
}

export function crearBuscador(articulos: readonly Articulo[], pesos = PESOS, aprendido = NADA): Buscador {
  const porNumeral = new Map<string, Articulo[]>();
  for (const a of articulos) porNumeral.set(a.numeral, [...(porNumeral.get(a.numeral) ?? []), a]);
  // Los que solo agrupan a otros no responden nada por sí mismos: dan contexto a los que tienen debajo.
  const utiles = articulos.filter((a) => a.texto.length);
  const contexto = (a: Articulo) => {
    const n = a.numeral.split('.'), arriba: string[] = [];
    for (let i = n.length - 1; i >= 2; i--) arriba.push(porNumeral.get(n.slice(0, i).join('.'))?.[0]?.titulo ?? '');
    return arriba.join(' ');
  };
  const pasajes = partirEnPasajes(utiles), { preguntas, vectores } = aprendido.huella === undefined || aprendido.huella === huellaDe(pasajes) ? aprendido : NADA;
  /** Un párrafo que la hoja partió en dos se muestra completo, aunque se busque por mitades. */
  const completo = (i: number): string => {
    const p = pasajes[i], antes = pasajes[i - 1], sigue = pasajes[i + 1];
    const partido = (x?: typeof p, y?: typeof p) => !!x && !!y && x.de === y.de && x.pagina !== y.pagina && /[^.:;]$/.test(x.texto) && !/^Tabla \d/.test(y.texto);
    return `${partido(antes, p) ? `${antes.texto.split('\n').pop()} ` : ''}${p.texto}${partido(p, sigue) ? ` ${sigue.texto.split('\n')[0]}` : ''}`;
  };
  const titulos = new Indice(utiles.map((a) => conParejas(a.titulo)), 0.3);
  const contextos = new Indice(utiles.map((a) => conParejas(contexto(a))), 0.3);
  const enteros = new Indice(utiles.map((a) => conParejas(`${a.titulo} ${a.texto.map((t) => t.texto).join(' ')}`)), 0.6);
  const partes = new Indice(pasajes.map((p) => conParejas(p.texto)), 0.5);
  // Cada pregunta por aparte: parecerse mucho a una dice más que parecerse un poco a todas.
  const sueltas = new Indice(preguntas.flatMap((qs) => qs.map(conParejas)), 0.4), primera: number[] = [0];
  for (const qs of preguntas) primera.push(primera[primera.length - 1] + qs.length);
  const puntos = vectores && pasajes.map((p) => vectores.de(`${utiles[p.de].titulo}. ${p.texto}`));
  const deArticulo = utiles.map(() => [] as number[]);
  pasajes.forEach((p, i) => deArticulo[p.de].push(i));

  /** Lo que se puede encontrar por una palabra de la pregunta: ella misma o sus sinónimos, cada uno con su peso. */
  type Concepto = { alternativas: { raices: string[]; peso: number }[]; rareza: number };
  function conceptos(pregunta: string): Concepto[] {
    const deUnidad = new Set(palabras(pregunta).filter((p) => NOMBRE_DE_UNIDAD.has(p)).flatMap(raices));
    return [...new Set(raices(pregunta))].map((p) => {
      const parte = deUnidad.has(p) ? pesos.nombreUnidad : 1;
      const alternativas = [{ raices: [p], peso: parte }, ...(sinonimos.get(p) ?? []).map((r) => ({ raices: r, peso: pesos.sinonimo * parte }))].filter((a) => a.raices.length && a.raices.every((r) => enteros.tiene(r)));
      // Una palabra que la norma no usa cuenta como la más rara: si la pregunta depende de ella, la respuesta no está.
      const rareza = alternativas.length ? Math.max(...alternativas.map((a) => a.peso * media(a.raices.map((r) => enteros.rareza(r))))) : parte * enteros.rareza('');
      return { alternativas, rareza };
    });
  }
  const puntuar = (ix: Indice, i: number, c: Concepto) => {
    let mejor = 0;
    for (const a of c.alternativas) {
      let s = 0;
      for (const r of a.raices) { const w = ix.peso(r, i); if (!w) { s = 0; break; } s += w; }
      mejor = Math.max(mejor, a.peso * s / a.raices.length);
    }
    return mejor;
  };

  /** Los ensayos de laboratorio de un producto y los formatos de inspección repiten las palabras de medio reglamento, y casi nunca son la respuesta. */
  const previo = (a: Articulo) => (a.tipo === 'anexo' ? pesos.anexos : /^Ensayos? m[ií]nimos?/i.test(a.titulo) ? pesos.ensayos : 1);

  function buscar(pregunta: string, limite = 5, aunqueDude = false): Hallazgo[] {
    const numeral = /^\s*(?:art[íi]culo\s+|numeral\s+)?(\d+(?:\.\d+)+)\.?\s*$/i.exec(pregunta)?.[1];
    if (numeral && porNumeral.has(numeral)) {
      return porNumeral.get(numeral)!.slice(0, limite).map((articulo) => ({ articulo, pasaje: articulo.texto[0]?.texto ?? '', pagina: articulo.texto[0]?.pagina ?? articulo.pagina, orden: [], puntaje: 1, cobertura: 1, seguro: true }));
    }
    const dicho = expandir(pregunta);
    const cs = conceptos(dicho), juntas = parejas(raices(dicho));
    const total = cs.reduce((s, c) => s + c.rareza, 0);
    if (!total) return [];
    const dichas = new Set(palabras(pregunta));
    /** Cuánto se parece la pregunta a la más parecida de las que contesta el pasaje. */
    const comoPregunta = (j: number): number => {
      let m = 0;
      for (let k = primera[j] ?? 0; k < (primera[j + 1] ?? 0); k++) {
        let s = 0, aqui = 0;
        for (const c of cs) { const w = puntuar(sueltas, k, c); s += w; if (w) aqui += c.rareza; }
        if (!s) continue;
        for (const d of juntas) s += pesos.pareja * sueltas.peso(d, k);
        m = Math.max(m, s * (aqui / total) ** pesos.junto);
      }
      return m;
    };
    const unidades = UNIDADES.filter(([, , p]) => p.split(' ').some((x) => dichas.has(x))).map(([u]) => u);
    const punto = vectores?.de(pregunta), cerca = (j: number) => (punto && puntos ? pesos.entrenado * vectores!.parecido(punto, puntos[j]) : 0), enUso = preguntas.length > 0 || !!punto;
    const hallazgos: Hallazgo[] = [], vistas = new Map<Hallazgo, [number, number][]>();
    utiles.forEach((articulo, i) => {
      let entero = 0, titulo = 0, arriba = 0, cubierto = 0;
      for (const c of cs) {
        const e = puntuar(enteros, i, c), t = puntuar(titulos, i, c), k = puntuar(contextos, i, c);
        entero += e; titulo += t; arriba += k;
        if (e || k) cubierto += c.rareza;
      }
      for (const d of juntas) titulo += pesos.pareja * titulos.peso(d, i);
      if (!entero && !titulo && !enUso) return;
      let mejor = -1, segundo = -1, suma = 0, vista = 0, vista2 = 0, conPregunta = 0, red = -1;
      const cadaUno: [number, number][] = [];
      for (const j of deArticulo[i]) {
        let s = 0, aqui = 0;
        for (const c of cs) { const w = puntuar(partes, j, c); s += w; if (w) aqui += c.rareza; }
        for (const d of juntas) s += pesos.pareja * partes.peso(d, j);
        const conUnidad = unidades.some((u) => pasajes[j].unidades.has(u));
        if (s && conUnidad) s += pesos.unidad * total;
        s *= (aqui / total) ** pesos.junto;
        suma = Math.max(suma, s);
        const como = preguntas.length ? pesos.pregunta * comoPregunta(j) : 0, red1 = cerca(j);
        conPregunta = Math.max(conPregunta, s + como); red = Math.max(red, red1);
        // Para mostrar pesa más la unidad: si preguntan «cada cuánto», se enseña el párrafo o la tabla con los años.
        const v = (s && conUnidad ? s + pesos.unidadVista * total : s) + como + Math.max(0, red1) * total;
        cadaUno.push([v, j]);
        if (v > vista) { [segundo, vista2] = [mejor, vista]; vista = v; mejor = j; } else if (v > vista2) { vista2 = v; segundo = j; }
      }
      const p = pasajes[mejor < 0 ? deArticulo[i][0] : mejor];
      const cobertura = cubierto / total;
      const conPalabras = (x: number) => (pesos.titulo * titulo + pesos.contexto * arriba + pesos.articulo * entero + pesos.pasaje * x) / total * cobertura ** (enUso ? pesos.coberturaAprendido : pesos.cobertura) * previo(articulo);
      const puntaje = enUso ? conPalabras(conPregunta) + Math.max(red, 0) : conPalabras(suma);
      const h: Hallazgo = { articulo, orden: [], pasaje: completo(mejor < 0 ? deArticulo[i][0] : mejor), pagina: p.pagina, puntaje, cobertura, seguro: puntaje >= (enUso ? pesos.seguroAprendido : pesos.seguro),
        ...(segundo >= 0 && vista2 >= pesos.segundo * vista ? { ademas: { pasaje: completo(segundo), pagina: pasajes[segundo].pagina } } : {}) };
      hallazgos.push(h); vistas.set(h, cadaUno);
    });
    hallazgos.sort((a, b) => b.puntaje - a.puntaje);
    // Si ni el mejor habla de lo que se pregunta, es más honesto decir que no está. Una pregunta larga cuenta el caso además de preguntar, y esas palabras bajan el puntaje de todos: se le pide menos.
    const largo = pregunta.split(/\s+/).length, minimo = enUso ? pesos.minimoAprendido * Math.min(1, Math.max(0.7, 16 / largo)) : pesos.minimo;
    const van = aunqueDude ? hallazgos.filter((h) => h.cobertura > 0) : hallazgos.length && hallazgos[0].puntaje >= minimo ? hallazgos : [];
    return van.slice(0, limite).map((h) => ({ ...h, orden: vistas.get(h)!.filter(([v]) => v > 0).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, j]) => ({ pasaje: completo(j), puesto: j })) }));
  }

  function marcar(pregunta: string, texto: string) {
    // Una palabra que está en media norma no ayuda a leer: solo se marcan las que distinguen.
    const buscadas = new Set(conceptos(expandir(pregunta)).flatMap((c) => c.alternativas.filter((a) => a.raices.length === 1).map((a) => a.raices[0])).filter((r) => enteros.rareza(r) > 1.2));
    const out: { texto: string; marca: boolean }[] = [];
    const poner = (t: string, marca: boolean) => { const u = out[out.length - 1]; if (!t) return; if (u && u.marca === marca) u.texto += t; else out.push({ texto: t, marca }); };
    let fin = 0;
    for (const m of texto.matchAll(TROZOS)) {
      poner(texto.slice(fin, m.index), false);
      poner(m[0], raices(m[0]).some((r) => buscadas.has(r)));
      fin = m.index + m[0].length;
    }
    poner(texto.slice(fin), false);
    return out;
  }

  return { buscar, marcar, articulo: (n, libro) => porNumeral.get(n)?.find((a) => libro === undefined || a.libro === libro), articulos };
}

/** Palabras con tildes, tal como están en la norma. */
const TROZOS = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+|\d+(?:[.,]\d+)*/g;

const media = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
