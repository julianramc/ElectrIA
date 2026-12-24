import { columnaTerminal } from '../calc/co/ampacidad';
import { CONDUCTORES } from '../calc/co/conductores';
import { sinTildes } from './raiz';

/** Reconoce cuándo la pregunta pide un cálculo y saca los datos que trae escritos: «caída de tensión con 20 A a 30 m en 12 AWG». Son
 * reglas fijas, sin modelo. No calcula nada y no supone lo que falta: escoge la herramienta de herramientas.ts y le pasa lo leído. */

export interface Pedido { herramienta: string; datos: Record<string, number | string> }

const CALIBRES = new Set(CONDUCTORES.map((c) => c.calibre));
const N = '(\\d+(?:[.,]\\d+)?)';
const num = (t: string) => Number(t.replace(',', '.'));

const CONTADOS: Record<string, number> = { una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, quince: 15, veinte: 20 };

interface Leido {
  corriente_A?: number; tension_V?: number; longitud_m?: number; potencia_kW?: number; potencia_hp?: number; potencia_kVA?: number; resistencia_ohm?: number; resistividad_ohm_m?: number;
  impedancia_pct?: number; calibre?: string; fases?: 1 | 3; material?: string; factores: number[]; temperatura_C?: number; varillas?: number; separacion_m?: number; conductores?: number; anios?: number;
}

