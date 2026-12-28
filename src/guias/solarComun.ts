import type { Ref } from '../calc/resultado';
import { DEFAULT_PANEL } from '../calc/solar';
import { numeroEs } from '../calc/numeroEs';
import type { ContenidoGuia, OpcionGuia, PasoGuia } from './tipos';

/** Lo que se repite en las guías solares: el riesgo de la corriente continua, el techo, los conectores y los rótulos. */

const NTC = 'Segunda actualización, 2020';
export const ntc = (numeral: string): Ref => ({ norma: 'NTC 2050', numeral, edicion: NTC });
export const CREG_174: Ref = { norma: 'CREG', numeral: '174', edicion: 'Resolución 174 de 2021' };
/** De la parte de paneles, lo que citan todas las guías solares. Leído en el ejemplar de Julián, no en resúmenes del NEC. */
export const NTC_PANELES: Ref[] = ['690.7', '690.8', '690.9', '690.11', '690.12', '690.13', '690.31', '690.41', '690.43'].map(ntc);
export const ntcRevisada = (articulos: string, falta = '') => `Comparada con la NTC 2050, segunda actualización: ${articulos}.${falta} No reemplaza el diseño firmado.`;

export const AVISO_SOLAR = 'Un panel con luz siempre tiene voltaje, y ningún breaker lo apaga. En serie los voltajes se suman: con diez paneles pasan de 400 V de continua. '
  + 'Si abres un conector con corriente se forma un arco que no se apaga solo, porque la continua no pasa por cero.';
export const AVISO_BATERIA = 'Una batería tampoco se apaga: en corto da miles de amperios, funde una llave y quema.';
export const PARAR_SOLAR = [
  'Hay que subir al techo y no tienes arnés, línea de vida y otra persona contigo, o está mojado o con viento.',
  'Nadie ha confirmado que el techo aguanta el peso de los paneles y el empuje del viento.',
  'Tu multímetro no mide por lo menos 600 V de corriente continua, categoría III.',
  'Un panel tiene el vidrio roto o un conector quemado: así como está, sigue dando voltaje con sol.'
];

export const TECHO: OpcionGuia = {
  id: 'techo', pregunta: '¿Dónde van los paneles?', valores: [
    { id: 'teja', texto: 'Teja', ayuda: 'Teja de barro. Los ganchos entran por debajo de la teja y se atornillan a la viga.' },
    { id: 'lamina', texto: 'Lámina', ayuda: 'Zinc o termoacústica. Si es fibrocemento viejo puede tener asbesto: no lo perfores ni lo cortes.' },
    { id: 'placa', texto: 'Placa', ayuda: 'Terraza de concreto. Los paneles van sobre una estructura inclinada.' }
  ]
};

export const materialesTecho = (techo: string): string[] => [
  techo === 'teja' ? 'Ganchos para teja, rieles de aluminio y grapas de borde e intermedias, del mismo fabricante'
    : techo === 'lamina' ? 'Soportes para lámina con empaque de caucho, rieles de aluminio y grapas de borde e intermedias, del mismo fabricante'
      : 'Estructura inclinada de aluminio o acero galvanizado, con anclajes o contrapesos calculados para el viento, y grapas'
];

export function pasosTecho(techo: string): PasoGuia[] {
  return [
    { id: 'sombra', titulo: 'Marca dónde van los paneles', detalle: 'Que no les caiga sombra de árboles, tanques o antenas: un panel tapado frena a toda la cadena. Todos los de una cadena van con la misma inclinación y mirando al mismo lado. Deja 30 cm hasta los bordes del techo y un paso para el mantenimiento.' },
    {
      id: 'anclajes', titulo: 'Fija los anclajes a la estructura',
      detalle: techo === 'teja' ? 'Levanta la teja, atornilla el gancho a la viga y vuelve a taparlo. El gancho no debe quedar apoyado en la teja, porque la parte.'
        : techo === 'lamina' ? 'Atornilla los soportes a las correas y no solo a la lámina, por la parte alta de la onda y con su empaque. Sella cada hueco.'
          : 'Ancla la estructura a la placa, o ponle los contrapesos del cálculo. Sella cada hueco del impermeabilizante. Inclínala 10° o más para que la lluvia limpie los paneles.',
      cuidado: 'Arnés enganchado desde que subes, y nadie debajo. La escalera pasa 1 m por encima del alero.'
    },
    { id: 'rieles', titulo: 'Pon los rieles', detalle: 'Van nivelados y paralelos. Con las grapas y el panel encima deben quedar por lo menos 10 cm libres hasta el techo, para que pase el aire: un panel caliente produce menos.' }
  ];
}

