import type { Project } from '../types';
import type { AgenteId } from './agentes';
import { buscarLugar, hablaDePantalla, pidePantalla } from './app';
import { QUE_CUMPLE } from './directo';
import { leerPedido } from '../consulta/leerPedido';
import { llano } from '../consulta/raiz';
import { medidasDe, numerosDichos } from './numeros';
import { nombraAlgoDe, nombraConArticulo } from './proyecto';

/** Quién atiende, cuando se ve en las palabras. Un modelo pequeño se equivoca al repartir una de cada cuatro veces; lo que es claro se decide aquí y solo lo
 * dudoso se le pregunta (agentes.ts). Estas reglas se escribieron con tools/ia/ajuste.json y banco.json; examen.json dice si sirven con otras preguntas. */

const plano = (t: string) => llano(t).replace(/[¿?¡!.,;:«»"()]+/g, ' ').replace(/\s+/g, ' ').trim();

const CAMBIA = /^(?:(?:por favor|ahora|y|oye|bueno|entonces) )*(?:agreg|anad|adicion|pon|mete|cre[ae]|arm[ae]|mont[ae]|borr|elimin|quit|sac[ao]l|cambi|renombr|sub[ea]|baj[ae]|muev|pas[ae]|copi|duplic|corrig|dej[ae]|aument|reduc|actualiz|haz (?:una )?copia)\w*/;
/** «El aire quedó a 28 metros», «ya no va la lavadora»: cuentan un cambio sin pedirlo. */
const CAMBIO = /\b(?:quedo|quedaron|pasaron|movieron|ya no|ahora (?:es|son|esta|queda)|en vez de)\b/;
const DEL_PROYECTO = /\b(?:proyecto|circuitos?|tableros?|td-?\w+)\b/;
const TODA_LA_CASA = /\b(?:el proyecto|la casa|mi casa|la instalacion|la vivienda|la obra)\b/;
/** «Dentro de la casa» es un lugar, no el proyecto. */
const EN_LA_CASA = /\b(?:dentro|fuera|afuera|adentro|por|en|desde|hasta|cerca) (?:de )?(?:la|mi|una) (?:casa|vivienda|obra)\b/g;
const ESTADO = /\b(?:cargas?|demanda|resumen|como va|cumpl\w+|incumpl\w+|falta\w*|pendientes?|revis\w+|corriente|mal[oa]?)\b/;
/** Las palabras con que se pregunta por una obligación. */
const EXIGE = /\b(?:deben?|(?:que|cuant[oa]s?|se) (?:me |nos |le )?piden?|toca|obliga\w*|exigen?|permiten?|prohiben?|requieren?|hay que|se (?:puede|necesita|acepta|permite|exige)n?|(?:desde|hasta|a partir de|cada) cuant[oa]s?|pueden? (?:tener|llevar|ir|quedar|estar|haber)|(?:min|max)im[oa]s?)\b/;
const NORMA = /\b(?:retie|normas?|reglas?(?! de tres)|reglamento|dictamen|certificad\w*)\b/;
/** «Dónde saco…», «cómo hago…», «por dónde entro»: quien pregunta quiere usar la app. «¿Dónde va el DPS?» no es eso. */
const YO_HAGO = /\b(?:donde|en que parte|por donde|como|puedo)\b(?: \w+){0,2} (?:abro|abrir|busco|buscar|calculo|cambio|cambiar|configuro|dibujo|dibujar|diseno|disenar|dimensiono|dimensionar|encuentro|entro|escojo|escribo|exporto|exportar|guardo|hago|hacer|imprimo|imprimir|importo|lleno|meto|miro|paso|pongo|reviso|saco|sacar|veo|ver|balanceo)\b/;
/** «¿En qué parte se arman las planchas?», «¿dónde dimensionan el banco?»: el que busca una pantalla no siempre habla de sí mismo. */
const DONDE_SE_HACE = /\b(?:donde|en que (?:parte|seccion|pestana|menu|pantalla)|por donde|(?:de que manera|como) me)\b.{0,40}?\b(?:se )?(?:actualiz|arm|calcul|cambi|configur|consult|dibuj|dimension|disen|edit|encuentr|escog|export|import|modific|pon|revis|sac|sincroniz|ve\b|ven\b)\w*/;
const PIDE_VER = /^(?:(?:por favor|ahora|y) )*(?:abre\w*|abrir|lleva\w*|muestra\w*|ensena\w*|exporta\w*|imprim\w+|ve a|vamos a|(?:quiero|necesito) (?:ver|abrir|sacar|exportar|imprimir|entrar|buscar|ir|hacer)) /;
const GUIA = /\b(?:como (?:se )?(?:conect|instal|mont|cable)\w+|conectar (?:un|una|el|la)\b).*\b(?:tomas?|tomacorriente|suiches?|interruptor|conmutables?|ducha|fotocelda|motor|guardamotor)\b/;
const TAMANO = /\b(?:transformador|planta|ups|circuito|calibre|cables?|breaker|interruptor|tubo|tuberia|proteccion|conductor|amperios|corriente|kva|paneles)\b/;

/** Lo que preguntan es el tamaño de algo: eso se calcula, aunque digan «debe llevar». */
const QUE_TAMANO = /\b(?:que|cual(?:es)?|cuant[oa]s?|de que) (?:es el |es la |el |la )?(?:transformador|planta|ups|calibre|cables?|breaker|interruptor|tubo|tuberia|proteccion|conductor|corriente|kva|paneles|circuito)\b/;
/** Precios, tarifas y marcas: la IA no los sabe, y una herramienta tampoco se los da. */
const PRECIO = /\b(?:cuanto (?:cuestan?|valen?|cobran?|pagan?|me pagan)|a (?:como|cuanto) (?:estan?|pagan?)|precios?|tarifas?|que marcas?)\b/;
const PARA_MI = /\b(?:uso|pongo|lleva|necesit\w+|compro|instalo|sirve|dimension\w+|calcul\w+|me da)\b/;
const CONSUMO = /\b(?:genera|energia|gasta|consume|cuesta|pago|horas|mes|paneles|solar)\b/;
const SALUDO = /^(?:hola|buen[oa]s (?:dias|tardes|noches)|buenas|gracias|listo|ok|que mas)\b/;
const CONCEPTO = /^(?:explica\w*|que (?:es|son)|para que sirve|que diferencia|en que me)\b/, PARA_QUE = /^(?:explica\w*|para que sirven?|que diferencia)\b/;

/** La parte de la pregunta que se atiende aparte: «…y dime dónde lo veo», «…y llévame al cuadro». */
const Y_LA_APP = / y (?:dime (?:donde|como)|llevame|abre\w*|muestrame|ensename)\b/;

/** Si la frase manda a cambiar algo. */
export const pideCambio = (pregunta: string): boolean => CAMBIA.test(plano(pregunta));

/** Lo que la IA no tiene de dónde saber: precios, marcas y lo que trae el manual de cada equipo. Un modelo pequeño contesta de todos modos, así que lo dice la app. */
const DEL_EQUIPO = /\b(?:wi-?fi|bluetooth|contrasena|clave|firmware|codigo de error|error e?\d+|manual (?:de|del) (?!usuario de electria))\b/;
export function loQueNoSabe(pregunta: string): string | undefined {
  const q = plano(pregunta);
  if (NORMA.test(q)) return undefined;
  if (DEL_EQUIPO.test(q)) return 'Eso depende del equipo y está en su manual, que no tengo. Con la potencia y la tensión de la placa sí te ayudo a escoger el cable, la protección y la tierra.';
  return PRECIO.test(q) ? 'No tengo precios, tarifas ni marcas. Te puedo decir qué capacidad y qué requisitos necesitas, y los precios los escribes en Cantidades de obra.' : undefined;
}

/** Los agentes que deben atender, o undefined si hay que preguntarle al modelo. `enRetie` dice si el RETIE habla con seguridad de lo que se pregunta. */
export async function repartirPorReglas(pregunta: string, proyecto: Project | undefined, enRetie: () => Promise<boolean>): Promise<AgenteId[] | undefined> {
  const q = plano(pregunta), medidas = medidasDe(pregunta), pedido = leerPedido(pregunta);
  const nombra = proyecto !== undefined && (nombraAlgoDe(proyecto, pregunta) || nombraConArticulo(proyecto, pregunta)), norma = NORMA.test(q) || EXIGE.test(q);
  const y = (id: AgenteId): AgenteId[] => (id !== 'app' && Y_LA_APP.test(` ${q}`) ? [id, 'app'] : [id]);

  if (SALUDO.test(q) && q.split(' ').length < 5) return ['charla'];
  if (pidePantalla(pregunta)) return ['app'];
  if (proyecto && !norma) {
    if (CAMBIA.test(q) && (nombra || DEL_PROYECTO.test(q)) || /^(?:agreg|anad|adicion|borr|elimin|quit)\w*/.test(q)) return y('proyecto');
    if (nombra && CAMBIO.test(q)) return ['proyecto'];
    if (/\b(?:propietari[oa]|duen[oa]|cliente)\b/.test(q) || /\bproyecto se llama\b/.test(q)) return ['proyecto'];
  }
  if ((YO_HAGO.test(q) || DONDE_SE_HACE.test(q) && !norma) && hablaDePantalla(pregunta) && !medidas.length) return ['app'];
  if (GUIA.test(q) || /\b(?:la app|electria)\b/.test(q)) return ['app'];
  if (PIDE_VER.test(q) && hablaDePantalla(pregunta) && !nombra && !medidas.length) return ['app'];
  if (PRECIO.test(q) && !norma && !medidas.some((m) => ['potencia', 'energía'].includes(m.familia))) return [buscarLugar(pregunta, 1)[0]?.vista === 'boq' || proyecto && TODA_LA_CASA.test(q) ? 'app' : 'charla'];
  if (proyecto && !medidas.some((m) => ['potencia', 'tensión', 'longitud'].includes(m.familia)) && !NORMA.test(q)) {
    if (/\b(?:circuitos|tableros)\b/.test(q) && !EXIGE.test(q) && !/\bcuant[oa]s (?:circuitos|tableros) (?:necesit|lleva|pongo|van|hago)/.test(q)) return ['proyecto'];
    if (nombra && !EXIGE.test(q)) return ['proyecto'];
    if (TODA_LA_CASA.test(q.replace(EN_LA_CASA, ' ')) && ESTADO.test(q) && !EXIGE.test(q)) return ['proyecto'];
    if (QUE_CUMPLE.test(q)) return ['proyecto'];
  }
  if (proyecto && !norma && /\bcircuito (?:\w+ )?(?:con|de|que|mas|menos)\b/.test(q) && /\b(?:mas|mayor|menor|menos|peor)\b/.test(q) && !medidas.length) return ['proyecto'];
  if (medidas.length > 1 && NORMA.test(q) && / y /.test(q)) return ['calculo', 'norma'];
  if (pedido) return / y /.test(q) && NORMA.test(q) ? ['calculo', 'norma'] : y('calculo');
  if (medidas.length > 1 && !norma && (TAMANO.test(q) || medidas.some((m) => ['potencia', 'corriente', 'energía'].includes(m.familia)))) return y('calculo');
  if (medidas.length && !norma && CONSUMO.test(q) && medidas.some((m) => ['potencia', 'energía'].includes(m.familia))) return ['calculo'];
  if (/\b(?:paneles|solar(?:es)?)\b/.test(q) && !NORMA.test(q) && medidas.some((m) => m.familia === 'energía')) return ['calculo'];
  if (/\b(?:milimetros cuadrados|mm2)\b/.test(q) && /\b\d{1,3}(?: 0)?\b/.test(q)) return ['calculo'];
  if (PARA_QUE.test(q) && !norma && !hablaDePantalla(pregunta)) return ['charla'];
  // Quien nombra el reglamento quiere el reglamento, aunque el buscador dude con una pregunta larga.
  if (NORMA.test(q) && !medidas.some((m) => ['potencia', 'corriente', 'longitud'].includes(m.familia))) return ['norma'];
  if (EXIGE.test(q) && !QUE_TAMANO.test(q) && medidas.length < 2 && await enRetie()) return ['norma'];
  // Lo que queda y el RETIE trata: norma, menos cuando piden el tamaño de algo sin dar los datos, que hay que preguntarlos.
  if (!medidas.some((m) => ['potencia', 'corriente', 'longitud'].includes(m.familia)) && (norma || !(TAMANO.test(q) && PARA_MI.test(q))) && await enRetie()) return ['norma'];
  if (CONCEPTO.test(q)) return ['charla'];
  return undefined;
}

/** Lo que escogió el modelo, corregido donde las palabras lo desmienten. */
export async function revisarReparto(agentes: AgenteId[], pregunta: string, seguida: boolean, enRetie: () => Promise<boolean>): Promise<AgenteId[]> {
  if (agentes.length !== 1) return agentes;
  const q = plano(pregunta), [id] = agentes, usarLaApp = YO_HAGO.test(q) || PIDE_VER.test(q) || GUIA.test(q);
  // Lo que el RETIE sí trata no se contesta de memoria.
  if (id === 'charla') return await enRetie() ? ['norma'] : agentes;
  if (seguida) return agentes;
  if (id === 'app' && !usarLaApp) return [await enRetie() ? 'norma' : 'charla'];
  if (id === 'proyecto' && !DEL_PROYECTO.test(q) && !TODA_LA_CASA.test(q) && !CAMBIA.test(q) && !CAMBIO.test(q)) return ['norma'];
  // Una cuenta sin una sola cifra ni el tamaño de algo es otra cosa: «¿en qué obras toca…?» es norma y «¿cómo hago el presupuesto?», la app.
  if (id === 'calculo' && !numerosDichos(pregunta).length) {
    if (usarLaApp && hablaDePantalla(pregunta)) return ['app'];
    if (!TAMANO.test(q) && await enRetie()) return ['norma'];
  }
  return agentes;
}
