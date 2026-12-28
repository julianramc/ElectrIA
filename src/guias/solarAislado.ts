import { DEFAULT_PANEL } from '../calc/solar';
import { numeroEs } from '../calc/numeroEs';
import type { CableMontado, Montaje, PiezaMontada, Punto } from '../equipos3d/tipos';
import type { DatosEsquema } from '../ui/design';
import { retie } from './comun';
import { cadena, idsPaneles, idsSerie, techoSolar } from './solar3d';
import {
  APAGADO_RAPIDO, ARCO_Y_FUGA, AVISO_BATERIA, AVISO_SOLAR, CABLE_SOLAR, CADENAS_PARALELO, CANALIZACION, EQUIPO_APAGADO, HERRAMIENTAS_SOLAR, materialesTecho, ntc, NTC_PANELES, ntcRevisada, PANEL_W, PARAR_SOLAR, pasosPaneles, pasosTecho, RAYOS, ROTULO_PANELES, SIN_BANO, TECHO, TIERRA_JUNTO, vocDe
} from './solarComun';
import type { Guia } from './tipos';

/** Sistema aislado: paneles, regulador MPPT, batería con su breaker y su fusible, e inversor de 120 V para la casa.
 * Se conecta la batería antes que los paneles, porque el regulador lee de ella el voltaje del sistema (Victron SmartSolar). Neutro y tierra se unen
 * una sola vez, en el tablero: la salida del inversor no tiene referencia a tierra (Victron Phoenix). */

const PANELES = 2;
/** Lo que toma de la batería un inversor de 2 kW con 90 % de rendimiento. */
const amperios = (voltios: number) => numeroEs(2000 / (voltios * 0.9), 0);