const es = (n: number, d = 0) => numeroEs(n, d);
/** Con el panel de partida de la app. */
export const vocDe = (paneles: number): string => `${es(paneles * DEFAULT_PANEL.vocV)} V`;
export const PANEL_W = es(DEFAULT_PANEL.pmaxW);

/** Armar conectores, subir los paneles y cerrar la cadena. `numero`: el de esta conexión en el esquema. `resalta`: lo que se conecta. */
export function pasosPaneles(numero: number, paneles: number, resalta: string[]): PasoGuia[] {
  return [
    { id: 'mc4', titulo: 'Arma los conectores MC4', detalle: 'Pela de 6 a 7,5 mm, prensa el contacto con la pinza del fabricante y empújalo hasta que suene. Hala suave: no debe salirse. Aprieta la tuerca con su llave. Marca cada punta con + y −.', cuidado: 'No unas un MC4 con uno "compatible" de otra marca: hacen mal contacto, se calientan y pueden iniciar un incendio.' },
    { id: 'subir', titulo: 'Sube los paneles y fíjalos', detalle: 'Agárralos del marco y no los pises. Las grapas van cerca de un cuarto del largo desde cada punta, y entre panel y panel queda 1 cm. Apriétalas al torque de su ficha. Deja los conectores de cada panel con su tapa.' },
    {
      id: 'paneles', titulo: `Conexión ${numero}: los paneles, de últimos`, resalta,
      detalle: `Primero conecta las dos bajantes a la entrada del seccionador, que sigue abierto, con las puntas del techo tapadas. Después, en el techo, el + de un panel va con el − del siguiente. Quedan libres un + y un −: son los de la cadena, y van a las bajantes. Amarra los cables al riel: no deben tocar el techo ni quedar halados.`,
      cuidado: 'Desde el primer panel hay voltaje. Guantes aislados, herramienta aislada y nunca las dos puntas al tiempo. Si puedes, tapa los paneles con un plástico negro.'
    },
    {
      id: 'medir-cadena', titulo: 'Mide la cadena antes de cerrar el seccionador',
      detalle: `Multímetro en voltios de continua, en la entrada del seccionador. Debe dar cerca del número de paneles por su Voc: con ${paneles} de ${PANEL_W} W, unos ${vocDe(paneles)}. Mide también de + a tierra y de − a tierra: las dos lecturas deben caer a cero.`,
      cuidado: 'Si marca con signo menos, el + y el − están cambiados. Si contra tierra se queda un voltaje fijo, hay un cable pelado. No cierres hasta arreglarlo.'
    }
  ];
}

const ROTULO_CONTINUA = 'Rotula los tubos y las cajas de continua: "ADVERTENCIA: FUENTE DE ALIMENTACIÓN FOTOVOLTAICA". Letras blancas de 1 cm sobre rojo reflectivo, cada 3 m o menos y a cada lado de un muro. '
  + 'En el seccionador escribe "Desconector del sistema FV", el voltaje y la corriente máximos, y avisa que sus bornes pueden tener voltaje aunque esté abierto.';
