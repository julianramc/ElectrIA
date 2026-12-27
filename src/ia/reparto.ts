import type { Project } from '../types';
import type { AgenteId } from './agentes';
import { buscarLugar, hablaDePantalla, pidePantalla } from './app';
import { primerPaso, QUE_CUMPLE } from './directo';
import { leerPedido } from '../consulta/leerPedido';
import { llano } from '../consulta/raiz';
import { medidasDe, numerosDichos } from './numeros';
import { nombraAlgoDe, nombraConArticulo } from './proyecto';

/** Quién atiende, cuando se ve en las palabras. Un modelo pequeño se equivoca al repartir una de cada cuatro veces; lo que es claro se decide aquí y solo lo
 * dudoso se le pregunta (agentes.ts). Estas reglas se escribieron con tools/ia/ajuste.json y banco.json; examen.json dice si sirven con otras preguntas. */

const plano = (t: string) => llano(t).replace(/[¿?¡!.,;:«»"()]+/g, ' ').replace(/\s+/g, ' ').trim();

const CAMBIA = /^(?:(?:por favor|ahora|y|oye|bueno|entonces) )*(?:agreg|anad|adicion|pon|mete|cre[ae]|arm[ae]|mont[ae]|borr|elimin|quit|sac[ao]l|cambi|renombr|sub[ea]|baj[ae]|muev|pas[ae]|copi|duplic|corrig|dej[ae]|aument|reduc|actualiz|haz (?:una )?copia|hazme (?:un|una|otr[oa]) )\w*/;
/** «El aire quedó a 28 metros», «ya no va la lavadora»: cuentan un cambio sin pedirlo. */
const CAMBIO = /\b(?:quedo|quedaron|pasaron|movieron|ya no|ahora (?:es|son|esta|queda)|en vez de)\b/;
/** «Necesito otro circuito en el TD-1…», «el circuito de la lavadora pásalo a 20 metros». «Necesito un circuito para una ducha» es una cuenta. */
const CAMBIA_DESPUES = /^(?:necesito|quiero|falta|hace falta|me falta) (?:otr[oa]|un|una)(?: nuev[oa])? (?:circuito|tablero)\b.*\btd-?\w+|\b(?:(?:pas|cambi|baj|dej|quit|borr|elimin)a|(?:sub|corrig|muev)e|pon)l[oae]s?\b/;
const DEL_PROYECTO = /\b(?:proyecto|circuitos?|tableros?|td-?\w+)\b/;
const TODA_LA_CASA = /\b(?:el proyecto|la casa|mi casa|la instalacion|la vivienda|la obra)\b/;
/** «Dentro de la casa» es un lugar, no el proyecto. */
const EN_LA_CASA = /\b(?:dentro|fuera|afuera|adentro|por|en|desde|hasta|cerca) (?:de )?(?:la|mi|una) (?:casa|vivienda|obra)\b/g;
const ESTADO = /\b(?:cargas?|demanda|resumen|como va|falta\w* por|me falta|pendientes?|revisa(?:me)?|mal[oa]?)\b/;
/** «¿Quién revisa la instalación?», «¿qué pasa si la casa no cumple?»: hablan de cualquier instalación, no de la que está abierta. */
const EN_GENERAL = /^(?:si |y )?(?:quien|cuando|en que (?:momento|casos?)|por que|para que|puedo|como (?:se|debo|puedo|cambian|revisamos|demuestro|simular)|que (?:pasa|debo|hago|hacer|tipo|requisitos?|condicion\w*|documentos?|papeles|formulario|datos|proceso|funcion|genera|nivel|aparato|equipo|instrumento))\b/;
/** Las palabras con que se pregunta por una obligación. */
const EXIGE = /\b(?:debe[ns]?|tienen? que|no puedes|(?:que|cuant[oa]s?|se) (?:me |nos |le )?piden?|toca|obliga\w*|exigen?|permiten?|prohiben?|requieren?|hay que|se (?:puede|necesita|acepta|permite|exige)n?|(?:desde|hasta|a partir de|cada) cuant[oa]s?|pueden? (?:tener|llevar|ir|quedar|estar|haber)|(?:min|max)im[oa]s?)\b/;
const NORMA = /\b(?:retie|ntc|normas?|reglas?(?! de tres)|reglamento|dictamen|certificad\w*)\b/;
/** «Dónde saco…», «cómo hago…», «por dónde entro»: quien pregunta quiere usar la app. «¿Dónde va el DPS?» no es eso. */
const YO_HAGO = /\b(?:donde|en que parte|por donde|como|puedo)\b(?: \w+){0,3} (?:abro|abrir|busco|buscar|calculo|cambio|cambiar|configuro|configura|configurar|dibujo|dibujar|diseno|disenar|dimensiono|dimensionar|encuentro|encontrar|entro|escojo|escribo|exporto|exportar|guardo|hago|hacer|imprimo|imprimir|importo|lleno|meto|miro|paso|pongo|reviso|saco|sacar|veo|ver|balanceo)\b/;
/** «¿En qué parte se arman las planchas?», «¿dónde dimensionan el banco?»: el que busca una pantalla no siempre habla de sí mismo. */
const DONDE_SE_HACE = /\b(?:donde(?! no\b)|en que (?:parte|seccion|pestana|menu|pantalla)|por donde|(?:de que manera|como) me)\b.{0,40}?\b(?:se )?(?:actualiz|arm|calcul|cambi|configur|consult|dibuj|dimension|disen|edit|encuentr|escog|export|import|modific|pon|revis|sac|sincroniz|ve\b|ven\b)\w*/;
/** Palabras que solo se dicen de un programa. */
const EN_LA_APP = /\b(?:(?:la|tu|esta) (?:app|aplicacion)|electria|pestanas?|clic\w*|(?:el|este) programa (?!de\b))\b|\b(?:subo|subir|cargo|importo|importar) (?:ese |este |un |el |mi )?(?:archivo|excel|csv)\b|\b(?:que|cual) (?:es la |es el )?(?:pestana|menu|pantalla|modulo de|boton)\b|\ben que (?:seccion|parte|opcion|modulo) (?:de la app|(?:le |me |se )?(?:doy|meto|entro|veo|digo|edito|dibuj|disen|arm|calcul))/;
const PIDE_LUGAR = /\b(?:donde|por donde|(?:en |por )?(?:que|cual) (?:es la |es el )?(?:parte|seccion|pagina|pestana|menu|pantalla|modulo|opcion|paso|boton)|como (?:entro|llego|abro|hago|se hace|se llega))\b/;
/** «¿Dónde se pone el transformador?», «¿dónde va la tierra?». */
const EN_LA_OBRA = /\b(?:poner|pongo|pone[n]?|instal\w*|ir|van?|unir|estar|permiten?|conect\w*|puedo)\b/;
/** Lo que se hace en una pantalla y no en una obra. */
const DE_PROGRAMA = /\b(?:abro|abrir|busco|buscar|configuro|dibujo|dibujar|edito|editar|exporto|exportar|guardo|guardar|imprimo|imprimir|importo|importar|lleno|saco|sacar|veo|ver|cambio|cambiar|reviso|entro|entrar|calculo|calcular|diseno|disenar|dimensiono|dimensionar|dimensionan|calculan|disenan|dibujan|arman|balanceo|arm[oa]|hago (?:el|la|los|un|una|para))\b/;
const OBLIGA = /\b(?:debe[ns]?|debo|deberia|(?:tienen?|tengo) que|permitid[oa]s?|obliga\w*|seguro)\b/;
/** «¿A qué altura van los tomas de la cocina?» es de la norma aunque el proyecto tenga tomas en la cocina. */
const DONDE_VA = /\b(?:a que (?:altura|distancia|profundidad)|cada cuant[oa]s?|que (?:altura|distancia|color)|de que color)\b/;
/** Preguntas por los circuitos o los tableros del proyecto abierto. */
const LISTA = /\b(?:mis|estos) (?:circuitos|tableros)\b|\b(?:que|cuales|cuant[oa]s|lista de|muestra\w*|dame) (?:son )?(?:los |las )?(?:circuitos|tableros)\b.{0,25}\b(?:tengo|tenemos|hay|tiene|tienen|van en el|pasan?|estan|quedan|superan?|del?|llevo)\b|^(?:los )?circuitos (?:con|de|que)\b|\b(?:del|el|al) tablero (?:td|principal)\b/;
const PIDE_VER = /^(?:(?:por favor|ahora|y) )*(?:abre\w*|abrir|lleva\w*|muestra\w*|ensena\w*|exporta\w*|imprim\w+|ve a|vamos a|(?:quiero|necesito) (?:ver|abrir|sacar|exportar|imprimir|entrar|buscar|ir|hacer)) /;
/** «Necesito el presupuesto de la obra», «dame el cuadro de cargas». */
const DAME = /^(?:(?:por favor|oye) )*(?:necesito|quiero|dame|sacame) (?:el|la|los|las|mis?) /;
const GUIA = /\b(?:como (?:se )?(?:conect|instal|mont|cable)\w+|conectar (?:un|una|el|la)\b).*\b(?:tomas?|tomacorriente|suiches?|interruptor|conmutables?|ducha|fotocelda|motor|guardamotor|solar(?:es)?|paneles|fotovoltaic[oa]s?|microinversor(?:es)?)\b/;
const TAMANO = /\b(?:transformador|planta|ups|circuito|calibre|cables?|breaker|interruptor|tubo|tuberia|proteccion|conductor|amperios|corriente|kva|paneles)\b/;

/** Pide el resultado de una cuenta o el tamaño de algo. */
const CUENTA = /^(?:(?:por favor|oye|necesito|quiero) )*(?:calcul|dimension|hall|sacame|cuanto suma)\w*|\b(?:que|cual(?:es)?|cuant[oa]s?|de que) (?:es el |es la |el |la )?(?:transformador|planta|ups|calibre|cables?|breaker|interruptor|tubo|tuberia|proteccion|conductor|corriente|amperios|amperaje|kva|kvar|kwh|kw|kilovatios?|kilowatts?|energia|paneles|diametro|resistencia|caida|potencia|baterias?)\b|\bcuanto (?:consume|gasta|genera|produce|pierde|suman?|cae|da)\b|^(?:la )?(?:corriente|caida(?: de tension)?|calibre|breaker|cable) (?:de|para) /;
/** «¿Qué cable le pongo a la ducha?»: el tamaño de algo suyo, sin un solo dato. «¿Qué protección necesita el equipo de una mina?» es de la norma. */
const TALLA = /^(?:(?:por favor|oye|necesito|quiero) )*(?:calcul|dimension|hall)\w*|\b(?:que|cual|cuant[oa]s?|de que) (?:es el |es la |el |la )?(?:transformador|planta|ups|calibre|cable|breaker|interruptor|corriente|amperios|kva|paneles)\b.*\b(?:pongo|uso|compro|lleva|me da|necesito|mi|sirve para)\b|^(?:la )?(?:corriente|caida(?: de tension)?|calibre|breaker|cable) (?:de|para) /;
/** Cuentas que cualquier par de cifras parece pedir: si además preguntan qué se exige, no era una cuenta. */
const DE_PASO = new Set(['ley_de_ohm', 'potencia_de_corriente', 'corriente_de_carga', 'calibre_de_circuito']);
/** Cuentas que se piden sin un solo dato: «¿cuánto consume la nevera?», «¿cuánta corriente de cortocircuito hay en el transformador?». */
const SOLA = /\bcuanto (?:consume|gasta) .*\b(?:mes|dia|nevera|aire|ducha|lavadora|casa|bomba|motor)\b|\bcuant[oa]s? (?:corriente|amperios|energia)\b.{0,25}\b(?:hay|tiene|da|toma|consume)\b (?:en )?(?:el|la|un|una|mi)\b/;
/** De qué habla un electricista. Lo demás (el clima, una receta) no se busca en la norma. */
const TECNICO = /\b(?:electri\w*|cables?|alambr\w*|conductor\w*|tension\w*|voltaj\w*|volti\w*|corriente\w*|amper\w*|tableros?|breakers?|interruptor\w*|suiches?|tomas?|tomacorriente\w*|transformador\w*|trafos?|postes?|lineas?|redes|red|subestacion\w*|acometidas?|medidor\w*|contador\w*|tierra|varillas?|electrodos?|pararrayos|rayos?|dps|plantas?|generador\w*|motor\w*|ducha|bandejas?|tubos?|tuberias?|ductos?|canaliza\w*|luminarias?|lamparas?|alumbrado|iluminacion|lumenes|paneles|solar\w*|inversor\w*|baterias?|ups|instalacion\w*|circuitos?|cortocircuito\w*|fusibles?|protecci\w*|encerramiento\w*|gabinete\w*|celdas?|barrajes?|aisla\w*|empalme\w*|servidumbre\w*|inspector\w*|inspeccion\w*|certifica\w*|dictamen\w*|obra|minas?|piscinas?|ascensor\w*|quirofano\w*|hospital\w*|extintor\w*|incendio\w*|calentador\w*|cerca|ruido|decibel\w*|diferencial\w*|miliamper\w*|neutro|fases?|ohmios?|kv|kva|riesgos?|voltio\w*|senal\w*|simbolo\w*|servidores|vano|templete\w*|aerogenerador\w*|chimenea\w*|guayas?|cumpl\w+|requisitos?|planos?|permisos?|permitid[oa]s?|corrientazo\w*|mantenimiento|profesional\w*|vecinos)\b/;
/** Precios, tarifas y marcas: la IA no los sabe, y una herramienta tampoco se los da. */
const PRECIO = /\b(?:cuanto (?:cuestan?|valen?(?! en (?:mm|milimetros?|amperios?|ohm\w*|voltios?)\b)|cobran?|pagan?|me pagan)|a (?:como|cuanto) (?:estan?|pagan?)|precios?|tarifas?|que marcas?)\b/;
const CONSUMO = /\b(?:genera|energia|gast\w+|consum\w+|cuesta|pago|horas|mes|paneles|solar)\b/;
const SALUDO = /^(?:hola|buen[oa]s (?:dias|tardes|noches)|buenas|gracias|listo|ok|que mas)\b/;
const CONCEPTO = /^(?:explica\w*|que (?:es|son)|para que sirve|que diferencia|en que me)\b/, PARA_QUE = /^(?:explica\w*|para que (?:sirven?|se (?!debe|necesit|exig)\w+)|que diferencia)\b/;
/** «¿Qué sabes hacer?», «¿en qué me ayudas?». */
const QUE_SABES = /\b(?:que (?:sabes|puedes|haces)(?: hacer)?|en que (?:me |nos )?(?:puedes )?(?:ayud|serv)\w*|quien eres|como funcionas)\b(?!.*\b(?:retie|cable|norma|tablero)\b)/;

/** La parte de la pregunta que se atiende aparte: «…y dime dónde lo veo», «…y llévame al cuadro». */
const Y_LA_APP = / y (?:dime (?:donde|como)|llevame|abre\w*|muestrame|ensename)\b/;

/** Si la frase manda a cambiar algo. */
export const pideCambio = (pregunta: string): boolean => CAMBIA.test(plano(pregunta));

/** Lo que la IA no tiene de dónde saber: precios, marcas y lo que trae el manual de cada equipo. Un modelo pequeño contesta de todos modos, así que lo dice la app. */
const DEL_EQUIPO = /\b(?:wi-?fi|bluetooth|contrasena|clave|firmware|codigo de error|error e?\d+|manual (?:de|del) (?!usuario de electria))\b/;
/** Repartir paneles en un techo pide las medidas del panel y del techo: la app todavía no lo hace. */
const CABEN = /\bpaneles\b.*\bcaben\b|\bcaben\b.*\bpaneles\b/;
export function loQueNoSabe(pregunta: string): string | undefined {
  const q = plano(pregunta);
  if (QUE_SABES.test(q) && q.split(' ').length < 9) return 'Soy el ingeniero junior de ElectrIA. Busco en el RETIE y te digo en qué artículo está, hago los cálculos de la app, leo y cambio tu proyecto con tu visto bueno, y te digo en qué pantalla está cada cosa.';
  if (NORMA.test(q)) return undefined;
  if (DEL_EQUIPO.test(q)) return 'Eso depende del equipo y está en su manual, que no tengo. Con la potencia y la tensión de la placa sí te ayudo a escoger el cable, la protección y la tierra.';
  if (CABEN.test(q)) return 'Todavía no calculo cuántos paneles caben en un techo. Sí te digo cuántos necesitas: dime la ciudad y cuántos kWh gastas al mes.';
  if (PRECIO.test(q)) return 'No tengo precios, tarifas ni marcas. Te puedo decir qué capacidad y qué requisitos necesitas, y los precios los escribes en Cantidades de obra.';
  return SALUDO.test(q) || CONCEPTO.test(q) || /\b(?:sabes|puedes|haces|eres|ayud\w*|para que)\b/.test(q) ? undefined : 'Eso no lo sé: lo que respondo sale del RETIE, de los cálculos de la app y de tu proyecto. Pregúntame algo de eso.';
}

/** Los agentes que deben atender. Lo decide siempre la app: el modelo pequeño repartía mal una de cada cuatro. Lo que no es una cuenta, un cambio ni una pantalla es norma, que es lo
 * que más se pregunta y lo único que, si no aparece, se dice. `enRetie` dice si el RETIE habla con seguridad de lo que se pregunta. */
export async function repartirPorReglas(pregunta: string, proyecto: Project | undefined, enRetie: () => Promise<boolean>): Promise<AgenteId[]> {
  const q = plano(pregunta), medidas = medidasDe(pregunta), pedido = leerPedido(pregunta);
  const nombra = proyecto !== undefined && (nombraAlgoDe(proyecto, pregunta) || nombraConArticulo(proyecto, pregunta)), exige = EXIGE.test(q), norma = NORMA.test(q) || exige;
  const y = (id: AgenteId): AgenteId[] => (id !== 'app' && Y_LA_APP.test(` ${q}`) ? [id, 'app'] : [id]);

  if (SALUDO.test(q) && q.split(' ').length < 5) return ['charla'];
  if (EN_LA_APP.test(q) && (PIDE_LUGAR.test(q) || !pedido && !medidas.length)) return ['app'];
  if (pidePantalla(pregunta) && !OBLIGA.test(q) && !EN_LA_OBRA.test(q)) return ['app'];
  if (proyecto && !norma) {
    if (CAMBIA.test(q) && (nombra || DEL_PROYECTO.test(q)) || /^(?:agreg|anad|adicion|borr|elimin|quit)\w*/.test(q)) return y('proyecto');
    if (nombra && CAMBIO.test(q) || (nombra || DEL_PROYECTO.test(q)) && CAMBIA_DESPUES.test(q)) return ['proyecto'];
    if (/\b(?:el|la) (?:propietari[oa]|duen[oa]|cliente) (?:es|se llama)\b/.test(q) || /\bproyecto se llama\b/.test(q)) return ['proyecto'];
  }
  if (GUIA.test(q) && !exige && !OBLIGA.test(q)) return ['app'];
  if ((YO_HAGO.test(q) || DONDE_SE_HACE.test(q)) && !OBLIGA.test(q) && !pedido && await deLaApp(pregunta, norma || medidas.length > 0, enRetie)) return ['app'];
  if (PIDE_VER.test(q) && hablaDePantalla(pregunta) && !nombra && !medidas.length) return ['app'];
  if (DAME.test(q) && !norma && !pedido && !medidas.length && !CUENTA.test(q) && hablaDePantalla(pregunta, 4)) return ['app'];
  if (PRECIO.test(q) && !norma && !medidas.some((m) => m.familia === 'energía') && !(medidas.some((m) => m.familia === 'potencia') && CONSUMO.test(q))) return [buscarLugar(pregunta, 1)[0]?.vista === 'boq' || proyecto && TODA_LA_CASA.test(q) ? 'app' : 'charla'];
  if (proyecto && !norma && !EN_GENERAL.test(q) && !medidas.some((m) => ['potencia', 'tensión', 'longitud'].includes(m.familia))) {
    if (LISTA.test(q) && !/\bcuant[oa]s (?:circuitos|tableros) (?:necesit|lleva (?!el|mi)|pongo|van (?!en el)|hago)/.test(q) || nombra && !DONDE_VA.test(q) && !/\baire libre\b/.test(q)) return ['proyecto'];
    if (TODA_LA_CASA.test(q.replace(EN_LA_CASA, ' ')) && ESTADO.test(q) || QUE_CUMPLE.test(q)) return ['proyecto'];
    if (/\bcircuito (?:\w+ )?(?:con|de|que|mas|menos)\b/.test(q) && /\b(?:mas|mayor|menor|menos|peor)\b/.test(q) && !medidas.length) return ['proyecto'];
  }
  if (medidas.length > 1 && NORMA.test(q) && / y /.test(q) && (pedido || CUENTA.test(q))) return ['calculo', 'norma'];
  // «¿Qué color debe encender la alarma si baja de 50 ohm por voltio, en una red de 480 V?» trae los datos de una cuenta y no la pide.
  if ((pedido || primerPaso('calculo', pregunta, false)) && (!exige || CUENTA.test(q) || pedido && !DE_PASO.has(pedido.herramienta))) return / y /.test(q) && NORMA.test(q) ? ['calculo', 'norma'] : y('calculo');
  if (CABEN.test(q) && !norma) return ['charla'];
  if (/\b(?:paneles|solar(?:es)?)\b/.test(q) && !NORMA.test(q) && medidas.some((m) => m.familia === 'energía')) return ['calculo'];
  // Piden el tamaño de algo o cuánto da una cuenta, y es para un trabajo suyo o traen con qué hacerla. Lo que falte se les pregunta.
  if (!norma && (CUENTA.test(q) && medidas.length || TALLA.test(q) || SOLA.test(q))) return y('calculo');
  if (/\b(?:milimetros cuadrados|mm2)\b/.test(q) && /\b\d{1,3}(?: 0)?\b/.test(q) && !norma) return ['calculo'];
  if (CONCEPTO.test(q) && !norma && !await enRetie()) return ['charla'];
  if (PARA_QUE.test(q) && !norma) return ['charla'];
  return norma || OBLIGA.test(q) || TECNICO.test(q) || await enRetie() ? ['norma'] : ['charla'];
}

/** «¿Cómo exporto el unifilar?» no nombra la app, pero habla de una pantalla suya y no de la obra. */
async function deLaApp(pregunta: string, dudosa: boolean, enRetie: () => Promise<boolean>): Promise<boolean> {
  if (dudosa) return hablaDePantalla(pregunta, 5);
  // «¿Dónde puedo poner un transformador?» es de la obra; «¿dónde pongo el logo?», de la app.
  return DE_PROGRAMA.test(plano(pregunta)) ? hablaDePantalla(pregunta) : hablaDePantalla(pregunta) && !await enRetie();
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
