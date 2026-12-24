import type { DatosEsquema } from '../ui/design';
import type { Montaje } from '../equipos3d/tipos';
import { cableDeCobre, dejarSinCorriente, NTC_RAMALES, retie } from './comun';
import type { Guia } from './tipos';

/** Toma doble de 120 V. Tornillos: dorado la fase, plateado el neutro y verde la tierra (instructivo Leviton 5320). */

const TIERRA = ['tierra', 'tierra-sigue', 'tierra-toma', 'n-tierra'], NEUTRO = ['neutro', 'neutro-sigue', 'neutro-toma', 'n-neutro'], FASE = ['fase', 'fase-sigue', 'fase-toma', 'n-fase'];

function esquema(gfci: boolean, sigue: boolean): DatosEsquema {
  const nombre = gfci ? 'Toma GFCI, bornes LINE' : 'Toma doble';
  const tornillos = (y: number, xs: [number, number, number]) => [{ x: xs[0], y, texto: 'Plateado' }, { x: xs[1], y, texto: 'Verde' }, { x: xs[2], y, texto: 'Dorado' }];
  if (!sigue) {
    return {
      titulo: `${nombre}, al final del circuito`, ancho: 360, alto: 310,
      descripcion: 'Del tablero llegan tres cables. El blanco va al tornillo plateado, el verde o desnudo al tornillo verde, y el negro, que es la fase, al tornillo dorado.',
      aparatos: [{ id: 'tablero', x: 10, y: 10, ancho: 340, alto: 76 }, { id: 'toma', x: 50, y: 206, ancho: 260, alto: 94 }],
      hilos: [
        { id: 'neutro', color: 'blanco', puntos: [[90, 86], [90, 206]] }, { id: 'tierra', color: 'verde', puntos: [[180, 86], [180, 206]] }, { id: 'fase', color: 'negro', puntos: [[270, 86], [270, 206]] }
      ],
      empalmes: [{ id: 'n-tierra', numero: 1, x: 180, y: 176 }, { id: 'n-neutro', numero: 2, x: 90, y: 176 }, { id: 'n-fase', numero: 3, x: 270, y: 176 }],
      rotulos: [
        { x: 180, y: 32, texto: 'Tablero', fuerte: true }, { x: 180, y: 51, texto: 'Breaker de 1 polo, abajo' },
        { x: 90, y: 76, texto: 'Neutro' }, { x: 180, y: 76, texto: 'Tierra' }, { x: 270, y: 76, texto: 'Fase' },
        { x: 100, y: 126, texto: 'blanco', ancla: 'start' }, { x: 190, y: 126, texto: 'verde', ancla: 'start' }, { x: 280, y: 126, texto: 'negro', ancla: 'start' },
        ...tornillos(226, [90, 180, 270]), { x: 180, y: 264, texto: nombre, fuerte: true }, { x: 180, y: 283, texto: 'vista de frente' }
      ]
    };
  }
  return {
    titulo: `${nombre}, con otro toma después`, ancho: 360, alto: 330,
    descripcion: 'Los cables que llegan del tablero y los que siguen al otro toma se unen por color. De cada unión baja un puente a este toma: el blanco al tornillo plateado, el verde al verde y el negro al dorado.',
    aparatos: [{ id: 'tablero', x: 6, y: 10, ancho: 84, alto: 130 }, { id: 'otro', x: 270, y: 10, ancho: 84, alto: 130 }, { id: 'toma', x: 60, y: 226, ancho: 240, alto: 94 }],
    hilos: [
      { id: 'tierra', color: 'verde', puntos: [[90, 122], [180, 122]] }, { id: 'tierra-sigue', color: 'verde', puntos: [[180, 122], [270, 122]] },
      { id: 'neutro', color: 'blanco', puntos: [[90, 78], [112, 78]] }, { id: 'neutro-sigue', color: 'blanco', puntos: [[112, 78], [270, 78]] },
      { id: 'fase', color: 'negro', puntos: [[90, 34], [248, 34]] }, { id: 'fase-sigue', color: 'negro', puntos: [[248, 34], [270, 34]] },
      { id: 'tierra-toma', color: 'verde', puntos: [[180, 122], [180, 226]] }, { id: 'neutro-toma', color: 'blanco', puntos: [[112, 78], [112, 226]] }, { id: 'fase-toma', color: 'negro', puntos: [[248, 34], [248, 226]] }
    ],
    empalmes: [{ id: 'n-tierra', numero: 1, x: 180, y: 122 }, { id: 'n-neutro', numero: 2, x: 112, y: 78 }, { id: 'n-fase', numero: 3, x: 248, y: 34 }],
    rotulos: [
      { x: 48, y: 62, texto: 'Del', fuerte: true }, { x: 48, y: 80, texto: 'tablero', fuerte: true }, { x: 312, y: 62, texto: 'Al toma', fuerte: true }, { x: 312, y: 80, texto: 'que sigue', fuerte: true },
      { x: 170, y: 24, texto: 'negro' }, { x: 180, y: 68, texto: 'blanco' }, { x: 140, y: 141, texto: 'verde' },
      { x: 122, y: 182, texto: 'puente', ancla: 'start' }, { x: 190, y: 182, texto: 'puente', ancla: 'start' }, { x: 258, y: 182, texto: 'puente', ancla: 'start' },
      ...tornillos(246, [112, 180, 248]), { x: 180, y: 284, texto: nombre, fuerte: true }, { x: 180, y: 303, texto: 'vista de frente' }
    ]
  };
}