function esquema(litio: boolean): DatosEsquema {
  return {
    titulo: `Sistema solar aislado, con batería de ${litio ? 'litio' : 'plomo'}`, ancho: 360, alto: 752,
    descripcion: 'Dos paneles en serie bajan a la caja de continua, y de ahí al regulador. El regulador carga la batería a través de un breaker de continua. El inversor toma de la batería a través de un fusible '
      + `y alimenta el tablero de la casa con fase y neutro. ${litio ? 'La batería es un módulo de litio' : 'La batería son dos bloques de 12 voltios en serie'}. En el tablero se unen el neutro y la tierra, y de ahí baja el cable a la varilla.`,
    aparatos: [
      { id: 'panel1', x: 10, y: 10, ancho: 165, alto: 56 }, { id: 'panel2', x: 185, y: 10, ancho: 165, alto: 56 }, { id: 'continua', x: 10, y: 136, ancho: 340, alto: 56 },
      { id: 'regulador', x: 10, y: 246, ancho: 290, alto: 56 }, { id: 'cajabat', x: 10, y: 356, ancho: 300, alto: 62 },
      ...(litio ? [{ id: 'bateria', x: 10, y: 480, ancho: 150, alto: 56 }] : [{ id: 'bateria1', x: 10, y: 480, ancho: 70, alto: 56 }, { id: 'bateria2', x: 90, y: 480, ancho: 70, alto: 56 }]),
      { id: 'inversor', x: 180, y: 480, ancho: 140, alto: 56 }, { id: 'tablero', x: 10, y: 600, ancho: 340, alto: 62 }, { id: 'varilla', x: 250, y: 714, ancho: 100, alto: 30 }
    ],
    hilos: [
      { id: 'serie-1', color: 'negro', puntos: [[145, 66], [145, 82], [215, 82], [215, 66]] }, { id: 'mas', color: 'rojo', puntos: [[40, 66], [40, 136]] },
      { id: 'menos', color: 'negro', puntos: [[300, 66], [300, 104], [120, 104], [120, 136]] }, { id: 'tierra-paneles', color: 'verde', puntos: [[335, 66], [335, 136]] },
      { id: 'mas-regulador', color: 'rojo', puntos: [[40, 192], [40, 246]] }, { id: 'menos-regulador', color: 'negro', puntos: [[120, 192], [120, 246]] },
      { id: 'mas-carga', color: 'rojo', puntos: [[40, 302], [40, 356]] }, { id: 'menos-carga', color: 'negro', puntos: [[120, 302], [120, 356]] },
      { id: 'mas-inversor', color: 'rojo', puntos: [[290, 418], [290, 480]] }, { id: 'menos-inversor', color: 'negro', puntos: [[210, 418], [210, 480]] },
      ...(litio ? [{ id: 'mas-bateria', color: 'rojo' as const, puntos: [[40, 418], [40, 480]] as [number, number][] }, { id: 'menos-bateria', color: 'negro' as const, puntos: [[120, 418], [120, 480]] as [number, number][] }]
        : [
          { id: 'mas-bateria', color: 'rojo' as const, puntos: [[30, 418], [30, 480]] as [number, number][] }, { id: 'menos-bateria', color: 'negro' as const, puntos: [[142, 418], [142, 480]] as [number, number][] },
          { id: 'serie-bateria', color: 'negro' as const, puntos: [[62, 480], [62, 464], [108, 464], [108, 480]] as [number, number][] }
        ]),
      { id: 'fase', color: 'negro', puntos: [[205, 536], [205, 600]] }, { id: 'neutro', color: 'blanco', puntos: [[255, 536], [255, 600]] }, { id: 'tierra-inversor', color: 'verde', puntos: [[305, 536], [305, 600]] },
      { id: 'tierra-caja', color: 'verde', puntos: [[335, 192], [335, 600]] }, ...(litio ? [{ id: 'tierra-bateria', color: 'verde' as const, puntos: [[85, 536], [85, 600]] as [number, number][] }] : []),
      { id: 'tierra-neutro', color: 'verde', puntos: [[200, 662], [200, 682], [270, 682], [270, 662]] }, { id: 'tierra', color: 'verde', puntos: [[320, 662], [320, 714]] }
    ],
    empalmes: [{ id: 'n-tierra', numero: 1, x: 320, y: 688 }, { id: 'n-continua', numero: 2, x: 80, y: 219 }, { id: 'n-alterna', numero: 3, x: 230, y: 568 }, { id: 'n-bateria', numero: 4, x: litio ? 80 : 85, y: 440 }, { id: 'n-paneles', numero: 5, x: 80, y: 118 }],
    rotulos: [
      { x: 92, y: 32, texto: 'Panel 1', fuerte: true }, { x: 268, y: 32, texto: 'Panel 2', fuerte: true }, { x: 40, y: 58, texto: '+' }, { x: 145, y: 58, texto: '−' }, { x: 215, y: 58, texto: '+' }, { x: 300, y: 58, texto: '−' },
      { x: 230, y: 160, texto: 'Caja de continua', fuerte: true }, { x: 230, y: 180, texto: 'seccionador y DPS' }, { x: 40, y: 153, texto: '+' }, { x: 120, y: 153, texto: '−' }, { x: 40, y: 185, texto: '+' }, { x: 120, y: 185, texto: '−' },
      { x: 215, y: 270, texto: 'Regulador MPPT', fuerte: true }, { x: 80, y: 263, texto: 'paneles' }, { x: 80, y: 295, texto: 'batería' }, { x: 40, y: 263, texto: '+' }, { x: 120, y: 263, texto: '−' }, { x: 40, y: 295, texto: '+' }, { x: 120, y: 295, texto: '−' },
      { x: 215, y: 380, texto: 'Caja de la batería', fuerte: true }, { x: 60, y: 384, texto: 'breaker c.c.' }, { x: 283, y: 410, texto: 'fusible' }, { x: 210, y: 410, texto: '−' },
      ...(litio ? [{ x: 85, y: 512, texto: 'Batería de litio', fuerte: true }, { x: 40, y: 496, texto: '+' }, { x: 120, y: 496, texto: '−' }]
        : [{ x: 45, y: 520, texto: '12 V', fuerte: true }, { x: 125, y: 520, texto: '12 V', fuerte: true }, { x: 30, y: 498, texto: '+' }, { x: 62, y: 498, texto: '−' }, { x: 108, y: 498, texto: '+' }, { x: 142, y: 498, texto: '−' }]),
      { x: 250, y: 512, texto: 'Inversor', fuerte: true }, { x: 210, y: 496, texto: '−' }, { x: 290, y: 496, texto: '+' }, { x: 205, y: 530, texto: 'L' }, { x: 255, y: 530, texto: 'N' }, { x: 305, y: 530, texto: 'T' },
      { x: 90, y: 628, texto: 'Tablero de la casa', fuerte: true }, { x: 205, y: 616, texto: 'breaker' }, { x: 200, y: 654, texto: 'neutro' }, { x: 300, y: 654, texto: 'tierra' }, { x: 190, y: 688, texto: 'puente, uno solo', ancla: 'end' }, { x: 300, y: 734, texto: 'Varilla', fuerte: true }
    ]
  };
}

