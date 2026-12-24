import type { DatosEsquema } from '../ui/design';
import { montajeFotocelda, type TipoFotocelda } from './fotocelda3d';
import { cableDeCobre, dejarSinCorriente, NTC_RAMALES, retie } from './comun';
import type { Guia, PasoGuia } from './tipos';

/** Luz exterior con fotocelda. Los colores de la base (negro a la fase, blanco al neutro o a la otra fase, rojo a la lámpara) y los de la
 * luminaria con sensor integrado (café a la fase, azul al neutro) son los de los instructivos citados en `fuentes`. */

function esquema(dosFases: boolean, tipo: TipoFotocelda): DatosEsquema {
  const otro = dosFases ? 'la otra fase' : 'el neutro';
  const comun = {
    ancho: 360, alto: 344,
    titulo: `Luz con fotocelda, ${dosFases ? 'dos fases' : 'fase y neutro'}`
  };
  const tablero = [
    { x: 180, y: 32, texto: 'Tablero', fuerte: true },
    { x: 180, y: 51, texto: `Breaker de ${dosFases ? '2 polos' : '1 polo'}, abajo` },
    { x: 50, y: 76, texto: dosFases ? 'Fase 1' : 'Fase' }, { x: 180, y: 76, texto: dosFases ? 'Fase 2' : 'Neutro' }, { x: 310, y: 76, texto: 'Tierra' }
  ];
  const segundo = dosFases ? 'azul' as const : 'blanco' as const;
  if (tipo === 'integrada') {
    const xs = { fase: 60, neutro: 180, tierra: 300 };
    return {
      ...comun,
      titulo: `Luminaria con fotocelda integrada, ${dosFases ? 'dos fases' : 'fase y neutro'}`,
      descripcion: `Tres cables salen del tablero y se unen con los tres de la luminaria: la fase con el café, ${otro} con el azul y la tierra con el verde y amarillo. El sensor ya viene adentro.`,
      aparatos: [{ id: 'tablero', x: 10, y: 10, ancho: 340, alto: 76 }, { id: 'luminaria', x: 10, y: 244, ancho: 340, alto: 90 }],
      hilos: [
        { id: 'fase', color: 'negro', puntos: [[xs.fase, 86], [xs.fase, 165]] }, { id: 'fase-luz', color: 'cafe', puntos: [[xs.fase, 165], [xs.fase, 244]] },
        { id: 'neutro', color: segundo, puntos: [[xs.neutro, 86], [xs.neutro, 165]] }, { id: 'neutro-luz', color: 'azul', puntos: [[xs.neutro, 165], [xs.neutro, 244]] },
        { id: 'tierra', color: 'verde', puntos: [[xs.tierra, 86], [xs.tierra, 165]] }, { id: 'tierra-luz', color: 'verde', puntos: [[xs.tierra, 165], [xs.tierra, 244]] },
        { id: 'tierra-metal', color: 'verde', puntos: [[xs.tierra, 165], [264, 165]] }
      ],
      empalmes: [{ id: 'e-tierra', numero: 1, x: xs.tierra, y: 165 }, { id: 'e-neutro', numero: 2, x: xs.neutro, y: 165 }, { id: 'e-fase', numero: 3, x: xs.fase, y: 165 }],
      rotulos: [
        ...tablero.slice(0, 2), { x: xs.fase, y: 76, texto: dosFases ? 'Fase 1' : 'Fase' }, { x: xs.neutro, y: 76, texto: dosFases ? 'Fase 2' : 'Neutro' }, { x: xs.tierra, y: 76, texto: 'Tierra' },
        { x: 70, y: 126, texto: 'negro', ancla: 'start' }, { x: 190, y: 126, texto: segundo, ancla: 'start' }, { x: 290, y: 126, texto: 'verde', ancla: 'end' },
        { x: 70, y: 212, texto: 'café', ancla: 'start' }, { x: 190, y: 212, texto: 'azul', ancla: 'start' }, { x: 290, y: 212, texto: 'verde', ancla: 'end' },
        { x: 258, y: 162, texto: 'brazo', ancla: 'end' }, { x: 258, y: 178, texto: 'o poste', ancla: 'end' },
        { x: xs.fase, y: 263, texto: 'L' }, { x: xs.neutro, y: 263, texto: dosFases ? 'N o L2' : 'N' }, { x: xs.tierra, y: 263, texto: 'Tierra' },
        { x: 180, y: 295, texto: 'Luminaria', fuerte: true }, { x: 180, y: 314, texto: 'con el sensor adentro' }
      ]
    };
  }
  if (tipo === 'luminaria') {
    return {
      ...comun,
      descripcion: `Del tablero bajan tres cables a la bornera de la luminaria: la tierra, ${otro} y la fase. La fotocelda se encaja encima, en la base que trae la luminaria.`,
      aparatos: [{ id: 'tablero', x: 10, y: 10, ancho: 340, alto: 76 }, { id: 'luminaria', x: 10, y: 214, ancho: 340, alto: 120 }, { id: 'fotocelda', x: 105, y: 282, ancho: 150, alto: 40 }],
      hilos: [
        { id: 'fase', color: 'negro', puntos: [[50, 86], [50, 214]] },
        { id: 'neutro', color: segundo, puntos: [[180, 86], [180, 214]] },
        { id: 'tierra', color: 'verde', puntos: [[310, 86], [310, 214]] }
      ],
      empalmes: [{ id: 'e-tierra', numero: 1, x: 310, y: 176 }, { id: 'e-neutro', numero: 2, x: 180, y: 176 }, { id: 'e-fase', numero: 3, x: 50, y: 176 }],
      rotulos: [
        ...tablero,
        { x: 60, y: 126, texto: 'negro', ancla: 'start' }, { x: 190, y: 126, texto: segundo, ancla: 'start' }, { x: 300, y: 126, texto: 'verde', ancla: 'end' },
        { x: 50, y: 233, texto: 'L' }, { x: 180, y: 233, texto: dosFases ? 'N o L2' : 'N' }, { x: 310, y: 233, texto: 'Tierra' },
        { x: 180, y: 263, texto: 'Luminaria con la base incluida', fuerte: true }, { x: 180, y: 307, texto: 'Fotocelda, encima' }
      ]
    };
  }
  return {
    ...comun,
    descripcion: `La fase baja del tablero al cable negro de la fotocelda y sale por el rojo hacia la luminaria. El cable blanco de la fotocelda, el de la luminaria y ${otro} se unen en un punto. `
      + 'La tierra va directo del tablero a la luminaria, y a la caja o el poste si son de metal.',
    aparatos: [{ id: 'tablero', x: 10, y: 10, ancho: 340, alto: 76 }, { id: 'fotocelda', x: 10, y: 206, ancho: 112, alto: 128 }, { id: 'luminaria', x: 238, y: 206, ancho: 112, alto: 128 }],
    hilos: [
      { id: 'fase', color: 'negro', puntos: [[50, 86], [50, 148]] },
      { id: 'fase-base', color: 'negro', puntos: [[50, 148], [50, 206]] },
      { id: 'neutro', color: segundo, puntos: [[180, 86], [180, 236]] },
      { id: 'neutro-base', color: 'blanco', puntos: [[180, 236], [122, 236]] },
      { id: 'neutro-luz', color: 'blanco', puntos: [[180, 236], [238, 236]] },
      { id: 'salida-base', color: 'rojo', puntos: [[122, 304], [180, 304]] },
      { id: 'salida-luz', color: 'negro', puntos: [[180, 304], [238, 304]] },
      { id: 'tierra', color: 'verde', puntos: [[310, 86], [310, 148]] },
      { id: 'tierra-luz', color: 'verde', puntos: [[310, 148], [310, 206]] },
      { id: 'tierra-metal', color: 'verde', puntos: [[310, 148], [274, 148]] }
    ],
    empalmes: [{ id: 'e-tierra', numero: 1, x: 310, y: 148 }, { id: 'e-neutro', numero: 2, x: 180, y: 236 }, { id: 'e-salida', numero: 3, x: 180, y: 304 }, { id: 'e-fase', numero: 4, x: 50, y: 148 }],
    rotulos: [
      ...tablero,
      { x: 60, y: 118, texto: 'negro', ancla: 'start' }, { x: 60, y: 186, texto: 'negro', ancla: 'start' },
      { x: 190, y: 118, texto: segundo, ancla: 'start' }, { x: 300, y: 118, texto: 'verde', ancla: 'end' }, { x: 300, y: 186, texto: 'verde', ancla: 'end' },
      { x: 268, y: 145, texto: 'caja o poste', ancla: 'end' }, { x: 268, y: 161, texto: 'de metal', ancla: 'end' },
      { x: 146, y: 226, texto: 'blanco' }, { x: 214, y: 226, texto: 'blanco' }, { x: 146, y: 324, texto: 'rojo' }, { x: 214, y: 324, texto: 'negro' },
      { x: 66, y: 266, texto: 'Fotocelda', fuerte: true }, { x: 66, y: 285, texto: 'en su base' }, { x: 294, y: 266, texto: 'Luminaria', fuerte: true }, { x: 294, y: 285, texto: 'de exterior' }
    ]
  };
}

