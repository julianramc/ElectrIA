import { sinTildes } from '../consulta/raiz';

/** Los números de la IA. Un modelo pequeño los inventa sin darse cuenta, así que aquí se revisan los dos extremos: el dato que le pasa a un cálculo tiene que
 * haberlo dicho la persona (o haber salido de otra herramienta), y el número que escribe en su respuesta tiene que estar en lo que dieron las herramientas. */

const N = /\d+(?:[.,\u00a0 ]\d{3})+(?:,\d+)?(?!\d)|\d+(?:[.,]\d+)?/g;

/** «1.500» son mil quinientos y «1,5» uno y medio; «13.2» y «0.85» son decimales escritos a la inglesa. */
export function leerNumero(t: string): number {
  const s = t.replace(/[\u00a0 ]/g, '');
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(s) && !/^0\./.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(?:,\d{3}){2,}$/.test(s)) return Number(s.replace(/,/g, ''));
  return Number(s.replace(',', '.'));
}

/** Sin «un» ni «una»: «en un suelo de 100 Ω·m» no dice que algo mida 1. */
const PALABRAS: Record<string, number> = {
  dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100, mil: 1000,
  medio: 0.5, media: 0.5, doble: 2, par: 2, trifasico: 3, trifasica: 3, monofasico: 1, monofasica: 1, bifasico: 2, bifasica: 2
};

/** Las cifras de un texto. Los numerales de una norma (3.17.15) y los calibres 1/0 no son cantidades. */
export function numerosDe(texto: string): number[] {
  const limpio = texto.replace(/\d+(?:\.\d+){2,}/g, ' ').replace(/\b[1-4]\/0\b/g, ' ');
  return [...limpio.matchAll(N)].map((m) => leerNumero(m[0])).filter(Number.isFinite);
}

/** «De por medio», «media tensión»: ahí no hay una mitad. */
const SIN_CANTIDAD = /\b(?:de por|en|por) medio\b|\bmedio (?:ambiente|dia)\b|\bmedia tension\b/g;

/** Una pregunta pegada de otra parte trae marcas de formato, y «(ej.: 10 AWG, 30 A)» dice cómo quiere la respuesta y no es un dato. */
export const limpiarDicho = (t: string): string => t.replace(/\*+/g, '').replace(/\((?:ej|por ejemplo|p\. ?ej)\b[^)]*\)/gi, ' ')
  // «Vatos» y «kilowatio» son vatios. «630 kilovatios al mes» son kilovatios-hora: así se habla de la factura.
  .replace(/\bvatos\b/gi, 'vatios').replace(/\b(?:quilo|kilo)w?v?atio(s?)\b/gi, 'kilovatio$1').replace(/\b(?:kilovatios?|kilowatts?|kw)(?= (?:al|por|cada) mes\b| mensuales\b)/gi, 'kWh').trim();
export const numerosDichos = (texto: string): number[] => [...numerosDe(texto), ...sinTildes(texto).toLowerCase().replace(SIN_CANTIDAD, ' ').split(/[^a-zñ]+/).flatMap((p) => (p in PALABRAS ? [PALABRAS[p]] : []))];

const cerca = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/** Si un dato sale de lo que se dijo, tal cual o cambiado de unidad. El cambio depende del dato: una potencia puede pasar de 5.500 W a 5,5 kW y un factor de
 * 90 % a 0,9, pero una varilla no mide 1 m porque el suelo tenga 100 Ω·m. */
export function fueDicho(valor: number, dichos: readonly number[], clave = ''): boolean {
  const escalas = /_(?:[kM]?W|k?V|[kM]?VA|k?A|kWp|kWh\w*)$/.test(clave) ? [1, 1000, 1 / 1000] : /factor|eficiencia|porcentaje|_pct|fraccion/.test(clave) ? [1, 1 / 100, 100] : [1];
  return dichos.some((d) => escalas.some((k) => cerca(valor, d * k)));
}

