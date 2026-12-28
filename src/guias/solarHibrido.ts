import type { CableMontado, Montaje, Punto } from '../equipos3d/tipos';
import type { DatosEsquema, HiloEsquema } from '../ui/design';
import { retie } from './comun';
import { cadena, idsPaneles, idsSerie, techoSolar } from './solar3d';
import {
  APAGADO_RAPIDO, ARCO_Y_FUGA, AVISO_BATERIA, AVISO_SOLAR, BARRAJE, CABLE_SOLAR, CADENAS_PARALELO, CANALIZACION, CREG_174, EQUIPO_APAGADO, FUENTE_EPM, HERRAMIENTAS_SOLAR, materialesTecho, ntc, NTC_PANELES, ntcRevisada, PARAR_SOLAR, pasosPaneles, pasosTecho, PERMISO_RED, RAYOS,
  ROTULO_BREAKER, ROTULO_PANELES, SIN_BANO, TECHO, TIERRA_JUNTO, TOPE_CADENA
} from './solarComun';
import { ejemplo5kW } from './solarRed';
import type { Guia } from './tipos';

/** Sistema híbrido: un inversor que maneja paneles, batería y red, con un tablero aparte para lo que debe seguir prendido.
 * Los que entregan a la red (Deye SUN-5/6K-SG05LP2) trabajan con dos fases; los que solo la usan de respaldo (Growatt SPF) no pueden inyectar. */

const PANELES = 3;
const punta = (x: number, y1: number, y2: number): [number, number][] => [[x, y1], [x, y2]];