export const FOTOCELDA: Guia = {
  id: 'fotocelda',
  titulo: 'Luz exterior con fotocelda',
  resumen: 'Prende sola cuando oscurece y se apaga al amanecer. Para una entrada, un patio o un poste propio.',
  opciones: [
    {
      id: 'red', pregunta: '¿Cómo es el breaker de esa luz?',
      valores: [
        { id: 'fn', texto: 'Sencillo', ayuda: 'Una sola palanca: fase y neutro, 120 V. Es lo normal en una casa.' },
        { id: 'ff', texto: 'Doble', ayuda: 'Dos palancas unidas: dos fases, 208 o 240 V. Mira el esquema para entenderlo, pero esta conexión déjasela a un electricista.' }
      ]
    },
    {
      id: 'base', pregunta: '¿Cómo viene la fotocelda?',
      valores: [
        { id: 'cables', texto: 'Con tres cables', ayuda: 'Trae una base, o el cuerpo mismo, con un cable negro, uno blanco y uno rojo.' },
        { id: 'luminaria', texto: 'En una base', ayuda: 'La luminaria trae encima una base redonda, cableada de fábrica, y la fotocelda se encaja ahí.' },
        { id: 'integrada', texto: 'Integrada', ayuda: 'La luminaria trae el sensor en la carcasa, como muchas de calle. No lleva base ni fotocelda aparte.' }
      ]
    }
  ],
  armar: ({ red, base }) => {
    const ff = red === 'ff', tipo: TipoFotocelda = base === 'luminaria' || base === 'integrada' ? base : 'cables';
    const integrada = tipo === 'integrada', enLuminaria = tipo !== 'cables';
    const voltaje = ff ? '208 o 240 V' : '120 V';
    const tierra: PasoGuia = {
      id: 'tierra', titulo: 'Empalme 1: la tierra', resalta: ['tierra', 'tierra-luz', 'tierra-metal', 'e-tierra'],
      detalle: `Une el cable verde o desnudo del circuito con ${integrada ? 'el verde y amarillo' : enLuminaria ? 'el borne de tierra' : 'el verde'} de la luminaria. Si la caja, el brazo o el poste son de metal, conéctalos también aquí.`
    };
    const neutro: PasoGuia = {
      id: 'neutro', titulo: `Empalme 2: ${ff ? 'la segunda fase' : 'el neutro'}`, resalta: ['neutro', 'neutro-base', 'neutro-luz', 'e-neutro'],
      detalle: integrada ? `Une ${ff ? 'la segunda fase' : 'el blanco'} del circuito con el azul de la luminaria, el que en la etiqueta dice N.`
        : enLuminaria ? `Une ${ff ? 'la segunda fase' : 'el blanco'} del circuito con el borne ${ff ? 'N o L2' : 'N'} de la luminaria.`
        : ff ? 'Une la segunda fase del circuito, el blanco de la fotocelda y el segundo cable de la luminaria. Los tres juntos.'
          : 'Une el blanco del circuito, el blanco de la fotocelda y el blanco de la luminaria. Los tres juntos, en un solo conector.',
      ...(ff && { cuidado: `Aquí el ${integrada ? 'azul' : 'blanco'} lleva corriente. Márcalo con cinta del color de esa fase para que nadie lo confunda con un neutro.` })
    };
    const salida: PasoGuia = {
      id: 'salida', titulo: 'Empalme 3: la salida a la lámpara', resalta: ['salida-base', 'salida-luz', 'e-salida'],
      detalle: 'Une el rojo de la fotocelda con el cable de fase de la luminaria, que casi siempre es negro o café y dice L.',
      cuidado: 'El rojo de la fotocelda no va al tablero. Es la corriente que ella deja pasar cuando oscurece.'
    };
    const fase: PasoGuia = {
      id: 'fase', titulo: `Empalme ${enLuminaria ? 3 : 4}: la fase, de última`, resalta: ['fase', 'fase-base', 'fase-luz', 'e-fase'],
      detalle: integrada ? 'Une la fase del circuito con el café de la luminaria, el que en la etiqueta dice L. Si los colores son otros, manda la etiqueta.'
        : enLuminaria ? 'Une la fase del circuito con el borne L de la luminaria.' : 'Une la fase del circuito con el negro de la fotocelda. En tu tablero la fase puede ser de otro color, pero nunca blanca, verde ni desnuda.'
    };
    return {
      parar: [
        'No sabes qué breaker corta esa luz, o la corriente viene directo del poste de la calle.',
        ...(ff ? [] : ['El breaker es doble (dos palancas unidas): son dos fases.']),
        'No hay cable de tierra, o los colores no son los del esquema.',
        'Hay cables pelados, quemados o de aluminio.',
        'Toca llevar cable nuevo enterrado o por el aire, o subir a más de 2 metros.',
        'Está lloviendo o la zona está mojada. Déjalo para otro día.'
      ],
      ...(!ff && !enLuminaria && { atajo: {
        titulo: '¿Ya hay un bombillo de rosca que funciona?',
        texto: 'Hay portalámparas con sensor de luz que se enroscan entre el portalámparas y el bombillo, y hacen lo mismo sin tocar cables. Mira que sirva para 120 V y para los vatios del bombillo, '
          + 'que al sensor le llegue la luz del día y, si no dice que es para intemperie, que quede bajo techo.'
      } }),
      esquema: esquema(ff, tipo),
      montaje: montajeFotocelda(ff, tipo),
      notaEsquema: 'Los números son los empalmes, en el orden en que se hacen. Van dentro de la caja, cada uno con su conector.',
      materiales: [
        `Luminaria para exterior, IP65 o más, que diga ${voltaje} en la etiqueta.`,
        ...(integrada ? ['El brazo o tubo donde entra el cuello de la luminaria. Mide el hueco antes de comprarlo.'] : [`Fotocelda para ${voltaje}${enLuminaria ? ', del tipo que gira en la base de la luminaria' : ', con su base'}. En la etiqueta debe soportar más vatios que la luminaria; si es LED, mira el dato para LED.`]),
        `Cable de cobre: ${cableDeCobre(15)}, o ${cableDeCobre(20)}.`,
        'Caja de conexiones de intemperie, con tapa, empaque y prensaestopas.',
        `${enLuminaria ? 'Tres' : 'Cuatro'} conectores de empalme, del calibre del cable. Afuera, que sean para lugares húmedos.`,
        'Tornillos y chazos para la pared o el poste, y amarras plásticas.'
      ],
      herramientas: [
        'Multímetro o probador de tensión.',
        'Destornilladores con mango aislado.',
        'Pelacables y alicate.',
        'Cinta aislante, y candado o aviso para el breaker.',
        'Escalera firme que no sea de metal.',
        'Gafas, guantes y zapatos de suela de caucho, secos.'
      ],
      etapas: [
        { titulo: 'Quitar la corriente', pasos: dejarSinCorriente('Apaga el de esa luz. Si no sabes cuál es, para aquí.', ff ? 'entre las dos fases, y de cada fase a tierra' : 'entre fase y neutro, entre fase y tierra, y entre neutro y tierra') },
        {
          titulo: 'Montar', pasos: [
            { id: 'ubicar', titulo: integrada ? 'Escoge dónde va la luminaria' : 'Escoge dónde va la fotocelda', detalle: integrada ? 'Busca el sensor, casi siempre encima de la carcasa. Debe ver el cielo y no la luz de otra lámpara: si le da, prende y apaga toda la noche.' : 'Afuera, donde le llegue la luz del día y no le dé la luz de su propia lámpara ni de otra. Si le da, va a prender y apagar toda la noche. Si puedes, oriéntala hacia el norte.' },
            { id: 'fijar', titulo: `Fija ${integrada ? 'el brazo, la luminaria' : `la luminaria${enLuminaria ? '' : ', la base'}`} y la caja`, detalle: `${integrada ? 'Pasa primero los cables por el brazo. Después mete la luminaria hasta el tope y aprieta sus tornillos. ' : ''}Entra los cables a la caja por debajo, para que el agua no se meta. Deja unos 15 cm de cable libre adentro para trabajar cómodo.` }
          ]
        },
        {
          titulo: 'Conectar', pasos: [
            tierra, neutro, ...(enLuminaria ? [] : [salida]), fase,
            { id: 'revisar', titulo: 'Revisa y tapa', detalle: 'Hala cada cable con suavidad: ninguno se debe soltar. No debe verse cobre por fuera de los conectores. Cierra la caja con su empaque.' },
            ...(integrada ? [] : [{ id: 'encajar', titulo: 'Encaja la fotocelda', detalle: `Mete las tres patas en la base, presiona y gira a la derecha hasta el tope. Una pata es más grande y solo entra en una posición.${enLuminaria ? '' : ' Si la tuya es de una sola pieza, sáltate este paso.'}` }])
          ]
        },
        {
          titulo: 'Probar', pasos: [
            { id: 'subir', titulo: 'Sube el breaker', detalle: 'Primero baja de la escalera y confirma que nadie esté tocando nada.', cuidado: 'Si el breaker salta, déjalo abajo. No lo subas otra vez hasta encontrar la falla.' },
            { id: 'esperar', titulo: 'Espera a que se apague', detalle: 'Es normal que la lámpara prenda apenas llega la corriente. Si es de día, se apaga sola al rato.' },
            { id: 'tapar', titulo: 'Tapa el sensor', detalle: 'Con un trapo grueso, y desde un lugar seguro. En unos segundos, a veces hasta un minuto y medio, debe prender. Destápalo y se apaga.' },
            { id: 'noche', titulo: 'Mírala de noche', detalle: 'Debe quedarse prendida, sin parpadear. Con eso quedó lista.' }
          ]
        }
      ],
      fallas: [
        { sintoma: 'No prende ni tapando el sensor', revisar: integrada ? 'El breaker, y que a los cables de la luminaria llegue voltaje. Si llega y no prende, el daño está adentro: va a garantía.' : `El breaker, el bombillo o la luminaria. Que la fotocelda esté girada hasta el tope${enLuminaria ? '' : ' y que el rojo sí llegue a la luminaria'}.` },
        { sintoma: 'Queda prendida todo el día', revisar: enLuminaria ? `Que al sensor le llegue luz. Si le llega, ${integrada ? 'el sensor' : 'la fotocelda'} puede estar ${integrada ? 'dañado' : 'dañada'}.` : 'Que al sensor le llegue luz, que el blanco de la fotocelda no esté suelto y que el negro y el rojo no estén unidos. Si todo está bien, la fotocelda puede estar dañada.' },
        ...(enLuminaria ? [] : [{ sintoma: 'De día prende y apaga sola', revisar: 'El negro y el rojo de la fotocelda están cambiados.' }]),
        { sintoma: 'De noche prende y apaga sola', revisar: 'Le está llegando la luz de su lámpara o de otra. Gírala, muévela o tapa esa luz.' },
        { sintoma: 'El breaker salta', revisar: 'Hay un corto o entró agua a un empalme. Déjalo abajo y llama a un electricista.' },
        { sintoma: 'Se siente corriente al tocar la luminaria o el poste', revisar: 'No lo toques más. Baja el breaker y llama a un electricista.' }
      ],
      referencias: [retie('3.2.1'), retie('3.15.4'), retie('3.15.5'), retie('3.17.16'), retie('Tabla 3.5.a'), NTC_RAMALES],
      fuentes: [...(integrada ? ['Truper 45862, luminaria de calle con sensor de luz', 'Truper 29937, luminaria de calle de 100 W', 'Macroled Lumax, luminaria de calle'] : ['Truper 47228 y 47229, fotocelda con base', 'Intermatic, bases de fotocontrol K121 y K122']), 'Intermatic, por qué una luz con fotocontrol prende y apaga', ...(!ff && !enLuminaria ? ['Truper 46534, portalámparas con sensor'] : [])]
    };
  }
};