/** Una cifra con la unidad que le puso la persona. Cada familia se mide en su unidad base: vatios, voltios, amperios, metros… */
export interface Medida { valor: number; familia: string; escala: number }
const HP_W = 745.7;
/** El vatio y el voltamperio van juntos: quien dice «una carga de 5 kVA» habla de lo mismo, y la tarjeta muestra con cuál se hizo la cuenta. */
const UNIDADES: [RegExp, string, number][] = [
  [/^(?:k|kilo)(?:wh|[vw]atios?[ -]?horas?)\b/i, 'energía', 1000], [/^wh\b/i, 'energía', 1],
  [/^(?:kwp?|kva|kilo[vw]atios?|kilowatts?|kilovoltamperios?)\b/i, 'potencia', 1000], [/^(?:MW|MVA)\b/, 'potencia', 1e6], [/^(?:wp?|va|[vw]atios?|watts?|voltamperios?)\b/i, 'potencia', 1], [/^(?:hp|caballos?)\b/i, 'potencia', HP_W],
  [/^(?:kv|kilovoltios?)\b/i, 'tensión', 1000], [/^(?:v|vac|vdc|voltios?|volts?)\b/i, 'tensión', 1],
  // «12 a 30 metros»: la «a» minúscula es una palabra, no amperios.
  [/^kA\b/, 'corriente', 1000], [/^(?:A|[aA]mp(?:s|erios?|eres?)?)\b/, 'corriente', 1],
  [/^(?:Ω|ohm(?:ios?|s)?)[ ·.*-]*(?:m|metros?)\b/i, 'resistividad', 1], [/^(?:Ω|ohm(?:ios?|s)?\b)/i, 'resistencia', 1],
  [/^km\b/i, 'longitud', 1000], [/^cm\b/i, 'longitud', 0.01], [/^mm\b(?!²|2)/i, 'longitud', 0.001], [/^(?:m|mts?|metros?)\b(?!²|2|³|3)/i, 'longitud', 1],
  [/^(?:°|º|grados?)/i, 'temperatura', 1]
];
export const medidasDe = (texto: string): Medida[] => [...texto.matchAll(N)].flatMap((m) => {
  const sigue = texto.slice(m.index + m[0].length).trimStart(), u = UNIDADES.find(([re]) => re.test(sigue));
  return u ? [{ valor: leerNumero(m[0]), familia: u[1], escala: u[2] }] : [];
});

const DE_CLAVE: Record<string, [string, number]> = {
  W: ['potencia', 1], kW: ['potencia', 1000], kWp: ['potencia', 1000], kVA: ['potencia', 1000], hp: ['potencia', HP_W], V: ['tensión', 1], kV: ['tensión', 1000], A: ['corriente', 1], kA: ['corriente', 1000],
  m: ['longitud', 1], ohm: ['resistencia', 1], ohm_m: ['resistividad', 1], C: ['temperatura', 1], kWh_mes: ['energía', 1000]
};
const UNIDAD_DE_CLAVE = /_(ohm_m|kWh_mes|kWp|kW|W|hp|kVA|kV|V|kA|A|ohm|m|C)$/;
/** El dato, en la unidad que pide el cálculo. Si la persona dijo «3500 W» y el modelo puso 3500 en kW, devuelve 3,5. Si esa cifra se dijo de otra cosa («240 V» puesto como
 * potencia), undefined: nadie dijo ese dato. */
export function enSuUnidad(valor: number, clave: string, medidas: readonly Medida[], dichos: readonly number[]): number | undefined {
  const u = DE_CLAVE[UNIDAD_DE_CLAVE.exec(clave)?.[1] ?? ''], iguales = medidas.filter((m) => cerca(m.valor, valor));
  if (!u || !iguales.length || iguales.some((m) => m.familia === u[0] && m.escala === u[1])) return valor;
  const otra = iguales.find((m) => m.familia === u[0]);
  if (otra) return Number((valor * otra.escala / u[1]).toPrecision(4));
  return dichos.filter((d) => cerca(d, valor)).length > iguales.length ? valor : undefined;
}

