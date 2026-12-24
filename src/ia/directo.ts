import { z } from 'zod';
import { leerDatos, leerPedido } from '../consulta/leerPedido';
import { llano } from '../consulta/raiz';
import { CIUDADES } from '../data/radiacion';
import { GUIAS } from '../guias';
import type { Project } from '../types';
import type { AgenteId } from './agentes';
import { CALCULO } from './calculo';
import { enSuUnidad, fueDicho, medidasDe, numerosDichos } from './numeros';
import { unCircuito } from './proyecto';

/** El primer paso de un agente cuando se ve en la pregunta: buscar en el RETIE lo que dijo la persona, o hacer la cuenta que trae todos sus datos. Es una vuelta menos
 * del modelo, que en un celular son varios segundos, y un error menos. Si algo no cuadra, lo decide el modelo. */

export interface PrimerPaso { nombre: string; datos: Record<string, unknown> }

const plano = (t: string) => llano(t);
/** «¿y con aluminio?» no se entiende sin lo que venía antes. */
export const sigue = (pregunta: string): boolean => /^\W*(?:y|pero|entonces|o)\b/.test(plano(pregunta)) || pregunta.trim().split(/\s+/).length < 4;

/** La guía que pide «¿cómo conecto un toma?». Cada una se reconoce por lo que se conecta. */
const DE_GUIA: [RegExp, RegExp][] = [
  // Las solares van primero: «cómo conecto las baterías de los paneles al inversor» también nombra otras cosas. Sin más señas, la conectada a la red es la más común.
  [/(?=.*(?:solar|panel|fotovoltaic)).*bomb/, /bomb/], [/micro ?-?inversor/, /microinversor/], [/(?=.*(?:solar|panel|fotovoltaic|inversor)).*hibrid/, /hibrid/], [/(?=.*(?:solar|panel|fotovoltaic|inversor)).*(?:bateria|aislad|sin red|no (?:hay|llega))/, /aislad/], [/solar|paneles|fotovoltaic/, /solar red/],
  [/fotocelda/, /fotocelda/], [/conmutable|suiche|interruptor/, /suiche|conmutable/], [/ducha/, /ducha/], [/motor|guardamotor/, /motor/], [/\btomas?\b|tomacorriente/, /toma/]];
function guiaDe(pregunta: string): string | undefined {
  const q = plano(pregunta);
  if (!/\b(?:conect\w+|conexion(?:es)? de (?:un|una|el|la)|instal(?:o|a|ar|an|e)|mont(?:o|a|ar|an|e)|cable(?:o|a|ar|an|e)|cableado|alambr(?:o|a|ar|an|ado))\b/.test(q)) return undefined;
  const de = DE_GUIA.find(([re]) => re.test(q))?.[1];
  return de && GUIAS.find((g) => de.test(plano(`${g.id} ${g.titulo}`).replace(/-/g, ' ')))?.id;
}