/** Los datos que trae una frase, con su unidad. Lo que no dice queda sin poner. */
export function leerDatos(texto: string): Leido {
  // «1.500 W» son mil quinientos; «13.2 kV» se escribe 13,2.
  let t = ` ${sinTildes(texto).toLowerCase().replace(/ω/g, 'ohm').replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2').replace(/(\d)\.(\d)/g, '$1,$2')} `;
  t = t.replace(/\b(una?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce|quince|veinte)(?= (?:varillas?|electrodos?|cables|conductores|hilos|anos?|años?)(?![a-zñ]))/g, (w) => String(CONTADOS[w]));
  /** Saca la primera cifra con esa unidad y la quita, para que otra regla no la tome. */
  const sacar = (unidad: string, antes = ''): number | undefined => {
    const m = new RegExp(`${antes}${N}\\s*(?:${unidad})(?![a-z0-9])`).exec(t);
    if (!m) return undefined;
    t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`;
    return num(m[1]);
  };
  const o: Leido = { factores: [] };
  t = t.replace(new RegExp(`(?:factor(?: de potencia)?|fp|cos phi|coseno)\\s*(?:de|actual|=|es|en)*\\s*${N}(?:\\s*(?:a|hasta)\\s*${N})?`, 'g'), (_m, a: string, b?: string) => { o.factores.push(num(a)); if (b) o.factores.push(num(b)); return ' '; });
  o.resistividad_ohm_m = sacar('ohm(?:ios?|s)?\\s*(?:[·.*-]|por)?\\s*(?:m|metros?)') ?? (/resistividad/.test(t) ? sacar('ohm(?:ios?|s)?|', 'resistividad[^\\d]*') : undefined);
  o.resistencia_ohm = sacar('ohm(?:ios?|s)?');
  o.impedancia_pct = sacar('%|por ciento');
  o.temperatura_C = sacar('°\\s*c?|grados(?: centigrados)?');
  o.anios = sacar('a[nñ]os?');
  o.potencia_kVA = sacar('kva');
  o.potencia_hp = sacar('hp|caballos?(?: de fuerza)?|cv');
  const kW = sacar('(?:kw|kilo[vw]atios?|kilowatts?)(?!\\s*-?\\s*h(?:oras?)?(?![a-z]))'), W = kW === undefined ? sacar('w|wp|[vw]atios?|watts?') : undefined;
  o.potencia_kW = kW ?? (W === undefined ? undefined : W / 1000);
  // «120/208 trifásica» es de 208 V entre fases, y «120/240», de 240.
  const par = /(\d{3})\s*\/\s*(\d{3})(?!\d)/.exec(t);
  if (par) t = t.replace(par[0], ` ${par[2]} v `).replace(/(\d{3} v)\s+v(?![a-z])/, '$1');
  const kV = sacar('kv|kilovoltios?');
  o.tension_V = kV === undefined ? sacar('v|voltios?|volts?') : kV * 1000;
  // En «4 cables del 12» se saca el 4 y queda «cables del 12», que es lo que dice el calibre.
  // «4 del 12» dentro de un tubo: cuatro cables calibre 12.
  if (/\btub|\bducto|\bconduit/.test(t)) t = t.replace(/\b(\d{1,2}) (?=(?:del?|#) ?\d{1,3}(?:\/0)?(?![\d,.]|\s*(?:m|mm|cm|metros?|pulg\w*|"|v|kv|a|w|kw)(?![a-z])))/, '$1 cables ');
  const cables = /(\d{1,2})\s*(?=(?:cables|conductores|hilos|alambres)(?![a-z]))/.exec(t);
  if (cables) { o.conductores = num(cables[1]); t = `${t.slice(0, cables.index)} ${t.slice(cables.index + cables[0].length)}`; }
  // El calibre va antes que los amperios: en «cable del 10 a 40 °C» la «a» no es de amperios.
  const calibre = new RegExp('(\\d{1,4}(?:/0)?)\\s*(?:awg|kcmil|mcm)(?![a-z])|(?:\\bawg|calibre|numero|n[o°]\\.?|#|\\b(?:cables?|conductor(?:es)?|alambres?) (?:de cobre |de aluminio )?(?:(?:del?|en) )?)\\s*(\\d{1,4}(?:/0)?)(?![\\d/]|,\\d)(?!\\s*(?:m|mm2?|cm|milimetros?|centimetros?|mts?|metros?|v|voltios?|kv|amp\\w*|kw|w|vatios?|hilos?|%)(?![a-z]))').exec(t);
  const cual = calibre && (calibre[1] ?? calibre[2]);
  if (cual && CALIBRES.has(cual)) { o.calibre = cual; t = `${t.slice(0, calibre.index)} ${t.slice(calibre.index + calibre[0].length)}`; }
  // Una «a» seguida de otra cifra es una palabra: «cable a 220 a 20 metros».
  o.corriente_A = sacar('a(?!\\s+\\d)|amp|amps|amperios?|amperes?');
  o.varillas = sacar('varillas?|electrodos?');
  // «Separadas 3 m», «cada 3 m» o «a 3 m entre ellas» es la separación, no el largo.
  if (o.varillas !== undefined) o.separacion_m = sacar('m|mts?|metros?', '(?:separad[oa]s?|separacion|cada)(?: (?:a|cada|de|por|unos))*\\s*') ?? sacar('(?:m|mts?|metros?) (?:entre (?:si|ell[oa]s|varillas|una y otra)|de separacion)');
  o.longitud_m = sacar('m|mts?|metros?');
  // «10 caballos a 220»: una tensión de las nuestras se entiende sin decir voltios.
  if (o.tension_V === undefined) o.tension_V = num(/\ba (110|115|120|127|208|220|240|440|480)(?!\s*[a-z%]|\d)/.exec(t.replace(/[.?!]\s*$/, ' '))?.[1] ?? 'x') || undefined;
  if (o.factores.length === 1) { const otro = /\b(?:a|hasta|en) (0,\d+)/.exec(t); if (otro) o.factores.push(num(otro[1])); }
  // «Hoy tiene 0,8 y quiero 0,95»: con condensadores, un número entre 0,5 y 1 es un factor de potencia.
  if (/condensador|capacitor|kvar|kilovar/.test(t)) for (const m of t.matchAll(/(?<![\d,])0,[5-9]\d?(?![\d,])/g)) if (o.factores.length < 2 && !o.factores.includes(num(m[0]))) o.factores.push(num(m[0]));
  if (/trifasic|tres fases/.test(t)) o.fases = 3; else if (/monofasic|bifasic|una fase|dos fases/.test(t)) o.fases = 1;
  // Se busca en la frase entera: «cable de cobre 1/0» ya se quitó con el calibre.
  const entera = sinTildes(texto).toLowerCase();
  if (/alumini/.test(entera)) o.material = 'aluminio'; else if (/cobre/.test(entera)) o.material = 'cobre';
  return o;
}

const UNA_VARILLA_M = [1.5, 3.5] as const;

/** La herramienta que pide la pregunta, o undefined si no trae cifras o no pide un cálculo. */
export function leerPedido(pregunta: string): Pedido | undefined {
  const d = leerDatos(pregunta), t = sinTildes(pregunta).toLowerCase(), dice = (re: RegExp) => re.test(t);
  // Un color nunca es una cuenta, aunque traiga tensiones y amperios.
  if (dice(/\bcolor(?:es)?\b/)) return undefined;
  const hay = (...xs: unknown[]) => xs.some((x) => x !== undefined);
  const pedido = (herramienta: string, datos: Record<string, number | string | undefined>): Pedido => ({ herramienta, datos: Object.fromEntries(Object.entries(datos).filter((e): e is [string, number | string] => e[1] !== undefined)) });
  const red = { tension_V: d.tension_V, fases: d.fases }, fp = d.factores[0];

  const cable = dice(/calibre|cables?\b|conductor|alambre|breaker|interruptor|proteccion|circuito|alimentar/);
  // Con potencia, tensión y distancia ya se puede diseñar el circuito entero.
  if (cable && d.potencia_kW !== undefined && d.tension_V !== undefined && d.longitud_m !== undefined && !d.calibre) {
    return pedido('circuito_completo', { potencia_kW: d.potencia_kW, tension_V: d.tension_V, longitud_m: d.longitud_m, fases: d.fases, factor_potencia: fp, material: d.material, tramo: dice(/acometida/) ? 'acometida' : dice(/alimentador/) ? 'alimentador' : undefined, ambiente_C: d.temperatura_C, continua: dice(/todo el dia|permanente|24 horas|carga continua/) ? 'true' : undefined });
  }
  if (d.calibre && d.corriente_A !== undefined && d.longitud_m !== undefined && d.tension_V !== undefined || dice(/caida|regulacion/) && hay(d.corriente_A, d.longitud_m, d.calibre)) {
    return pedido('caida_de_tension', { corriente_A: d.corriente_A, longitud_m: d.longitud_m, calibre: d.calibre, ...red, material: d.material, factor_potencia: fp, tramo: dice(/acometida/) ? 'acometida' : dice(/alimentador/) ? 'alimentador' : undefined });
  }
  if (dice(/condensador|capacitor|corregir|mejorar|kvar|kilovar|reactiv/) && dice(/condensador|capacitor|factor de potencia|\bfp\b/) && hay(d.potencia_kW, fp)) return pedido('corregir_factor_de_potencia', { potencia_kW: d.potencia_kW, actual: fp, deseado: d.factores[1] });
  if (hay(d.potencia_hp)) return pedido('circuito_de_motor', { potencia_hp: d.potencia_hp, ...red, material: d.material, dispositivo: dice(/fusible/) ? 'fusible-retardo' : undefined });
  if (dice(/varilla|electrodo|puesta a tierra/) && hay(d.resistividad_ohm_m)) return pedido('varillas_de_tierra', { resistividad_ohm_m: d.resistividad_ohm_m, cantidad: d.varillas, longitud_m: d.longitud_m !== undefined && d.longitud_m >= UNA_VARILLA_M[0] && d.longitud_m <= UNA_VARILLA_M[1] ? d.longitud_m : undefined, separacion_m: d.separacion_m });
  // «Que no se quede corto» no habla de un cortocircuito.
  if (dice(/corto ?circuito|(?<!qued[a-z]{1,4} )\bcorto\b(?! de)|corriente de falla/) && hay(d.potencia_kVA)) return pedido('cortocircuito', { transformador_kVA: d.potencia_kVA, impedancia_pct: d.impedancia_pct, tension_V: d.tension_V, longitud_m: d.longitud_m, calibre: d.calibre, material: d.material });
  if (dice(/transformador|\btrafo/) && dice(/\bque\b|cual|necesit|capacidad|escog|demanda|cuantos kva/) && hay(d.potencia_kVA) && !dice(/poste|distancia|boveda|\bpes[ao]|kilos/)) return pedido('capacidad_de_transformador', { demanda_kVA: d.potencia_kVA, fases: d.fases, crecimiento_pct: dice(/crec|sub[ei]|aument|anual|cada ano|por ano|cada año|por año|mas de demanda/) ? d.impedancia_pct : undefined, anios: d.anios });
  if (dice(/tubo|tuberia|ducto|conduit|\bca[nñ]os?(?![a-zñ])/) && (dice(/cabe|que tubo|con que tubo|que tuberia|cual tubo|diametro|llen/) || d.conductores !== undefined) && hay(d.calibre)) return pedido('tuberia_minima', { calibre: d.calibre, cantidad: d.conductores, tipo: dice(/\bemt\b/) ? 'emt' : dice(/\bimc\b/) ? 'imc' : undefined });
  if (dice(/\btierra\b/) && dice(/calibre|cable|conductor|alambre|breaker|proteccion|interruptor/) && hay(d.corriente_A)) return pedido('tierra_de_equipos', { proteccion_A: d.corriente_A, material: d.material });
  // «Un cable de 5,25 mm² (10 AWG)» ya trae la sección: no la pregunta.
  if (dice(/mm2|mm²|milimetros|seccion|equivale/) && hay(d.calibre) && !dice(/\d\s*(?:mm2|mm²|milimetros cuadrados)/)) return pedido('seccion_de_calibre', { calibre: d.calibre });
  if (dice(/ampacidad|aguant|soport|capacidad de corriente|cuant[oa]s? (?:amperios|corriente)/) && hay(d.calibre)) {
    // «A 75 °C» es la columna de la tabla, no el calor del lugar. La cuenta ya usa la de los terminales; si piden otra, no es esta cuenta.
    const columna = [60, 75, 90].includes(d.temperatura_C ?? 0) && !dice(/ambiente|cuarto|techo|clima/) ? d.temperatura_C : undefined, c = CONDUCTORES.find((x) => x.calibre === d.calibre);
    if (!columna || c && columnaTerminal(c) === columna) return pedido('ampacidad', { calibre: d.calibre, material: d.material, ambiente_C: columna ? undefined : d.temperatura_C, portadores: d.conductores });
  }
  if (dice(/calibre|que cable|cual cable|que conductor|que alambre|breaker|proteccion|interruptor/) && hay(d.corriente_A) && !d.calibre) return pedido('calibre_de_circuito', { [dice(/no continua/) ? 'no_continua_A' : 'continua_A']: d.corriente_A, material: d.material, ambiente_C: d.temperatura_C, portadores: d.conductores });
  if (dice(/amperios|amperes|amperaje|corriente|consume|\btoma\b|jala/) && !dice(/kwh|kilo[vw]atios?[ -]?hora/) && hay(d.potencia_kW)) return pedido('corriente_de_carga', { potencia_kW: d.potencia_kW, ...red, factor_potencia: fp });
  if (dice(/potencia|kilovatios|\bkw\b|vatios/) && hay(d.corriente_A) && hay(d.tension_V)) return pedido('potencia_de_corriente', { corriente_A: d.corriente_A, ...red, factor_potencia: fp });
  const ohm = { tension_V: d.tension_V, corriente_A: d.corriente_A, resistencia_ohm: d.resistencia_ohm, potencia_W: d.potencia_kW === undefined ? undefined : d.potencia_kW * 1000 };
  if (dice(/ohm|resistencia/) && Object.values(ohm).filter((x) => x !== undefined).length === 2) return pedido('ley_de_ohm', ohm);
  return undefined;
}