function esquema(entrega: boolean): DatosEsquema {
  const casa: HiloEsquema[] = entrega
    ? [{ id: 'fase-casa', color: 'negro', puntos: punta(140, 330, 404) }, { id: 'fase-2-casa', color: 'azul', puntos: punta(166, 330, 404) }, { id: 'neutro-casa', color: 'blanco', puntos: punta(206, 330, 404) }]
    : [{ id: 'fase-casa', color: 'negro', puntos: punta(140, 330, 404) }, { id: 'neutro-casa', color: 'blanco', puntos: punta(206, 330, 404) }];
  const red: HiloEsquema[] = entrega
    ? [{ id: 'fase', color: 'negro', puntos: punta(246, 330, 404) }, { id: 'fase-2', color: 'azul', puntos: punta(268, 330, 404) }, { id: 'neutro', color: 'blanco', puntos: punta(296, 330, 404) }]
    : [{ id: 'fase', color: 'negro', puntos: punta(246, 330, 404) }, { id: 'neutro', color: 'blanco', puntos: punta(296, 330, 404) }];
  return {
    titulo: `Sistema solar híbrido, ${entrega ? 'entrega a la red' : 'solo usa la red'}`, ancho: 360, alto: 640,
    descripcion: `Los paneles van en serie a la caja de continua y de ahí al inversor. La batería llega al inversor a través de un breaker de continua. El inversor tiene dos lados de alterna: uno se une al tablero principal, que es la red, y el otro alimenta el tablero de respaldo. Cada lado lleva ${entrega ? 'dos fases y neutro' : 'fase y neutro'}. Todas las tierras llegan al barraje del tablero principal.`,
    aparatos: [
      ...[10, 126, 242].map((x, i) => ({ id: `panel${i + 1}`, x, y: 10, ancho: 108, alto: 56 })), { id: 'continua', x: 10, y: 136, ancho: 340, alto: 56 }, { id: 'inversor', x: 10, y: 250, ancho: 320, alto: 80 },
      { id: 'corte', x: 10, y: 404, ancho: 104, alto: 56 }, { id: 'bateria', x: 10, y: 520, ancho: 104, alto: 56 }, { id: 'respaldo', x: 124, y: 404, ancho: 104, alto: 92 }, { id: 'principal', x: 238, y: 404, ancho: 112, alto: 92 }
    ],
    hilos: [
      { id: 'serie-1', color: 'negro', puntos: [[100, 66], [100, 82], [144, 82], [144, 66]] }, { id: 'serie-2', color: 'negro', puntos: [[216, 66], [216, 82], [260, 82], [260, 66]] },
      { id: 'mas', color: 'rojo', puntos: punta(40, 66, 136) }, { id: 'menos', color: 'negro', puntos: [[300, 66], [300, 104], [120, 104], [120, 136]] }, { id: 'tierra-paneles', color: 'verde', puntos: punta(338, 66, 136) },
      { id: 'mas-inversor', color: 'rojo', puntos: punta(40, 192, 250) }, { id: 'menos-inversor', color: 'negro', puntos: punta(120, 192, 250) }, { id: 'tierra-caja', color: 'verde', puntos: punta(341, 192, 404) },
      { id: 'mas-carga', color: 'rojo', puntos: punta(36, 330, 404) }, { id: 'menos-carga', color: 'negro', puntos: punta(88, 330, 404) }, { id: 'mas-bateria', color: 'rojo', puntos: punta(36, 460, 520) }, { id: 'menos-bateria', color: 'negro', puntos: punta(88, 460, 520) },
      ...casa, ...red, { id: 'tierra', color: 'verde', puntos: punta(319, 330, 404) },
      { id: 'tierra-respaldo', color: 'verde', puntos: [[200, 496], [200, 528], [270, 528], [270, 496]] }, { id: 'tierra-bateria', color: 'verde', puntos: [[62, 576], [62, 604], [320, 604], [320, 496]] }
    ],
    empalmes: [
      { id: 'n-tierra', numero: 1, x: 235, y: 528 }, { id: 'n-continua', numero: 2, x: 80, y: 221 }, { id: 'n-respaldo', numero: 3, x: 186, y: 367 }, { id: 'n-red', numero: 4, x: entrega ? 282 : 271, y: 367 },
      { id: 'n-bateria', numero: 5, x: 62, y: 490 }, { id: 'n-paneles', numero: 6, x: 80, y: 118 }
    ],
    rotulos: [
      ...[64, 180, 296].map((x, i) => ({ x, y: 32, texto: `Panel ${i + 1}`, fuerte: true })), { x: 40, y: 58, texto: '+' }, { x: 100, y: 58, texto: '−' }, { x: 144, y: 58, texto: '+' }, { x: 216, y: 58, texto: '−' }, { x: 260, y: 58, texto: '+' }, { x: 300, y: 58, texto: '−' },
      { x: 230, y: 160, texto: 'Caja de continua', fuerte: true }, { x: 230, y: 180, texto: 'seccionador y DPS' }, { x: 40, y: 153, texto: '+' }, { x: 120, y: 153, texto: '−' }, { x: 40, y: 185, texto: '+' }, { x: 120, y: 185, texto: '−' },
      { x: 40, y: 267, texto: '+' }, { x: 80, y: 267, texto: 'paneles' }, { x: 120, y: 267, texto: '−' }, { x: 215, y: 284, texto: 'Inversor híbrido', fuerte: true }, { x: 36, y: 323, texto: '+' }, { x: 62, y: 307, texto: 'batería' }, { x: 88, y: 323, texto: '−' },
      { x: 173, y: 323, texto: 'casa' }, { x: 271, y: 323, texto: 'red' }, { x: 319, y: 323, texto: 'T' },
      { x: 62, y: 428, texto: 'Breaker c.c.', fuerte: true }, { x: 62, y: 448, texto: 'de 2 polos' }, { x: 62, y: 545, texto: 'Batería', fuerte: true }, { x: 62, y: 565, texto: '48 V' },
      { x: 176, y: 440, texto: 'Tablero de', fuerte: true }, { x: 176, y: 458, texto: 'respaldo', fuerte: true }, { x: 294, y: 440, texto: 'Tablero', fuerte: true }, { x: 294, y: 458, texto: 'principal', fuerte: true }, { x: 294, y: 478, texto: 'del medidor' },
      { x: 190, y: 622, texto: 'todas las tierras, al tablero principal' }
    ]
  };
}