function montaje(litio: boolean, techo: string): Montaje {
  const baterias: PiezaMontada[] = litio ? [{ id: 'bateria', tipo: 'bateria', en: [-20, -68, 0], opciones: { tipo: 'litio' }, rotulo: { texto: 'Batería', en: [-6, -9, 23] } }]
    : [
      { id: 'bateria1', tipo: 'bateria', en: [-31, -68, 0], opciones: { tipo: 'plomo' }, rotulo: { texto: '12 V', en: [0, -3, 20] } },
      { id: 'bateria2', tipo: 'bateria', en: [-13, -68, 0], opciones: { tipo: 'plomo' }, rotulo: { texto: '12 V', en: [0, -3, 20] } }
    ];
  const banco: CableMontado[] = litio ? [
    { id: 'mas-bateria', color: 'rojo', de: 'bateria.mas', a: 'cajabat.batMas', via: [[-20, -54, 20]] }, { id: 'menos-bateria', color: 'negro', de: 'cajabat.batMenos', a: 'bateria.menos', via: [[-13, -54, 20]] },
    { id: 'tierra-bateria', color: 'verde', de: 'bateria.tierra', a: 'tablero.tierraAbajo2', via: [[-22, -80, 25], [10, -82, 14], [44, -74, 5]] }
  ] : [
    { id: 'mas-bateria', color: 'rojo', de: 'bateria1.mas', a: 'cajabat.batMas' }, { id: 'menos-bateria', color: 'negro', de: 'cajabat.batMenos', a: 'bateria2.menos' },
    { id: 'serie-bateria', color: 'negro', de: 'bateria2.mas', a: 'bateria1.menos' }
  ];
  const arriba = { paneles: PANELES, tipo: techo, en: [-6, 66, 24] as Punto };
  const panel = ['mas', ...idsSerie(PANELES), 'menos', 'mas-regulador', 'menos-regulador', 'mas-carga', 'menos-carga'];
  const dcCasa = ['mas-inversor', 'menos-inversor', 'fase', 'neutro'], pila = banco.map((c) => c.id).filter((id) => !id.startsWith('tierra'));
  return {
    piezas: [
      ...techoSolar(arriba),
      { id: 'continua', tipo: 'cajaContinua', en: [-38, 18, 0], rotulo: { texto: 'Caja de continua', en: [-2, 9, 9] } },
      { id: 'regulador', tipo: 'regulador', en: [4, 19, 0], opciones: { bornes: 'panelMas,panelMenos,,batMas,batMenos' }, rotulo: { texto: 'Regulador', en: [4, 2, 8] } },
      { id: 'inversor', tipo: 'inversor', en: [44, 14, 0], opciones: { ancho: 30, bornes: 'menos,mas,,L,N,,tierra' }, rotulo: { texto: 'Inversor', en: [0, 14, 15] } },
      { id: 'cajabat', tipo: 'cajaBateria', en: [-20, -30, 0], rotulo: { texto: 'Caja de la batería', en: [0, 9, 9] } }, ...baterias,
      { id: 'tablero', tipo: 'tablero', en: [41, -40, 0], opciones: { ancho: 42, orden: 'fase,neutro,tierra', tierras: 3, tierrasAbajo: litio ? 2 : 1, puente: true }, rotulo: { texto: 'Tablero', en: [-6, -14, 9] } },
      { id: 'varilla', tipo: 'varilla', en: [58, -66, 0], opciones: { largo: 20 }, rotulo: { texto: 'Varilla', en: [0, -14, 10] } },
      { id: 'n-tierra', tipo: 'marca', en: [58, -58, 8], numero: 1 }, { id: 'n-continua', tipo: 'marca', en: [-20, 1, 12], numero: 2 }, { id: 'n-alterna', tipo: 'marca', en: [41, -20, 12], numero: 3 },
      { id: 'n-bateria', tipo: 'marca', en: [-25, -49, 18], numero: 4 }, { id: 'n-paneles', tipo: 'marca', en: [-44, 40, 18], numero: 5 }
    ],
    cables: [
      ...cadena(arriba, -38, 18),
      { id: 'mas-regulador', color: 'rojo', de: 'continua.masSale', a: 'regulador.panelMas', via: [[-43, -2, 6], [-28, -4, 7], [-12, 0, 6]] },
      { id: 'menos-regulador', color: 'negro', de: 'regulador.panelMenos', a: 'continua.menosSale', via: [[-6, 0.5, 7], [-24, -0.5, 9], [-39, 1, 6]] },
      { id: 'mas-carga', color: 'rojo', de: 'regulador.batMas', a: 'cajabat.regMas', via: [[4, 1, 5], [-10, -7, 6], [-30, -9, 6]] },
      { id: 'menos-carga', color: 'negro', de: 'cajabat.regMenos', a: 'regulador.batMenos', via: [[-23, -14, 4], [-2, -10, 6], [10, 0, 5]] },
      { id: 'mas-inversor', color: 'rojo', de: 'cajabat.invMas', a: 'inversor.mas', via: [[0, -13, 6], [30, -13, 8]] },
      { id: 'menos-inversor', color: 'negro', de: 'inversor.menos', a: 'cajabat.invMenos', via: [[30, -9.5, 8], [0, -9.5, 7], [-14, -12, 6]] },
      ...banco,
      { id: 'fase', color: 'negro', de: 'inversor.L', a: 'tablero.fase' }, { id: 'neutro', color: 'blanco', de: 'tablero.neutro', a: 'inversor.N' },
      { id: 'tierra-inversor', color: 'verde', de: 'inversor.tierra', a: 'tablero.tierra' }, { id: 'tierra-caja', color: 'verde', de: 'continua.tierra', a: 'tablero.tierra3', via: [[-28, 2, 2.5], [-2, -8, 2.5], [6, -17, 2.5], [44, -21, 2.5]] },
      { id: 'tierra-neutro', color: 'verde', de: 'tablero.puenteN', a: 'tablero.puenteT' }, { id: 'tierra', color: 'verde', de: 'tablero.tierraAbajo', a: 'varilla.tierra' }
    ],
    funciona: {
      controles: [
        { id: 'sol', pregunta: 'Afuera', valores: [{ id: 'dia', texto: 'Hay sol' }, { id: 'noche', texto: 'Es de noche' }] },
        { id: 'carga', pregunta: 'Batería', valores: [{ id: 'media', texto: 'A media carga' }, { id: 'vacia', texto: 'Descargada' }] },
        { id: 'casa', pregunta: 'Breaker de la casa', valores: [{ id: 'arriba', texto: 'Breaker arriba' }, { id: 'abajo', texto: 'Breaker abajo' }] }
      ],
      ver: ({ sol, carga, casa }) => {
        const dia = sol !== 'noche', usa = casa !== 'abajo' && carga !== 'vacia';
        return {
          noche: !dia, posiciones: { tablero: casa === 'abajo' ? 'abajo' : 'arriba', cajabat: 'arriba' },
          conCorriente: [...(dia ? panel : []), ...(usa ? dcCasa : []), ...(dia || usa ? pila : [])], alReves: dia ? pila : [],
          encendidas: [...(dia ? ['regulador', ...idsPaneles(PANELES)] : []), ...(carga !== 'vacia' ? ['inversor'] : []), ...(litio && (dia || carga !== 'vacia') ? ['bateria'] : [])],
          texto: dia ? (usa ? 'El regulador saca de los paneles lo más que puede. Una parte va al inversor y a la casa, y lo que sobra carga la batería.'
            : carga === 'vacia' ? 'La batería está muy baja, así que el inversor no arranca. Todo el sol va a cargarla, y la casa espera.' : 'La casa no consume y todo el sol va a la batería. Al llenarse, el regulador deja pasar cada vez menos.')
            : usa ? 'De noche la casa vive de la batería. El regulador no deja que la corriente se devuelva a los paneles.'
              : carga === 'vacia' ? 'La batería llegó a su mínimo y el inversor cortó para no dañarla. Vuelve cuando haya sol. Si pasa seguido, falta batería o faltan paneles.' : 'Nadie consume. El inversor encendido igual gasta un poco, así que apágalo si vas a dejar la casa sola.'
        };
      }
    }
  };
}

