import { numeroEs } from '../calc/numeroEs';
import type { CableMontado, Montaje, PiezaMontada, Punto } from '../equipos3d/tipos';
import type { DatosEsquema, HiloEsquema } from '../ui/design';
import { retie } from './comun';
import { enTecho, GIRO_TECHO, idsPaneles, techoSolar, xPanel } from './solar3d';
import {
  BARRAJE, CREG_174, DESEQUILIBRIO, FUENTE_EPM, HERRAMIENTAS_SOLAR, materialesTecho, ntc, ntcRevisada, PARAR_SOLAR, PASO_ISLA, pasosTablero, pasosTecho, PERMISO_RED, RAYOS, ROTULO_BREAKER, TECHO
} from './solarComun';
import type { Guia } from './tipos';

/** Microinversores: uno por panel, unidos por un cable troncal de alterna. En el techo no hay cientos de voltios de continua (Enphase IQ8; Hoymiles HMS).
 * Se arma la alterna sin corriente y los paneles se enchufan de últimos. */

const PANELES = 3, VA = 300, RAMAL_A = 20;
/** Cuántos microinversores caben en un ramal: la carga es continua, 125 %. Coincide con las tablas de Enphase para su potencia. */
export const microsPorRamal = (voltios: number, va = VA, ramal_A = RAMAL_A): number => Math.floor(ramal_A / (1.25 * va / voltios) + 1e-9);
const fases = (red: string) => (red === '208' ? ['amarillo', 'azul'] as const : ['negro', 'azul'] as const);

function esquema(red: string): DatosEsquema {
  const [f1, f2] = fases(red), x = [10, 126, 242];
  return {
    titulo: `Microinversores, ${red === '208' ? '120/208 V' : '120/240 V'}`, ancho: 360, alto: 530,
    descripcion: 'Cada panel se enchufa a su propio microinversor, con un cable positivo y uno negativo. Los microinversores se unen uno tras otro con un cable troncal de alterna, que baja a una caja de conexiones. '
      + 'De la caja salen las dos fases a un breaker de dos polos del tablero. Los marcos de los paneles se unen al barraje de tierra.',
    aparatos: [
      ...x.map((q, i) => ({ id: `panel${i + 1}`, x: q, y: 10, ancho: 108, alto: 50 })), ...x.map((q, i) => ({ id: `micro${i + 1}`, x: q, y: 118, ancho: 86, alto: 50 })),
      { id: 'caja', x: 10, y: 262, ancho: 230, alto: 50 }, { id: 'tablero', x: 10, y: 400, ancho: 340, alto: 118 }, { id: 'breaker', x: 22, y: 412, ancho: 176, alto: 62 }
    ],
    hilos: [
      ...x.flatMap((q, i): HiloEsquema[] => [{ id: `mas-${i + 1}`, color: 'rojo', puntos: [[q + 22, 60], [q + 22, 118]] }, { id: `menos-${i + 1}`, color: 'negro', puntos: [[q + 64, 60], [q + 64, 118]] }]),
      { id: 'troncal-1', color: 'naranja', puntos: [[74, 168], [74, 190], [148, 190], [148, 168]] }, { id: 'troncal-2', color: 'naranja', puntos: [[190, 168], [190, 190], [264, 190], [264, 168]] },
      { id: 'troncal', color: 'naranja', puntos: [[32, 168], [32, 262]] }, { id: 'fase', color: f1, puntos: [[50, 312], [50, 412]] }, { id: 'fase-2', color: f2, puntos: [[170, 312], [170, 412]] },
      { id: 'tierra', color: 'verde', puntos: [[340, 60], [340, 400]] }
    ],
    empalmes: [{ id: 'n-tierra', numero: 1, x: 340, y: 300 }, { id: 'n-troncal', numero: 2, x: 32, y: 222 }, { id: 'n-alterna', numero: 3, x: 110, y: 360 }, { id: 'n-paneles', numero: 4, x: 53, y: 89 }],
    rotulos: [
      ...x.flatMap((q, i) => [{ x: q + 54, y: 30, texto: `Panel ${i + 1}`, fuerte: true }, { x: q + 22, y: 52, texto: '+' }, { x: q + 64, y: 52, texto: '−' }, { x: q + 43, y: 148, texto: `Micro ${i + 1}`, fuerte: true }, { x: q + 22, y: 132, texto: '+' }, { x: q + 64, y: 132, texto: '−' }]),
      { x: 46, y: 246, texto: 'cable troncal: trae las dos fases', ancla: 'start' }, { x: 296, y: 184, texto: 'tapón' }, { x: 110, y: 284, texto: 'Caja de conexiones', fuerte: true }, { x: 50, y: 304, texto: 'L1' }, { x: 170, y: 304, texto: 'L2' },
      { x: 60, y: 386, texto: f1, ancla: 'start' }, { x: 160, y: 386, texto: f2, ancla: 'end' }, { x: 110, y: 438, texto: 'Breaker de 2 polos', fuerte: true }, { x: 110, y: 458, texto: 'al otro extremo del barraje' },
      { x: 282, y: 424, texto: 'Barraje de tierra' }, { x: 180, y: 504, texto: 'Tablero', fuerte: true }
    ]
  };
}

