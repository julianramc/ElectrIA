import { calibreCircuito } from '../calc/co/calibre';
import { numeroEs } from '../calc/numeroEs';
import type { Montaje, Punto } from '../equipos3d/tipos';
import type { DatosEsquema } from '../ui/design';
import { retie } from './comun';
import { cadena, idsPaneles, idsSerie, techoSolar } from './solar3d';
import {
  APAGADO_RAPIDO, AVISO_SOLAR, CABLE_SOLAR, CANALIZACION, HERRAMIENTAS_SOLAR, materialesTecho, ntc, NTC_POR_CONFIRMAR, PARAR_SOLAR, pasosPaneles, pasosTecho, RAYOS, ROTULO_PANELES, TECHO
} from './solarComun';
import type { Guia } from './tipos';

/** Sistema solar conectado a la red: paneles en serie, caja de continua, inversor y breaker de dos polos en el tablero.
 * El inversor va entre las dos fases, así que no usa el neutro (Growatt MIN 2500-6000TL-X). Los paneles se conectan de últimos: son la fuente que no se puede apagar. */

const PANELES = 3;
/** Dos de las tres fases de 208 V, o las dos de un trifilar de 240 V (RETIE, Tabla 3.5.a). */
const fases = (red: string) => (red === '208' ? ['amarillo', 'azul'] as const : ['negro', 'azul'] as const);

/** El ejemplo de la guía: un inversor de 5 kW, con las cuentas de la app. La carga es continua, 125 % (NTC 2050, 705.60(B)). */
export function ejemplo5kW(volts: number) {
  const corriente_A = 5000 / volts, c = calibreCircuito({ continua_A: corriente_A, noContinua_A: 0, material: 'cobre', aislamiento_C: 75, ambiente_C: 30, portadores: 2 }).valor!;
  return { corriente: numeroEs(corriente_A, 1), breaker: c.proteccion_A, calibre: c.calibre };
}

function esquema(red: string): DatosEsquema {
  const [f1, f2] = fases(red);
  return {
    titulo: `Sistema solar conectado a la red, ${red === '208' ? '120/208 V' : '120/240 V'}`, ancho: 360, alto: 506,
    descripcion: 'Los paneles van en serie en el techo. Bajan un positivo rojo y un negativo negro a la caja de continua, que tiene el seccionador y el DPS. De ahí siguen al inversor. '
      + 'Del inversor salen las dos fases a un breaker de dos polos del tablero. Los marcos de los paneles, la caja y el inversor se unen al barraje de tierra del tablero. No lleva neutro.',
    aparatos: [
      ...[10, 126, 242].map((x, i) => ({ id: `panel${i + 1}`, x, y: 10, ancho: 108, alto: 56 })), { id: 'continua', x: 10, y: 136, ancho: 340, alto: 62 },
      { id: 'inversor', x: 10, y: 262, ancho: 270, alto: 62 }, { id: 'tablero', x: 10, y: 390, ancho: 340, alto: 106 }, { id: 'breaker', x: 22, y: 402, ancho: 176, alto: 58 }
    ],
    hilos: [
      { id: 'serie-1', color: 'negro', puntos: [[100, 66], [100, 82], [144, 82], [144, 66]] }, { id: 'serie-2', color: 'negro', puntos: [[216, 66], [216, 82], [260, 82], [260, 66]] },
      { id: 'mas', color: 'rojo', puntos: [[40, 66], [40, 136]] }, { id: 'menos', color: 'negro', puntos: [[300, 66], [300, 104], [120, 104], [120, 136]] }, { id: 'tierra-paneles', color: 'verde', puntos: [[332, 66], [332, 136]] },
      { id: 'mas-inversor', color: 'rojo', puntos: [[40, 198], [40, 262]] }, { id: 'menos-inversor', color: 'negro', puntos: [[120, 198], [120, 262]] }, { id: 'tierra-caja', color: 'verde', puntos: [[318, 198], [318, 390]] },
      { id: 'fase', color: f1, puntos: [[50, 324], [50, 402]] }, { id: 'fase-2', color: f2, puntos: [[170, 324], [170, 402]] }, { id: 'tierra', color: 'verde', puntos: [[246, 324], [246, 390]] }
    ],
    empalmes: [{ id: 'n-tierra', numero: 1, x: 246, y: 357 }, { id: 'n-continua', numero: 2, x: 80, y: 230 }, { id: 'n-alterna', numero: 3, x: 110, y: 357 }, { id: 'n-paneles', numero: 4, x: 80, y: 118 }],
    rotulos: [
      ...[64, 180, 296].map((x, i) => ({ x, y: 32, texto: `Panel ${i + 1}`, fuerte: true })), { x: 40, y: 56, texto: '+' }, { x: 100, y: 56, texto: '−' }, { x: 144, y: 56, texto: '+' }, { x: 216, y: 56, texto: '−' }, { x: 260, y: 56, texto: '+' }, { x: 300, y: 56, texto: '−' },
      { x: 225, y: 163, texto: 'Caja de continua', fuerte: true }, { x: 225, y: 183, texto: 'seccionador y DPS' },
      { x: 40, y: 153, texto: '+' }, { x: 120, y: 153, texto: '−' }, { x: 40, y: 192, texto: '+' }, { x: 120, y: 192, texto: '−' },
      { x: 200, y: 290, texto: 'Inversor', fuerte: true }, { x: 40, y: 279, texto: '+' }, { x: 120, y: 279, texto: '−' }, { x: 50, y: 317, texto: 'L1' }, { x: 170, y: 317, texto: 'L2' }, { x: 246, y: 317, texto: 'Tierra' },
      { x: 110, y: 426, texto: 'Breaker de 2 polos', fuerte: true }, { x: 110, y: 446, texto: 'al otro extremo del barraje' }, { x: 282, y: 412, texto: 'Barraje de tierra' }, { x: 180, y: 484, texto: 'Tablero', fuerte: true },
      { x: 60, y: 378, texto: f1, ancla: 'start' }, { x: 160, y: 378, texto: f2, ancla: 'end' }
    ]
  };
}