export const SOLAR_AISLADO: Guia = {
  id: 'solar-aislado',
  titulo: 'Solar aislado con baterías',
  resumen: 'Para donde no llega la red: paneles, regulador, batería e inversor de 120 V.',
  opciones: [
    {
      id: 'bateria', pregunta: '¿Qué batería vas a poner?', valores: [
        { id: 'litio', texto: 'Litio', ayuda: 'LiFePO4 con su electrónica (BMS) adentro. Más cara, dura más ciclos y no pide mantenimiento.' },
        { id: 'plomo', texto: 'Plomo', ayuda: 'AGM, gel o de placa tubular, de ciclo profundo. Las de carro no sirven: se dañan al descargarlas.' }
      ]
    },
    TECHO
  ],
  armar({ bateria, techo }) {
    const litio = bateria !== 'plomo', voltios = litio ? '24 o 48 V' : '24 V';
    return {
      aviso: `${AVISO_SOLAR} ${AVISO_BATERIA}`,
      parar: [...PARAR_SOLAR, 'La casa tiene otra fuente, como una planta o la red, y no hay una transferencia que impida que se junten con el inversor.'],
      previo: [
        {
          titulo: 'Los tamaños', puntos: [
            'Batería y paneles: la página Solar de tu proyecto da los kWh para los días sin sol y los kWp para el mes de menos sol. Marca allí que el sistema trabaja sin red.',
            `Voltaje de la batería: mientras más alto, menos corriente y cable más delgado. Un inversor de 2 kW toma unos ${amperios(12)} A a 12 V, ${amperios(24)} A a 24 V y ${amperios(48)} A a 48 V.`,
            `Regulador: la suma de los Voc en la madrugada más fría debe quedar por debajo de su máximo. Dos paneles de ${PANEL_W} W en serie dan ${vocDe(2)}, y más con frío: uno de 100 V se daña, hace falta uno de 150 V. Su corriente es la potencia de los paneles entre el voltaje de la batería: ${numeroEs(2 * DEFAULT_PANEL.pmaxW, 0)} W a 24 V son ${numeroEs(2 * DEFAULT_PANEL.pmaxW / 24, 0)} A.`,
            'Inversor: de onda senoidal pura, para el aparato que más pida al arrancar y con corte por batería baja. Una nevera o una bomba pide varias veces su potencia.',
            'Tablero: si es de 120/240 V y lo alimentas con este inversor de 120 V, no puede tener circuitos de 240 V ni dos circuitos que compartan un neutro, porque ese neutro se recarga (710.15(C)).',
            CADENAS_PARALELO, APAGADO_RAPIDO, RAYOS
          ]
        },
        {
          titulo: 'Dónde va la batería', puntos: [
            litio ? 'En un sitio seco, sin sol y entre 0 y 50 °C, que es donde se puede cargar.' : 'En un sitio seco, sin sol y con ventilación hacia afuera: al cargarse sueltan hidrógeno, que explota.',
            'A 25 mm o más de la pared, con los bornes tapados. Nunca en un cuarto por donde pase tubería de gas.',
            'Cerca del inversor: ese es el cable que más corriente lleva. El inversor y el regulador no van encima de la batería.'
          ]
        }
      ],
      atajo: {
        titulo: 'Con menos cables', texto: 'Un inversor cargador "todo en uno" trae adentro el regulador y el inversor. Si compras uno, sigue la guía de solar híbrido, escoge "Solo usa la red" y deja su entrada de red sin conectar.'
      },
      esquema: esquema(litio),
      notaEsquema: 'Los números son el orden en que se conecta: 1 tierras, 2 continua sin voltaje, 3 alterna, 4 batería, 5 paneles. La batería va antes que los paneles porque el regulador lee de ella el voltaje del sistema.',
      montaje: montaje(litio, techo),
      materiales: [
        'Paneles iguales: misma marca, modelo y potencia', ...materialesTecho(techo), 'Caja de continua: seccionador de dos polos para el Voc de la cadena y DPS para fotovoltaica',
        `Regulador MPPT para batería de ${voltios} y para el Voc de tu cadena`, ARCO_Y_FUGA, EQUIPO_APAGADO,
        litio ? 'Batería LiFePO4 de 24 o 48 V, con BMS. Su corriente máxima debe cubrir la del inversor' : 'Dos baterías de 12 V de ciclo profundo, iguales, nuevas y de la misma fecha',
        'Si es para el RETIE, la ficha de la batería debe mostrar ciclo profundo con descarga de más del 80 %',
        'Inversor de onda senoidal pura, 120 V y 60 Hz, del voltaje de la batería', 'Breaker de continua para la salida del regulador, y fusible de continua para el inversor, ' + (litio ? 'clase T, porque una batería de litio en corto da mucha corriente' : 'ANL o clase T') + '. Los de alterna no apagan un arco de continua',
        CABLE_SOLAR, 'Cable de cobre flexible para la batería, del calibre que pida el inversor, con terminales ponchados', 'Conectores MC4 de la misma marca que los del panel, con sus tapas',
        'Varilla de tierra de cobre con su grapa y cable de cobre verde', CANALIZACION, 'Rótulos y placa del sistema'
      ],
      herramientas: [...HERRAMIENTAS_SOLAR, 'Ponchadora de terminales para cable grueso', 'Llaves con el mango aislado', 'Probador de tomas con botón GFCI', ...(litio ? [] : ['Agua, bicarbonato y gafas cerradas, por el ácido'])],
      etapas: [
        {
          titulo: '1. Techo y pared', pasos: [
            ...pasosTecho(techo),
            { id: 'colgar', titulo: 'Cuelga los equipos', detalle: 'En una pared que no se queme, a la sombra y con 10 cm libres arriba y abajo del regulador y del inversor. Pon la batería en su sitio, sin conectarla y con los bornes tapados. ' + SIN_BANO }
          ]
        },
        {
          titulo: '2. Dejar todo abierto', pasos: [
            { id: 'probador', titulo: 'Comprueba que el multímetro sirve', detalle: `En voltios de continua, mide la batería: debe marcar cerca de ${litio ? 'los voltios de su placa' : '12 V en cada bloque'}. Si no marca, no lo uses.` },
            { id: 'cortar', titulo: 'Abre todos los cortes', detalle: 'Seccionador de los paneles abierto, breaker de la batería abajo, fusible afuera, inversor apagado y breakers de la casa abajo. Si la casa tenía una planta o la red, desconéctala y bloquéala con un aviso.' },
            { id: 'medir', titulo: 'Mide que no haya voltaje', detalle: 'En el tablero, entre fase y neutro y de cada uno a tierra. En las cajas, entre + y −. Todo debe dar cero, menos la batería.', cuidado: 'La batería no se puede apagar. Un anillo o una llave entre sus bornes se pone al rojo: quítate el reloj y las joyas.' }
          ]
        },
        {
          titulo: '3. Conectar', pasos: [
            { id: 'tierra', titulo: 'Conexión 1: las tierras y el puente de neutro', resalta: ['tierra', 'tierra-paneles', 'tierra-caja', 'tierra-inversor', ...(litio ? ['tierra-bateria'] : []), 'tierra-neutro', 'n-tierra'], detalle: `Clava la varilla y llévala al barraje de tierra del tablero. Ahí llegan también los marcos de los paneles, la caja de continua, el inversor${litio ? ', la carcasa de la batería' : ''} y el regulador si trae borne de tierra. ${TIERRA_JUNTO} Une el barraje de neutro con el de tierra una sola vez, aquí.`, cuidado: 'Sin ese puente una fuga no dispara ningún breaker. Pero si el inversor ya une su neutro a tierra por dentro, no lo pongas: mide continuidad entre N y tierra con el inversor apagado.' },
            { id: 'continua', titulo: 'Conexión 2: la continua, sin voltaje todavía', resalta: ['mas-regulador', 'menos-regulador', 'mas-carga', 'menos-carga', 'mas-inversor', 'menos-inversor', 'n-continua'], detalle: 'De la caja de continua a la entrada de paneles del regulador. De su salida de batería, el + al breaker de continua y el − al barraje negativo. Del fusible al + del inversor, y del barraje negativo a su −. Aprieta cada borne al torque del instructivo.', cuidado: 'El regulador tiene dos pares de bornes parecidos: paneles y batería. Cruzarlos lo daña.' },
            { id: 'fase', titulo: 'Conexión 3: el inversor al tablero', resalta: ['fase', 'neutro', 'n-alterna'], detalle: 'Negro de L al breaker principal de la casa, y blanco de N al barraje de neutro. Todo sigue apagado.', cuidado: 'La salida del inversor nunca se une con la red ni con una planta. Si hay otra fuente, van a una transferencia.' },
            {
              id: 'bateria', titulo: 'Conexión 4: la batería', resalta: ['mas-bateria', 'menos-bateria', ...(litio ? [] : ['serie-bateria']), 'n-bateria'],
              detalle: litio ? 'Rojo del + al barraje de los cortes, y negro del − al barraje negativo. Si son varios módulos van en paralelo, y con cables del mismo largo. Si el BMS se comunica con el inversor, conecta también ese cable.'
                : 'Primero el puente: del − de una al + de la otra. Mide entre los dos bornes que quedan libres: cerca de 24 V. Después el rojo y de último el negro. Unta grasa antioxidante en los bornes.',
              cuidado: 'Antes de apretar mide la polaridad. Al revés se dañan el regulador y el inversor, y salta un arco.'
            },
            { id: 'despertar', titulo: 'Enciende el regulador con la batería', detalle: `Sube el breaker de continua del regulador y espera 10 segundos: lee el voltaje de la batería y lo recuerda. Escoge en su menú ${litio ? 'el perfil de litio, con los voltajes de la ficha de la batería' : 'el tipo de tu batería: AGM, gel o líquida'}.`, cuidado: 'Los paneles todavía no. Conectarlos sin batería puede dañar algunos reguladores.' }
          ]
        },
        { titulo: '4. Paneles', pasos: pasosPaneles(5, PANELES, [...idsSerie(PANELES), 'mas', 'menos', 'n-paneles']) },
        {
          titulo: '5. Rotular y encender', pasos: [
            { id: 'rotulos', titulo: 'Pon los rótulos', detalle: `${ROTULO_PANELES} En la batería escribe su voltaje, su corriente de cortocircuito y la fecha de ese cálculo. Afuera de la casa, donde se vea, pon una placa que diga que hay un sistema autónomo y dónde se corta (690.56(A)).` },
            { id: 'cargar', titulo: 'Cierra el seccionador de los paneles', detalle: 'Con sol, el regulador debe mostrar que está cargando. Con la pinza en el rojo de la batería debe marcar corriente hacia ella.' },
            { id: 'encender', titulo: 'Pon el fusible y enciende el inversor', detalle: 'Sin nada conectado, mide su salida: cerca de 120 V entre fase y neutro, y casi cero entre neutro y tierra. Sube el principal y después los breakers uno por uno.', cuidado: 'Al meter el fusible puede saltar una chispa, porque los condensadores del inversor se cargan de golpe. Hazlo rápido y con gafas.' },
            { id: 'gfci', titulo: 'Comprueba el puente de neutro y tierra', detalle: 'Enchufa en un toma GFCI un probador con botón y presiónalo: manda una fuga pequeña a tierra y el toma debe disparar. El botón TEST del propio toma no sirve para esto, porque funciona aunque no haya tierra.', cuidado: 'Si no dispara, falta el puente o la tierra no llega al toma. No uses la instalación hasta corregirlo.' },
            { id: 'mantener', titulo: 'Revísalo cada tres meses', detalle: `Aprieta los bornes, limpia los paneles, anota el voltaje y la temperatura de la batería${litio ? '' : ' y el nivel del electrolito si es líquida'}. El RETIE pide guardar ese registro.` }
          ]
        }
      ],
      fallas: [
        { sintoma: 'El regulador no carga con sol', revisar: 'El seccionador abierto, el breaker de la batería abajo, o el voltaje de los paneles muy cerca del de la batería: debe pasarlo por 5 V o más para arrancar.' },
        { sintoma: 'El inversor pita o se apaga al prender algo', revisar: 'Pide más de lo que da al arrancar, o el cable de la batería es delgado y el voltaje se cae. Mide en los bornes del inversor justo cuando arranca.' },
        { sintoma: 'La batería no llega a la mañana', revisar: 'El consumo es mayor que el calculado, hay sombra nueva en los paneles o la batería perdió capacidad. Mide el consumo de un día.' },
        ...(litio ? [{ sintoma: 'La batería marca cero de repente', revisar: 'El BMS se abrió para protegerla, por muy baja, por fría o por mucha corriente. Quita la causa y sigue el instructivo para despertarla.' }]
          : [{ sintoma: 'Una batería se calienta o huele a huevo podrido', revisar: 'Se está sobrecargando o tiene una celda en corto. Baja el breaker, ventila, no prendas nada y cámbiala.' }]),
        { sintoma: 'Un cable o un borne se calienta', revisar: 'Está flojo o es delgado para esa corriente. Apaga antes de tocarlo.' }
      ],
      referencias: [retie('3.17.23'), retie('3.17.30'), retie('3.17.3'), retie('3.17.21'), retie('3.17.27'), retie('Tabla 3.5.b'), ...NTC_PANELES, ntc('690.56'), ntc('480.7'), ntc('480.10'), ntc('710.15')],
      fuentes: ['Victron SmartSolar MPPT 100/30 y 100/50', 'Victron, inversores Phoenix de 120 V', ...(litio ? ['Pylontech US5000, batería de litio'] : []), 'Stäubli, conectores MC4', 'LONGi, instalación de paneles', 'Enstall ClickFit EVO, estructura'],
      salvedad: ntcRevisada('artículos 480, 690 y 710', ' Del 710 falta leer el final.')
    };
  }
};