function montaje(entrega: boolean, techo: string): Montaje {
  const arriba = { paneles: PANELES, tipo: techo, en: [2, 64, 24] as Punto };
  const casa: CableMontado[] = [
    { id: 'fase-casa', color: 'negro', de: 'inversor.casa1', a: 'respaldo.fase' }, ...(entrega ? [{ id: 'fase-2-casa', color: 'azul' as const, de: 'inversor.casa2', a: 'respaldo.fase2' }] : []),
    { id: 'neutro-casa', color: 'blanco', de: 'respaldo.neutro', a: 'inversor.casaN' }
  ];
  const red: CableMontado[] = [
    { id: 'fase', color: 'negro', de: 'principal.fase', a: 'inversor.red1' }, ...(entrega ? [{ id: 'fase-2', color: 'azul' as const, de: 'principal.fase2', a: 'inversor.red2' }] : []),
    { id: 'neutro', color: 'blanco', de: 'inversor.redN', a: 'principal.neutro' }
  ];
  const ids = (l: CableMontado[]) => l.map((c) => c.id), panel = ['mas', ...idsSerie(PANELES), 'menos', 'mas-inversor', 'menos-inversor'], pila = ['mas-carga', 'menos-carga', 'mas-bateria', 'menos-bateria'];
  const polos = entrega ? 2 : 1;
  return {
    piezas: [
      ...techoSolar(arriba),
      { id: 'continua', tipo: 'cajaContinua', en: [-44, 14, 0], rotulo: { texto: 'Caja de continua', en: [-4, 9, 9] } },
      { id: 'inversor', tipo: 'inversor', en: [10, 12, 0], opciones: { ancho: 66, bornes: entrega ? 'mas,menos,,batMas,batMenos,,casa1,casa2,casaN,,red1,red2,redN,,tierra' : 'mas,menos,,batMas,batMenos,,casa1,casaN,,,red1,redN,,,tierra' }, rotulo: { texto: 'Inversor', en: [6, 12, 15] } },
      { id: 'corte', tipo: 'corteBateria', en: [-38, -32, 0], rotulo: { texto: 'Breaker c.c.', en: [-6, 8, 9] } }, { id: 'bateria', tipo: 'bateria', en: [-38, -68, 0], escala: 0.9, rotulo: { texto: 'Batería', en: [0, -9, 21] } },
      { id: 'respaldo', tipo: 'tablero', en: [8, -44, 0], opciones: { ancho: 36, orden: 'fase,neutro,tierra', polos, tierras: 0, tierrasAbajo: 1 }, rotulo: { texto: 'Respaldo', en: [0, -8, 9] } },
      { id: 'principal', tipo: 'tablero', en: [48, -44, 0], opciones: { ancho: 36, orden: 'fase,neutro,tierra', polos, tierras: 2, tierrasAbajo: 2 }, rotulo: { texto: 'Principal', en: [0, -8, 9] } },
      { id: 'n-tierra', tipo: 'marca', en: [54, -22, 10], numero: 1 }, { id: 'n-continua', tipo: 'marca', en: [-34, -8, 12], numero: 2 }, { id: 'n-respaldo', tipo: 'marca', en: [6, -22, 12], numero: 3 }, { id: 'n-red', tipo: 'marca', en: [33, -22, 12], numero: 4 },
      { id: 'n-bateria', tipo: 'marca', en: [-34, -52, 14], numero: 5 }, { id: 'n-paneles', tipo: 'marca', en: [-46, 37, 18], numero: 6 }
    ],
    cables: [
      ...cadena(arriba, -44, 14),
      { id: 'mas-inversor', color: 'rojo', de: 'continua.masSale', a: 'inversor.mas', via: [[-50, -8, 6], [-38, -14, 7], [-24, -13, 8]] },
      { id: 'menos-inversor', color: 'negro', de: 'inversor.menos', a: 'continua.menosSale', via: [[-20, -11, 8], [-36, -10.5, 7], [-46, -5, 6]] },
      { id: 'mas-carga', color: 'rojo', de: 'corte.mas1', a: 'inversor.batMas', via: [[-38, -18, 8], [-10, -16, 9]] }, { id: 'menos-carga', color: 'negro', de: 'inversor.batMenos', a: 'corte.menos1', via: [[-6, -18, 9], [-32, -21, 8]] },
      { id: 'mas-bateria', color: 'rojo', de: 'bateria.mas', a: 'corte.mas2', via: [[-35, -53, 19]] }, { id: 'menos-bateria', color: 'negro', de: 'corte.menos2', a: 'bateria.menos', via: [[-30, -53, 19]] },
      ...casa, ...red,
      { id: 'tierra', color: 'verde', de: 'inversor.tierra', a: 'principal.tierra' }, { id: 'tierra-caja', color: 'verde', de: 'continua.tierra', a: 'principal.tierra2', via: [[-33, -4, 2.5], [-14, -19, 2.5], [30, -27, 2.5], [48, -28, 2.5]] },
      { id: 'tierra-respaldo', color: 'verde', de: 'respaldo.tierraAbajo', a: 'principal.tierraAbajo2', via: [[24, -63, 3], [50, -63, 3]] },
      { id: 'tierra-bateria', color: 'verde', de: 'bateria.tierra', a: 'principal.tierraAbajo', via: [[-40, -80, 24], [-8, -80, 12], [50, -72, 4]] }
    ],
    funciona: {
      controles: [
        { id: 'sol', pregunta: 'Afuera', valores: [{ id: 'dia', texto: 'Hay sol' }, { id: 'noche', texto: 'Es de noche' }] },
        { id: 'red', pregunta: 'Red', valores: [{ id: 'hay', texto: 'Hay red' }, { id: 'cayo', texto: 'Se fue la luz' }] }
      ],
      ver: ({ sol, red: r }) => {
        const dia = sol !== 'noche', hay = r !== 'cayo', deRed = hay && !dia && !entrega, exporta = hay && dia && entrega, usaPila = !deRed;
        return {
          noche: !dia, posiciones: { principal: 'arriba', respaldo: 'arriba', corte: 'arriba' },
          conCorriente: [...(dia ? panel : []), ...(usaPila ? pila : []), ...ids(casa), ...(deRed || exporta ? ids(red) : [])], alReves: [...(dia ? pila : []), ...(exporta ? ids(red) : [])],
          encendidas: ['inversor', ...(usaPila ? ['bateria'] : []), ...(dia ? idsPaneles(PANELES) : [])],
          texto: !hay ? `El inversor se separa de la red y el tablero de respaldo sigue prendido${dia ? ' con el sol y la batería' : ' con la batería'}. El principal queda sin luz.`
            : exporta ? 'El sol alimenta la casa y carga la batería. Lo que sobra sale a la red por el tablero principal.'
              : dia ? 'El sol alimenta el respaldo y carga la batería. La red está en espera, y nada sale hacia ella.'
                : entrega ? 'La casa usa primero la batería. Al llegar a la reserva que escogiste, el inversor pasa a la red.' : 'La red pasa derecho por el inversor hasta el tablero de respaldo. La batería se guarda para cuando falte.'
        };
      }
    }
  };
}