function montaje(red: string, techo: string): Montaje {
  const [f1, f2] = fases(red), serie = idsSerie(PANELES);
  const arriba = { paneles: PANELES, tipo: techo, en: [0, 50, 24] as Punto };
  const todo = ['mas', ...serie, 'menos', 'mas-inversor', 'menos-inversor', 'fase', 'fase-2'];
  return {
    piezas: [
      ...techoSolar(arriba),
      { id: 'continua', tipo: 'cajaContinua', en: [-30, 0, 0], rotulo: { texto: 'Caja de continua', en: [3, 9, 9] } },
      { id: 'inversor', tipo: 'inversor', en: [20, -2, 0], rotulo: { texto: 'Inversor', en: [0, 14, 15] } },
      { id: 'tablero', tipo: 'tablero', en: [32, -54, 0], opciones: { ancho: 46, orden: 'fase,neutro,tierra', polos: 2, tierras: 2 }, rotulo: { texto: 'Tablero', en: [0, -8, 9] } },
      { id: 'medidor', tipo: 'medidor', en: [-16, -54, 0], opciones: { lado: 'derecha', tubo: 17 }, rotulo: { texto: 'Medidor', en: [0, -14, 9] } },
      { id: 'n-tierra', tipo: 'marca', en: [40, -29, 10], numero: 1 }, { id: 'n-continua', tipo: 'marca', en: [-14, -25, 11], numero: 2 },
      { id: 'n-alterna', tipo: 'marca', en: [21, -31, 11], numero: 3 }, { id: 'n-paneles', tipo: 'marca', en: [-36, 22, 18], numero: 4 }
    ],
    cables: [
      ...cadena(arriba, -30, 0),
      { id: 'mas-inversor', color: 'rojo', de: 'continua.masSale', a: 'inversor.mas', via: [[-36, -21, 6], [-20, -27, 7], [0, -27, 8]] },
      { id: 'menos-inversor', color: 'negro', de: 'inversor.menos', a: 'continua.menosSale', via: [[4, -24, 8], [-20, -23.5, 7], [-32, -18, 6]] },
      { id: 'fase', color: f1, de: 'inversor.L1', a: 'tablero.fase' }, { id: 'fase-2', color: f2, de: 'inversor.L2', a: 'tablero.fase2' },
      { id: 'tierra', color: 'verde', de: 'inversor.tierra', a: 'tablero.tierra' }, { id: 'tierra-caja', color: 'verde', de: 'continua.tierra', a: 'tablero.tierra2', via: [[-20, -28, 2.5], [-8, -34, 2.5], [30, -36, 2.5]] }
    ],
    funciona: {
      controles: [
        { id: 'sol', pregunta: 'Afuera', valores: [{ id: 'dia', texto: 'Hay sol' }, { id: 'noche', texto: 'Es de noche' }] },
        { id: 'red', pregunta: 'Red', valores: [{ id: 'hay', texto: 'Hay red' }, { id: 'cayo', texto: 'Se fue la luz' }] },
        { id: 'breaker', pregunta: 'Breaker', valores: [{ id: 'arriba', texto: 'Breaker arriba' }, { id: 'abajo', texto: 'Breaker abajo' }] }
      ],
      ver: ({ sol, red: r, breaker }) => {
        const dia = sol !== 'noche', conRed = r !== 'cayo' && breaker !== 'abajo', pasa = dia && conRed;
        return {
          noche: !dia, posiciones: { tablero: breaker === 'abajo' ? 'abajo' : 'arriba' }, conCorriente: pasa ? todo : [], encendidas: pasa ? ['inversor', ...idsPaneles(PANELES)] : [],
          texto: pasa ? 'Los paneles empujan continua hasta el inversor. Él la vuelve alterna, y primero la usa la casa. Lo que sobra sale a la red por el medidor.'
            : !dia ? 'De noche el inversor se duerme y la casa usa la red, como siempre.'
              : 'Sin red, el inversor se apaga en 2 segundos o menos para no electrocutar a quien repara la línea. La casa queda sin luz aunque haya sol. Los cables de los paneles siguen con voltaje.'
        };
      }
    }
  };
}

