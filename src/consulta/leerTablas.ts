import { TABLAS, type Columna, type Eje, type Fila, type Rango, type Tabla } from '../data/retie/tablas';
import { llano } from './raiz';

/** Lee en una pregunta qué tabla del RETIE la contesta, qué fila y qué columna, y arma la respuesta con el valor publicado. Son reglas fijas: si no es claro de cuál tabla se
 * habla, no contesta, y la pregunta sigue al buscador y al modelo. */

/** Entre qué valores está lo que dijo la persona: «13,2 kV» es un punto; «media tensión», un tramo. */
interface Tramo { desde: number; hasta: number; dicho: string }
type Leido = { opciones: string[] } | { tramo: Tramo } | undefined;
export interface RespuestaTabla {
  tabla: Tabla; filas: Fila[]; columnas: Columna[]; texto: string;
  /** Lo que se entendió de la pregunta, por eje: sirve para «¿y para 34,5?». */
  leidos: Record<string, Leido>;
  /** Los ejes que la persona no dijo y que cambian la respuesta. */
  faltan: Eje[];
  /** Lo que dijo no está en la tabla: se muestran las filas de al lado. */
  fuera?: string;
}

/** «110/115 (2 Ctos.)»: cuántos circuitos ya va en otro eje. */
const rotulo = (t: string) => t.replace(/ ?\([^)]*\bCtos?\.\)/g, '');
const N = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)';
const num = (t: string) => (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t) && !/^0/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t.replace(',', '.')));
const es = (x: number) => String(Number(x.toPrecision(6))).replace('.', ',');
const punto = (v: number, dicho: string): Tramo => ({ desde: v, hasta: v, dicho });

/** Las tensiones que nombra la pregunta, en kV y en su orden. Las del sistema colombiano se entienden sin unidad: «la línea de 13,2». */
export function tensiones(q: string): Tramo[] {
  const hallados: { en: number; t: Tramo }[] = [];
  // «180.000 voltios (180 kV)» dice una sola tensión de dos maneras.
  let r = q.replace(new RegExp(`${N} ?(kv|kilo ?voltios?|mil voltios|v|voltios?) ?\\(${N} ?(kv|kilo ?voltios?|mil voltios|v|voltios?)(?: [a-z ]{0,20})?\\)`, 'g'), (m, a: string, ua: string, b: string, ub: string) => { const en = (x: string, u: string) => num(x) * (/^v/.test(u) ? 0.001 : 1); return Math.abs(en(a, ua) - en(b, ub)) < 1e-6 ? `${a} ${ua}` : m; });
  const tomar = (re: RegExp, f: (m: RegExpExecArray) => Tramo | undefined) => { for (let m = re.exec(r); m; m = re.exec(r)) { const t = f(m); if (!t) { r = r.slice(0, m.index) + '·'.repeat(m[0].length) + r.slice(m.index + m[0].length); continue; } hallados.push({ en: m.index, t }); r = r.slice(0, m.index) + '·'.repeat(m[0].length) + r.slice(m.index + m[0].length); } };
  tomar(new RegExp(`${N}\\s*(?:kv|kilo ?voltios?|mil voltios)\\b`), (m) => punto(num(m[1]), `${m[1]} kV`));
  tomar(/\b(\d{1,3}) mil (\d{3})(?: v\b| volt\w+)/, (m) => punto(Number(m[1]) + Number(m[2]) / 1000, `${m[1]}.${m[2]} V`));
  tomar(new RegExp(`${N} mil\\b(?! (?:amp|kwh|metros|pesos))(?: v\\b| volt\\w+)?`), (m) => punto(num(m[1]), `${m[1]} kV`));
  tomar(new RegExp(`${N}\\s*(?:v|voltios?|voltitos?|volts?|voltajes?)\\b(?![- ]?amp)`), (m) => punto(num(m[1]) / 1000, `${m[1]} V`));
  tomar(/\bextra ?alta(?: tension)?\b/, () => ({ desde: 230.001, hasta: 800, dicho: 'extra alta tensión' }));
  tomar(/\b(?:alta tension|a\.? ?t\.?)\b/, () => ({ desde: 57.5, hasta: 230, dicho: 'alta tensión' }));
  tomar(/\b(?:media tension|(?:red|linea|cable|circuito)(?:es|s)? de media\b|red primaria|la primaria|linea primaria|m\.? ?t\.?)\b/, () => ({ desde: 1.001, hasta: 57.499, dicho: 'media tensión' }));
  tomar(/\b(?:baja tension|(?:red|linea|cable|circuito)(?:es|s)? de baja\b|red secundaria|la secundaria|linea secundaria|red trenzada|b\.? ?t\.?)\b/, () => ({ desde: 0.025, hasta: 0.999, dicho: 'baja tensión' }));
  tomar(new RegExp(`(?<![\\d.,/])(7[.,]6|11[.,]4|13[.,]2|13[.,]8|34[.,]5|57[.,]5|33|44|66|110|115|230|345|500)(?![\\d/]|[.,]\\d|\\s*(?:m|mts?|metros?|cm|mm\\d?|a|ma|amp\\w*|kva|kw|w|hp|%|°|ohm\\w*|kgf|kg|anos?|grados?|personas|awg|pulgadas?)\\b)`), (m) => punto(num(m[1]), `${m[1]} kV`));
  // «220» solo es una torre si se habla de transmisión; si no, son voltios.
  tomar(/(?<![\d.,/])(?:220|120|208|240|440|480)(?![\d/]|[.,]\d)/, (m) => (/\b(?:torres?|transmision|servidumbre)\b/.test(q) ? punto(Number(m[0]), `${m[0]} kV`) : punto(Number(m[0]) / 1000, `${m[0]} V`)));
  let t = hallados.sort((a, b) => a.en - b.en).map((x) => x.t);
  // «Abajo una de 220 (sí, 254 V, pero la llaman 220)»: con más de dos cifras, las de baja tensión son la misma línea.
  if (t.length > 2) t = t.filter((x, i) => x.hasta >= 1 || t.findIndex((y) => y.hasta < 1) === i);
  // «La primaria es de 13.200 voltios» nombra una sola tensión dos veces: queda la cifra.
  return t.filter((x) => x.desde === x.hasta || !t.some((y) => y.desde === y.hasta && y.desde >= x.desde && (y.desde <= x.hasta || x.dicho === 'alta tensión')));
}