export const SOLAR_HIBRIDO: Guia = {
  id: 'solar-hibrido',
  titulo: 'Solar híbrido: red y batería',
  resumen: 'Paneles, batería y red en un solo inversor, con un tablero que sigue prendido cuando se va la luz.',
  opciones: [
    {
      id: 'entrega', pregunta: '¿Qué hace tu inversor con la red?', valores: [
        { id: 'si', texto: 'Entrega y toma', ayuda: 'Puede vender lo que sobra. Tiene certificado de conexión a red y necesita permiso del operador. Aquí va con dos fases y neutro.' },
        { id: 'no', texto: 'Solo la usa', ayuda: 'Los llaman "off-grid" o "todo en uno": toman de la red cuando falta sol o batería, pero no pueden inyectar. Aquí va a 120 V.' }
      ]
    },
    TECHO
  ],
  armar({ entrega: e, techo }) {
    const entrega = e !== 'no', x = ejemplo5kW(240), fases = entrega ? 'las dos fases y el neutro' : 'la fase y el neutro';
    return {
      aviso: `${AVISO_SOLAR} ${AVISO_BATERIA}`,
      parar: [...PARAR_SOLAR, ...(entrega ? ['El operador de red todavía no aprueba la conexión: puedes instalarlo, pero no conectarlo a la red.'] : ['Alguien quiere unir la salida del inversor con el tablero que ya tiene red. Eso lo quema y pone en peligro a los linieros.'])],
      previo: [
        {
          titulo: 'Los tamaños', puntos: [
            'Primero escoge qué debe seguir prendido sin red: nevera, luces, internet, bomba. Suma sus vatios con el arranque: eso debe caber en la salida de respaldo del inversor. Duchas y estufas se quedan en el principal.',
            'Batería y paneles: la página Solar de tu proyecto simula el año con tu consumo y tu batería.',
            'Paneles en serie: la suma de los Voc en la madrugada más fría, por debajo del máximo del inversor. En los híbridos suele ser de 450 a 500 V.', TOPE_CADENA, CADENAS_PARALELO,
            entrega ? `Alterna: uno de 5 kW a 240 V da ${x.corriente} A y lleva ${x.breaker} A y ${x.calibre} AWG. Pero la entrada de red también alimenta el respaldo, así que manda la corriente de paso que diga la ficha.`
              : 'Alterna: la entrada lleva la corriente de la casa más la del cargador. Usa el breaker que pide la ficha, no el de la potencia nominal.',
            ...(entrega ? [`Barraje del principal: ${BARRAJE}. La página Solar de tu proyecto lo revisa.`] : []),
            'Breaker de la batería: el de la ficha del inversor. Uno de 5 kW a 48 V toma más de 100 A. Debe ser de continua, y cortar la corriente de cortocircuito de la batería.', APAGADO_RAPIDO, RAYOS
          ]
        },
        entrega ? {
          titulo: PERMISO_RED.titulo, puntos: [...PERMISO_RED.puntos, 'El formulario de EPM pregunta también si hay baterías y de qué capacidad. Para limitar la inyección, el inversor necesita sus sensores de corriente (CT).']
        } : {
          titulo: 'Con el operador de red', puntos: ['Como no puede inyectar, para la red es una carga más. Guarda la ficha donde lo dice, por si te la piden. La instalación igual debe cumplir el RETIE.']
        }
      ],
      esquema: esquema(entrega),
      notaEsquema: 'Los números son el orden en que se conecta: 1 tierras, 2 continua sin voltaje, 3 salida a la casa, 4 entrada de red, 5 batería, 6 paneles. Cada inversor pone sus bornes en otro orden: guíate por los nombres y no por el lugar.',
      montaje: montaje(entrega, techo),
      materiales: [
        'Paneles iguales: misma marca, modelo y potencia', ...materialesTecho(techo),
        entrega ? 'Inversor híbrido de fase partida 120/240 V y 60 Hz, con certificado de conexión a red, anti-isla y sus sensores de corriente (CT)' : 'Inversor cargador de 120 V y 60 Hz, onda senoidal pura, con regulador MPPT y transferencia adentro', ARCO_Y_FUGA, EQUIPO_APAGADO,
        'Batería LiFePO4 de 48 V con BMS, de la lista de compatibles del inversor, y su cable de comunicación', 'Breaker de continua de dos polos para la batería, en su caja y a la vista de ella',
        'Caja de continua: seccionador de dos polos para el Voc de la cadena y DPS para fotovoltaica. Si el inversor ya los trae adentro, la caja sobra', CABLE_SOLAR, 'Conectores MC4 de la misma marca que los del panel, con sus tapas',
        `Tablero de respaldo con barraje de neutro y de tierra separados, y breaker de ${entrega ? 'dos polos' : 'un polo'} para la entrada y la salida del inversor`,
        'Cable de cobre para alterna y para batería, del calibre que pide la ficha, y cable verde para las tierras', CANALIZACION, 'Rótulos y placa del sistema'
      ],
      herramientas: [...HERRAMIENTAS_SOLAR, 'Ponchadora de terminales para cable grueso', 'Llaves con el mango aislado'],
      etapas: [
        {
          titulo: '1. Techo y pared', pasos: [
            ...pasosTecho(techo),
            { id: 'colgar', titulo: 'Cuelga los equipos', detalle: 'Inversor vertical, en una pared que no se queme, a la sombra, con 50 cm libres a los lados, arriba y abajo. La batería a menos de 3 m de cable, en un sitio seco, y lejos de la salida de aire caliente del inversor. ' + SIN_BANO },
            { id: 'separar', titulo: 'Arma el tablero de respaldo', detalle: 'Pasa a él los circuitos que deben seguir prendidos, cada uno con su fase y también con su neutro. En este tablero el neutro y la tierra van separados: solo se unen en el principal. Algunos inversores los unen solos por dentro al quedarse sin red, así que revisa el instructivo.', cuidado: 'Un neutro que se queda en el tablero viejo hace disparar los GFCI y deja aparatos sin retorno cuando se va la luz.' }
          ]
        },
        {
          titulo: '2. Quitar la corriente', pasos: [
            { id: 'probador', titulo: 'Comprueba que el multímetro sirve', detalle: 'Mide en un toma con corriente: cerca de 120 V. En voltios de continua mide la batería. Si alguno falla, no lo uses.' },
            { id: 'cortar', titulo: 'Abre todos los cortes', detalle: 'Breaker principal abajo, con candado y aviso. Breaker de la batería abajo, módulos de batería apagados y seccionador de los paneles abierto.' },
            { id: 'medir', titulo: 'Mide que no haya voltaje', detalle: 'En los dos tableros, entre fases, de cada fase al neutro y a tierra. En las cajas, entre + y −. Todo debe dar cero.', cuidado: 'La entrada del breaker principal sigue con corriente aunque lo bajes: viene del medidor. No la toques.' }
          ]
        },
        {
          titulo: '3. Conectar', pasos: [
            { id: 'tierra', titulo: 'Conexión 1: todas las tierras', resalta: ['tierra', 'tierra-paneles', 'tierra-caja', 'tierra-respaldo', 'tierra-bateria', 'n-tierra'], detalle: 'Los marcos bajan a la caja de continua. ' + TIERRA_JUNTO + ' La caja, el inversor, la carcasa de la batería y el tablero de respaldo llegan al barraje de tierra del principal, que ya va a la varilla.', cuidado: 'El + y el − de los paneles y de la batería no van a tierra.' },
            { id: 'continua', titulo: 'Conexión 2: la continua, sin voltaje todavía', resalta: ['mas-inversor', 'menos-inversor', 'mas-carga', 'menos-carga', 'n-continua'], detalle: 'De la caja de continua a los bornes PV del inversor. Del breaker de la batería a los bornes BAT. Los de la batería van al torque de la ficha: por ahí pasan más de 100 A.', cuidado: 'PV y BAT no se pueden cruzar: los paneles traen cientos de voltios y la batería 48.' },
            { id: 'respaldo', titulo: 'Conexión 3: la salida a la casa', resalta: [...(entrega ? ['fase-casa', 'fase-2-casa'] : ['fase-casa']), 'neutro-casa', 'n-respaldo'], detalle: `Del borne ${entrega ? 'LOAD' : 'AC OUT'} del inversor al tablero de respaldo: ${fases}.`, cuidado: `Si cambias ${entrega ? 'LOAD con GRID' : 'AC OUT con AC IN'}, el inversor se quema apenas llegue la red.` },
            { id: 'fase', titulo: 'Conexión 4: la entrada de red', resalta: [...(entrega ? ['fase', 'fase-2'] : ['fase']), 'neutro', 'n-red'], detalle: `De un breaker nuevo del tablero principal, abajo, al borne ${entrega ? 'GRID' : 'AC IN'}: ${fases}. ${entrega ? 'Pon los sensores CT en las dos fases que vienen del medidor, con la flecha hacia el inversor y cada uno en su fase.' : 'Los circuitos que pasaste al respaldo ya no deben tener breaker en el principal.'}`, ...(entrega ? { cuidado: 'Como va a alimentar el barraje, el breaker va en el extremo contrario al principal, y se revisa la regla del 120 % del barraje.' } : {}) },
            { id: 'bateria', titulo: 'Conexión 5: la batería', resalta: ['mas-bateria', 'menos-bateria', 'n-bateria'], detalle: 'Con el breaker abajo y los módulos apagados: rojo al +, negro al −. Varios módulos van en paralelo, nunca en serie, y con cables iguales. Conecta el cable de comunicación.', cuidado: 'Mide la polaridad antes de subir el breaker. Al revés daña el inversor, y la garantía no lo cubre.' }
          ]
        },
        { titulo: '4. Paneles', pasos: pasosPaneles(6, PANELES, [...idsSerie(PANELES), 'mas', 'menos', 'n-paneles']) },
        {
          titulo: '5. Rotular y encender', pasos: [
            { id: 'rotulos', titulo: 'Pon los rótulos', detalle: `${ROTULO_PANELES} En el breaker de la batería escribe su voltaje, su corriente de cortocircuito y la fecha de ese cálculo. En los dos tableros avisa que hay varias fuentes y dónde se corta cada una.${entrega ? ` ${ROTULO_BREAKER}` : ''}` },
            { id: 'encender', titulo: 'Enciende primero la batería', detalle: 'Enciende los módulos, sube su breaker y prende el inversor. En la pantalla escoge el tipo de batería, la corriente máxima de carga de su ficha y la red de tu casa a 60 Hz. Mide la salida de respaldo antes de subir sus breakers.' },
            { id: 'red-si', titulo: 'Después la red, y de último los paneles', detalle: `Sube el principal y el breaker de entrada del inversor. Cuando reconozca la red, cierra el seccionador de los paneles. El orden exacto es el del instructivo.${entrega ? ' Revisa en la pantalla que la potencia de la red cambie de signo cuando entrega: si no, un CT está al revés.' : ''}` },
            { id: 'apagon', titulo: 'Simula un apagón', detalle: 'Baja el breaker principal. El tablero de respaldo debe seguir prendido, y en el principal no debe haber voltaje: mídelo.', cuidado: 'Si en el principal queda voltaje sin red, el inversor está mal conectado y puede matar a un liniero. Apágalo.' },
            { id: 'apagar', titulo: 'Aprende a apagarlo todo', detalle: 'Breaker de red, seccionador de los paneles, inversor, breaker de la batería y módulos. Bajar solo el principal no lo apaga: el respaldo sigue vivo.' }
          ]
        }
      ],
      fallas: [
        { sintoma: 'Al irse la luz se apaga todo', revisar: 'La batería está en su reserva, su breaker quedó abajo, o el circuito sigue en el principal.' },
        { sintoma: 'Los GFCI del respaldo se disparan', revisar: 'Un neutro cruzado entre los dos tableros, o el neutro y la tierra unidos también en el de respaldo.' },
        { sintoma: 'Marca sobrecarga sin red', revisar: 'Hay más prendido de lo que da el respaldo. Saca un circuito o prende por turnos.' },
        { sintoma: 'No reconoce la batería', revisar: 'El cable de comunicación, o la marca que escogiste en la pantalla. Algunas baterías piden además poner una dirección en sus interruptores.' },
        ...(entrega ? [{ sintoma: 'Compra energía aunque sobre sol', revisar: 'Un sensor CT al revés o en la fase equivocada.' }] : []),
        { sintoma: 'Marca falla de aislamiento o de arco', revisar: 'Abre el seccionador de los paneles y revisa conectores y cables contra el riel. No la reinicies hasta encontrarla.' }
      ],
      referencias: [retie('3.17.23'), retie('3.17.21'), retie('3.17.3'), retie('3.17.27'), retie('3.18.3'), retie('Tabla 3.5.b'), ...NTC_PANELES, ntc('480.7'), ...(entrega ? [ntc('705.12'), ntc('705.60(B)'), CREG_174] : [])],
      fuentes: [entrega ? 'Deye SUN-5/6/8/10/12K-SG05LP2, inversor híbrido' : 'Growatt SPF 3500 y 5000 ES, inversor cargador', 'Pylontech US5000, batería de litio', 'Stäubli, conectores MC4', 'LONGi, instalación de paneles', 'Enstall ClickFit EVO, estructura', ...(entrega ? [FUENTE_EPM] : [])],
      salvedad: ntcRevisada(entrega ? 'artículos 480, 690 y 705' : 'artículos 480 y 690')
    };
  }
};