const ciudadDe = (q: string) => CIUDADES.find((c) => { const n = plano(c.sitio).split(/[,(]| d\.? ?c\b/)[0].trim(); return new RegExp(`\\b${n}\\b`).test(q); })?.sitio.split(',')[0];

/** Las cuentas de energía, que solo tiene la IA. */
function energia(pregunta: string): PrimerPaso | undefined {
  const q = plano(pregunta), m = medidasDe(pregunta), W = m.find((x) => x.familia === 'potencia'), kWh = m.find((x) => x.familia === 'energía'), ciudad = ciudadDe(q), sol = /\b(?:solar(?:es)?|panel(?:es)?|fotovoltaic\w+|kwp)\b/.test(q);
  if (sol && ciudad && W && /\b(?:genera\w*|energia|produce\w*|da|dan|saca\w*|echan?|kwh)\b/.test(q)) return { nombre: 'energia_solar', datos: { ciudad, potencia_kWp: W.valor * W.escala / 1000 } };
  if (sol && ciudad && kWh) return { nombre: 'paneles_para_consumo', datos: { ciudad, consumo_kWh_mes: kWh.valor * kWh.escala / 1000, ...(W ? { panel_W: W.valor * W.escala } : {}) } };
  const horas = /(\d+(?:[.,]\d+)?) horas/.exec(q.replace(/\b(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce)(?= horas\b)/g, (x) => String(numerosDichos(x)[0])))?.[1], pesos = /(\d+(?:[.,]\d+)?) (?:pesos|cop)\b/.exec(q)?.[1] ?? /\b(?:vale|esta a|cuesta|a) \$? ?(\d{3,4})\b(?! ?(?:w|v|m|vatios|voltios)\b)/.exec(q)?.[1];
  const dias = /\b(\d{1,2}) dias\b/.exec(q)?.[1];
  if (W && horas && /\b(?:dia|diari[ao]s?|diariamente|mes|mensual\w*)\b/.test(q)) return { nombre: 'energia_del_mes', datos: { potencia_W: W.valor * W.escala, horas_dia: Number(horas.replace(',', '.')), ...(dias && Number(dias) <= 31 ? { dias_mes: Number(dias) } : {}), ...(pesos ? { tarifa_COPkWh: Number(pesos.replace(',', '.')) } : {}) } };
  return undefined;
}

/** Si cada cifra de la pregunta quedó en un dato distinto: en «3 varillas separadas 3 m» son dos treses. Si sobra una, quien leyó no entendió todo. */
function usaTodo(pregunta: string, datos: Record<string, unknown>): boolean {
  const m = medidasDe(pregunta), libres = Object.entries(datos), base = m.map((x) => `${x.familia} ${Number((x.valor * x.escala).toPrecision(6))}`);
  // «1300 watts (1,3 kW)» dice dos veces lo mismo.
  const repetidos = m.filter((_, i) => base.indexOf(base[i]) < i).map((x) => x.valor);
  const limpia = pregunta.replace(/\b(?:una|dos|tres) fases\b/gi, ' ').replace(/\b(?:120\/)(?=2\d\d\b)/g, ' ')
    // «A 75 °C» dice la columna de la tabla y leerPedido ya la revisó.
    // «Transformador trifásico»: si la cuenta no usa las fases, no es un dato que sobre.
    .replace('fases' in datos ? /$^/ : /\b(?:tri|mono|bi)f[aá]sic[oa]s?\b/gi, ' ')
    .replace('calibre' in datos && !('ambiente_C' in datos) ? /\b(?:60|75|90) ?[°º] ?c\b/gi : /$^/, ' ');
  return numerosDichos(limpia).every((n) => {
    const r = repetidos.indexOf(n);
    if (r >= 0) { repetidos.splice(r, 1); return true; }
    const i = libres.findIndex(([k, v]) => (typeof v === 'number' ? fueDicho(v, [n], k) || enSuUnidad(n, k, m, []) === v : String(v).split('/')[0] === String(n)) || (k === 'fases' && [1, 3].includes(n)));
    if (i < 0) return false;
    libres.splice(i, 1);
    return true;
  });
}

/** «Crea el tablero TD-2 desde el TD-1 a 25 metros»: el código, de dónde se alimenta y, si la dicen, la longitud. Cualquier palabra de más se la deja al modelo. */
const TABLERO_NUEVO = /^(?:(?:por favor|ahora|y|oye) )*(?:crea\w*|agreg\w+|anad\w+|pon\w*|haz\w*|arma\w*|necesito|quiero) (?:un |el |otro )?(?:nuevo )?(?:sub)?tablero (?:nuevo )?(?:llamado )?(td-?[a-z0-9]+) (?:alimentado |colgado |que (?:salga|cuelgue) |conectado )?(?:desde|del|de|por|al) (?:el |la )?(?:tablero )?(td-?[a-z0-9]+)(?: a (\d+(?:[.,]\d+)?) (?:m|mts?|metros?))?$/;
function tableroNuevo(pregunta: string): PrimerPaso | undefined {
  const m = TABLERO_NUEVO.exec(plano(pregunta));
  return m ? { nombre: 'agregar_tablero', datos: { codigo: m[1].toUpperCase(), alimentado_desde: m[2].toUpperCase(), ...(m[3] ? { longitud_m: Number(m[3].replace(',', '.')) } : {}) } } : undefined;
}

/** «El aire quedó a 28 metros»: un circuito que ya está y su medida nueva, o la longitud y la potencia juntas. «Dos metros más» o dos circuitos se los lee el modelo. */
function cambio(pregunta: string, p: Project): PrimerPaso | undefined {
  const q = plano(pregunta), m = medidasDe(pregunta), f = unCircuito(p, pregunta);
  if (!f || !m.length || m.length > 2 || m[0].familia === m[1]?.familia || numerosDichos(pregunta.split(f.id).join(' ')).length !== m.length || /[?¿]|\b(?:mas|menos|doble|mitad|agrega\w*|anad\w*|nuev[oa]|cre[ae]|copi\w*|si)\b/.test(q) || !/\b(?:qued\w+|cambi\w+|corrig\w+|pas[aoe]\w*|sub[ea]\w*|baj[ae]\w*|pon\w*|ahora|es de|son|actualiz\w+)\b/.test(q)) return undefined;
  if (m.some((x) => x.familia !== 'longitud' && x.familia !== 'potencia')) return undefined;
  return { nombre: 'cambiar_circuito', datos: { circuito: f.id, ...Object.fromEntries(m.map((x) => [x.familia === 'longitud' ? 'longitud_m' : 'potencia_W', Number((x.valor * x.escala).toPrecision(6))])) } };
}

/** «¿Qué no cumple?», «¿todo está cumpliendo?»: hablan del proyecto abierto. «¿Qué deben cumplir las estructuras?» es de la norma. */
export const QUE_CUMPLE = /^(?:(?:y|oye|dime|revisa) )*(?:que|cuales|todo|hay algo que|algo)(?: (?!funcion|documento|papel)\w+){0,2} (?:no )?(?:(?:esta|estan) )?(?:in)?cumpl(?:e|en|iendo|imos)\b(?: (?:en|de) (?:el|mi|la|este) \w+(?: \w+)?| o .*| y .*)?$/;

/** «¿Y con 8 horas al día?», «¿y si fuera a 440 V?»: la misma cuenta de antes con el dato que cambió. Si la frase trae algo que no se sabe dónde va, la lee el modelo. */
export function seguirCuenta(antes: PrimerPaso, pregunta: string): PrimerPaso | undefined {
  const h = CALCULO.find((x) => x.nombre === antes.nombre), q = plano(pregunta);
  if (!h) return undefined;
  const d = leerDatos(pregunta), horas = /(\d+(?:[.,]\d+)?) horas/.exec(q)?.[1], pesos = /(\d+(?:[.,]\d+)?) (?:pesos|cop)\b/.exec(q)?.[1], ciudad = ciudadDe(q), W = d.potencia_kW === undefined ? undefined : d.potencia_kW * 1000;
  const nuevos: Record<string, unknown> = {
    potencia_kW: d.potencia_kW, potencia_W: W, potencia_kWp: d.potencia_kW, tension_V: d.tension_V, longitud_m: d.longitud_m, corriente_A: d.corriente_A, proteccion_A: d.corriente_A, continua_A: d.corriente_A, calibre: d.calibre, material: d.material, fases: d.fases,
    potencia_hp: d.potencia_hp, demanda_kVA: d.potencia_kVA, transformador_kVA: d.potencia_kVA, impedancia_pct: d.impedancia_pct, ambiente_C: d.temperatura_C, cantidad: d.varillas ?? d.conductores, portadores: d.conductores, anios: d.anios, resistencia_ohm: d.resistencia_ohm,
    resistividad_ohm_m: d.resistividad_ohm_m, separacion_m: d.separacion_m, factor_potencia: d.factores[0], horas_dia: horas && Number(horas.replace(',', '.')), tarifa_COPkWh: pesos && Number(pesos.replace(',', '.')), ciudad
  };
  const cambian = Object.fromEntries(Object.entries(nuevos).filter(([k, v]) => v !== undefined && v !== '' && k in h.entradas));
  if (!Object.keys(cambian).length || !usaTodo(pregunta, cambian)) return undefined;
  const datos = { ...antes.datos, ...cambian };
  return z.object(h.entradas).safeParse(datos).success ? { nombre: antes.nombre, datos } : undefined;
}

export function primerPaso(id: AgenteId, pregunta: string, seguida: boolean, proyecto?: Project, antes?: PrimerPaso): PrimerPaso | undefined {
  if (seguida && sigue(pregunta)) return id === 'calculo' && antes ? seguirCuenta(antes, pregunta) : undefined;
  if (id === 'norma') return pregunta.trim().length > 2 ? { nombre: 'buscar_retie', datos: { consulta: pregunta } } : undefined;
  if (id === 'app') { const cual = guiaDe(pregunta); return cual ? { nombre: 'guia_de_instalacion', datos: { cual } } : { nombre: 'ayuda_de_la_app', datos: { tema: pregunta } }; }
  if (id === 'proyecto') return QUE_CUMPLE.test(plano(pregunta)) ? { nombre: 'revisar_proyecto', datos: {} } : proyecto && (tableroNuevo(pregunta) ?? cambio(pregunta, proyecto));
  if (id !== 'calculo') return undefined;
  const p = energia(pregunta) ?? ((x) => x && { nombre: x.herramienta, datos: x.datos })(leerPedido(pregunta)), h = p && CALCULO.find((x) => x.nombre === p.nombre);
  if (!p || !h || !usaTodo(pregunta, p.datos)) return undefined;
  return z.object(h.entradas).safeParse(p.datos.continua === 'true' ? { ...p.datos, continua: true } : p.datos).success ? { nombre: p.nombre, datos: p.datos } : undefined;
}