/** Lo que la persona sí dijo de la clase de un dato que el modelo dejó por fuera, sin lo que ya puso en otro: «6 lámparas de 20 W» para `potencia_W`. */
export function dichoPara(clave: string, medidas: readonly Medida[], datos: Record<string, unknown>): number[] {
  const de = (k: string) => DE_CLAVE[UNIDAD_DE_CLAVE.exec(k)?.[1] ?? ''], u = de(clave);
  if (!u) return [];
  const puestos = Object.entries(datos).flatMap(([k, v]) => (typeof v === 'number' && de(k)?.[0] === u[0] ? [v * de(k)[1]] : []));
  return [...new Set(medidas.filter((m) => m.familia === u[0]).map((m) => m.valor * m.escala))].filter((v) => !puestos.some((p) => cerca(p, v))).map((v) => Number((v / u[1]).toPrecision(6)));
}

const decimales = (t: string) => (/,(\d+)$/.exec(t) ?? /^\d+\.(\d{1,2})$/.exec(t))?.[1].length ?? 0;

/** Los números de un texto que no están entre los conocidos. Se acepta el mismo número redondeado, y los de una cuenta corta («dos opciones» escrito «2»). */
export function numerosSinFuente(texto: string, conocidos: readonly number[]): string[] {
  const limpio = texto.replace(/\d+(?:\.\d+){2,}/g, ' ').replace(/\b[1-4]\/0\b/g, ' ');
  return [...limpio.matchAll(N)].map((m) => m[0].trim()).filter((t) => {
    const v = leerNumero(t), medio = 0.5 * 10 ** -decimales(t) + 1e-9;
    return !conocidos.some((c) => Math.abs(c - v) <= medio || cerca(v, c * 1000) || Math.abs(c / 1000 - v) <= medio || cerca(v, c * 100) && v <= 100 && c <= 1);
  });
}

/** Los numerales que cita un texto: 3.17.15. */
export const numeralesDe = (texto: string): string[] => [...new Set([...texto.matchAll(/\b\d+(?:\.\d+){1,5}\b/g)].map((m) => m[0]).filter((n) => n.split('.').length > 2))];

/** Una cuenta suelta escrita como en una calculadora. null si no es una cuenta: no se ejecuta texto. */
export function cuenta(expresion: string): number | null {
  const t = expresion.replace(/\s+/g, '').replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/√/g, 'raiz').replace(/sqrt/gi, 'raiz').replace(/\*\*/g, '^');
  if (t.length > 200) return null;
  let i = 0;
  const numero = (): number => {
    const m = /^\d+(?:[.,]\d+)*/.exec(t.slice(i));
    if (!m) throw new Error();
    i += m[0].length;
    return leerNumero(m[0]);
  };
  const atomo = (): number => {
    if (t[i] === '-') { i++; return -atomo(); }
    if (t.startsWith('raiz(', i)) { i += 5; const v = suma(); if (t[i++] !== ')') throw new Error(); return Math.sqrt(v); }
    if (t[i] === '(') { i++; const v = suma(); if (t[i++] !== ')') throw new Error(); return v; }
    return numero();
  };
  const potencia = (): number => { const b = atomo(); if (t[i] !== '^') return b; i++; return b ** potencia(); };
  const producto = (): number => { let v = potencia(); while (t[i] === '*' || t[i] === '/') { const o = t[i++], d = potencia(); v = o === '*' ? v * d : v / d; } return v; };
  const suma = (): number => { let v = producto(); while (t[i] === '+' || t[i] === '-') { const o = t[i++], d = producto(); v = o === '+' ? v + d : v - d; } return v; };
  try { const v = suma(); return i === t.length && Number.isFinite(v) ? v : null; } catch { return null; }
}