function montaje(gfci: boolean, sigue: boolean): Montaje {
  const y = sigue ? 26 : 16;
  const aparatos = { id: 'uso', pregunta: 'Qué hay conectado', valores: [{ id: 'aparato', texto: 'Un aparato' }, { id: 'nada', texto: 'Nada' }, ...(gfci ? [{ id: 'fuga', texto: 'Una fuga' }] : [])] };
  return {
    piezas: [
      { id: 'tablero', tipo: 'tablero', en: [0, -34, 0], opciones: { ancho: 44, orden: 'neutro,tierra,fase' }, rotulo: { texto: 'Tablero', en: [0, -8, 9] } },
      { id: 'toma', tipo: 'toma', en: [0, y, 3], escala: 3, opciones: { gfci }, rotulo: { texto: gfci ? 'Toma GFCI, sin tapa' : 'Toma, sin tapa', en: [0, 6.6, 1] } },
      ...(sigue ? [
        { id: 'otro', tipo: 'toma', en: [42, -2, 2] as [number, number, number], escala: 1.6, rotulo: { texto: 'El que sigue', en: [0, 7.4, 1] as [number, number, number] } },
        { id: 'n-tierra', tipo: 'empalme', en: [0, -8, 4] as [number, number, number], numero: 1 }, { id: 'n-neutro', tipo: 'empalme', en: [-14, -8, 4] as [number, number, number], numero: 2 }, { id: 'n-fase', tipo: 'empalme', en: [14, -8, 4] as [number, number, number], numero: 3 }
      ] : [
        { id: 'n-tierra', tipo: 'marca', en: [-3.6, y - 14.5, 8] as [number, number, number], numero: 1 }, { id: 'n-neutro', tipo: 'marca', en: [-10.5, y - 5, 6] as [number, number, number], numero: 2 }, { id: 'n-fase', tipo: 'marca', en: [10.5, y - 5, 6] as [number, number, number], numero: 3 }
      ])
    ],
    cables: sigue ? [
      { id: 'tierra', color: 'verde', de: 'tablero.tierra', a: 'n-tierra.abajo' }, { id: 'tierra-toma', color: 'verde', de: 'n-tierra.arriba', a: 'toma.tierra' }, { id: 'tierra-sigue', color: 'verde', de: 'n-tierra.derecha', a: 'otro.tierra', via: [[13, -15, 8], [34, -17, 6]] },
      { id: 'fase', color: 'negro', de: 'tablero.fase', a: 'n-fase.abajo' }, { id: 'fase-toma', color: 'negro', de: 'n-fase.arriba', a: 'toma.fase' }, { id: 'fase-sigue', color: 'negro', de: 'n-fase.derecha', a: 'otro.fase', via: [[26, -12, 5], [44, -13, 7]] },
      { id: 'neutro-toma', color: 'blanco', de: 'toma.neutro', a: 'n-neutro.arriba' }, { id: 'neutro', color: 'blanco', de: 'n-neutro.abajo', a: 'tablero.neutro' }, { id: 'neutro-sigue', color: 'blanco', de: 'otro.neutro', a: 'n-neutro.derecha', via: [[30, -4, 9], [8, -1, 10]] }
    ] : [
      { id: 'tierra', color: 'verde', de: 'tablero.tierra', a: 'toma.tierra' }, { id: 'fase', color: 'negro', de: 'tablero.fase', a: 'toma.fase' }, { id: 'neutro', color: 'blanco', de: 'toma.neutro', a: 'tablero.neutro' }
    ],
    funciona: {
      controles: [aparatos, { id: 'breaker', pregunta: 'Breaker', valores: [{ id: 'arriba', texto: 'Breaker arriba' }, { id: 'abajo', texto: 'Breaker abajo' }] }],
      ver: ({ uso, breaker }) => {
        const hay = breaker !== 'abajo', pasa = hay && uso === 'aparato';
        return {
          posiciones: { tablero: hay ? 'arriba' : 'abajo', toma: uso === 'nada' ? '' : 'enchufado' },
          conCorriente: pasa ? (sigue ? ['fase', 'fase-toma', 'neutro-toma', 'neutro'] : ['fase', 'neutro']) : [],
          encendidas: [],
          texto: !hay ? 'Con el breaker abajo no pasa corriente. Así debe estar mientras conectas.'
            : uso === 'fuga' ? 'Parte de la corriente se está yendo por una persona o por el agua. El GFCI lo nota y corta. Cuando se arregla la falla, se vuelve a prender con RESET.'
              : pasa ? 'La corriente llega por la fase, trabaja en el aparato y vuelve por el neutro. Por la tierra solo pasa si hay una falla.'
                : 'No pasa corriente porque no hay nada conectado, pero el tornillo dorado y la ranura corta sí tienen voltaje.'
        };
      }
    }
  };
}