const COMUNICACIONES = /\b(?:telecomunicacion\w*|comunicacion|telefon\w*|telecom|fibras?|internet|comunicacion\w*|television|telematic\w*|datos|cable ?operador\w*)\b/;
/** Cuál va arriba. Sin decirlo, la de mayor tensión, que es como lo trae la norma. */
function arribaAbajo(q: string): { superior: Tramo; inferior: Tramo; supuesto?: true } | undefined {
  const t = tensiones(q), com = COMUNICACIONES.test(q), COM = punto(0, 'comunicaciones');
  if (com && /\b(?:dos|ambas|entre)\b[^.?]{0,24}\bcomunicacion/.test(q)) return { superior: COM, inferior: COM };
  if (com && t.length < 2) return t.length ? { superior: t[0], inferior: COM } : (q.match(/\b(?:comunicacion\w*|fibras?|telefon\w*)\b/g) ?? []).length > 1 ? { superior: COM, inferior: COM } : undefined;
  if (!t.length) return undefined;
  const [a, b] = [t[0], t[1] ?? t[0]], mayor = a.hasta >= b.hasta ? { superior: a, inferior: b, supuesto: true as const } : { superior: b, inferior: a, supuesto: true as const };
  if (a === b) return mayor;
  // «La de arriba, 13,2», «23 kV de abajo y 781 V de arriba», «abajo un circuito de 5,2 y encima otro de 32»: se mira la palabra que acompaña a cada cifra, antes o después.
  const en = (x: Tramo, desde = 0) => q.indexOf(x.dicho.replace(/ k?V$/, '').toLowerCase(), desde), ia = en(a), ib = en(b, ia + 1), parte = / y | pero |[,;:?.](?!\d)/;
  const lado = (s: string) => { const m = [...s.matchAll(/\b(arriba|encima|superior|abajo|debajo|inferior)\b(?! del? (?!\d))/g)].pop()?.[1]; return m && (/^(?:arriba|encima|superior)$/.test(m) ? 'superior' : 'inferior'); };
  const donde = (antes: string, despues: string) => lado(despues.split(parte)[0]) ?? lado(antes.split(parte).pop()!);
  if (ia >= 0 && ib > ia) {
    const entre = q.slice(ia, ib), da = donde(q.slice(Math.max(0, ia - 45), ia), entre), db = donde(entre, q.slice(ib, ib + 34));
    if (da && da !== db || !da && db) return (da ?? (db === 'superior' ? 'inferior' : 'superior')) === 'superior' ? { superior: a, inferior: b } : { superior: b, inferior: a };
    if (/^[^?]{0,40}\b(?:por encima|encima|por arriba|arriba|sobre)\b/.test(entre) && t.length === 2) return { superior: a, inferior: b };
    if (/^[^?]{0,40}\b(?:por debajo|debajo|bajo)\b/.test(entre) && t.length === 2) return { superior: b, inferior: a };
  }
  return mayor;
}
const mayor = (a: Tramo, b: Tramo) => (b.hasta > a.hasta && !(a.dicho === 'comunicaciones' && b.dicho === 'comunicaciones') ? b : a);
const FRACCION: Record<string, number> = { '1/2': 0.5, '3/4': 0.75, '1/4': 0.25, '½': 0.5, '¾': 0.75, '¼': 0.25 };
/** «1 1/2», «tres cuartos», «media pulgada», «de 2"». */
function pulgadas(q: string): Leido {
  const t = q.replace(/\b(una|dos|tres|cuatro|cinco|seis)(?= (?:pulgadas?|y (?:media|cuarto|tres cuartos))\b)/g, (x) => String(['una', 'dos', 'tres', 'cuatro', 'cinco', 'seis'].indexOf(x) + 1)).replace(/\b(\d)(?: pulgadas?)? y media\b/g, '$1 1/2 pulgadas').replace(/\b(\d)(?: pulgadas?)? y cuarto\b/g, '$1 1/4 pulgadas').replace(/\btres cuartos?\b/g, '3/4').replace(/\bpulgada y media\b/g, '1 1/2 pulgadas').replace(/\bpulgada y cuarto\b/g, '1 1/4 pulgadas').replace(/\bmedia(?: pulgada)?\b(?! tension)/g, '1/2 pulgada').replace(/\buna pulgada\b/g, '1 pulgada').replace(/\bdos pulgadas\b/g, '2 pulgadas');
 const d = /(?<![\d/,.])(\d[.,]\d{1,2})\s*(?:"|''|pulgadas?|pulg\b)/.exec(t);
  if (d) return { tramo: punto(num(d[1]), `${d[1]} pulgadas`) };
  const m = /(?<![\d/,.])(?:(\d)\s*(?:-|y\s*|pulgadas? (?:y )?)?\s*)?(1\/2|3\/4|1\/4|½|¾|¼)/.exec(t) ?? /(?<![\d/,.])(\d)()\s*(?:"|''|pulgadas?|pulg\b)/.exec(t);
  if (!m) return undefined;
  const v = Number(m[1] ?? 0) + (m[2] ? FRACCION[m[2]] : 0);
  return { tramo: punto(v, `${m[0].replace(/pulg\w*|"/g, '').trim()} ${v === 1 ? 'pulgada' : 'pulgadas'}`) };
}
const medida = (q: string, unidades: string, escala = 1, rotulo = ''): Leido => { const m = new RegExp(`${N}\\s*(?:${unidades})(?![a-z])`).exec(q); return m ? { tramo: punto(num(m[1]) * escala, `${m[1]}${rotulo}`) } : undefined; };
/** «A metro y medio», «a 2 metros», «a 80 cm»; en metros, y solo si es una. */
function metrosDichos(q: string): number | undefined {
  const t = q.replace(/\b(?:un )?metro y medio\b/g, '1,5 m').replace(/\b(un|dos|tres|cuatro|cinco|seis|siete|ocho|diez) metros?(?: y medio)?\b/g, (x, n: string) => `${{ un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, diez: 10 }[n]! + (/medio$/.test(x) ? 0.5 : 0)} m`);
  const m = [...t.matchAll(new RegExp(`${N}\\s*(m|mts?|metros?|cm|centimetros?)(?![a-z0-9])`, 'g'))];
  return m.length === 1 ? num(m[0][1]) / (/^c/.test(m[0][2]) ? 100 : 1) : undefined;
}
/** «Barcos de más de dos metros», «camiones de hasta 2,45 m»: es lo que mide lo que pasa por debajo, no la distancia. */
const DE_ALTO = /\b(?:barcos?|barcas?|embarcacion\w*|lanchas?|botes?|vehicul\w+|camion\w*|carros?|autos?)\b[^,?]{0,60}?\b(?:\d+(?:[.,]\d+)?|un|dos|tres|cuatro|cinco|seis|siete) ?m(?:etros?|ts?)?\b/g;
const cual = (q: string, o: [string, RegExp][]): Leido => { const si = o.filter(([, re]) => re.test(q)).map(([id]) => id); return si.length ? { opciones: si } : undefined; };
/** La primera que case, para las que se contienen unas a otras. */
const primera = (q: string, o: [string, RegExp][]): Leido => { const x = o.find(([, re]) => re.test(q)); return x && { opciones: [x[0]] }; };
/** Si hay una cifra, manda sobre «media tensión». */
const unaTension = (q: string): Leido => { const t = tensiones(q); return t.length ? { tramo: t.find((x) => x.desde === x.hasta) ?? t[0] } : undefined; };

const LINEA = /\b(?:tension entre fases|lineas?|red(?:es)?|cables?|conductor(?:es)?|alambres?|cuerdas?|circuitos?|(?:alta|media|baja) tension|\d+(?:[.,]\d+)? ?k?v|voltios|alimentador\w*|energizad\w+|primaria|secundaria|electric\w+)\b/;
const CUANTO = /\b(?:a \d+(?:[.,]\d+)? (?:m|metros)|metro y medio|(?:esta|queda) (?:bien|mal)|distancia\w*|a cuant\w+|cuant\w+ metros|cuanto (?:espacio|tengo|debe|hay|toca|es)|que tan\w* (?:cerca|lejos|alt\w+|retirad\w+|separad\w+|arriba|pegad\w+)|separ\w+|altura\w*|alejad\w+|retirad\w+|retiro|lejos|metros|acerc\w+|arrim\w+|alto|minim\w+|pegad\w+)\b/;
const EDIFICIO = /\b(?:ventanas?|ventanal\w*|balcon\w*|muros?|pared\w*|fachadas?|edificios?|edificacion\w*|construccion\w*|casas?|viviendas?|techos?|tejados?|terrazas?|azoteas?|planchas?|cubiertas?|aleros?|marquesinas?|antepechos?|salientes?|construir (?:a|cerca|un\w*|al lado)|zonas? con construcciones)\b/;
/** La tabla 3.10.1.a es la única que habla de los vehículos de 2,45 m, sobre una vía. */
const DOS45 = /\b(?:calles?|carreteras?|callejon\w*|peaton\w*|trafico|transit\w+)\b.*\b2[.,]45\b/;
const VIA = /\b(?:calles?|carreteras?|avenidas?|vias?|callejon\w*|peaton\w*|anden\w*|autopistas?|carros?|camion\w*|vehicul\w+|parqueaderos?|trafico|transito)\b/;
const CANCHA = /\b(?:canchas?|gradas?|campos? deportivos?|futbol|estadios?|polideportivos?|coliseos?|graderias?)\b/, RIO = /\b(?:rios?|quebradas?|canal(?:es)?|embalses?|represas?|lagos?|lagunas?|canos?|agua)\b/, TREN = /\b(?:ferrocarril\w*|tren(?:es)?\b|tranvias?|telefericos?|metrocables?|trole-?b\w+|ferre\w+|(?:el|del) metro\b)/;
const CAMPO = /\b(?:cultiv\w+|potreros?|pastos?|sembrad\w+|huert\w+|arbustos?|bosques?|cafetal\w*|plataner\w+|cana|maquinaria agricola|tractor\w*|cosechador\w+|agricol\w+)\b/;
const TIERRA = /\b(?:puestas? a tierra|polo a tierra|mallas? (?:de )?(?:puesta a )?tierra|sistema\w* de tierra|spt|tierras?|electrodos?|varillas?)\b/;
const PROFANO = /\b(?:no (?:es |son |sea |sean |esta |estan )?(?:competentes?|electricistas?|capacitad\w+|calificad\w+|entrenad\w+)|no (?:sab\w+|manej\w+|conoc\w+|entiend\w+|tien\w+) (?:\w+ ){0,5}(?:electric\w+|voltios?|corriente|entrenamiento|capacitacion|experiencia|formacion)|sin (?:capacitacion|experiencia|entrenamiento|formacion)|peon(?:es)?|ayudantes?|pintor\w*|obreros?|albanil\w*|cualquiera|particular\w*|transeuntes?|peaton\w*|vecin\w+|curios\w+|extran[oa]s?|publico|(?<!\b(?:maneja|usa|dice|sabe|hace) la )gente|visitantes?|ninos?|inquilin\w+)\b/;
const EXPERTO = /\b(?:(?:haciendo|hacer|hago|hace) (?:un )?mantenimiento|trabajador\w*|operari\w+|linier\w+|electricistas?|tecnic\w+|cuadrillas?|competentes?|calificad\w+|ingenier\w+|trabaj\w+)\b/;
const EQUIPO = /\b(?:partes? (?:fijas?|moviles?)|(?:fij[ao]s?|moviles?|movil) expuest[ao]s?|tableros?|celdas?|barrajes?|barras?|equipos?|gabinetes?|ccm|gavetas?|limites? de aproximacion|aproximacion|frontera\w*|bornes?|partes? (?:vivas?|energizadas?|activas?))\b/;
/** Lo que se acerca es una pieza que se mueve, y no la persona. */
const PIEZA = /\b(?:parte|pieza|elemento|componente|grua|plataforma|bandeja|equipo|carro|brazo|herramienta)s? (?:\w+ ){0,3}(?:movil\w*|movibles?|fij[ao]s?)\b/;
const DC = /\b(?:corriente continua|continua|directa|dc|cc|c\.c\.?|solar\w*|panel(?:es)?|fotovoltaic\w+|baterias?|positiv[oa]|negativ[oa]|conductor medio|tn-?c)\b/;
const MISMO_POSTE = /\b(?:mism[oa] (?:poste|estructura|torre|cruceta|cruz|apoyo|postecito|soporte)|comparten|compartid\w+|en (?:un|el) poste)\b/;
const TIEMPO: (q: string) => Leido = (q) => {
  const ms = medida(q, 'ms|milisegundos?|milesimas?', 1, ' ms');
  if (ms) return ms;
  const m = new RegExp(`${N}\\s*(?:s|seg|segundos?)(?![a-z])`).exec(q.replace(/\bmedio segundo\b/, '0,5 segundos').replace(/\bun segundo\b/, '1 segundo').replace(/\bdos segundos\b/, '2 segundos').replace(/\btres segundos\b/, '3 segundos'));
  if (!m) return undefined;
  const v = num(m[1]) * 1000;
  return { tramo: { desde: v, hasta: v, dicho: `${m[1]} s` } };
};

const ACERCARSE = /\b(?:acerc\w+|distancia|cerca|arrim\w+|que tan|a cuant\w+|cuanto minimo|llegar|aproximacion|que tanto)\b/;

/** Se trata de una persona que se acerca, y no de cuánto separa la obra una cosa de otra. */
const ALGUIEN = /\b(?:acerc\w+|arrim\w+|llegar|trabaj\w+|aproximacion|restringid\w+|puedo|puede uno|pueden (?:estar|llegar)|persona\w*|tecnic\w+|electricistas?|operari\w+|manos?|guantes?|expuest[ao]s?|sin permiso|arco)\b/;

interface Lector {
  /** Si la pregunta es de esta tabla. */
  habla: (q: string) => boolean;
  /** Con menos exigencia: basta si el buscador también trae el artículo de la tabla y la pregunta dice todos sus datos. */
  medio?: (q: string) => boolean;
  ejes: Record<string, (q: string) => Leido>;
  /** Qué columnas se preguntan; sin nada, todas. */
  columnas?: (q: string) => string[];
  /** La respuesta cuando queda una fila: `v` son los valores con su unidad y `e`, cómo se llama cada eje. */
  dice: (v: Record<string, string>, e: Record<string, string>, q: string, f: Fila) => string;
  /** El valor es una distancia mínima que se puede comparar con la que diga la persona. */
  compara?: true;
  /** Los ejes que la pregunta tiene que decir. Sin ellos se parece a otra cosa: «la caja para revisar la varilla» no pregunta por la varilla. */
  exige?: readonly string[];
  /** La respuesta corta cuando no se dice ningún eje y casi todas las filas coinciden. */
  resumen?: (columnas: readonly string[]) => string | undefined;
}

/** Los que hablan de lo mismo se contestan juntos: la distancia de quien es competente y la de quien no. */
const anchoDe = (q: string): Leido => { if (/\bancho\b[^?]{0,30}?\b0[.,]\d+ ?m(?:etros?)?\b/.test(q)) return medida(q, 'm|metros?', 1000, ' m'); const m = /\b(\d{2,3}) de ancho\b|\bancho (?:interior |interno |de |es ){0,3}(\d{2,3})\b(?! ?(?:cm|centimetros?))/.exec(q); return medida(q, 'mm|milimetros?', 1, ' mm') ?? medida(q, 'cm|centimetros?', 10, ' cm') ?? (m ? { tramo: punto(Number(m[1] ?? m[2]), `${m[1] ?? m[2]} mm`) } : undefined); };
const MONOPOLAR = /\b(?:monopolar\w*|unipolar\w*|monoconductor\w*|un solo (?:conductor|cable)|sencill\w+)\b/, MULTI = /\b(?:multi\w+|varios conductores|tripolar\w*|tetrapolar\w*)\b/, DE_BANDEJA = /\b(?:bandejas?|escalerillas?|ancho (?:interior|interno))\b/, LLENADO = /\b(?:llen\w+|ocup\w+|area|cab\w+|columna|espacio|milimetros cuadrados|mm2)\b/;
const columnaDicha = (q: string) => /\bcolumna (\d|una|dos|tres|cuatro)\b/.exec(q)?.[1].replace(/una|dos|tres|cuatro/, (x) => String(['una', 'dos', 'tres', 'cuatro'].indexOf(x) + 1)) ?? /\b(primera|segunda|tercera|cuarta) columna\b/.exec(q)?.[1].replace(/\w+/, (x) => String(['primera', 'segunda', 'tercera', 'cuarta'].indexOf(x) + 1));
export const LECTORES: Record<string, Lector> = {
  '1.3.3.2.a': {
    habla: (q) => /\b(?:simbolo|triangulo|senal)\b/.test(q) && (/\b(?:riesgo electrico|peligro electrico|rayo)\b/.test(q) || /\btriangulo\b/.test(q) && /\b(?:riesgo|peligro|advertencia|voltaje)\b/.test(q) && LECTORES['1.3.3.2.a'].ejes.h(q) !== undefined) && /\b(?:dimension\w*|medidas?|proporcion\w*|mide|tamano|alto|altura|base|ancho)\b/.test(q) && !/\bcolor\w* (?:de|debe|lleva|tiene)|\bque color/.test(q),
    medio: (q) => /\b(?:simbolo|triangulo|senal)\b/.test(q) && /\b(?:anch\w+|mid\w+|medi\w+|valor|dimension\w*)\b/.test(q) && !/\bcolor/.test(q),
    ejes: { h: (q) => medida(q, 'mm|milimetros?', 1, ' mm') ?? medida(q, 'cm|centimetros?', 10, ' cm') }, dice: (v, e) => `Para una altura h de ${e.h} mm: a = ${v.a}, B = ${v.B}, c = ${v.c}, d = ${v.d} y E = ${v.E} mm.`
  },
  '1.3.3.3.a': {
    habla: (q) => /\b(?:senal\w*|avisos?|letreros?|cartel\w*)\b/.test(q) && (/\b(?:color\w*|forma|redond\w+|triang\w+|cuadrad\w+|rectang\w+|fondo|borde)\b/.test(q) || /\bfigura\b/.test(q) && /\bsenal\w* de (?:advertencia|prohibicion|obligacion|socorro|salvamento)\b/.test(q)) && !/\b(?:tubo\w*|conductor\w*|cable\w*)\b/.test(q) && !/\b(?:que|cual(?:es)?)(?: es la)? (?:senal\w*|simbolo|dibujo|pictograma)\b/.test(q) && !LECTORES['1.3.3.2.a'].ejes.h(q),
    medio: (q) => /\b(?:que|cual(?:es)?|de que)\b(?: \w+){0,3} (?:color\w*|forma|figura|fondo|borde)\b/.test(q) && /\b(?:senal\w*|avisos?|letreros?|cartel\w*|simbolos?)\b/.test(q) && !/\b(?:que|cual) (?:senal\w*|dibujo|pictograma)\b/.test(q),
    exige: ['senal'], ejes: { senal: (q) => cual(q, [['advertencia', /\b(?:advertencia|precaucion|peligro|riesgo electrico)\b/], ['prohibicion', /\bprohib\w+/], ['obligacion', /\bobliga\w*/], ['incendio', /\b(?:incendios?|extintor\w*|fuego)\b/], ['salvamento', /\b(?:salvamento|socorro|evacuacion|salida|emergencia|primeros auxilios)\b/]]) ?? cual(q, [['advertencia', /\b(?:riesgos?|cuidado|alert\w+|avis\w+ (?:que|de|del))\b/]]) },
    dice: (v, e) => `La señal de ${e.senal.toLowerCase()} es ${v.forma.toLowerCase()}, de color ${v.fondo.toLowerCase()}, con el pictograma ${v.pictograma.toLowerCase()}${v.borde === '---' ? '' : ` y el borde ${v.borde.toLowerCase()}`}${v.banda === '---' ? '' : `. Lleva una banda de color ${v.banda.toLowerCase()}`}.`
  },
  '1.3.3.3.b': {
    habla: (q) => /\bque simbolo\b/.test(q) && !/\b(?:altura|anch\w+|milimetros|mm|tamano|color\w*)\b/.test(q) || /\bsimbolos? (?:que |de )?(?:se |debe )?(?:advierte|indica|obliga|avisa|usa|obligacion|advertencia)\b/.test(q) && !/\b(?:altura|anch\w+|milimetros|mm|tamano|color\w*)\b/.test(q) || /\b(?:senal\w*|avisos?|letreros?|cartel\w*|pictogramas?)\b/.test(q) && /\b(?:que dibujo|dibujo|pictograma|figura|que (?:lleva|muestra|tiene|trae)|como es|como se (?:reconoce|identifica|marca)|que marca|simbolo|imagen|icono|que (?:tipo de )?senal\w*|cual(?:es)? (?:es|son) las? (?:principal\w* )?senal\w*)\b/.test(q) && (!/\b(?:color\w*|forma|texto|tubo\w*|tuberia\w*)\b/.test(q) || /\b(?:que|cual(?:es)?)(?: es la)? (?:senal\w*|pictograma)\b/.test(q) && !/\b(?:que|cual) (?:\w+ ){0,2}(?:color|forma)\b/.test(q)),
    medio: (q) => /\b(?:senal\w*|simbolos?|dibujos?|pictogramas?)\b/.test(q) && !/\b(?:que|cual) (?:\w+ ){0,2}(?:color|forma|figura geometrica)\b|\b(?:anch\w+|altura|mide|medir|milimetros|mm|tamano|dimension\w*)\b/.test(q),
    exige: ['uso'], ejes: { uso: (q) => cual(q, [['inflamable', /\b(?:inflamable\w*|combustible\w*|gasolina|llama|temperaturas? altas?|calient\w+)\b/], ['toxico', /\b(?:toxic\w+|venen\w+|calavera|hueso\w*)\b/], ['corrosivo', /\bcorrosiv\w+/], ['radiactivo', /\bradiactiv\w+|\bradioactiv\w+/], ['electrico', /\b(?:riesgo electrico|peligro electrico|arco electrico|electrocucion|alto voltaje)\b/], ['prohibido', /\bprohibido (?:el )?pas\w+|\bno pas\w+/], ['pies', /\b(?:pies?|botas?|calzado)\b/], ['cabeza', /\b(?:cabeza|cascos?|(?:objetos|cosas) que (?:caig\w+|caen))\b/], ['ojos', /\b(?:ojos?|gafas)\b/], ['oidos', /\b(?:oidos?|auditiv\w+|ruido)\b/], ['manos', /\b(?:manos?|guantes?)\b/], ['auxilios', /\b(?:primeros auxilios|botiquin)\b/]]) },
    dice: (v, e) => `La señal de «${e.uso.toLowerCase()}» lleva este pictograma: ${v.pictograma.toLowerCase()}.`
  },
  '1.5.1.2.a': {
    habla: (q) => /(?:%|\bporcentaje|\bpor ciento|\bque (?:parte|tant\w+)|\bcuant\w+ (?:personas|hombres|mujeres|ninos))/.test(q) && /\b(?:proteg\w+|disparo|dispara|soltar|salv\w+)\b/.test(q) && /\d ?(?:ma|miliamp\w*)\b/.test(q),
    exige: ['mA'], ejes: { persona: (q) => cual(q, [['hombres', /\bhombres?\b/], ['mujeres', /\bmujer(?:es)?\b/], ['ninos', /\bnin[oa]s?\b/]]), mA: (q) => medida(/\b(?:disparo|dispara) .*/.exec(q)?.[0] ?? '', 'ma|miliamp\\w*', 1, ' mA') ?? medida(q, 'ma|miliamp\\w*', 1, ' mA') }, dice: (v, e) => `Con un disparo de ${e.mA.replace(/ mA$/, '')} mA se protege el ${v.pct} de ${e.persona === 'Mujeres' ? 'las mujeres' : `los ${e.persona.toLowerCase()}`}.`
  },
  '1.5.1.2.b': { medio: (q) => /\ba[2²]s|\benergia especifica\b|amperios? (?:al )?cuadrados?\b/.test(q), habla: (q) => /\benergia especifica\b|\bi[2²]t|a[2²]s|amperios? (?:al )?cuadrados?\b/.test(q) && /\b(?:efecto\w*|sient\w+|molestias?|sensacion\w*|percep\w+|reaccion\w*|cuerpo|que pasa|rigidez|dolor|doler|causar?)\b/.test(q), ejes: { i2t: (q) => { const m = /(\d+(?:[.,]\d+)?)(?= ?(?:micro|mili)amperios? (?:al )?cuadrad)/.exec(q) ?? /(\d+(?:[.,]\d+)?)(?= ?(?:x|a2s|a²s|amperios? al cuadrado|\.(?!\d)|$|\?))/.exec(q.replace(/i2t|i²t/g, '')); return m ? { tramo: punto(num(m[1]) * (num(m[1]) < 0.01 ? 1e6 : 1), m[1]) } : undefined; } }, dice: (v, e) => `Entre ${e.i2t} × 10⁻⁶ A²s: ${v.efecto}` },
  '1.5.1.4.1.a': {
    exige: ['consecuencia', 'probabilidad'], habla: (q) => /\b(?:riesgos?|grave|clasific\w+)\b/.test(q) && !/\bcual es la probabilidad\b/.test(q), medio: (q) => /\b(?:nivel|riesgos?|peligro)\b/.test(q) && !/\bcual es la probabilidad\b/.test(q),
    ejes: { consecuencia: (q) => primera(q, [['5', /\b(?:muert\w+|muer[ea]\w*|mata\w*|fallec\w+|mortal\w*)\b/], ['4', /\bincapacidad (?:parcial )?permanente|\bpermanente\b|\bpara siempre\b/], ['3', /\bincapacidad(?:es)? (?:temporal\w*|de mas de un dia)|\bmas de un dia\b(?! sin luz)/], ['2', /\b(?:lesion|herida|quemadura)\w* (?:menor|leve)|sin (?:incapacidad|(?:dias de )?reposo)|\b(?:raspon\w*|moret\w+|rasguno\w*|cortad\w+ (?:leve|pequen\w+))\b|\bsin perder (?:dias|ni un dia)/], ['1', /\bmolest\w+/]]), probabilidad: (q) => primera(q, [['A', /\bveces (?:al|por|cada|en el|en un) mes\b|\bcada mes\b/], ['B', /\bveces (?:al|por|cada|en el|en un) ano\b|\bcada ano\b|\bcada (?:\d|dos|tres|cuatro) (?:o (?:\d|tres|cuatro) )?meses\b/], ['E', /\bno (?:ha|haya|habia) (?:ocurrido|pasado|sucedido)|\bnunca (?:ha|haya|habia|paso|pasa|ocurr\w+)\b|\bsector \(?e\)?(?:\W|$)/], ['C', /\b(?:(?:ha|haya|han) (?:ocurrido|pasado|sucedido|dado|causado)|paso|ocurrio|sucedio) (?:\w+ ){0,3}en (?:la|mi|esta|nuestra) empresa|\bprobabilidad \(?c\b/], ['D', /\b(?:ha|haya|han) (?:ocurrido|pasado|sucedido|dado|causado) (?:\w+ ){0,3}en (?:el|este|nuestro|mi) (?:sector|area|gremio)\b/]]) },
    dice: (v, e) => `El riesgo es ${v.nivel.toLowerCase()}: la consecuencia es «${e.consecuencia.toLowerCase()}» y la probabilidad, «${e.probabilidad.toLowerCase()}».`
  },
  '1.5.1.4.1.b': {
    habla: (q) => /\briesgo\b/.test(q) && /\b(?:que (?:hago|haces|se hace|debo|debe|hay|toca|pasos)|permisos?|permitido de trabajo|tramites?|luz verde|visto bueno|decision|acciones|autoriza\w*|aprueba|puedo|se puede|trabajar|ats|secuencia)\b/.test(q) && !/\b(?:consecuencia|probabilidad)\b/.test(q),
    medio: (q) => /\briesgo\w*/.test(q) && !/\b(?:consecuencia|probabilidad|que nivel)\b/.test(q),
    exige: ['nivel'], ejes: { nivel: (q) => primera((/\b((?:muy )?(?:alto|bajo)|medio) riesgo\b/.exec(q.replace(/\b(?:areas?|zonas?|lugar(?:es)?|sitios?|instalacion(?:es)?) (?:\w+ )?de alto riesgo\b/g, ' ')) ?? /\b(?:riesgos?|nivel(?:es)?)\b[^.?]{0,40}?\b((?:muy )?(?:alto|bajo)|medio)s?\b/.exec(q) ?? /\b(?:riesgos?|nivel(?:es)?)\b[^.?]{0,120}?(?:\bes|\bsale|\bsalio|\bquedo|\bcalificad\w+|\bclasificad\w+)(?: como| en| de)? ((?:muy )?(?:alto|bajo)|medio)s?\b/.exec(q))?.[1] ?? '', [['muyalto', /^muy alto/], ['muybajo', /^muy bajo/], ['alto', /^alto/], ['medio', /^medio/], ['bajo', /^bajo/]]) }, dice: (v) => [v.decision, v.permiso, v.trabajo.endsWith(':') ? '' : v.trabajo].filter(Boolean).join(' ')
  },
  '2.3.15.1.1.a': {
    habla: (q) => /\b(?:alambre redondo|varillas?|electrodos?|placas?|chapas?|flejes?|cintas?|cooper ?weld|copper ?weld)\b/.test(q) && (TIERRA.test(q) || /\bw?eld\b/.test(q)) && /\b(?:diametro|gros\w+|grues\w+|espesor\w*|recubrimiento|capa|area|seccion|micras|milimetros|mm|medidas?|tamano)\b/.test(q) && !/\b(?:rayos?|pararrayos|bajantes?|captacion|cuantas varillas|cajas?|inspeccion|revis\w+|largo|longitud|separ\w+|profund\w+|resistencia|resistividad|constante|kf|conductividad|calibre)\b/.test(q),
    exige: ['tipo'], ejes: { tipo: (q) => cual(q, [['varilla', /\bvarillas?\b/], ['tubo', /\btub(?:o|os|ular\w*|ulado)\b/], ['fleje', /\b(?:flejes?|cintas?)\b/], ['cable', /\bcables?\b/], ['alambre', /\balambres?\b/], ['placa', /\b(?:placas?|chapas?|planchas?)\b/]]) ?? cual(q, [['alambre', /\bredond\w+/]]), material: (q) => /\bcobrizad\w+|\brecubrimiento (?:de|en|con) cobre\b/.test(q) && !/\b(?:total|electro ?deposit\w+)\b/.test(q) ? { opciones: ['electrodepositado', 'recubierto'] } : primera(q, [['inoxidable', /\binox\w*/], ['electrodepositado', /\belectro ?deposit\w+|\bcopper ?weld|\bcooper ?weld|\belectrolitic\w+/], ['galvanizado', /\bgalvaniz\w+/], ['recubierto', /\brecubiert\w+|\brecubrimiento total/], ['zincado', /\bzincad\w+/], ['aleacion', /\baleacion\w*/], ['cobre', /\bcobre\b/]]) },
    medio: (q) => LECTORES['2.3.15.1.1.a'].columnas!(q).length > 0 && /\b(?:electrodos?|puesta a tierra)\b/.test(q) && !/\b(?:rayos?|pararrayos|bajantes?|captador\w*)\b/.test(q),
    columnas: (q) => /\b(?:gros\w+|grues\w+|espesor)\b.*\b(?:revestimiento|zinc)\b/.test(q) || /\b(?:gros\w+|grues\w+|espesor)(?: \w+){0,3} (?:del?|de la|el|la) (?:recubrimiento|capa|cobre)\b/.test(q) && /\b(?:varillas?|acero)\b/.test(q) && /\b(?:recub\w+|capa|acero)\b/.test(q) ? ['recubrimiento'] : [...(/\b(?:diametro|gros\w+|grues\w+)\b/.test(q) ? ['diametro'] : []), ...(/\b(?:area|seccion)\b/.test(q) ? ['area'] : []), ...(/\bespesor\w*(?! del recub| de la capa)|\bgrues\w+|\bgros\w+/.test(q) && !/\b(?:varillas?)\b/.test(q) ? ['espesor'] : []), ...(/\b(?:recubrimiento|capa|micras)\b/.test(q) && !/\bcon recubrimiento\b.*\bdiametro|\bdiametro\b.*\bcon recubrimiento\b/.test(q) ? ['recubrimiento'] : [])],
    dice: (v, e) => `${e.tipo} de ${e.material.toLowerCase()}: ${[v.diametro && `${v.diametro} de diámetro`, v.area && `${v.area} de área`, v.espesor && `${v.espesor} de espesor`, v.recubrimiento && `${v.recubrimiento} de recubrimiento`].filter(Boolean).join(', ')}, como mínimo.`
  },
  '2.3.26.2.2.1.a': { habla: (q) => /\b(?:galvaniz\w+|promedio|gramos|micras|recubrimiento)\b/.test(q) && !/\b(?:electrodos?|varillas?|tierra)\b/.test(q) && /\b(?:laminas?|pletinas?|planchas?|platinas?|roscad\w+|tornillos?|pernos?|herrajes?)\b/.test(q), exige: ['elemento'], ejes: { elemento: (q) => cual(q, [['laminas', /\b(?:laminas?|pletinas?|planchas?|platinas?)\b/], ['roscados', /\b(?:roscad\w+|tornillos?|pernos?)\b/]]) }, dice: (v, e) => `Galvanizado de ${e.elemento.toLowerCase()}: ${v.promedio} (${v.promedio_um}) en promedio y ${v.minimo} (${v.minimo_um}) como mínimo.` },
  '2.3.29.4.1.a': {
    habla: (q) => (/\b(?:tub\w+|canos?|emt|imc|rmc|pvc|conduit|sch)\b/.test(q) || /\bpulgadas?\b/.test(q) && /\b(?:no )?metalic\w+/.test(q)) && (/\b(?:espesor\w*|gros\w+|grues\w+)\b/.test(q) || /\bpared(?:es)?\b/.test(q) && /\b(?:cuant\w+|minim\w+|milimetros|mm)\b/.test(q) && !/\b(?:en|contra|por) (?:una |la |las )?pared(?:es)?\b/.test(q)) && !/\b(?:distancia|cada cuant\w+|soporte\w*|bajantes?|electrodos?|tierra|incrust\w+|empotr\w+)\b/.test(q),
    ejes: { pulgadas }, columnas: (q) => { const metal = /\b(?:metalic\w+|acero|emt|imc|rmc|galvaniz\w+|conduit metal\w*)\b/.test(q) && !/\bno metalic\w+/.test(q), plastico = /\b(?:pvc|plastic\w+|no metalic\w+|sch|schedule)\b/.test(q); return [...(!metal && /\b(?:80|pesad\w+)\b/.test(q) ? ['sch80'] : []), ...(!metal && /\b(?:40|intermedi\w+)\b/.test(q) ? ['sch40'] : []), ...(!metal && /\blivian\w+/.test(q) ? ['liviano'] : []), ...(!plastico && /\b(?:emt|livian\w+)\b/.test(q) ? ['emt'] : []), ...(!plastico && /\b(?:imc|intermedi\w+)\b/.test(q) ? ['intermedio'] : []), ...(!plastico && /\b(?:rmc|pesad\w+|rigid\w+)\b/.test(q) ? ['pesado'] : []), ...(plastico && !/\b(?:80|40|pesad\w+|intermedi\w+|livian\w+)\b/.test(q) ? ['sch80', 'sch40', 'liviano'] : []), ...(metal && !/\b(?:emt|imc|rmc|pesad\w+|intermedi\w+|livian\w+|rigid\w+)\b/.test(q) ? ['pesado', 'intermedio', 'emt'] : [])]; },
    dice: () => ''
  },
  '3.5.a': {
    habla: (q) => /\bcomo (?:se )?(?:debe|tiene que|hay que|va)\b.*\b(?:conductor\w*|cables?|hilos?) (?:de|para) (?:la )?tierra de proteccion\b/.test(q) && LECTORES['3.5.a'].ejes.sistema(q) !== undefined || /\bcolor\w*|\bde que tono\b|\bcomo se (?:debe )?(?:pinta|marca|identific|reconoc)\w*|\bpintad[oa]s?\b/.test(q) && /\b(?:fases?|neutro|tierra|conductor\w*|cables?|alambres?|hilos?|cableado|vivos?)\b/.test(q) && !DC.test(q) && !/\b(?:tub\w+|senal\w*|quirofano\w*|hospital\w*|clinica\w*|medic\w+|aislado\w* nro|letrero\w*)\b/.test(q),
    ejes: { sistema: (q) => primera(q, [['dmt', /\bdelta\b.*\b(?:mas de|mayor\w* (?:a|de)|pasa de|supera) (?:1\.?000|mil)\b/], ['ymt', /\bestrella\b.*\b(?:mas de|por encima de|superior\w* a|mayor\w* (?:a|de)|pasa de|supera) (?:1\.?000|mil)\b|\bmas de (?:1\.?000|mil)\b.*\bestrella\b/], ['dd240', /240 ?\/ ?208 ?\/ ?120|\bdelta\b.*\b(?:cuatro|4) (?:hilos|cables|conductores)/], ['m240', /480 ?\/ ?240 ?\/ ?120/], ['y208', /\b(?:208|127)\b/], ['dd240', /\b240\b.*\b(?:cuatro|4) hilos|\bdelta\b.*\b(?:cuatro|4) hilos|\b(?:cuatro|4) hilos\b.*\b(?:240|delta)\b/], ['y380', /\b380\b/], ['y480', /\b277\b/], ['d480', /\b(?:480|440|460)\b(?!.*240)/], ['m240', /\bmonofasic\w+.*\b(?:tres|3) hilos|\b(?:120\s*\/\s*240|240\s*\/\s*120)\b|\bbifasic\w+/], ['d240', /\b(?:240|220)\b.*\b(?:trifasic\w+|delta|tres fases)|\b(?:trifasic\w+|delta|tres fases)\b.*\b(?:240|220)\b/], ['m120', /\bmonofasic\w+|\b120\b/], ['ymt', /\b(?:media tension|13[.,]2|34[.,]5|1\.?000)\b.*\bestrella|\bestrella\b.*\b(?:media tension|13[.,]2|34[.,]5)/], ['dmt', /\b(?:media tension|13[.,]2|34[.,]5)\b.*\bdelta|\bdelta\b.*\b(?:media tension|13[.,]2|34[.,]5)/]]) ?? (/\b(?:media tension|13[.,]2|34[.,]5)\b/.test(q) ? { opciones: ['dmt', 'ymt'] } : /\btrifasic\w+|\btres fases\b/.test(q) ? { opciones: ['y208', 'd240', 'y380', 'y480', 'd480'] } : undefined) },
    columnas: (q) => [...(/\bfases?\b|\bvivos?\b/.test(q) ? ['fases'] : []), ...(/\bneutro\b/.test(q) ? ['neutro'] : []), ...(/\baislada\b|\baislacion de (?:la )?tierra\b/.test(q) ? ['aislada'] : /\btierra\b/.test(q) ? (/\bproteccion\b/.test(q) ? ['tierra'] : ['tierra', 'aislada']) : [])],
    resumen: (c) => (c.join() === 'neutro,tierra,aislada' ? 'El neutro va en blanco (en 480/277 V también puede ser gris) y la tierra de protección, desnuda o en verde; si es una tierra aislada, en verde o en verde/amarillo' : c.join() === 'tierra,aislada' ? 'La tierra de protección va desnuda o en verde; si es una tierra aislada, en verde o en verde/amarillo' : c.join() === 'neutro,tierra' ? 'El neutro va en blanco (en 480/277 V también puede ser gris) y la tierra de protección, desnuda o en verde' : c.length !== 1 ? undefined : c[0] === 'neutro' ? 'Blanco. En sistemas de 480/277 V también puede ser gris' : c[0] === 'tierra' ? 'La tierra de protección va desnuda o en verde' : c[0] === 'aislada' ? 'La tierra aislada va en verde o en verde/amarillo' : undefined),
    dice: (v, e) => `${e.sistema ? `En un sistema ${e.sistema}` : 'En corriente alterna'}: ${[v.fases && `las fases van en ${v.fases.toLowerCase()}`, v.neutro && (v.neutro === 'No aplica' ? 'el neutro no aplica' : `el neutro, en ${v.neutro.toLowerCase()}`), v.tierra && (v.tierra === 'No aplica' ? 'la tierra de protección no aplica' : `la tierra de protección, ${v.tierra.toLowerCase()}`), v.aislada && (v.aislada === 'No aplica' ? 'la tierra aislada no aplica' : `la tierra aislada, ${v.aislada.toLowerCase().replace('/ ', '/')}`)].filter(Boolean).join('; ')}.`
  },
  '3.5.b': {
    habla: (q) => /\bcolor\w*/.test(q) && /\b(?:positiv[oa]|negativ[oa]|conductor\w*|cables?|medio|tierra)\b/.test(q) && DC.test(q) && !/\b(?:tub\w+|senal\w*)\b/.test(q),
    medio: (q) => DC.test(q) && /\b(?:color\w*|pinta\w*|marca\w*|identifi\w+|tono)\b/.test(q),
    ejes: { sistema: (q) => { const con = /\bcon (?:el |un )?(?:conductor|cable) medio\b/.test(q), sin = /\bsin (?:el |un )?(?:conductor|cable) medio\b|\bsolo (?:\w+ ){0,3}positiv[oa]s? y (?:\w+ )?negativ[oa]/.test(q), tns = /\btn-?s\b/.test(q), tnc = /\btn-?c\b|\bt-?t\b/.test(q); return /\b(?:it|aislad\w+)\b/.test(q) ? { opciones: ['it'] } : con || sin || tns || tnc ? { opciones: ['mtns', 'mtnc', 'stns', 'stnc'].filter((x) => (!con || x[0] === 'm') && (!sin || x[0] === 's') && (!tns || x.endsWith('tns')) && (!tnc || x.endsWith('tnc'))) } : undefined; } },
    columnas: (q) => [...(/\bpositiv[oa]\b/.test(q) ? ['positivo'] : []), ...(/\bnegativ[oa]\b/.test(q) ? ['negativo'] : []), ...(/\b(?:conductor|cable) medio\b/.test(q) && !/\b(?:con|sin) (?:el |un )?(?:conductor|cable) medio\b/.test(q) ? ['medio'] : []), ...(/\btierra\b/.test(q) && !/\btierra aislada\b/.test(q) ? ['tierra'] : [])],
    dice: (v, e) => `En corriente continua${e.sistema && `, ${e.sistema}`}: ${[v.positivo && `positivo en ${v.positivo.toLowerCase()}`, v.negativo && `negativo en ${v.negativo.toLowerCase().replace(/\*/g, '')}`, v.medio && `conductor medio: ${v.medio.toLowerCase()}`, v.tierra && `tierra de protección: ${v.tierra.toLowerCase()}`].filter(Boolean).join('; ')}.`
  },
  '3.10.1.a': { compara: true, medio: (q) => (EDIFICIO.test(q) || DOS45.test(q)) && !DC.test(q) && !PROFANO.test(q) && !/\b(?:puentes?|subestacion\w*|acometidas?|servidumbre)\b/.test(q),
    habla: (q) => DOS45.test(q) && !EDIFICIO.test(q) && LINEA.test(q) && CUANTO.test(q) && !DC.test(q) && !MISMO_POSTE.test(q) || EDIFICIO.test(q) && LINEA.test(q) && CUANTO.test(q) && /\b(?:lineas?|red(?:es)?|(?:alta|media|baja) tension|kv|cables? (?:de la calle|del poste|de alta|de media|electric\w+|trifasic\w+)|conductor(?:es)?|cuerdas?|primaria|secundaria|postes?|13[.,]2|34[.,]5)\b/.test(q) && !/\b(?:servidumbre|subestacion\w*|cercas? electric\w+|tableros?|medidor\w*|tomas?|enterrad\w+|subterrane\w+|transformador\w*|rayos?|bajantes?|acometidas?|tub\w+|bandejas?|motor\w*|puesta a tierra|puentes?)\b/.test(q) && !VIA.test(q.replace(/\b(?:techos?|zonas?)\b[^.?]*\b(?:vehicul\w+|carros?|camion\w*)/g, ' ')) && (tensiones(q).length > 0 || /\b(?:a que distancia|a cuant\w+|cuant\w+ (?:metros|debe|tiene|separ|retir|dist|espacio)\w*|que tan\w*|minim\w+)\b/.test(q)) && !DC.test(q) && !/\b(?:caida|calibre|awg)\b/.test(q) && !CANCHA.test(q) && !PROFANO.test(q) && !/\b(?:trabajador\w*|operari\w+|linier\w+)\b/.test(q),
    ejes: {
      donde: (q) => {
        if (/\bvehicul\w+\b.*\bmas de 2[.,]45|\bvehicul\w+ de mas de/.test(q) || DOS45.test(q) && !EDIFICIO.test(q)) return { opciones: ['d'] };
        const techo = /\b(?:techos?|tejados?|cubiertas?|planchas?|terrazas?|azoteas?)\b/.test(q), encima = /\b(?:encima|sobre|arriba|vertical\w*|altura|debajo|abajo|alto|alta)\b/.test(q.replace(/\balta tension\b/g, ''));
        if (techo) return { opciones: /\b(?:dificil acceso|nadie sube|no se sube|inaccesible\w*|teja|zinc|eternit)\b/.test(q) ? ['a'] : /\b(?:terrazas?|azoteas?|facil(?:mente)?|acceso|transitable|sub[aei]\w*|carros?|vehicul\w+|camion\w*|autos?|accesibles?)\b/.test(q) ? ['c'] : ['a', 'c'] };
        if (/\bbalcon\w*/.test(q) && encima && !/\b(?:ventanas?|muros?|fachadas?|horizontal\w*|al lado)\b/.test(q)) return { opciones: ['c'] };
        return { opciones: ['b'] };
      }, kV: unaTension
    },
    dice: (v, e) => `${v.m} como mínimo para ${kilovoltios(e.kV)}. Es la distancia ${e.donde}.`
  },
  '3.10.2.a': { compara: true, medio: (q) => (VIA.test(q) || CANCHA.test(q) || RIO.test(q) || TREN.test(q) || CAMPO.test(q)) && !DC.test(q) && !/\b(?:puentes?|subestacion\w*|acometidas?|servidumbre)\b/.test(q),
    habla: (q) => !MISMO_POSTE.test(q) && !DC.test(q) && !DOS45.test(q) && !(EDIFICIO.test(q) && /\b(?:techos?|balcon\w*|terrazas?)\b.*\b(?:vehicul|carro|camion|auto|sub[ae])/.test(q)) && (VIA.test(q) || CANCHA.test(q) || RIO.test(q) || TREN.test(q) || CAMPO.test(q)) && LINEA.test(q) && (CUANTO.test(q) || /\b(?:puede|debe) (?:ir|pasar|quedar)\b/.test(q)) && !/\b(?:servidumbre|subestacion\w*|cercas? electric\w+|tableros?|enterrad\w+|subterrane\w+|zanja|profund\w+|cargador\w*|vehiculos? electric\w+|carros? electric\w+|postes? (?:de|del) (?:alumbrado|luz)|luminaria\w*|tomas?|puesta a tierra|gas|bandejas?|tub\w+|caida|calibre|awg|acometidas?|puentes?|hidraulic\w+|franja)\b/.test(q) && !/\b(?:trabajador\w*|operari\w+|linier\w+)\b/.test(q),
    ejes: {
      donde: (q) => {
        if (TREN.test(q)) return { opciones: /\b(?:sin electrifica\w+|no (?:\w+ ){0,2}(?:electri\w+|corriente)|diesel)\b/.test(q) ? ['bosque'] : /\b(?:electrificad\w+|electric\w+ (?:que|del) tren|tranvia\w*|teleferic\w+|metrocable\w*|troleb\w+|metro)\b/.test(q) ? ['tren'] : ['tren', 'bosque'] };
        if (RIO.test(q) && !/\baguacate|\bagua (?:caliente|potable)/.test(q)) return { opciones: /\b(?:no (?:es |son |esta\w* |tan )?(?:navegable\w*|adecuad\w+|pasan|naveg\w+|list\w+|apt\w+)|sin (?:barcos|botes|embarcacion\w*|lanchas)|quebradas?|pequen\w+)\b|\bno (?:sirv\w+|se puede|pued\w+|deja\w*|permit\w+|cab\w+|entr\w+|hay|es para)\b[^?.]{0,40}\b(?:barcos?|barcas?|botes?|embarcacion\w*|lanchas?|navega\w*)\b/.test(q) ? ['quebrada'] : /\b(?:navegable\w*|navega\w*|barcos?|barcas?|botes?|embarcacion\w*|lanchas?|buques?)\b/.test(q) ? ['rio'] : ['rio', 'quebrada'] };
        if (CANCHA.test(q)) { if (/\b(?:sin|no (?:tiene|hay)|ni (?:tiene|hay)|ni) (?:\w+ )?(?:graderias?|gradas?|casetas?|tribunas?|bancas?)\b/.test(q)) return { opciones: ['cancha'] }; const h = /\b(?:horizontal\w*|al lado|lado|graderias?|casetas?|tribunas?|cerca de)\b/.test(q), v = /\b(?:altura|encima|sobre|vertical\w*|por arriba|alto|alta)\b/.test(q.replace(/\balta tension\b/g, '')); return { opciones: h && !v ? ['graderia'] : v && !h ? ['cancha'] : ['cancha', 'graderia'] }; }
        if (CAMPO.test(q)) return { opciones: /\b(?:maquinaria|tractor\w*|cosechador\w+|sin control|no se (?:puede )?controla\w*|crecimiento|gran altura)\b/.test(q) ? ['bosque'] : /\b(?:bosques?)\b/.test(q) ? ['cultivo', 'bosque'] : ['cultivo'] };
        const largo = /\b(?:a lo largo|recorr\w+|paralel\w+|por la orilla|por el borde|por el lado|siguiendo|al lado de la)\b/.test(q), cruza = /\b(?:cruz\w+|cruce\w*|atravies\w+|atraves\w+|encima|sobre)\b/.test(q);
        if (/\bavenidas?\b/.test(q) && !largo && tensiones(q)[0]?.hasta < 1) return { opciones: /\b(?:cruz\w+|cruce\w*|atravies\w+|atraves\w+)\b/.test(q) && !/\b(?:calles?|carreteras?)\b/.test(q) ? ['avenida'] : ['avenida', 'cruce', 'recorre'] };
        return { opciones: largo && !cruza ? ['recorre'] : cruza && !largo ? ['cruce'] : ['cruce', 'recorre'] };
      }, kV: unaTension
    },
    dice: (v, e) => `${v.m} como mínimo para ${kilovoltios(e.kV)}. Es la ${e.donde.replace(/^(cruce|altura|distancia)/, (x) => (x === 'cruce' ? 'altura en el cruce' : x))}.`
  },
  '3.10.3.a': { compara: true, medio: (q) => tensiones(q).length === 2 && /\b(?:cruz\w+|cruce\w*|vanos?|vertical\w*|encima|debajo|arriba|abajo)\b/.test(q) && !/\bhorizontal\w*/.test(q) && !MISMO_POSTE.test(q),
    habla: (q) => /\b(?:cruz\w+|cruce\w*|atravies\w+|atraves\w+|encima|debajo|arriba|abajo|sobre|vanos?|vertical\w*)\b/.test(q) && !/\bhorizontal\w*/.test(q) && LINEA.test(q) && !MISMO_POSTE.test(q) && !VIA.test(q.replace(/\ben la calle (?:la |le |lo |las |los )?(?:llam|dic|conoc)\w+/g, ' ')) && !RIO.test(q) && !EDIFICIO.test(q) && !CANCHA.test(q) && !CAMPO.test(q) && !TREN.test(q) && !/\b(?:enterrad\w+|subterrane\w+|tub\w+|bandejas?|tableros?|gas|servidumbre|caida)\b/.test(q) && (tensiones(q).length === 2 || !tensiones(q).length && /\bvanos?\b|\bcruz\w+|\bcruce/.test(q) && arribaAbajo(q) !== undefined || tensiones(q).length === 1 && (COMUNICACIONES.test(q) || /\b(?:dos|dos lineas|entre lineas|otra (?:linea )?igual|misma tension)\b/.test(q))),
    ejes: { superior: (q) => { const x = arribaAbajo(q); return x && { tramo: mayor(x.superior, x.inferior) }; }, inferior: (q) => { const x = arribaAbajo(q); return x && { tramo: mayor(x.superior, x.inferior) === x.superior ? x.inferior : x.superior }; } },
    dice: (v, e, q) => `${v.m} en vertical, como mínimo, con la línea de ${kilovoltios(e.superior)} arriba y la de ${e.inferior === 'comunicaciones' ? e.inferior : kilovoltios(e.inferior)} abajo.${((x) => (x && mayor(x.superior, x.inferior) !== x.superior ? ' La norma solo trae la de mayor tensión por encima.' : ''))(arribaAbajo(q))}`
  },
  '3.10.4.a': {
    medio: (q) => /\bhorizontal\w*/.test(q),
    habla: (q) => (LINEA.test(q) || /\b(?:fases|kv|13[.,]2|34[.,]5)\b/.test(q)) && (/\b(?:horizontal\w*|plana)\b/.test(q) && (MISMO_POSTE.test(q) || /\b(?:cruz|cruceta) de(?:l| un| el) poste\b/.test(q)) || /\b(?:separacion|distancia|separad\w+|cuant\w+|centimetros)\b.*\b(?:entre (?:las |los |dos )?(?:fases|conductores|lineas|cables|alambres))\b.*\b(?:cruceta|poste|estructura|apoyo)\b/.test(q) && !/\b(?:vertical\w*|arriba|abajo|encima|debajo|niveles?)\b/.test(q)) && !/\b(?:bandejas?|tub\w+|tableros?)\b/.test(q),
    ejes: { circuito: (q) => primera(q, [['ferrea', TREN], ['diferente', /\b(?:diferentes?|distintos?|otro) circuitos?\b|\b(?:redes|lineas) (?:diferentes|distintas)\b|\bdos circuitos\b|\bcircuitos (?:diferentes|distintos)\b/], ['mismo', /\b(?:mism[oa]|un) (?:circuito|red|linea)\b|\bentre (?:las )?fases\b/], ['comunicacion', COMUNICACIONES]]), kV: unaTension },
    dice: (v, e, q) => { const kV = tensiones(q)[0], n = kV && kV.desde === kV.hasta ? kV.desde : undefined, x = n === undefined ? undefined : v.cm.startsWith('30 más') ? 30 + (n - 8.7) : v.cm.startsWith('71,5') ? 71.5 + (n - 50) : undefined; return `${x === undefined ? v.cm : `${es(x)} cm`}${x === undefined ? '' : `, que son ${v.cm.replace(/ cm$/, '')}`}. Es la distancia horizontal mínima entre conductores ${e.circuito} en la misma estructura, con ${es(n ?? 0)} kV entre ellos.`.replace(', con 0 kV entre ellos', '').replace('entre conductores  en', 'entre conductores en'); }
  },
  '3.10.4.b': {
    medio: (q) => !/\bhorizontal\w*/.test(q) && /\b(?:vertical\w*|arriba|abajo|encima|debajo|niveles?)\b/.test(q),
    habla: (q) => LINEA.test(q) && (MISMO_POSTE.test(q) || /\b(?:arriba|abajo|debajo|vertical\w*)\b/.test(q) && !/\b(?:cruz\w+|cruce\w*|atravies\w+|atraves\w+|vanos?|lineas?)\b/.test(q) && !EDIFICIO.test(q) && !VIA.test(q) && !RIO.test(q) && !CAMPO.test(q) && !CANCHA.test(q) && !TREN.test(q)) && /\b(?:vertical\w*|arriba|abajo|encima|debajo|niveles?|separ\w+|distancia|cuant\w+)\b/.test(q) && !/\bhorizontal\w*/.test(q) && (tensiones(q).length === 2 || tensiones(q).length === 1 && COMUNICACIONES.test(q)) && !/\b(?:tub\w+|bandejas?|transformador\w*|que linea|cual (?:linea )?va)\b/.test(q),
    ejes: { superior: (q) => { const x = arribaAbajo(q); return x && { tramo: x.superior }; }, inferior: (q) => { const x = arribaAbajo(q); return x && { tramo: x.inferior }; } },
    dice: (v, e, q) => { if (v.m.startsWith('No permitido')) return `No se permite en la misma estructura: con ${e.inferior.toLowerCase().replace(/kv/g, 'kV') || 'esa tensión'} abajo, arriba no puede ir una tensión menor.`; const x = arribaAbajo(q), alReves = x?.supuesto && x.superior.hasta !== x.inferior.hasta && TABLAS.find((y) => y.id === '3.10.4.b')?.filas.find((f) => enRango(f.en.superior as Rango, x.inferior) && enRango(f.en.inferior as Rango, x.superior))?.valores.m.startsWith('No permitido') ? ' Al revés, con la de menor tensión arriba, no está permitido.' : ''; const t = tensiones(q), kV = Math.max(...t.map((x) => (x.desde === x.hasta ? x.desde : 0))), base = /^(0,[46]) más/.exec(v.m)?.[1]; return `${base && kV > 7.6 ? `${es(Number(base.replace(',', '.')) + 0.01 * (kV - 7.6))} m, que son ${v.m.replace(/ m$/, '')}` : v.m}. Es la distancia vertical mínima en la misma estructura, con ${e.inferior === 'comunicaciones' ? 'los cables de comunicaciones' : `los conductores de ${e.inferior.toLowerCase().replace(/kv/g, 'kV')}`} abajo.${alReves}`; }
  },
  '3.10.5.b': {
    medio: (q) => !DC.test(q) && !PROFANO.test(q) && ACERCARSE.test(q) && ALGUIEN.test(q) && !/\bcompetentes?\b/.test(q) && !/\b(?:pared|cerramiento|cercad\w+|bil|servidumbre|altura|postes?|(?:la|una) cerca|puentes?|entre (?:los |dos )?(?:cables|conductores|lineas))\b/.test(q),
    habla: (q) => !DC.test(q) && (PIEZA.test(q) && tensiones(q).length === 1 && ACERCARSE.test(q) || /\b(?:limites? de aproximacion|(?:aproximacion|zona) (?:segur\w+|restringid\w+)|(?:fij[ao]s?|moviles|movil) expuest[ao]s?|trabajo restringido)\b/.test(q) && (tensiones(q).length > 0 || q.split(/\s+/).length < 13) || EQUIPO.test(q) && /\b(?:energizad\w+|vivas?|vivos?|activas?|con tension|prendid\w+)\b/.test(q) && /\b(?:acerc\w+|distancia|cerca|arrim\w+|que tan)\b/.test(q)) && !/\b(?:pared|cerramiento|bil|analisis de riesgos?|nivel de riesgo)\b/.test(q) && (!/\bsubestacion\w*/.test(q) || /\bexpuest[ao]s?\b|\baproximacion\b|\brestringid\w+/.test(q)),
    ejes: { kV: unaTension }, columnas: (q) => (/\brestringid\w+/.test(q) ? ['restringida'] : /\bmov(?:il\w*|ibles?)\b/.test(q) ? ['movil'] : /\bfij[ao]s?\b/.test(q) ? ['fija'] : []),
    dice: (v, e) => limites(v, e.kV, 'corriente alterna')
  },
  '3.10.5.c': {
    medio: (q) => DC.test(q) && !PROFANO.test(q) && ACERCARSE.test(q) && ALGUIEN.test(q),
    habla: (q) => DC.test(q) && (/\b(?:limites? de aproximacion|(?:aproximacion|zona) (?:segur\w+|restringid\w+)|(?:fij[ao]s?|moviles|movil) expuest[ao]s?|trabajo restringido)\b/.test(q) || /\b(?:energizad\w+|vivas?|vivos?|activas?|con tension)\b/.test(q) && /\b(?:acerc\w+|distancia|cerca|arrim\w+|que tan)\b/.test(q)),
    ejes: { kV: unaTension }, columnas: (q) => (/\brestringid\w+/.test(q) ? ['restringida'] : /\bmov(?:il\w*|ibles?)\b/.test(q) ? ['movil'] : /\bfij[ao]s?\b/.test(q) ? ['fija'] : []),
    dice: (v, e) => limites(v, e.kV, 'corriente continua')
  },
  '3.11.1.a': {
    habla: (q) => /\b(?:campos? (?:electr\w+|magnet\w+)|electromagnetic\w+|microteslas?|flujo magnetico)\b/.test(q) && /\b(?:limite\w*|maxim\w+|cuant\w+|permit\w+|exposicion|expuest\w+|valor\w*|aguant\w+)\b/.test(q) && !/\b(?:medir|medicion\w*|como se mide|calcul\w+|quien (?:debe|mide|hace|tiene|puede)|equipos? (?:de medi\w+|para medir|se usa\w*)|que equipo\w*|altura)\b/.test(q),
    ejes: { quien: (q) => cual(q, [['publico', /\b(?:publico|gente|vecin\w+|personas? (?:en general|comun\w*)|casas?|habitantes?|residencial\w*|personas que (?:pas|viv|transit)\w+)\b/], ['ocupacional', /\b(?:ocupacional\w*|trabajador\w*|trabaj\w+|ocho horas|operari\w+|jornada)\b/]]) },
    columnas: (q) => { const m = /\b(?:magnetic\w+|microteslas?|flujo)\b/.test(q), e = /\bcampo electrico\b|\bkv\/m\b/.test(q); return m === e ? [] : m ? ['flujo'] : ['campo']; },
    dice: (v, e) => `${[v.campo && `${v.campo} de campo eléctrico`, v.flujo && `${v.flujo} de flujo magnético`].filter(Boolean).join(' y ')}, como máximo. Es el límite de exposición ${e.quien}.`
  },
  '3.12.1.a': {
    medio: (q) => /\b(?:voltaje|voltios|tension)\b/.test(q) && /\b(?:toc\w+|contacto|agarr\w+|soport\w+|aguant\w+)\b/.test(q),
    habla: (q) => (/\b(?:tension|voltaje)\w* (?:maxim\w+ )?de contacto\b/.test(q) || /\bdespej\w+|\bfalla\b|\bdesconect\w+|\btard\w+|\bcort\w+|\btoc\w+/.test(q) && /\b(?:ms|milisegundos?|segundos?)\b/.test(q) && /\b(?:voltaje|voltios|tension)\b/.test(q)) && /\b(?:maxim\w+|admisible\w*|cuant\w+|permit\w+|soport\w+|aguant\w+|limite)\b/.test(q) && !/\b(?:que es (?:la |el |una? )?(?:tension|voltaje) de contacto|calcul\w+ la|medir|medicion|como se|corriente de)\b/.test(q),
    ejes: { ms: TIEMPO }, columnas: (q) => (/\b(?:ocupacional\w*|trabajador\w*|50 ?(?:kg|kilos)|ieee)\b/.test(q) ? ['ocupacional'] : /\b(?:publico|general|iec|comun|vecin\w+)\b|\b95 ?(?:%|por ciento)/.test(q) ? ['publico'] : []),
    dice: (v, e) => `Si la falla se despeja en ${e.ms.toLowerCase()}: ${[v.publico && `${v.publico} para el público en general`, v.ocupacional && `${v.ocupacional} para trabajadores (50 kg)`].filter(Boolean).join(' y ')}, como máximo.`
  },
  '3.12.2.2.a': {
    medio: (q) => LECTORES['3.12.2.2.a'].columnas!(q).length > 0,
    habla: (q) => /\b(?:constante\w*|kf|conductividad|temperatura de fusion|se (?:funde|funda|derrite|derrita)|(?:derretir|fundir)se|punto de fusion)\b/.test(q) && /\b(?:cobre|acero|aluminio|varillas?|alambres?|material\w*|soldadura)\b/.test(q),
    exige: ['material'], ejes: { material: (q) => primera(q, [['blando', /\bcobre blando\b/], ['varillacobre', /\bvarillas?\b.*\brecub\w+.*\bcobre\b/], ['varillainox', /\bvarillas?\b.*\binox\w*/], ['inox304', /\binox\w*|\b304\b/], ['galvanizada', /\bgalvaniz\w+|\bzinc\b/], ['varillacobre', /\bvarillas?\b.*\bcobre\b/], ['aceroal', /\bacero\b.*\baluminio\b/], ['acero40', /\bacero\b.*\bcobre\b.*\b40\b/], ['acero30', /\bacero\b.*\bcobre\b.*\b30\b/], ['acero1020', /\b1020\b/], ['al5005', /\b5005\b/], ['al6201', /\b6201\b/], ['aluminioec', /\baluminio\b/], ['exotermica', /\bexotermic\w+|\bcadweld\b/], ['mecanico', /\bconector mecanic\w+|\bmecanic\w+/], ['blando', /\bcobre blando\b/]]) ?? (/\bacero\b.*\bcobre\b/.test(q) ? { opciones: ['acero40', 'acero30'] } : /\bcobre\b/.test(q) ? { opciones: ['blando', 'exotermica', 'mecanico'] } : undefined) },
    columnas: (q) => (/\b(?:kf|constante\w*)\b/.test(q) ? ['kf'] : /\bconductividad\b/.test(q) ? ['conductividad'] : /\bfusion|fund(?:e|a|irse)\b|derr(?:ite|ita|etirse)\b/.test(q) ? ['tm'] : []),
    dice: (v, e) => `${e.material.replace(/\.$/, '')}: ${[v.kf && `KF = ${v.kf}`, v.conductividad && `conductividad de ${v.conductividad}`, v.tm && `Tm de ${v.tm}`].filter(Boolean).join(', ')}.`
  },
  '3.12.3.a': {
    medio: () => false,
    habla: (q) => (/\b(?:resistencia|ohmios?|ohms?)\b/.test(q) || /\bcuanto (?:debe|tiene que|puede|deberia) (?:dar|medir|marcar)(?:me)?\b/.test(q)) && (TIERRA.test(q) || /\b(?:pararrayos|rayos?)\b|\bmalla\b.*\bsubestacion/.test(q)) && /\b(?:maxim\w+|cuant\w+|limite|debe\w*|permit\w+|valor\w*|exige|pide|referencia|minim\w+|que resistencia)\b/.test(q) && !/\b(?:resistividad|medir|mide|medicion|metodo|separ\w+|cuantas varillas|terreno|suelo|dan|calcul\w+|aislamiento|\d+ varillas?|concreto|mecanica|poste|kgf|persona|cuerpo)\b/.test(q),
    ejes: { para: (q) => primera(q, [['rayos', /\b(?:rayos?|pararrayos|apantallamiento)\b/], ['electronicos', /\b(?:electronic\w+|computador\w*|servidor\w*|centro de datos|sensibles?|telecomunicacion\w*)\b/], ['estructura', /\b(?:torres?|torrecillas?|cable de guarda)\b/], ['at', /\b(?:alta tension|tension(?:es)? (?:muy )?altas?|altas? (?:o|y) (?:muy |extra ?)altas?|extra ?altas?|115|110|230|220 ?kv|220 kilo\w+|500)\b/], ['mt', /\b(?:media tension|subestacion\w*|13[.,]2|34[.,]5|transformador\w*)\b/], ['estructura', /\b(?:torres?|torrecillas?|postes?|estructuras?|cable de guarda)\b/], ['bt', /\b(?:casas?|viviendas?|acometidas?|baja tension|residencial\w*|apartamentos?|edificios?|neutro|local\w*|fincas?|bodegas?|oficinas?)\b/]]) },
    dice: (v, e) => `${v.ohm} como máximo. Es el valor de referencia para ${e.para.replace(/\.$/, '').toLowerCase()}.`
  },
  '3.12.6.a': {
    medio: (q) => /\b(?:cada|tiempo|frecuencia|plazo|cuantos anos)\b/.test(q) && TIERRA.test(q) && !/\b(?:equipos?|telurometro|hz|hertz)\b/.test(q),
    habla: (q) => !/\b(?:frecuencia minima|baja frecuencia|alta frecuencia|hz|hertz|telurometro|tensiones (?:en|de) )/.test(q) && /\b(?:cada cuant\w+|period\w+|frecuencia|(?:cuanto|que|maximo|cual es el) tiempo|tiempo (?:maximo|permitido)|(?:puede|puedo) (?:pasar|durar|estar|dejar) (?:de |sin )?|plazo|cuando (?:toca|hay|se)|cada (?:que|vez)|cuantos anos)\b/.test(q) && /\b(?:mantenimiento\w*|inspeccion\w*|revis\w+|medi\w+|mide\w*|mido|mirar|chequ\w+|verific\w+)\b/.test(q) && /\b(?:puestas? a tierra|polo a tierra|mallas?|sistema\w* de tierra|spt|la tierra|electrodos?|varillas?|(?:inspeccion\w*|medicion\w*)\b.*\bsistemas? criticos?)\b/.test(q),
    ejes: { nivel: (q) => primera(q, [['alta', /\b(?:altas?|altos|extra ?alt\w+|115|230|110|500)\b/], ['media', /\b(?:media tension|tension media|13[.,]2|34[.,]5|subestacion\w*)\b/], ['baja', /\b(?:baja|casas?|viviendas?|residencial\w*|edificios?|apartamentos?|local\w*|oficinas?)\b/]]) },
    columnas: (q) => (/\bcritic\w+/.test(q) ? ['critico'] : /\b(?:medir\w*|medicion\w*|mide\w*|mido)\b/.test(q) ? ['medicion'] : /\bvisual\w*/.test(q) ? ['visual'] : []),
    dice: (v, e) => `En ${e.nivel.toLowerCase()} tensión, ${[v.visual && `la inspección visual es cada ${v.visual}`, v.medicion && `la inspección visual con mediciones${v.visual ? ',' : ' es'} cada ${v.medicion}`, v.critico && `en sistemas críticos, la inspección visual con mediciones es cada ${v.critico}`].filter(Boolean).join('; ')}, como máximo.`
  },
  '3.13.1.3.2.a': {
    medio: (q) => LECTORES['3.13.1.3.2.a'].columnas!(q).length > 0 && /\b(?:rayos?|pararrayos|captador\w*|captacion|bajantes?|puntas?|descargas?)\b/.test(q),
    habla: (q) => (/\bterminal\w*|\bdiametro por hilo\b/.test(q) && LECTORES['3.13.1.3.2.a'].ejes.material(q) !== undefined && LECTORES['3.13.1.3.2.a'].ejes.forma(q) !== undefined || /\b(?:bajantes?|captacion|pararrayos|puntas?|franklin|captador\w*)\b/.test(q)) && /\b(?:calibre|area|seccion|diametro|espesor|gros\w+|grues\w+|medidas?|tamano|mm2?)\b/.test(q) && !/\b(?:separ\w+|distancia|altura)\b/.test(q),
    ejes: { material: (q) => primera(q, [['inoxidable', /\binox\w*/], ['galvanizado', /\bgalvaniz\w+|\bacero\b.*\bcobre\b/], /* La varilla de aluminio solo está en la fila de la aleación. */ ['aleacion', /\baleacion\w*|\bvarillas? (?:de|en) aluminio\b/], ['aluminio', /\baluminio\b/], ['bronce', /\bbronce\b/], ['cobre', /\bcobre\b/]]), forma: (q) => primera(q, [['cinta', /\b(?:cintas?|pletinas?|platinas?|flejes?)\b/], ['alambre', /\balambr\w+/], ['varilla', /\bvarillas?\b/], ['tubo', /\btubos?\b/], ['cable', /\b(?:cables?|hilos?)\b/], ['varilla', /\bpuntas?\b/]]) },
    columnas: (q) => (/\b(?:area|seccion|calibre|mm2)\b/.test(q) ? ['area'] : /\b(?:diametro|espesor|gros\w+|grues\w+)\b/.test(q) ? ['medida'] : []),
    dice: (v, e) => `${e.forma} de ${e.material.toLowerCase()}: ${[v.area && `${v.area} de área`, v.medida].filter(Boolean).join(' y ')}, como mínimo.`
  },
  '3.13.1.3.2.b': {
    habla: (q) => /\b(?:bajantes?|anillos?)\b/.test(q) && /\b(?:separ\w+|distancia|a cuant\w+|cada cuant\w+|entre (?:una|bajantes|ellas))\b/.test(q) && /\b(?:rayos?|pararrayos|bajantes?|npr|nivel de proteccion)\b/.test(q) && !/\b(?:gas|tub\w+(?! (?:de )?bajantes?)|agua|ventana|puerta)\b/.test(q),
    ejes: { npr: (q) => { const m = /\b(?:npr|nivel|clase)\b(?:(?! y )[^?.,]){0,45}?\b(iv|iii|ii|i|[1-4]|uno|dos|tres|cuatro)\b/.exec(q)?.[1]; return m ? { opciones: [{ i: 'I', 1: 'I', uno: 'I', ii: 'II', 2: 'II', dos: 'II', iii: 'III', 3: 'III', tres: 'III' }[m] ?? 'IV'] } : undefined; } }, dice: (v, e) => `${v.m} entre bajantes, y entre anillos, para un nivel de protección ${e.npr}.`
  },
  '3.15.6.a': { compara: true, medio: (q) => !DC.test(q) && !/\bpuentes?\b/.test(q) && !PROFANO.test(q) && EXPERTO.test(q) && ACERCARSE.test(q),
    habla: (q) => tensiones(q).length < 2 && !DC.test(q) && !PIEZA.test(q) && !/\b(?:zona restringida|caida|calibre|awg|vanos?|expuest\w+)\b/.test(q) && LINEA.test(q) && /\b(?:acerc\w+|distancia|cerca|arrim\w+|alejad\w+|que tan|a cuant\w+|cuanto minimo)\b/.test(q) && (EXPERTO.test(q.replace(PROFANO, ' ')) || /\b(?:persona|alguien|uno|yo|me (?:puedo|debo)|se puede acercar|acercar\w*)\b/.test(q)) && !PROFANO.test(q) && !EQUIPO.test(q.replace(/\blineas? \w+|\bequipos? de proteccion\b/g, ' ')) && !/\b(?:subestacion\w*|servidumbre|cercas? electric\w+|enterrad\w+|puesta a tierra|arbol\w*)\b/.test(q) && !EDIFICIO.test(q) && !RIO.test(q),
    ejes: { kV: unaTension }, dice: (v, e) => `Una persona competente que trabaja cerca de la línea guarda ${v.m} como mínimo, con ${kilovoltios(e.kV)}.`
  },
  '3.15.8.a': { compara: true, medio: (q) => PROFANO.test(q) && /\b(?:acerc\w+|distancia|cerca|arrim\w+|que tan|a cuant\w+|parar\w*|minim\w+)\b/.test(q),
    habla: (q) => tensiones(q).length < 2 && !PIEZA.test(q) && !/\b(?:caida|calibre|awg|vanos?|expuest\w+)\b/.test(q) && (LINEA.test(q) || EQUIPO.test(q) || PROFANO.test(q) && tensiones(q).length > 0) && (/\b(?:acerc\w+|distancia|cerca|arrim\w+|que tan|a cuant\w+)\b/.test(q) || PROFANO.test(q) && /\bminim\w+/.test(q)) && (PROFANO.test(q) || /\b(?:persona|alguien|uno|yo|me (?:puedo|debo)|se puede acercar|acercar\w*)\b/.test(q) && !EXPERTO.test(q)) && !/\b(?:subestacion\w*|servidumbre|cercas? electric\w+|enterrad\w+|puesta a tierra)\b/.test(q) && !RIO.test(q) && !CANCHA.test(q) && !/\bpuentes?\b/.test(q) && !VIA.test(q.replace(/\bpeaton\w*/g, ' ')) && !(EQUIPO.test(q) && !PROFANO.test(q)),
    ejes: { kV: unaTension }, dice: (v, e) => `Una persona no competente, como un ayudante o alguien del público, no se acerca a menos de ${v.m}. Es el valor para ${e.kV.toLowerCase().replace(/kv/g, 'kV').replace(/ v$/, ' V').replace('instalaciones menores a', 'instalaciones de menos de').replace(/^mayor o igual a/, 'tensiones desde').replace(' y menor a', ' hasta menos de')}.`
  },
  '3.17.3.a': {
    medio: (q) => /\b(?:kwh|energia|umbral)\b/.test(q) && !/\b(?:cuantas baterias|autonomia|inversor|descarga|profundidad)\b/.test(q),
    habla: (q) => /\b(?:baterias?|acumulador\w*|almacenamiento)\b/.test(q) && /\b(?:kwh|umbral|incendios?)\b/.test(q) && /\b(?:umbral|limite|desde (?:cuant|que)\w*|a partir|maxim\w+|cuant\w+|requisit\w+|aplica\w*)\b/.test(q) && !/\b(?:cuantas baterias|autonomia|necesito|banco de \d|dias|dimension\w+|inversor|descarga|profundidad)\b/.test(q),
    ejes: { bateria: (q) => primera(q.replace(/\b(?:no|ni|distint\w+ (?:de|a|al)|diferentes? (?:de|a|al)) (?:de )?(?:litio|plomo)(?:[- ]acido)?\b(?: (?:ni|o|y) (?:de )?(?:litio|plomo)(?:[- ]acido)?\b)?/g, ' '), [['litio', /\blitio\b|\blifepo4\b/], ['plomo', /\bplomo\b|\bagm\b|\bgel\b/], ['niquel', /\bniquel\b|\bnicd\b/], ['sodio', /\bsodio\b/], ['flujo', /\b(?:flujo|vanadio)\b/], ['otra', /\botr[ao]s?\b/]]) }, dice: (v, e) => `${v.kWh} para ${e.bateria.replace(/, todos los tipos/, '').toLowerCase()}. Desde esa energía se cumplen además los requisitos de la sección 1207.1 del International Fire Code.`
  },
  '3.17.6.2.a': {
    habla: (q) => DE_BANDEJA.test(q) && LLENADO.test(q.replace(/\bfondo solido\b/, 'area')) && !MONOPOLAR.test(q),
    exige: ['mm'], ejes: { mm: anchoDe }, columnas: (q) => { const c = { 1: 'escalera', 2: 'escalera2', 3: 'solido', 4: 'solido2' }[columnaDicha(q) ?? '']; return c ? [c] : /\bfondo solido\b/.test(q) ? ['solido', 'solido2'] : /\b(?:escalera|escalerilla|ventilad\w+)\b/.test(q) ? ['escalera', 'escalera2'] : []; },
    dice: () => ''
  },
  '3.17.6.2.b': { habla: (q) => DE_BANDEJA.test(q) && LLENADO.test(q) && !MULTI.test(MONOPOLAR.test(q) ? q.replace(/\bvarios conductores\b/, ' ') : q) && !/\bfondo solido\b/.test(q) && !['3', '4'].includes(columnaDicha(q) ?? ''), exige: ['mm'], ejes: { mm: anchoDe }, columnas: (q) => (columnaDicha(q) ? [`c${columnaDicha(q)}`] : []), dice: () => '' },
  '3.17.9.a': { compara: true,
    habla: (q) => !/\bsubestacion\w*/.test(q) && /\b(?:cerc[ao]s? (?:electric\w+|electrificad\w+)|cercado electric\w+)\b|\b(?:las?|una|el|los) cerc[ao]s?\b.*\b(?:circuitos? de distribucion|circuito de|la red)\b/.test(q) && (CUANTO.test(q) || /\bcerca de (?:la|una)\b/.test(q)) && (/\b(?:lineas?|red(?:es)?|kv|tension|13[.,]2|34[.,]5|circuitos?|postes?|tendidos?|conductores|cables? de (?:la )?(?:luz|calle|energia))\b/.test(q)) && !/\b(?:letrero\w*|aviso\w*|senal\w*|voltaje de la cerca)\b/.test(q),
    ejes: { kV: unaTension }, dice: (v, e) => `${v.m} como mínimo entre la cerca eléctrica y una red de ${e.kV.replace('> 1 y < 33', 'más de 1 kV y menos de 33').replace(/^< 1$/, 'menos de 1').replace('≥33', '33')} kV${e.kV === '≥33' ? ' o más' : ''}.`
  },
  '3.19.1.a': { compara: true, medio: (q) => /\b(?:anch\w+|franja|corredor|area que se deja|servidumbre)\b/.test(q),
    habla: (q) => /\b(?:servidumbre\w*|franja(?: de (?:seguridad|la linea))?|derecho de via|corredor de (?:la )?linea)\b/.test(q) && (/\b(?:ancho|anch\w+|cuant\w+|metros|mide|tamano|que tan)\b/.test(q) || tensiones(q).length > 0 && q.split(/\s+/).length < 13) && !/\b(?:pag\w+|arboles?|sembrar|construir|quien)\b/.test(q),
    ejes: { estructura: (q) => cual(q, [['torres', /\btorres?\b/], ['postes', /\bpostes?\b/]]), kV: (q) => { const x = tensiones(q); return x.length ? { tramo: x.reduce(mayor) } : undefined; }, circuitos: (q) => primera(q, [['2', /\b(?:doble circuito|dos circuitos|dos lineas|2 circuitos|circuito doble)\b/], ['1', /\b(?:un (?:solo )?circuito|1 circuito|circuito sencillo|sencillo)\b/]]) },
    dice: (v, e) => `${v.m} de ancho, como mínimo, en ${e.estructura.toLowerCase()}${e.kV && ` de ${/^\d+(?:[.,]\d+)? kV$/.test(e.kV) ? e.kV : `${e.kV} kV`}`}, con ${e.circuitos}.`
  },
  '3.22.1.a': { compara: true, medio: (q) => /\b(?:cerramiento|encerramiento|cercad\w+|muros?|mallas?|rejas?|(?:la|una) cerca|cercos?)\b/.test(q) && !/\b(?:bil|paredes?|puesta a tierra)\b/.test(q),
    habla: (q) => /\b(?:subestacion\w*|patio)\b/.test(q) && /\b(?:mallas?|cerramiento\w*|cercos?|cercad\w+|(?:la|una|las|esa) cercas?|rejas?|encerramiento\w*|reja\w*|mur(?:o|ete)s?|(?:muro|murete|malla|reja) o cerca)\b/.test(q) && CUANTO.test(q) && !/\b(?:puesta a tierra|pared|altura (?:de|del|minima de) (?:la |el )?(?:malla|cerramiento|cerca|cerco|muro)|tension de paso|resistencia|que alto|que tan alt\w+|voltios a tierra|v a tierra|kv a tierra)\b/.test(q),
    ejes: { kV: unaTension }, dice: (v, e) => `${v.m} como mínimo entre el cerramiento y las partes energizadas, con ${kilovoltios(e.kV)}. Es la dimensión «R».`
  },
  '3.22.1.b': { compara: true, medio: (q) => /\bpared(?:es)?\b/.test(q) && !/\bbil\b/.test(q),
    habla: (q) => /\b(?:subestacion\w*|media tension|\d+ ?kv|encerramiento|tension a tierra)\b/.test(q) && (/\bpared(?:es)?\b/.test(q) || /\bmuros?\b/.test(q) && /\b(?:v|voltios?|kv) a tierra\b/.test(q)) && /\b(?:energizad\w+|vivas?|activas?|subestacion\w*)\b/.test(q) && CUANTO.test(q) && !/\blineas?\b/.test(q),
    ejes: { V: (q) => { const t = tensiones(q)[0]; return t && { tramo: { desde: t.desde * 1000, hasta: t.hasta * 1000, dicho: t.dicho } }; } }, dice: (v, e) => `${v.m} como mínimo entre la pared y las partes energizadas, para ${e.V.toLowerCase()} V a tierra.`
  },
  '3.22.1.c': {
    medio: (q) => /\b(?:bil|aislamiento)\b/.test(q),
    habla: (q) => (/\b(?:bil|nivel basico de aislamiento)\b/.test(q) || /\bsubestacion\w*/.test(q) && (tensiones(q).some((t) => t.desde > 600) || /\biec\b/.test(q) && /\ben el aire\b/.test(q))) && (CUANTO.test(q) || /\b(?:cuanto mide|valor basico|zona de trabajo)\b/.test(q)), ejes: { bil: (q) => { const t = tensiones(q)[0] ?? undefined, m = /\bbil (?:de )?(\d+(?:\.\d{3})?)\b/.exec(q); return m ? { tramo: punto(num(m[1]), `${m[1]} kV`) } : t && { tramo: t }; } },
    columnas: (q) => (/\bhorizontal\w*/.test(q) ? ['horizontal'] : /\bvertical\w*/.test(q) ? ['vertical'] : /\bvalor basico\b/.test(q) ? ['basico'] : /\biec\b/.test(q) ? ['iec'] : /\b(?:circul\w+|camin\w+|(?:bajo|debajo de) (?:las )?conexion\w*)\b/.test(q) ? ['conexiones'] : []),
    dice: (v, e) => `Para un BIL de ${e.bil.replace(/ ?kV$/i, '')} kV: ${[v.iec && `${v.iec} según IEC`, v.basico && `valor básico de ${v.basico}`, v.conexiones && `circulación bajo conexiones, ${v.conexiones}`, v.horizontal && `zona de trabajo horizontal, ${v.horizontal}`, v.vertical && `zona de trabajo vertical, ${v.vertical}`].filter((x) => x && !x.includes('(*)')).join('; ') || 'la tabla no fija ese valor'}.`
  },
  '3.23.3.a': {
    habla: (q) => (/\bpostes?\b/.test(q) || /\bpes[ao]\b/.test(q) && /\bkva\b/.test(q)) && /\b(?:transformador\w*|trafos?)\b/.test(q) && /\b(?:resistencia|rotura|carga|kgf|aguant\w+|capacidad|soport\w+|pes[oa]\w*|que (?:tipo de )?poste|fuerte)\b/.test(q) && !/\b(?:puesta a tierra|dps|altura|distancia|veces|fijacion|abrazadera\w*|herraje\w*|rural\w*|caserio\w*)\b/.test(q),
    ejes: { kVA: (q) => medida(q, 'kva', 1, ' kVA') ?? (() => { const m = /\b(?:transformador|trafo)\w* (?:de )?(\d+(?:[.,]\d+)?)\b/.exec(q); return m ? { tramo: punto(num(m[1]), `${m[1]} kVA`) } : undefined; })() },
    columnas: (q) => (/\bpes[oa]\w*/.test(q) && !/\b(?:rotura|resistencia|poste\w* (?:de|para))\b/.test(q) ? ['peso'] : /\bpeso maxim\w+/.test(q) ? ['peso', 'rotura'] : /\b(?:rotura|resistencia|aguant\w+|que (?:tipo de )?poste|carga)\b/.test(q) ? ['rotura'] : []),
    dice: (v, e) => `Para un transformador de potencia ${e.kVA.toLowerCase().replace(/kva/g, 'kVA')}: ${[v.rotura && `el poste tiene una carga de rotura ${v.rotura.toLowerCase()}`, v.peso && `el transformador pesa ${v.peso.toLowerCase().replace('menor 800', 'menos de 800').replace('menor a', 'menos de')}`].filter(Boolean).join(' y ')}.`
  },
  '3.28.4.7.a': {
    medio: (q) => /\btemperatura\w*/.test(q),
    habla: (q) => /\b(?:temperatura\w*|calent\w+|grados|calient\w+)\b/.test(q) && /\b(?:manijas?|palancas?|perillas?|boton\w*|toc\w+|superficies?|partes? (?:no )?metalic\w+|carcasas?|partes? accesibles?|control manual|manubrio\w*)\b/.test(q) && /\b(?:maxim\w+|cuant\w+|limite|hasta|permit\w+|que temperatura|puede)\b/.test(q) && !/\b(?:toma\w*|conductor\w*|ambiente|agua|ducha\w*)\b/.test(q) && (!/\bcable\w*/.test(q) || /\b(?:tablero|cuadro|gabinete|equipo)\b/.test(q)),
    ejes: { parte: (q) => primera(q, [['control', /\b(?:manijas?|palancas?|perillas?|boton\w*|control(?:es)? manual\w*|manubrio\w*|mandos?|selector\w*|pulsador\w*)\b(?!.*\bno (?:es|son|esta\w*|se) )/], ['tocar', /\bno se tocan? con las? manos?\b.*\b(?:pero|aunque|sino)\b.*\bto(?:c|qu)\w+/], ['no', /\binaccesibles?\b|\bno (?:(?!pero\b|aunque\b|mas\b|sino\b|tomad|agarr|cog)\w+ ){1,6}to(?:c|qu)\w+/], ['tocar', /\bno (?:\w+ ){0,5}(?:tomad\w+|agarr\w+|cog\w+)|\btoc\w+|\bcontacto accidental/], ['control', /\b(?:manijas?|palancas?|perillas?|boton\w*|control manual|manubrio\w*|mando\w*)\b/]]), material: (q) => primera(q, [['nometal', /\b(?:(?:no|sin) (?:es |son |ser |que sea\w* |sea\w* |esta\w* |de )?(?:hech\w+ )?(?:de )?(?:un )?(?:material )?metal\w*|plastic\w+|aislante\w*|baquelita)\b/], ['metal', /\b(?:metal\w*|acero|aluminio|lamina)\b/]]) },
    dice: (v, e) => `${v.C} como máximo, en partes ${e.material.toLowerCase().replace('metálicos', 'metálicas')} (${e.parte.replace(/\.$/, '').toLowerCase()}).`
  }
};

const minuscula = (t: string) => t.replace(/^\p{Lu}(?=\p{Ll}|\s)/u, (x) => x.toLowerCase());
const kilovoltios = (r: string) => (r === '' ? 'cualquier tensión' : r === '<1' ? 'menos de 1 kV' : r === 'comunicaciones' ? 'comunicaciones' : /k?V/.test(r) ? r : `${r} kV`);
const limites = (v: Record<string, string>, kV: string, c: string) => `Entre ${kV.replace(/ [–-] /, ' y ')} en ${c}: ${[v.movil && `${v.movil} si la parte expuesta se mueve`, v.fija && `${v.fija} si es fija`, v.restringida && `el límite de aproximación restringida es ${v.restringida}`].filter(Boolean).join(', ').replace(/, el límite/, ' y el límite')}. Los dos primeros son el límite de aproximación seguro.`.replace(v.movil && v.fija ? '' : / Los dos primeros.*$/, v.movil && v.fija ? '' : v.restringida && !v.movil ? '' : ' Es el límite de aproximación seguro.');

const enRango = (r: Rango, t: Tramo) => ('length' in r ? r.some((x) => x >= t.desde * 0.999 && x <= t.hasta * 1.001) : t.hasta >= (r.desde ?? -Infinity) && t.desde <= (r.hasta ?? Infinity));
const centro = (r: Rango) => ('length' in r ? r.reduce((a, b) => a + b, 0) / r.length : r.desde !== undefined && r.hasta !== undefined ? (r.desde + r.hasta) / 2 : r.desde ?? r.hasta ?? 0);
function conUnidad(v: string, c: Columna): string {
  if (!v || !c.unidad || !/\d/.test(v) || !/\d$/.test(v) && /[a-zA-Z)]$/.test(v)) return v;
  return `${v} ${v === '1' && c.unidad === 'años' ? 'año' : c.unidad}`;
}

/** Los nombres de los ejes de una fila, como los escribe la norma. */
function nombres(t: Tabla, f: Fila): Record<string, string> {
  return Object.fromEntries(t.ejes.map((e) => { const v = f.en[e.clave]; return [e.clave, (f.rotulos?.[e.clave] && rotulo(f.rotulos[e.clave])) ?? (typeof v === 'string' ? e.opciones?.find((o) => o.id === v)?.nombre ?? v : '')]; }));
}
/** «13,8/13,2/11,4/7,6 kV: 2,3 m»: una fila en una línea, con los ejes que hagan falta. */
export function renglon(t: Tabla, f: Fila, columnas: readonly Columna[], ejes: readonly Eje[] = t.ejes): string {
  const n = nombres(t, f), en = ejes.map((e) => (e.unidad ? (/[a-zA-Z]{1,3}$|^</.test(n[e.clave]) && !/^</.test(n[e.clave]) ? n[e.clave] : `${n[e.clave]} ${e.unidad}`) : n[e.clave].replace(/\.$/, ''))).join(', ');
  const val = columnas.filter((c) => f.valores[c.clave]).map((c) => `${columnas.length > 1 ? `${minuscula(c.nombre)}: ` : ''}${conUnidad(f.valores[c.clave], c)}`).join('; ');
  return `${en}: ${val}`;
}

/** Lo que dice una tabla de una pregunta: sus filas, las columnas que se preguntan y la respuesta escrita. */
export function leerTabla(t: Tabla, pregunta: string, previos: Record<string, Leido> = {}): RespuestaTabla {
  const q = llano(pregunta), l = LECTORES[t.id], leidos = Object.fromEntries(t.ejes.map((e) => [e.clave, (q ? l.ejes[e.clave]?.(q) : undefined) ?? previos[e.clave]]));
  const cumple = (f: Fila, sin?: string) => t.ejes.every((e) => { const d = leidos[e.clave], v = f.en[e.clave]; return e.clave === sin || !d || ('opciones' in d ? d.opciones.includes(v as string) : enRango(v as Rango, d.tramo)); });
  const pedidas = l.columnas?.(q) ?? [], columnas = pedidas.length ? t.columnas.filter((c) => pedidas.includes(c.clave)) : [...t.columnas];
  let filas = t.filas.filter((f) => cumple(f)), fuera: string | undefined, ejeFuera: string | undefined;
  if (!filas.length) {
    // La tensión que dijo no está: las de al lado, sin interpolar.
    for (const e of t.ejes) {
      const d = leidos[e.clave], cerca = t.filas.filter((f) => cumple(f, e.clave));
      if (!d || !('tramo' in d) || !cerca.length) continue;
      const x = (d.tramo.desde + d.tramo.hasta) / 2, orden = [...new Set(cerca.map((f) => centro(f.en[e.clave] as Rango)))].sort((a, b) => a - b), abajo = orden.filter((v) => v < x).pop(), arriba = orden.find((v) => v > x);
      filas = cerca.filter((f) => [abajo, arriba].includes(centro(f.en[e.clave] as Rango)));
      fuera = d.tramo.dicho;
      ejeFuera = e.clave;
      break;
    }
  }
  const clave = (f: Fila) => columnas.map((c) => f.valores[c.clave]).join('|');
  const faltan = t.ejes.filter((e) => { const vistos = new Map<string, Set<string>>(); for (const f of filas) { const otros = JSON.stringify(t.ejes.filter((x) => x !== e).map((x) => f.en[x.clave])); vistos.set(otros, (vistos.get(otros) ?? new Set()).add(clave(f))); } return [...vistos.values()].some((s) => s.size > 1); });
  const valores = (f: Fila) => Object.fromEntries(columnas.map((c) => [c.clave, conUnidad(f.valores[c.clave], c)]).filter(([, v]) => v));
  /** En la respuesta va la tensión que dijo la persona («13,2 kV») y no el grupo de la fila. Un eje que no cambia el valor queda vacío: no se dice «con dos circuitos» si con uno es igual. */
  const enRespuesta = (f: Fila) => Object.fromEntries(Object.entries(nombres(t, f)).map(([k, v]) => {
    const d = leidos[k], r = f.en[k], varias = new Set(filas.map((g) => JSON.stringify(g.en[k]))).size;
    if (varias > 1) return [k, varias === 2 && t.ejes.find((e) => e.clave === k)?.opciones ? [...new Set(filas.map((g) => nombres(t, g)[k]))].join(' o ') : ''];
    return [k, d && 'tramo' in d && d.tramo.desde === d.tramo.hasta && Array.isArray(r) && d.tramo.dicho !== 'comunicaciones' ? d.tramo.dicho : v];
  }));
  /** «¿Se puede construir a 2 metros?»: además del valor, si la medida que dijo alcanza. */
  const alcanza = (f: Fila): string => {
    const min = l.compara && t.columnas.length === 1 ? Number(/^\d+(?:,\d+)?$/.exec(f.valores.m ?? '')?.[0].replace(',', '.')) : NaN, dio = Number.isNaN(min) ? undefined : metrosDichos(q.replace(DE_ALTO, ' '));
    return dio === undefined || !/\b(?:puede\w*|puedo|bien|cumpl\w+|sirve|alcanz\w+|permit\w+|esta mal|legal|vale|problema)\b/.test(q) ? '' : dio < min - 1e-9 ? `No cumple: ${es(dio)} m es menos que lo exigido. Son ` : `Sí cumple: ${es(dio)} m alcanzan. Son `;
  };
  const una = (f: Fila) => alcanza(f) + l.dice(valores(f), enRespuesta(f), q, f) || `${renglon(t, f, columnas)}.`;
  const distintas = filas.filter((f, i) => filas.findIndex((g) => clave(g) === clave(f)) === i);
  const cita = `(RETIE ${t.numeral}, Tabla ${t.id})`;
  const resumen = t.ejes.some((e) => leidos[e.clave]) ? undefined : l.resumen?.(pedidas);
  let texto: string;
  if (resumen) texto = `${resumen} ${cita}.`;
  else if (fuera !== undefined) texto = `La tabla no trae ${fuera}. Trae ${filas.map((f) => renglon(t, f, columnas, t.ejes.filter((e) => e.clave === ejeFuera || new Set(filas.map((g) => JSON.stringify(g.en[e.clave]))).size > 1))).join('; y ')}. ${filas.length > 1 ? 'El RETIE no da un valor intermedio' : 'Fuera de eso no da valor'} ${cita}.`;
  else if (distintas.length === 1) texto = `${una(filas[0]).replace(/\.$/, '')} ${cita}.`;
  else {
    const ejes = t.ejes.filter((e) => new Set(filas.map((f) => nombres(t, f)[e.clave])).size > 1);
    texto = `Depende ${ejes.length === 1 && ejes[0].opciones ? 'del caso' : `de la ${ejes.map((e) => minuscula(e.nombre)).join(' y ')}`.replace('de la tiempo', 'del tiempo').replace('de la ancho', 'del ancho').replace('de la diámetro', 'del diámetro').replace('de la conductores', 'de los conductores')} ${cita}:\n${filas.slice(0, 10).map((f) => `- ${renglon(t, f, columnas, ejes)}`).join('\n')}${filas.length > 10 ? '\nLa tabla completa está abajo.' : ''}`;
  }
  return { tabla: t, filas, columnas, texto, leidos, faltan, ...(fuera === undefined ? {} : { fuera }) };
}

/** Las que se contestan juntas cuando la pregunta no dice de cuál habla: persona competente o no, cruce o mismo poste, cable de varios conductores o de uno. */
const JUNTAS = ['3.15.6.a 3.15.8.a', '3.10.3.a 3.10.4.b', '3.17.6.2.a 3.17.6.2.b'];

/** Preguntan por una persona, un porqué, un procedimiento o una cuenta, y no por un valor publicado. */
const OTRA_COSA = /\b(?:quien(?:es)?(?! (?:esta|este|no|sea|trabaj|toc|maneja|lo toque))|por que(?! colou?r)|para que sirven?|(?<!, )como (?:se |lo |la )?(?:mid\w+|calcul\w+|hac\w+|hag\w+|instal\w+|conect\w+|pued\w+)|como (?:mido|calculo|hago)|que (?:pasa|sucede|ocurre) si|me (?:da|dan|sale)\b(?! eso\b| (?:la|el) (?:norma|retie|tabla|columna))|tension(?:es)? de paso|que documento\w*|multa\w*|sancion\w*|que norma)\b/;

const CAMPO_ELECTRICO = /\bcampos? (?:electric\w+|magnetic\w+|electromagnetic\w+)\b/;
/** Lo que contestan las tablas del RETIE, o nada si la pregunta no es de una tabla. Más de una solo cuando hablan de lo mismo para personas distintas. */
export function consultarTablas(pregunta: string): RespuestaTabla[] {
  // «Para no poner en riesgo a la gente» no dice quién se acerca.
  const q = llano(pregunta).replace(/,? y por que\s*\?*\s*$/, '').replace(/\b(?:riesgo|peligro)s? (?:a|para) (?:la|las|el) (?:gente|personas|publico)\b/, ' '), son = OTRA_COSA.test(q) && !(/\briesgo\b/.test(q) && /\bquien\b.*\b(?:aprueb\w+|autoriz\w+|firm\w+|luz verde|visto bueno)\b/.test(q)) ? [] : TABLAS.filter((t) => (t.id === '3.11.1.a' || !CAMPO_ELECTRICO.test(q)) && LECTORES[t.id]?.habla(q) && (LECTORES[t.id].exige ?? []).every((k) => LECTORES[t.id].ejes[k](q)));
  const juntas = son.length === 2 && JUNTAS.includes(son.map((t) => t.id).join(' '));
  // Si dos tablas usan las mismas palabras, contesta la única de la que se dijeron los datos.
  const dice = son.length > 1 && !juntas ? son.map((t) => cuantoDice(leerTabla(t, pregunta))) : [], una = dice.filter((x) => x === 'todo').length === 1 && dice.every((x) => x !== 'parte') ? [son[dice.indexOf('todo')]] : son;
  if (una.length !== 1 && !juntas) return [];
  const r = una.map((t) => leerTabla(t, pregunta)).map((x) => enLaOtraCorriente(x, pregunta, q));
  // Una pregunta larga de la que no se entendió ningún dato habla de otra cosa.
  if (q.split(/\s+/).length > 16 && r.every((x) => !Object.values(x.leidos).some(Boolean))) return [];
  return r.every((x) => x.filas.length && x.filas.some((f) => x.columnas.some((c) => f.valores[c.clave]))) ? conLaDelTrabajador(r, pregunta, q) : [];
}

/** Dos tablas le hablan a quien trabaja cerca de algo energizado: los límites de aproximación (3.10.5.b) y la distancia de la persona competente (3.15.6.a). Sus valores no son iguales, así que
 * si no se sabe cuál piden se dan las dos. */
function conLaDelTrabajador(r: RespuestaTabla[], pregunta: string, q: string): RespuestaTabla[] {
  if (r.length === 1 && r[0].tabla.id === '3.15.6.a' && /\b(?:energizad\w+|limites?|sin barreras?|no (?:hay|tiene) barreras?)\b/.test(q)) {
    const limite = leerTabla(TABLAS.find((t) => t.id === '3.10.5.b')!, pregunta);
    return limite.fuera !== undefined || cuantoDice(limite) !== 'todo' ? r : [...r, limite];
  }
  if (r.length !== 1 || r[0].tabla.id !== '3.10.5.b' || !EXPERTO.test(q) || PROFANO.test(q) || PIEZA.test(q) || /\b(?:aproximacion|expuest\w+|restringid\w+|movil\w*|fij[ao]s?)\b/.test(q)) return r;
  const x = leerTabla(TABLAS.find((t) => t.id === '3.15.6.a')!, pregunta);
  return x.fuera !== undefined || cuantoDice(x) !== 'todo' ? r : r[0].fuera === undefined ? [x, ...r] : [x];
}

/** «620 kV» solo está en la tabla de corriente continua: si no se dijo cuál corriente, contesta la que lo trae. */
function enLaOtraCorriente(r: RespuestaTabla, pregunta: string, q: string): RespuestaTabla {
  const otra = r.fuera && !DC.test(q) && !/\balterna\b/.test(q) && r.tabla.id === '3.10.5.b' && tensiones(q)[0]?.desde > 550 ? TABLAS.find((t) => t.id === '3.10.5.c') : undefined, x = otra && leerTabla(otra, pregunta);
  return x && !x.fuera ? x : r;
}

/** Cuánto dice la pregunta de lo que la tabla necesita. Si no dice nada, puede hablar de otra cosa con las mismas palabras. */
export function cuantoDice(r: RespuestaTabla): 'todo' | 'parte' | 'nada' {
  const n = r.tabla.ejes.filter((e) => r.leidos[e.clave]).length;
  return n === r.tabla.ejes.length ? 'todo' : n ? 'parte' : 'nada';
}

/** Cuando las reglas no reconocen la pregunta pero el buscador trae el artículo: la tabla de ese artículo contesta si la pregunta dice todos sus datos y sale un solo valor. */
export function tablaDelArticulo(pregunta: string, numerales: readonly string[]): RespuestaTabla[] {
  const q = llano(pregunta);
  if (OTRA_COSA.test(q) && !/\briesgo\b/.test(q) || !/\b(?:cuant\w+|que|cual\w*|minim\w+|maxim\w+|como)\b/.test(q)) return [];
  for (const numeral of numerales) {
    const r = TABLAS.filter((t) => t.numeral === numeral && LECTORES[t.id]?.medio?.(q) && (t.id === '3.11.1.a' || !CAMPO_ELECTRICO.test(q))).map((t) => leerTabla(t, pregunta)).filter((x) => cuantoDice(x) === 'todo' && x.fuera === undefined && x.filas.length > 0 && !x.texto.startsWith('Depende') && x.filas.some((f) => x.columnas.some((c) => f.valores[c.clave])));
    if (r.length === 1) return conLaDelTrabajador(r, pregunta, q);
    if (r.length) return [];
  }
  return [];
}

export const nombreEje = (t: Tabla, f: Fila, eje: string): string => nombres(t, f)[eje].replace(/\.$/, '');
/** Las filas para mostrar: las que responden y las que solo cambian en un dato numérico (las otras tensiones del mismo caso). Los ejes que no cambian no van en la tabla. */
export function vecinas(r: RespuestaTabla, maximo = 14): { filas: Fila[]; ejes: readonly Eje[] } {
  const { tabla: t } = r, fijos = t.ejes.filter((e) => e.opciones), igual = (f: Fila) => r.filas.some((g) => fijos.every((e) => f.en[e.clave] === g.en[e.clave]));
  const posibles = t.filas.filter(igual), filas = (posibles.length > maximo && r.filas.length <= maximo ? r.filas : posibles).slice(0, 24);
  const ejes = t.ejes.filter((e) => new Set(filas.map((f) => JSON.stringify(f.en[e.clave]))).size > 1);
  return { filas, ejes: ejes.length ? ejes : t.ejes };
}

/** «¿Y para 34,5?», después de una respuesta de tabla: la misma tabla con lo que cambió. Nada si la pregunta nueva no dice ningún dato de esa tabla. */
export function seguirTabla(antes: RespuestaTabla, pregunta: string): RespuestaTabla | undefined {
  const q = llano(pregunta), l = LECTORES[antes.tabla.id];
  // Un eje que siempre contesta algo («ventana» si no se dice otra cosa) no cuenta como dicho.
  const nuevos = Object.fromEntries(antes.tabla.ejes.map((e) => [e.clave, l.ejes[e.clave]?.(q)] as const).filter(([k, v]) => v && JSON.stringify(v) !== JSON.stringify(l.ejes[k]?.(''))));
  if (!Object.keys(nuevos).length || q.split(/\s+/).length > 9) return undefined;
  const previos = { ...antes.leidos, ...nuevos }, r = leerTabla(antes.tabla, '', previos);
  return r;
}

/** Las tablas de un artículo con un renglón por fila, para que el modelo las lea sin equivocarse. Si la pregunta dice cuál fila, va esa; si no, todas las que quepan. */
export function tablasDe(numeral: string, pregunta: string): { id: string; texto: string }[] {
  return TABLAS.filter((t) => t.numeral === numeral && LECTORES[t.id]).map((t) => {
    const r = leerTabla(t, pregunta), filas = r.filas.slice(0, 14);
    return { id: t.id, texto: `Tabla ${t.id}. ${t.titulo}${r.fuera ? ` (no trae ${r.fuera}; van las de al lado)` : r.filas.length < t.filas.length ? ' (solo lo que se pregunta)' : ''}:\n${filas.map((f) => renglon(t, f, r.columnas)).join('\n')}${(t.notas ?? []).map((n) => `\nNota: ${n}`).join('')}` };
  });
}