export const SOLAR_RED: Guia = {
  id: 'solar-red',
  titulo: 'Solar conectado a la red',
  resumen: 'Paneles en serie, protecciones de continua, inversor y tablero. Sin baterías: si se va la luz, se apaga.',
  opciones: [
    {
      id: 'red', pregunta: '¿Qué red tienes?', valores: [
        { id: '240', texto: '120/240 V', ayuda: 'Transformador monofásico de tres hilos: entre las dos fases mides cerca de 240 V.' },
        { id: '208', texto: '120/208 V', ayuda: 'Dos fases de una red trifásica: entre ellas mides cerca de 208 V. Revisa que el inversor acepte 208 V, porque muchos solo aceptan 220 o 240 V.' }
      ]
    },
    TECHO
  ],
  armar({ red, techo }) {
    const v = red === '208' ? 208 : 240, x = ejemplo5kW(v);
    return {
      aviso: AVISO_SOLAR,
      parar: [...PARAR_SOLAR, 'El operador de red todavía no aprueba la conexión: puedes instalarlo, pero no encenderlo.'],
      previo: [
        {
          titulo: 'Los tamaños', puntos: [
            'Paneles en serie: la suma de sus Voc en la madrugada más fría debe quedar por debajo del voltaje máximo del inversor. Con el techo caliente, la suma de sus Vmp debe quedar por encima del mínimo del MPPT. La página Solar de tu proyecto hace las dos cuentas.',
            `Breaker del inversor: 1,25 veces su corriente. Uno de 5 kW a ${v} V da ${x.corriente} A, y lleva breaker de ${x.breaker} A y cable de cobre ${x.calibre} AWG.`,
            'Barraje del tablero: 1,25 veces la corriente del inversor más el breaker principal no puede pasar del 120 % del barraje. Con barraje y principal de 100 A quedan 20 A, y uno de 5 kW no cabe: toca cambiar el tablero o conectarse antes del principal.',
            'Caída de tensión: 3 % o menos entre el inversor y el punto de conexión.', APAGADO_RAPIDO, RAYOS
          ]
        },
        {
          titulo: 'El permiso del operador de red', puntos: [
            'Hasta 100 kW es un trámite simplificado, sin estudio de conexión (CREG 174 de 2021). Pídelo antes de comprar.',
            'Te piden el certificado de producto del inversor, la experiencia o capacitación de quien instala y los documentos del RETIE.',
            'La aprobación dura 6 meses, y se puede prorrogar 3 más.',
            'Si vas a entregar excedentes, el medidor debe ser bidireccional. Si no, el inversor lleva un control que impide inyectar y el medidor se queda.'
          ]
        }
      ],
      esquema: esquema(red),
      notaEsquema: `Los números son el orden en que se conecta: 1 tierra, 2 continua entre la caja y el inversor, 3 alterna, 4 paneles. El dibujo trae ${PANELES} paneles; el tuyo lleva los que dé el cálculo.`,
      montaje: montaje(red, techo),
      materiales: [
        'Paneles iguales: misma marca, modelo y potencia', ...materialesTecho(techo),
        `Inversor de conexión a red para ${v} V y 60 Hz, con certificado de producto, protección anti-isla y de arco eléctrico (AFCI)`,
        'Caja de continua: seccionador de dos polos para el Voc de la cadena y DPS para fotovoltaica. Si el inversor ya los trae adentro, la caja sobra',
        CABLE_SOLAR, 'Conectores MC4 de la misma marca que los del panel, con sus tapas',
        `Breaker de dos polos del mismo tablero y cable de cobre: ${x.breaker} A y ${x.calibre} AWG para 5 kW`,
        'Cable de cobre verde: 12 AWG o más para los marcos, y del calibre de la Tabla 250.122 hasta el tablero', CANALIZACION, 'Rótulos y placa del sistema'
      ],
      herramientas: HERRAMIENTAS_SOLAR,
      etapas: [
        {
          titulo: '1. Techo y pared', pasos: [
            ...pasosTecho(techo),
            { id: 'colgar', titulo: 'Cuelga el inversor y la caja', detalle: 'En una pared firme que no se queme, a la sombra y a la vista del tablero. El inversor va vertical, con 30 a 50 cm libres a los lados, arriba y abajo. Mientras más cerca del tablero, menos caída de tensión.' }
          ]
        },
        {
          titulo: '2. Quitar la corriente', pasos: [
            { id: 'probador', titulo: 'Comprueba que el multímetro sirve', detalle: 'Mide en un toma con corriente: debe marcar cerca de 120 V. Mide también una pila o batería en voltios de continua. Si alguno falla, no lo uses.' },
            { id: 'cortar', titulo: 'Baja el breaker principal y bloquéalo', detalle: 'Baja el principal del tablero, porque vas a trabajar junto al barraje. Ponle candado y un aviso: "No energizar". Deja abierto el seccionador de continua.' },
            { id: 'medir', titulo: 'Mide que no haya corriente', detalle: 'En el barraje, entre las dos fases, de cada fase al neutro y de cada fase a tierra. Todo debe dar cero. Vuelve a la pila y confirma que el multímetro sigue marcando.', cuidado: 'La entrada del breaker principal sigue con corriente aunque lo bajes: viene del medidor. No la toques.' }
          ]
        },
        {
          titulo: '3. Conectar', pasos: [
            { id: 'tierra', titulo: 'Conexión 1: la tierra de todo', resalta: ['tierra', 'tierra-caja', 'tierra-paneles', 'n-tierra'], detalle: 'Une los rieles y los marcos con un solo cable verde y bájalo a la caja de continua. La caja y el inversor siguen hasta el barraje de tierra del tablero. Va de primera y completa.', cuidado: 'A tierra van los marcos y las cajas. El + y el − de los paneles nunca, salvo que el instructivo del inversor lo pida.' },
            { id: 'continua', titulo: 'Conexión 2: la continua, de la caja al inversor', resalta: ['mas-inversor', 'menos-inversor', 'n-continua'], detalle: 'Rojo del + de la caja al + del inversor, y negro del − al −. El seccionador sigue abierto y los paneles sin conectar, así que no hay voltaje.', cuidado: 'Revisa la polaridad dos veces. Al revés puedes dañar el inversor.' },
            { id: 'fase', titulo: 'Conexión 3: las dos fases, al tablero', resalta: ['fase', 'fase-2', 'n-alterna'], detalle: `L1 y L2 del inversor van a un breaker nuevo de dos polos, abajo. Ponlo en el extremo del barraje contrario al principal. Colores: ${fases(red).join(' y ')}. Si tu inversor marca L y N, van igual a las dos fases; si pide un neutro aparte, llévalo al barraje de neutro.`, cuidado: 'Usa un breaker del mismo tablero que sirva para alimentarse al revés: los que dicen "Line" y "Load" no sirven aquí.' }
          ]
        },
        { titulo: '4. Paneles', pasos: pasosPaneles(4, PANELES, [...idsSerie(PANELES), 'mas', 'menos', 'n-paneles']) },
        {
          titulo: '5. Rotular y encender', pasos: [
            { id: 'rotulos', titulo: 'Pon los rótulos', detalle: `${ROTULO_PANELES} En el breaker escribe: "Alimentado por el sistema solar. No mover de lugar".` },
            { id: 'encender', titulo: 'Enciende: primero la alterna', detalle: `Con la conexión aprobada, sube el principal y luego el breaker del inversor. Después cierra el seccionador de continua. En la pantalla escoge la red de ${v} V y 60 Hz. Se demora unos minutos en sincronizarse.` },
            { id: 'isla', titulo: 'Prueba la protección anti-isla', detalle: 'Con sol y el inversor entregando, baja su breaker. Debe dejar de entregar en 2 segundos o menos, y volver solo unos minutos después de subirlo.', cuidado: 'Si sigue entregando sin red, apágalo y no lo uses: puede matar a un liniero.' },
            { id: 'apagar', titulo: 'Aprende a apagarlo', detalle: 'Primero el breaker de alterna, que le quita la carga, y después el seccionador de continua. Antes de abrir el inversor espera el tiempo que dice su etiqueta, porque adentro queda carga.', cuidado: 'Jamás sueltes un MC4 con el inversor trabajando.' }
          ]
        }
      ],
      fallas: [
        { sintoma: 'El inversor no prende con sol', revisar: 'El seccionador abierto, la polaridad, o muy pocos paneles en serie para su voltaje de arranque.' },
        { sintoma: 'Prende, pero dice que no hay red', revisar: `Su breaker abajo, o el voltaje fuera de rango. Mide entre L1 y L2: debe dar cerca de ${v} V. Revisa también la norma de red que escogiste.` },
        { sintoma: 'Se desconecta a mediodía', revisar: 'El voltaje sube en el inversor por un cable largo o delgado. Calcula la caída de tensión y sube el calibre.' },
        { sintoma: 'Marca falla de aislamiento o de tierra', revisar: 'Un cable pelado contra el riel o agua en un MC4. Abre el seccionador y mide cada polo contra tierra. No lo reinicies una y otra vez.' },
        { sintoma: 'Marca falla de arco', revisar: 'Un conector flojo o mal prensado. Hasta encontrarlo no lo reinicies: es lo que inicia un incendio.' },
        { sintoma: 'Produce menos de lo calculado', revisar: 'Sombra, polvo o un panel dañado. Mide la corriente de cada cadena con la pinza y compara.' }
      ],
      referencias: [retie('3.17.23'), retie('3.17.21'), retie('3.18.3'), retie('3.17.14'), retie('Tabla 3.5.b'), ntc('690'), ntc('705.12'), { norma: 'CREG', numeral: '174', edicion: 'Resolución 174 de 2021' }],
      fuentes: ['Growatt MIN 2500-6000TL-X y MIN 3-11.4kTL-XH-US', 'Stäubli, conectores MC4', 'LONGi, instalación de paneles', 'Enstall ClickFit EVO, estructura', 'Enel Colombia, guía de autogeneración 2026'],
      salvedad: NTC_POR_CONFIRMAR
    };
  }
};