export const TOMA: Guia = {
  id: 'toma',
  titulo: 'Toma de 120 V',
  resumen: 'Poner o cambiar un toma doble con polo a tierra, el de siempre en una casa.',
  opciones: [
    {
      id: 'lugar', pregunta: '¿Dónde va?',
      valores: [
        { id: 'seco', texto: 'Lugar seco', ayuda: 'Un cuarto, la sala, un corredor.' },
        { id: 'agua', texto: 'Cerca del agua', ayuda: 'Cocina, baño, lavadero, garaje o afuera. Ahí va un toma GFCI, con botones TEST y RESET, que corta si hay una fuga.' }
      ]
    },
    {
      id: 'cables', pregunta: '¿Cuántos cables hay en la caja?',
      valores: [
        { id: 'tres', texto: 'Tres', ayuda: 'Uno negro o de color, uno blanco y uno verde o desnudo. El circuito termina ahí.' },
        { id: 'seis', texto: 'Seis', ayuda: 'Dos de cada uno: unos llegan del tablero y los otros siguen a otro toma.' }
      ]
    }
  ],
  armar: ({ lugar, cables }) => {
    const gfci = lugar === 'agua', sigue = cables === 'seis';
    const linea = gfci ? ', del lado que dice LINE' : '';
    const unir = (color: string, tornillo: string) => (sigue ? `Une los dos cables ${color} de la caja con un pedazo corto del mismo color, el puente. La otra punta del puente va al tornillo ${tornillo}.` : `Pon el cable ${color} en el tornillo ${tornillo}.`);
    return {
      parar: [
        'No hay cable de tierra en la caja. El toma de tres huecos la necesita.',
        'Hay cables de aluminio, quemados, o más de seis.',
        'Es para una estufa, una ducha, un aire acondicionado o algo de 208 o 240 V. Esos llevan su propio circuito.',
        'Toca romper la pared o llevar cable nuevo desde el tablero.',
        'La caja o la pared están húmedas.'
      ],
      esquema: esquema(gfci, sigue),
      montaje: montaje(gfci, sigue),
      notaEsquema: sigue ? 'Los números son las uniones, en el orden en que se hacen. Cada una lleva su conector y cabe dentro de la caja.' : 'Los números son los tornillos, en el orden en que se conectan.',
      materiales: [
        gfci ? 'Toma GFCI de 15 A y 125 V, con certificado RETIE.' : 'Toma doble de 15 A y 125 V, con polo a tierra y certificado RETIE.',
        'La tapa del mismo tipo de toma.',
        `Cable de cobre, si hay que hacer puentes: ${cableDeCobre(15)}, o ${cableDeCobre(20)}.`,
        ...(sigue ? ['Tres conectores de empalme, del calibre del cable y para tres cables cada uno.'] : [])
      ],
      herramientas: ['Multímetro o probador de tensión.', 'Destornilladores de pala y de estrella, con mango aislado.', 'Pelacables y pinzas de punta.', 'Cinta aislante, y candado o aviso para el breaker.'],
      etapas: [
        { titulo: 'Quitar la corriente', pasos: dejarSinCorriente('Apaga el de ese toma. Si no sabes cuál es, deja una lámpara conectada ahí y baja breakers hasta que se apague.', 'entre fase y neutro, entre fase y tierra, y entre neutro y tierra') },
        {
          titulo: 'Preparar', pasos: [
            { id: 'caja', titulo: 'Mira la caja', detalle: 'Si vas a cambiar uno, tómale una foto antes de soltarlo. Revisa que los cables estén sanos y que lleguen unos 15 cm por fuera de la pared.' },
            { id: 'pelar', titulo: 'Pela las puntas', detalle: 'Unos 1,6 cm de cobre limpio, o lo que marque la guía que trae el toma por detrás.' }
          ]
        },
        {
          titulo: 'Conectar', pasos: [
            { id: 'tierra', titulo: 'Conexión 1: la tierra', resalta: TIERRA, detalle: `${unir(sigue ? 'verdes o desnudos' : 'verde o desnudo', 'verde')} Si la caja es de metal, también se conecta a la tierra.` },
            { id: 'neutro', titulo: 'Conexión 2: el neutro', resalta: NEUTRO, detalle: unir(sigue ? 'blancos' : 'blanco', `plateado${linea}`) },
            { id: 'fase', titulo: 'Conexión 3: la fase, de última', resalta: FASE, detalle: `${unir(sigue ? 'negros' : 'negro', `dorado${linea}`)} La fase puede ser de otro color, pero nunca blanca, verde ni desnuda.`, ...(gfci && { cuidado: 'Los tornillos que dicen LOAD quedan libres, con su cinta. Si conectas ahí lo que llega del tablero, el toma no funciona.' }) },
            { id: 'apretar', titulo: 'Aprieta y revisa', detalle: 'El cable da casi una vuelta al tornillo, hacia la derecha. Hala cada uno: no se debe mover. No debe verse cobre por fuera del tornillo.', cuidado: 'Un tornillo flojo calienta el toma y puede quemarlo.' },
            { id: 'cerrar', titulo: 'Guarda los cables y pon la tapa', detalle: 'Dóblalos hacia atrás sin forzarlos, atornilla el toma a la caja y pon la tapa. Si queda acostado, la ranura larga va arriba.' }
          ]
        },
        {
          titulo: 'Probar', pasos: [
            { id: 'subir', titulo: 'Sube el breaker', detalle: 'Con la tapa puesta y sin nada conectado.', cuidado: 'Si salta, déjalo abajo y revisa las conexiones.' },
            { id: 'medir-toma', titulo: 'Mide en el toma', detalle: 'Entre la ranura corta y la larga: cerca de 120 V. Entre la corta y el hueco redondo: también cerca de 120 V. Entre la larga y el redondo: casi cero.' },
            ...(gfci ? [{ id: 'boton', titulo: 'Prueba los botones', detalle: 'Conecta una lámpara. Con TEST se debe apagar y con RESET debe volver a prender. Repítelo cada mes.' }]
              : [{ id: 'usar', titulo: 'Conecta algo', detalle: 'Déjalo prendido unos minutos. Ni el toma ni la clavija se deben calentar.' }])
          ]
        }
      ],
      fallas: [
        { sintoma: 'No da corriente', revisar: `El breaker, y que los tornillos dorado y plateado estén apretados.${gfci ? ' Presiona RESET.' : ''}` },
        ...(gfci ? [{ sintoma: 'RESET no se queda adentro', revisar: 'Lo que llega del tablero está en LOAD y debe ir en LINE, o hay una fuga en lo que tienes conectado.' }] : []),
        { sintoma: 'Mide 120 V entre la ranura larga y el hueco redondo', revisar: 'La fase y el neutro están cambiados. Baja el breaker y corrígelo.' },
        { sintoma: 'Mide cero entre la ranura corta y el hueco redondo', revisar: 'La tierra está suelta, o no llega hasta ahí. Si no llega, llama a un electricista.' },
        { sintoma: 'El toma se calienta o huele a quemado', revisar: 'Baja el breaker y no lo uses más. Hay un tornillo flojo, o demasiada carga.' },
        { sintoma: 'El breaker salta', revisar: 'Dos cables se están tocando dentro de la caja, o lo que conectaste tiene un corto.' }
      ],
      referencias: [retie('3.2.1'), retie('3.15.5'), retie('3.17.5'), retie('3.17.10'), retie('3.17.16'), ...(gfci ? [retie('3.28.1')] : []), NTC_RAMALES],
      fuentes: ['Leviton 5320, toma doble', ...(gfci ? ['Leviton GFTA1, toma GFCI'] : [])]
    };
  }
};
