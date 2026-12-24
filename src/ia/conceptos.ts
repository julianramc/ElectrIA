import { llano } from '../consulta/raiz';

/** Lo que un ingeniero junior explica sin abrir la norma. Un modelo pequeño se equivoca hasta en esto: decía que un totalizador cuenta energía. Son explicaciones propias, sin
 * cifras de ninguna norma: un valor siempre sale de una tabla o de un cálculo. Primero se busca la definición del RETIE; estas son para lo que no define. */
const CONCEPTOS: readonly (readonly [nombres: string, texto: string])[] = [
  ['potencia activa|potencia real|potencia util|kw|kilovatio', 'La potencia activa es la que se vuelve trabajo, luz o calor. Se mide en vatios (W) o kilovatios (kW) y es la que cobra la factura, multiplicada por las horas de uso.'],
  ['potencia reactiva|kvar', 'La potencia reactiva es la que motores, transformadores y balastos toman para crear su campo magnético y devuelven a la red. No hace trabajo, pero ocupa los cables. Se mide en kVAR y se compensa con condensadores.'],
  ['potencia aparente|kva', 'La potencia aparente es tensión por corriente: junta la activa (kW) y la reactiva (kVAR). Se mide en kVA, y con ella se escogen transformadores, plantas y UPS.'],
  ['factor de potencia|fp|coseno de fi|coseno fi', 'El factor de potencia dice qué parte de la potencia aparente se aprovecha: es la activa (kW) dividida por la aparente (kVA). Entre más cerca de 1, menos corriente circula para el mismo trabajo. Se corrige con condensadores.'],
  ['caida de tension|caida de voltaje|regulacion|regulacion de tension', 'La caída de tensión es el voltaje que se pierde en el cable entre el tablero y la carga. Crece con la distancia y con la corriente, y baja con un calibre más grueso. Si es mucha, los motores se calientan y las luces alumbran menos.'],
  ['totalizador|interruptor principal|breaker principal|interruptor general', 'El totalizador es el interruptor principal del tablero. Protege el alimentador contra sobrecarga y cortocircuito, y desconecta todos los circuitos de una vez.'],
  ['breaker|interruptor termomagnetico|taco|interruptor automatico', 'El breaker es un interruptor que se dispara solo cuando pasa más corriente de la debida, por sobrecarga o por cortocircuito. Protege el cable y se vuelve a cerrar después de corregir la falla.'],
  ['fusible', 'El fusible protege contra sobrecorriente con un hilo que se funde y abre el circuito. Sirve una sola vez: hay que reemplazarlo por uno igual.'],
  ['diferencial|interruptor diferencial|gfci|proteccion diferencial', 'El diferencial (GFCI) compara la corriente que va con la que vuelve. Si no son iguales, hay una fuga a tierra, quizá por una persona, y corta en milésimas. Cuida a la gente; el breaker cuida el cable.'],
  ['dps|supresor de picos|supresor de sobretensiones|descargador', 'El DPS protege los equipos de las sobretensiones, como las que deja un rayo o una maniobra en la red: por un instante lleva esa energía a tierra y no la deja pasar a los aparatos.'],
  ['neutro', 'El neutro es el conductor por el que regresa la corriente de las cargas de fase a neutro. Sale del punto común del transformador y ahí se conecta a tierra. En uso normal lleva corriente.'],
  ['fase|conductor de fase|vivo', 'La fase es el conductor con tensión respecto al neutro y a la tierra: por él llega la corriente a la carga. Es el que cortan el breaker y el suiche.'],
  ['tierra|conductor de tierra|cable de tierra|polo a tierra|puesta a tierra', 'La tierra conecta las partes metálicas con el suelo y con el neutro en el tablero principal. En uso normal no lleva corriente: si un equipo falla, da un camino para que el breaker dispare y nadie reciba la descarga.'],
  ['corriente|amperaje|amperio', 'La corriente es la cantidad de carga eléctrica que pasa por un conductor cada segundo. Se mide en amperios (A) y es la que calienta el cable: por eso manda en el calibre y en el breaker.'],
  ['tension|voltaje|voltio', 'La tensión, o voltaje, es la diferencia de potencial entre dos puntos: lo que empuja la corriente. Se mide en voltios (V).'],
  ['resistencia|ohmio', 'La resistencia es la oposición de un material al paso de la corriente. Se mide en ohmios (Ω). En un cable aumenta con la longitud y disminuye con el calibre grueso.'],
  ['ley de ohm', 'La ley de Ohm dice que la corriente es la tensión dividida por la resistencia: I = V / R. Con dos de los tres datos sale el tercero.'],
  ['cortocircuito|corto|corto circuito', 'Un cortocircuito es el contacto directo entre dos conductores con distinta tensión. Como casi no hay resistencia, la corriente sube a miles de amperios y la protección debe cortar en milésimas.'],
  ['sobrecarga', 'Una sobrecarga es pedirle al circuito más corriente de la que aguanta, por ejemplo con muchos aparatos en la misma toma. El cable se calienta poco a poco y el breaker dispara a los segundos o minutos.'],
  ['corriente alterna|ca|ac', 'En la corriente alterna el sentido cambia muchas veces por segundo; en Colombia, 60 ciclos por segundo. Es la de la red, porque se sube y se baja de tensión fácil con transformadores.'],
  ['corriente continua|corriente directa|cc|dc', 'En la corriente continua el flujo va siempre en el mismo sentido, de positivo a negativo. Es la de las baterías y los paneles solares.'],
  ['transformador|trafo', 'Un transformador sube o baja la tensión con dos bobinas en un mismo núcleo, sin partes que se muevan. En los barrios baja la media tensión a la de las casas.'],
  ['sistema monofasico|monofasico|circuito monofasico', 'Un sistema monofásico entrega una sola onda de tensión, con fase y neutro o con dos fases de un mismo devanado (120/240 V). Alcanza para una casa.'],
  ['sistema trifasico|trifasico|circuito trifasico', 'Un sistema trifásico lleva tres fases desfasadas entre sí. Reparte la carga, usa menos cobre para la misma potencia y hace girar motores sin ayuda. Es el de edificios e industria.'],
  ['balanceo de fases|balance de fases|balancear fases|balancear las fases', 'Balancear las fases es repartir los circuitos para que cada fase lleve una carga parecida. Así el neutro lleva poca corriente, hay menos caída de tensión y el transformador se aprovecha mejor.'],
  ['armonicos|armonico|distorsion armonica', 'Los armónicos son corrientes de frecuencias más altas que la de la red. Las crean fuentes electrónicas, variadores y luces LED; calientan el neutro y los transformadores.'],
  ['demanda|demanda maxima|factor de demanda', 'La demanda es la carga que de verdad se usa al mismo tiempo, que es menor que la suma de todo lo instalado. Con ella se escogen la acometida y el transformador.'],
  ['awg|calibre|calibre awg', 'AWG es la medida del grueso de un cable. Va al revés: a menor número, más grueso y más corriente aguanta. Después del 1 siguen 1/0, 2/0, 3/0 y 4/0, y luego los kcmil.'],
  ['ampacidad|capacidad de corriente', 'La ampacidad es la corriente que un cable puede llevar todo el tiempo sin pasarse de la temperatura de su aislamiento. Depende del calibre, del material, del calor del lugar y de cuántos cables van juntos.'],
  ['inversor|inversor solar', 'El inversor convierte la corriente continua de los paneles o las baterías en corriente alterna como la de la red.'],
  ['ups', 'Una UPS sostiene los equipos con sus baterías cuando se va la luz, sin que se apaguen, y mejora la tensión que reciben. Se escoge por su potencia y por los minutos de respaldo.'],
  ['contactor', 'Un contactor es un interruptor que se cierra con una bobina. Permite prender y apagar motores o cargas grandes con una señal pequeña, como un botón o una fotocelda.'],
  ['guardamotor', 'El guardamotor protege un motor: abre con sobrecarga, con cortocircuito y si falta una fase. Se ajusta a la corriente de la placa.'],
  ['rele termico|relevo termico', 'El relé térmico cuida al motor de la sobrecarga: si la corriente pasa del valor ajustado por un rato, abre el control del contactor.'],
  ['variador|variador de frecuencia|variador de velocidad', 'El variador cambia la frecuencia que recibe un motor para manejar su velocidad y su arranque. Ahorra energía en bombas y ventiladores.'],
  ['fotocelda', 'La fotocelda prende la luz cuando oscurece y la apaga cuando amanece: mide la luz del ambiente y abre o cierra el circuito.'],
  ['selectividad|coordinacion|coordinacion de protecciones', 'La selectividad es que, en una falla, dispare solo la protección más cercana a ella y el resto de la instalación siga con luz.'],
  ['tension de paso', 'La tensión de paso es la que aparece entre los dos pies de una persona que camina cerca de una falla a tierra.'],
  ['tension de contacto', 'La tensión de contacto es la que aparece entre la mano que toca una estructura con falla y los pies.'],
  ['resistividad|resistividad del terreno|resistividad del suelo', 'La resistividad dice qué tanto se opone un terreno al paso de la corriente. Se mide en Ω·m con un telurómetro. La tierra húmeda la tiene baja y la roca, muy alta.'],
  ['diagrama unifilar|unifilar', 'El unifilar es el plano que resume la instalación con una sola línea por circuito: de dónde viene la energía, los tableros, las protecciones y los calibres.'],
  ['kwh|kilovatio hora|kilovatio-hora', 'Un kilovatio-hora es la energía que gasta un equipo de 1.000 vatios prendido una hora. Es lo que cobra la factura.'],
  ['excedentes|excedentes de energia', 'Los excedentes son la energía solar que no usas y entregas a la red. El comercializador te la reconoce en la factura según la regulación.']
];
const INDICE = new Map(CONCEPTOS.flatMap(([n, texto]) => n.split('|').map((x) => [x, texto] as const)));