export const ROTULO_PANELES = `${ROTULO_CONTINUA} Junto al corte principal pon la placa del sistema: voltaje, corriente y potencia máximos en alterna, voltaje y corriente máximos en continua, dónde está cada corte y cómo se activa el apagado rápido.`;
/** Sin salida de alterna para la casa, como en el bombeo. */
export const ROTULO_SOLO_CONTINUA = `${ROTULO_CONTINUA} Junto al corte principal pon la placa del sistema: voltaje y corriente máximos en continua.`;
export const CABLE_SOLAR = 'Cable solar certificado para fotovoltaica, rojo y negro: su ampacidad debe ser de por lo menos 1,56 veces la Isc del panel (1,25 × 1,25), y de por lo menos 1,25 veces después de corregirla por el calor del techo';
export const CANALIZACION = 'Tubería solo para la continua: metálica desde que entra a la casa hasta el seccionador. Nunca en el mismo tubo que la alterna';
export const APAGADO_RAPIDO = 'Apagado rápido, para los bomberos: si los paneles van sobre una casa o un edificio, en 30 segundos sus cables deben bajar a 30 V o menos a más de 30 cm de los paneles, y a 80 V o menos entre ellos (690.12). Lo hacen unos módulos junto a cada panel. En una casa se debe poder activar desde afuera.';
export const EQUIPO_APAGADO = 'Apagado rápido certificado: un módulo por panel y su interruptor, a la mano y por fuera de la casa';
export const ARCO_Y_FUGA = 'Protección contra arco y contra falla a tierra en la continua: la de arco es obligatoria desde 80 V (690.11), y la de falla a tierra también con menos (690.41(B)). Búscalas en la ficha del equipo; si no las trae, van aparte.';
export const TOPE_CADENA = 'Tope de la cadena: 600 V en una casa y 1.000 V en otros edificios, aunque el inversor aguante más (690.7).';
export const CADENAS_PARALELO = 'Cadenas en paralelo: cada una lleva fusible cuando la suma de sus corrientes de cortocircuito pasa del fusible máximo que dice la etiqueta del panel, o de lo que aguanta el cable (690.9). Con una sola cadena no hace falta.';
export const BARRAJE = '1,25 veces la corriente del inversor más el breaker principal no puede pasar del 120 % del barraje, con los dos en extremos contrarios. Si no se puede, el tope baja al 100 % (705.12(B))';
export const DESEQUILIBRIO = 'Red trifásica: el sistema va entre dos fases y no puede desequilibrar los voltajes más de 3 % (705.100(A)). Si es grande, usa equipos trifásicos.';
export const ROTULO_BREAKER = 'Junto al breaker del sistema escribe: "ADVERTENCIA: salida del sistema solar. No cambiar de lugar este breaker", y avisa que el tablero tiene dos fuentes.';
export const TIERRA_JUNTO = 'El verde baja por el mismo tubo que el + y el −.';
export const SIN_BANO = 'Nada de esto va en un baño, ni los cortes.';
export const RAYOS = 'Rayos: el RETIE pide evaluar el riesgo (3.17.23 p). El DPS protege de lo que llega por los cables, no de un rayo directo.';
export const HERRAMIENTAS_SOLAR = [
  'Multímetro de 600 V o más en continua, categoría III', 'Pinza amperimétrica que mida continua', 'Ponchadora y llaves para MC4', 'Destornillador dinamométrico',
  'Guantes aislados y gafas', 'Arnés, línea de vida y casco', 'Taladro y nivel', 'Candado y aviso para el breaker'
];

export const FUENTE_EPM = 'EPM, instructivo y preguntas frecuentes de autogeneradores (consultados el 24 dic 2026)';
export const PERMISO_RED: NonNullable<ContenidoGuia['previo']>[number] = {
  titulo: 'El permiso del operador de red', puntos: [
    'Hasta 100 kW es un trámite simplificado (CREG 174 de 2021). Antes de comprar, consulta en la página del operador si tu circuito tiene cupo. En EPM, si sale en rojo piden un estudio de conexión aunque el sistema sea pequeño.',
    'Con la solicitud, EPM pide el unifilar, las memorias de cálculo, las fichas de los equipos, la protección anti-isla y el certificado de experiencia o competencia de quien instala. Para conectar piden además la declaración y el dictamen del RETIE.',
    'El inversor debe tener certificado de producto. El formulario de EPM pregunta si cumple UL 1741, IEEE 1547 o IEC 61727.',
    'La aprobación dura 6 meses, y se puede prorrogar 3 más.',
    'Si vas a entregar excedentes, el medidor debe ser bidireccional: el que vende el operador, o uno tuyo que pase por su laboratorio. Si no, el inversor lleva un control que impide inyectar, y se describe en la solicitud.'
  ]
};

/** Dejar sin corriente el tablero donde entra el sistema. `ademas`: lo que falte abrir. */
export const pasosTablero = (ademas = ''): PasoGuia[] => [
  { id: 'probador', titulo: 'Comprueba que el multímetro sirve', detalle: 'Mide en un toma con corriente: debe marcar cerca de 120 V. Mide también una pila o batería en voltios de continua. Si alguno falla, no lo uses.' },
  { id: 'cortar', titulo: 'Baja el breaker principal y bloquéalo', detalle: `Baja el principal del tablero, porque vas a trabajar junto al barraje. Ponle candado y un aviso: "No energizar".${ademas && ` ${ademas}`}` },
  { id: 'medir', titulo: 'Mide que no haya corriente', detalle: 'En el barraje, entre las dos fases, de cada fase al neutro y de cada fase a tierra. Todo debe dar cero. Vuelve a la pila y confirma que el multímetro sigue marcando.', cuidado: 'La entrada del breaker principal sigue con corriente aunque lo bajes: viene del medidor. No la toques.' }
];

export const PASO_ISLA: PasoGuia = {
  id: 'isla', titulo: 'Prueba la protección anti-isla', detalle: 'Con sol y el inversor entregando, baja su breaker. Debe dejar de entregar en 2 segundos o menos, y volver solo unos minutos después de subirlo.',
  cuidado: 'Si sigue entregando sin red, apágalo y no lo uses: puede matar a un liniero.'
};