function montaje(red: string, techo: string): Montaje {
  const [f1, f2] = fases(red), en: Punto = [0, 48, 26], arriba = { paneles: PANELES, tipo: techo, en, largo: 66, sube: 11, rotulo: 'Paneles' };
  const ids = Array.from({ length: PANELES }, (_, i) => i + 1);
  const micros = ids.map((i): PiezaMontada => ({ id: `micro${i}`, tipo: 'microinversor', en: enTecho(en, [xPanel(i - 1, PANELES), -23, 5]), giro: GIRO_TECHO, ...(i === 3 ? { rotulo: { texto: 'Microinversores', en: [-27, -15, 10] as Punto } } : {}) }));
  const cables: CableMontado[] = [
    ...ids.flatMap((i): CableMontado[] => [{ id: `mas-${i}`, color: 'rojo', de: `panel${i}.mas`, a: `micro${i}.mas` }, { id: `menos-${i}`, color: 'negro', de: `micro${i}.menos`, a: `panel${i}.menos` }]),
    { id: 'troncal-2', color: 'naranja', de: 'micro3.sigue', a: 'micro2.llega' }, { id: 'troncal-1', color: 'naranja', de: 'micro2.sigue', a: 'micro1.llega' },
    { id: 'troncal', color: 'naranja', de: 'micro1.sigue', a: 'caja.troncal', via: [enTecho(en, [-36, -34, 4]), [-32, 16, 14]] },
    { id: 'fase', color: f1, de: 'caja.L1', a: 'tablero.fase', via: [[-34, -22, 5], [10, -26, 6]] }, { id: 'fase-2', color: f2, de: 'caja.L2', a: 'tablero.fase2', via: [[-24, -18, 5], [14, -22, 6]] },
    { id: 'tierra', color: 'verde', de: 'panel3.tierra', a: 'tablero.tierra', via: [enTecho(en, [40, -36, 4]), [44, 6, 10]] }
  ];
  const todo = [...cables.map((c) => c.id).filter((id) => id !== 'tierra')];
  return {
    piezas: [
      ...techoSolar(arriba), ...micros,
      { id: 'caja', tipo: 'cajaTroncal', en: [-30, 0, 0], rotulo: { texto: 'Caja de conexiones', en: [6, 0, 10] } },
      { id: 'tablero', tipo: 'tablero', en: [30, -42, 0], opciones: { ancho: 46, orden: 'fase,neutro,tierra', polos: 2 }, rotulo: { texto: 'Tablero', en: [0, -8, 9] } },
      { id: 'medidor', tipo: 'medidor', en: [-18, -42, 0], opciones: { lado: 'derecha', tubo: 17 }, rotulo: { texto: 'Medidor', en: [0, -14, 9] } },
      { id: 'n-tierra', tipo: 'marca', en: [46, -14, 10], numero: 1 }, { id: 'n-troncal', tipo: 'marca', en: [-35, 15, 18], numero: 2 }, { id: 'n-alterna', tipo: 'marca', en: [-6, -24, 11], numero: 3 }, { id: 'n-paneles', tipo: 'marca', en: enTecho(en, [-27, -14, 14]), numero: 4 }
    ],
    cables,
    funciona: {
      controles: [
        { id: 'sol', pregunta: 'Afuera', valores: [{ id: 'dia', texto: 'Sol parejo' }, { id: 'sombra', texto: 'Sombra en uno' }, { id: 'noche', texto: 'De noche' }] },
        { id: 'breaker', pregunta: 'Breaker', valores: [{ id: 'arriba', texto: 'Breaker arriba' }, { id: 'abajo', texto: 'Breaker abajo' }] }
      ],
      ver: ({ sol, breaker }) => {
        const pasa = breaker !== 'abajo' && sol !== 'noche', fuera = sol === 'sombra' ? ['mas-2', 'menos-2', 'panel2', 'micro2'] : [], sin = (l: string[]) => l.filter((id) => !fuera.includes(id));
        return {
          noche: sol === 'noche', posiciones: { tablero: breaker === 'abajo' ? 'abajo' : 'arriba' }, conCorriente: pasa ? sin(todo) : [], encendidas: pasa ? sin([...idsPaneles(PANELES), ...ids.map((i) => `micro${i}`)]) : [],
          texto: breaker === 'abajo' ? 'Sin red los microinversores se apagan en 2 segundos o menos. En el techo solo queda el voltaje de cada panel, unos 50 V.'
            : sol === 'noche' ? 'De noche no producen y la casa usa la red.'
              : sol === 'sombra' ? 'El panel de la mitad casi no produce, pero los otros dos siguen completos. En una cadena en serie, esa sombra los frenaría a todos.' : 'Cada microinversor vuelve alterna la continua de su panel. El cable troncal las suma y baja con las dos fases al tablero.'
        };
      }
    }
  };
}