const limpio = (t: string) => llano(t).replace(/[¿?¡!.,;:«»"()]+/g, ' ').replace(/\s+/g, ' ').trim();
const nombre = (t: string) => limpio(t).replace(/^(?:(?:un|una|el|la|los|las|lo|de|del|al?) )+/, '').replace(/ (?:electric[oa]s?|en electricidad|en una (?:casa|instalacion)|de un tablero|de una casa)$/, '');
const uno = (t: string): string | undefined => { const n = nombre(t); return INDICE.get(n) ?? INDICE.get(n.replace(/(?:es|s)$/, '')) ?? INDICE.get(n.replace(/s$/, '')); };

const ANTES = '(?:(?:oye|hola|buenas|bueno|y|por favor|me puedes|puedes|me) )*';
const QUE_ES = new RegExp(`^${ANTES}(?:(?:explica\\w*|explicar\\w*|dime|decir\\w*|cuenta\\w*) )?(?:que (?:es|son|significa|quiere decir)(?: eso de)?|para que (?:sirven?|se usan?)|como funcionan?|que hacen?|a que se le llama|cual es la funcion del?)(?: el| la| los| las| un| una)? (.+?)$`);
const DIFERENCIA = new RegExp(`^${ANTES}(?:(?:explica\\w*|dime|cual es|que) )*(?:la )?diferencias? (?:hay |tienen? |existe )?entre (.+?) y (?:entre )?(.+)$`);

/** La explicación de un concepto de todos los días, o nada si no está o si la pregunta pide algo más. */
export function explicarConcepto(pregunta: string): string | undefined {
  const q = limpio(pregunta), d = DIFERENCIA.exec(q);
  if (d) { const a = uno(d[1]), b = uno(d[2]); return a && b && a !== b ? `${a}\n${b}` : undefined; }
  const m = QUE_ES.exec(q);
  return m ? uno(m[1]) : undefined;
}