export const SOLAR_MICRO: Guia = {
  id: 'solar-micro',
  titulo: 'Solar con microinversores',
  resumen: 'Un inversor pequeño debajo de cada panel. Sirve cuando hay sombras o techos en varias direcciones.',
  opciones: [
    {
      id: 'red', pregunta: '¿Qué red tienes?', valores: [
        { id: '240', texto: '120/240 V', ayuda: 'Transformador monofásico de tres hilos: entre las dos fases mides cerca de 240 V.' },
        { id: '208', texto: '120/208 V', ayuda: 'Dos fases de una red trifásica: entre ellas mides cerca de 208 V. No todos los modelos sirven: algunas marcas venden uno aparte para 208 V.' }
      ]
    },
    TECHO
  ],
  armar({ red, techo }) {
    const v = red === '208' ? 208 : 240, caben = microsPorRamal(v);
    return {
      aviso: 'Aquí no hay cientos de voltios de continua, pero un panel con luz siempre tiene voltaje: unos 50 V cada uno. Y el cable troncal lleva la alterna de la red hasta el techo.',
      parar: [...PARAR_SOLAR.slice(0, 2), PARAR_SOLAR[3], 'El operador de red todavía no aprueba la conexión: puedes instalarlo, pero no encenderlo.'],
      previo: [
        {
          titulo: 'Los tamaños', puntos: [
            `Cuántos por ramal: 1,25 veces la corriente de todos no puede pasar del breaker. Con uno de ${RAMAL_A} A y microinversores de ${VA} VA a ${v} V caben ${caben}: cada uno da ${numeroEs(VA / v, 2)} A. La ficha trae el máximo de tu modelo, y ese manda.`,
            'El panel y el microinversor deben ser compatibles: compara el Voc en frío y la Isc del panel con el máximo de la entrada. Los fabricantes tienen una lista.',
            `Barraje del tablero: ${BARRAJE}. Cuenta la corriente de todos los ramales. La página Solar de tu proyecto lo revisa.`, ...(red === '208' ? [DESEQUILIBRIO] : []),
            'Apagado rápido, para los bomberos: ya viene con el sistema, porque al cortar la alterna solo queda el voltaje de cada panel, menos de 80 V (690.12). Los cables de cada panel no deben salir a más de 30 cm de ellos. En una casa se debe poder activar desde afuera.',
            'Caída de tensión: 3 % o menos hasta el punto de conexión. El troncal es delgado: si el ramal es largo, llega a él por la mitad y no por una punta.', RAYOS
          ]
        },
        PERMISO_RED
      ],
      esquema: esquema(red),
      notaEsquema: 'Los números son el orden en que se conecta: 1 tierra, 2 cable troncal, 3 alterna, 4 paneles. En el dibujo el troncal es naranja para distinguirlo; el de verdad suele ser negro y trae las dos fases adentro.',
      montaje: montaje(red, techo),
      materiales: [
        'Un microinversor por panel (o uno por cada dos o cuatro, según el modelo), con certificado de producto y anti-isla', 'Cable troncal de la misma marca, con un conector por microinversor', 'Tapón para la punta del troncal y tapas para los conectores que sobren',
        'Paneles iguales o distintos: cada uno trabaja por su cuenta', ...materialesTecho(techo), 'Caja de conexiones para intemperie, con conectores para el calibre del troncal', `Breaker de dos polos de ${RAMAL_A} A del mismo tablero y cable de cobre 12 AWG, uno por ramal`,
        'Cable de cobre verde 12 AWG o más para los marcos', 'Tubo para la alterna desde el techo hasta el tablero', 'Monitor de la marca, si quieres ver cada panel', 'Rótulos y placa del sistema'
      ],
      herramientas: HERRAMIENTAS_SOLAR.filter((h) => !/MC4/.test(h)).concat('Herramienta de la marca para soltar los conectores del troncal'),
      etapas: [
        {
          titulo: '1. Techo', pasos: [
            ...pasosTecho(techo).map((p) => (p.id === 'sombra' ? { ...p, detalle: 'Aquí la sombra solo frena al panel que la recibe, y puedes usar aguas del techo en distintas direcciones. Igual busca donde haya más sol. Deja 30 cm hasta los bordes y un paso para el mantenimiento.' } : p)),
            { id: 'micros', titulo: 'Atornilla los microinversores al riel', detalle: 'Uno donde va a quedar cada panel, con 2 cm libres hasta el techo y hasta el panel, y nunca al sol. Apriétalos al torque de la ficha.' },
            { id: 'mapa', titulo: 'Haz el mapa del techo', detalle: 'Despega la etiqueta con el número de serie de cada microinversor y pégala en un dibujo del techo, en su lugar. Sin ese mapa no sabrás cuál panel falla.' }
          ]
        },
        { titulo: '2. Quitar la corriente', pasos: pasosTablero() },
        {
          titulo: '3. Conectar', pasos: [
            { id: 'tierra', titulo: 'Conexión 1: la tierra de los marcos', resalta: ['tierra', 'n-tierra'], detalle: 'Une rieles y marcos, y baja un cable verde hasta el barraje de tierra del tablero, por el mismo camino que la alterna. El microinversor puede venir con doble aislamiento, sin borne de tierra, o traer la tierra dentro del troncal: mira cuál es el tuyo.' },
            { id: 'troncal', titulo: 'Conexión 2: el cable troncal', resalta: ['troncal', 'troncal-1', 'troncal-2', 'n-troncal'], detalle: 'Tiéndelo por el riel y enchufa cada microinversor hasta que suene. En la última punta va el tapón, y en cada conector que sobre, su tapa. Baja la otra punta a la caja de conexiones. Amárralo: no debe tocar el techo.', cuidado: 'Un conector sin tapa se llena de agua y dispara el breaker. El tapón se usa una sola vez.' },
            { id: 'fase', titulo: 'Conexión 3: de la caja al tablero', resalta: ['fase', 'fase-2', 'n-alterna'], detalle: `En la caja, une los dos hilos del troncal con el cable que baja: ${fases(red).join(' y ')}. En el tablero van a un breaker nuevo de dos polos, abajo, en el extremo contrario al principal. No lleva neutro, salvo que tu marca lo pida.`, cuidado: 'Usa un breaker del mismo tablero que sirva para alimentarse al revés: los que dicen "Line" y "Load" no sirven aquí.' }
          ]
        },
        {
          titulo: '4. Paneles', pasos: [
            { id: 'medir-panel', titulo: 'Mide cada panel antes de subirlo', detalle: 'Al sol, en voltios de continua entre sus dos conectores: debe dar cerca del Voc de la etiqueta. Uno que marque mucho menos no lo subas.' },
            { id: 'paneles', titulo: 'Conexión 4: los paneles, de últimos', resalta: ['mas-1', 'menos-1', 'mas-2', 'menos-2', 'mas-3', 'menos-3', 'n-paneles'], detalle: 'Uno por uno: apóyalo en el riel, enchufa su + y su − al microinversor hasta que suenen, amarra los cables y fíjalo con las grapas. Entre panel y panel queda 1 cm.', cuidado: 'Los conectores del panel deben ser de la misma marca que los del microinversor. Si no, usa el adaptador del fabricante.' }
          ]
        },
        {
          titulo: '5. Rotular y encender', pasos: [
            { id: 'rotulos', titulo: 'Pon los rótulos', detalle: `${ROTULO_BREAKER} Junto al corte principal, la placa del sistema: voltaje, corriente y potencia máximos en alterna, dónde está cada corte y cómo se activa el apagado rápido. Avisa que hay microinversores en el techo. Si algún tramo de continua va por tubo o caja, márcalo "ADVERTENCIA: FUENTE DE ALIMENTACIÓN FOTOVOLTAICA".` },
            { id: 'encender', titulo: 'Enciende', detalle: `Con la conexión aprobada, sube el breaker del ramal y después el principal. Mide entre L1 y L2: cerca de ${v} V. Los microinversores revisan la red unos minutos, y la luz de cada uno cambia al empezar a producir.` },
            PASO_ISLA,
            { id: 'apagar', titulo: 'Aprende a apagarlo', detalle: 'Baja siempre primero el breaker del ramal. Solo después se suelta un conector del troncal o de un panel.', cuidado: 'Nunca sueltes un conector con el sistema produciendo.' }
          ]
        }
      ],
      fallas: [
        { sintoma: 'Ninguno produce', revisar: `El breaker abajo, o el voltaje fuera de rango. Mide en la caja entre L1 y L2: cerca de ${v} V.` },
        { sintoma: 'Uno solo no produce', revisar: 'Con el mapa busca cuál es. Baja el breaker, revisa sus conectores y mide el panel. Si el panel da voltaje, es el microinversor.' },
        { sintoma: 'El breaker salta cuando llueve', revisar: 'Entró agua a un conector: el tapón de la punta o una tapa mal puesta.' },
        { sintoma: 'Los últimos del ramal se apagan a mediodía', revisar: 'El voltaje sube al final del troncal. Hay demasiados en el ramal o el cable es largo: divídelo en dos.' }
      ],
      referencias: [retie('3.17.23'), retie('3.17.21'), retie('3.18.3'), ntc('690.12'), ntc('690.43'), ntc('705.12'), ntc('705.60(B)'), CREG_174],
      fuentes: ['Enphase IQ8, microinversores', 'Hoymiles HMS-1000-2T y HMS-2000-4T', 'LONGi, instalación de paneles', 'Enstall ClickFit EVO, estructura', 'Enel Colombia, guía de autogeneración 2026', FUENTE_EPM],
      salvedad: ntcRevisada('artículos 690 y 705')
    };
  }
};
