import { circuitoCompleto, type CircuitoCompleto } from '../calc/co/circuitoCompleto';
import { conductor } from '../calc/co/conductores';
import { potencia } from '../calc/co/herramientas';
import { nombreTamano } from '../calc/co/tuberia';
import { numeroEs } from '../calc/numeroEs';
import type { DatosEsquema } from '../ui/design';
import type { Montaje } from '../equipos3d/tipos';
import { awg, CABLE, cableDeCobre, dejarSinCorriente, DISTANCIA, leerNumeros, limiteDeCaida, NTC_RAMALES, retie, sinCalcular, SITIO, TUBO } from './comun';
import type { CalculoGuia, Elegido, Guia, NumeroGuia } from './tipos';

/** Ducha eléctrica: un circuito solo para ella (RETIE, Libro 3, 3.17.15). Con breaker diferencial de un polo, el neutro de la ducha sale
 * del breaker y no del barraje: si va al barraje, dispara apenas se prende (instructivo Square D HOM115GFI). */

/** Hasta aquí llegan los materiales y los pasos de esta guía: los ramales de la Tabla 210.24. */
const HASTA = { proteccion_A: 50, calibre: '6' };
/** RETIE 3.17.15 b): con lo que se calcula el circuito si todavía no hay ducha. */
const SIN_DUCHA_A = 30;

function numeros({ red }: Elegido): NumeroGuia[] {
  return [
    { id: 'potencia', pregunta: 'Potencia de la ducha', unidad: 'kW', ayuda: `Está en la etiqueta: 5500 W son 5,5 kW. Si aún no tienes la ducha, déjala vacía y se calcula con ${SIN_DUCHA_A} A, como pide el RETIE.`, min: 1, max: 12, opcional: true },
    red === 'ff' ? { id: 'tension-ff', pregunta: 'Voltaje de la ducha', unidad: 'V', ayuda: 'El que está junto a esa potencia en la etiqueta.', min: 200, max: 250, porDefecto: '220' }
      : { id: 'tension-fn', pregunta: 'Voltaje de la ducha', unidad: 'V', ayuda: 'El que está junto a esa potencia en la etiqueta.', min: 105, max: 130, porDefecto: '120' },
    DISTANCIA
  ];
}

function calcular(elegido: Elegido): { v: CircuitoCompleto | null; calculo: CalculoGuia } {
  const { valores, falta } = leerNumeros(numeros(elegido), elegido);
  if (falta.length) return { v: null, calculo: sinCalcular('Cable', falta) };
  const tension_V = (valores['tension-ff'] ?? valores['tension-fn'])!, sinDucha = valores.potencia === undefined;
  const activa_kW = valores.potencia ?? potencia({ fases: 1, tension_V, corriente_A: SIN_DUCHA_A, factorPotencia: 1 }).valor!.activa_kW;
  // Una resistencia: factor de potencia 1. Nadie se baña tres horas: no es carga continua.
  const r = circuitoCompleto({ ...SITIO, fases: 1, tension_V, activa_kW, factorPotencia: 1, longitud_m: valores.distancia!, continua: false }), v = r.valor;
  const comun = { pasos: r.pasos, referencias: [retie('3.17.15'), ...r.referencias], advertencias: [...(sinDucha ? [`Calculado con ${SIN_DUCHA_A} A, sin la etiqueta. Cuando compres la ducha, escribe su potencia.`] : []), ...r.advertencias] };
  if (!v) return { v, calculo: { ...comun, principal: { etiqueta: 'Cable', valor: null, unidad: '' }, partes: [], fuera: 'Con esa potencia y esa distancia no hay un cable que sirva.' } };
  const seccion_mm2 = conductor(v.calibre)!.seccion_mm2, cabe = v.proteccion_A <= HASTA.proteccion_A && seccion_mm2 <= conductor(HASTA.calibre)!.seccion_mm2;
  return {
    v: cabe ? v : null,
    calculo: {
      ...comun, principal: { etiqueta: 'Cable de cobre', valor: seccion_mm2, unidad: '', texto: awg(v.calibre) }, limite: limiteDeCaida(v.regulacion),
      partes: [
        { nombre: 'Corriente', valor: `${numeroEs(v.corriente_A, 1)} A` }, { nombre: 'Breaker', valor: `${v.proteccion_A} A, de ${elegido.red === 'ff' ? 'dos polos' : 'un polo'}` },
        { nombre: 'Tierra', valor: awg(v.tierra!) }, ...(v.tuberia ? [{ nombre: 'Tubo', valor: `${TUBO} de ${nombreTamano(v.tuberia.tamano)}` }] : [])
      ],
      ...(!cabe && { fuera: `Tu ducha pide un breaker de ${v.proteccion_A} A y cable ${awg(v.calibre)}. Esta guía llega hasta ${HASTA.proteccion_A} A y ${awg(HASTA.calibre)}: de ahí en adelante cambian el tablero, el breaker y los conectores.` })
    }
  };
}

function esquema(ff: boolean, diferencial: boolean, v: CircuitoCompleto | null): DatosEsquema {
  const juntos = ff || diferencial, segundo = ff ? 'azul' as const : 'blanco' as const;
  return {
    titulo: `Ducha eléctrica, ${ff ? 'dos fases' : 'fase y neutro'}${diferencial ? ', con breaker diferencial' : ''}`, ancho: 360, alto: 372,
    descripcion: `Tres cables van del tablero a la ducha, sin alimentar nada más: la fase, ${ff ? 'la segunda fase' : 'el neutro'} y la tierra. `
      + `${ff ? 'Las dos fases salen del breaker' : diferencial ? 'La fase y el neutro salen del breaker diferencial' : 'La fase sale del breaker y el neutro del barraje'}. Se unen a los cables de la ducha con conectores a prueba de agua.${v ? ` El breaker es de ${v.proteccion_A} A, el cable ${awg(v.calibre)} y la tierra ${awg(v.tierra!)}.` : ''}`,
    aparatos: [
      { id: 'tablero', x: 10, y: 10, ancho: 340, alto: 116 }, { id: 'breaker', x: 22, y: 50, ancho: juntos ? 210 : 104, alto: 76 },
      { id: 'ducha', x: 10, y: 272, ancho: 340, alto: 90 }
    ],
    hilos: [
      { id: 'fase', color: 'negro', puntos: [[74, 126], [74, 272]] }, { id: 'neutro', color: segundo, puntos: [[180, 126], [180, 272]] }, { id: 'tierra', color: 'verde', puntos: [[300, 126], [300, 272]] }
    ],
    empalmes: [{ id: 'n-tierra', numero: 1, x: 300, y: 236 }, { id: 'n-neutro', numero: 2, x: 180, y: 236 }, { id: 'n-fase', numero: 3, x: 74, y: 236 }],
    rotulos: [
      { x: 180, y: 34, texto: 'Tablero, fuera del baño', fuerte: true },
      { x: juntos ? 127 : 74, y: 74, texto: diferencial ? 'Breaker diferencial' : 'Breaker', fuerte: true }, { x: juntos ? 127 : 74, y: 92, texto: `${ff ? '2 polos' : '1 polo'}${v ? ` de ${v.proteccion_A} A` : ''}, abajo` },
      { x: 74, y: 117, texto: ff ? 'Fase 1' : 'Fase' }, { x: 180, y: 117, texto: ff ? 'Fase 2' : 'Neutro' }, { x: 300, y: 117, texto: 'Tierra' },
      { x: 84, y: 176, texto: 'negro', ancla: 'start' }, { x: 190, y: 176, texto: segundo, ancla: 'start' }, { x: 290, y: 176, texto: 'verde', ancla: 'end' },
      ...(v ? [{ x: 84, y: 194, texto: awg(v.calibre), ancla: 'start' as const }, { x: 190, y: 194, texto: awg(v.calibre), ancla: 'start' as const }, { x: 290, y: 194, texto: awg(v.tierra!), ancla: 'end' as const }] : []),
      { x: 180, y: 300, texto: 'Conector a prueba de agua' }, { x: 180, y: 328, texto: 'Ducha', fuerte: true }, { x: 180, y: 347, texto: 'único aparato de este circuito' }
    ]
  };
}

function montaje(ff: boolean, diferencial: boolean, v: CircuitoCompleto | null): Montaje {
  const grueso = v && { calibre: v.calibre };
  return {
    piezas: [
      { id: 'tablero', tipo: 'tablero', en: [-30, -20, 0], opciones: { ancho: 46, orden: ff ? 'fase,tierra' : 'fase,neutro,tierra', polos: ff ? 2 : 1, diferencial }, rotulo: { texto: v ? `Breaker de ${v.proteccion_A} A, afuera` : 'Tablero, fuera del baño', en: [0, -8, 9] } },
      { id: 'muro', tipo: 'muro', en: [-3, 0, 0], opciones: { alto: 78, fondo: 26 } },
      { id: 'ducha', tipo: 'ducha', en: [35, 24, 0], rotulo: { texto: 'Ducha', en: [0, 7, 10] } },
      { id: 'n-tierra', tipo: 'marca', en: [20, 18, 3], numero: 1 }, { id: 'n-neutro', tipo: 'marca', en: [12.5, 21, 3], numero: 2 }, { id: 'n-fase', tipo: 'marca', en: [5, 24, 3], numero: 3 }
    ],
    cables: [
      { id: 'tierra', color: 'verde', de: 'tablero.tierra', a: 'ducha.tierra', via: [[-15, 12, 3.4], [-9, 18, 3]], ...(v && { calibre: v.tierra!, ...(v.tierra !== v.calibre && { rotulo: { texto: `Tierra ${awg(v.tierra!)}`, a: 0.3 } }) }) },
      { id: 'fase', color: 'negro', de: 'tablero.fase', a: 'ducha.fase', via: [[-45, 17, 6], [-38, 24, 3]], ...grueso, ...(v && { rotulo: { texto: awg(v.calibre), a: 0.5 } }) },
      ff ? { id: 'neutro', color: 'azul', de: 'tablero.fase2', a: 'ducha.neutro', via: [[-41.5, 14, 6], [-35, 21, 3]], ...grueso }
        : { id: 'neutro', color: 'blanco', de: 'ducha.neutro', a: 'tablero.neutro', via: diferencial ? [[-35, 21, 3], [-41.5, 14, 6]] : [[-24, 21, 3], [-30, 14, 3.4]], ...grueso }
    ],
    funciona: {
      controles: [
        { id: 'llave', pregunta: 'Llave del agua', valores: [{ id: 'abierta', texto: 'Llave abierta' }, { id: 'cerrada', texto: 'Llave cerrada' }, ...(diferencial ? [{ id: 'fuga', texto: 'Una fuga' }] : [])] },
        { id: 'breaker', pregunta: 'Breaker', valores: [{ id: 'arriba', texto: 'Breaker arriba' }, { id: 'abajo', texto: 'Breaker abajo' }] }
      ],
      ver: ({ llave, breaker }) => {
        const hay = breaker !== 'abajo', fuga = llave === 'fuga', pasa = hay && llave === 'abierta';
        return {
          posiciones: { tablero: hay && !fuga ? 'arriba' : 'abajo', ducha: llave === 'cerrada' ? '' : 'agua' }, encendidas: pasa ? ['ducha'] : [], conCorriente: pasa ? ['fase', 'neutro'] : [],
          texto: fuga && hay ? 'Parte de la corriente se está yendo por el agua o por una persona. El breaker diferencial lo nota y corta.'
            : !hay ? (llave === 'cerrada' ? 'Con el breaker abajo no pasa corriente. Así debe estar mientras conectas.' : 'Sale agua fría y no pasa corriente. Así se llena la ducha antes de subir el breaker por primera vez.')
              : pasa ? 'El agua empuja un contacto adentro de la ducha y la corriente calienta la resistencia. Por la tierra solo pasa si hay una falla.'
                : 'Sin agua la ducha no calienta, pero en los conectores sí hay voltaje.'
        };
      }
    }
  };
}

export const DUCHA: Guia = {
  id: 'ducha',
  titulo: 'Ducha eléctrica',
  resumen: 'Conectar o cambiar una ducha que calienta el agua, en un circuito solo para ella.',
  opciones: [
    {
      id: 'red', pregunta: '¿Cómo es el breaker de la ducha?',
      valores: [
        { id: 'fn', texto: 'Sencillo', ayuda: 'Una sola palanca: fase y neutro, 120 V. La ducha debe decir 110, 120 o 127 V.' },
        { id: 'ff', texto: 'Doble', ayuda: 'Dos palancas unidas: dos fases, 208 o 240 V. La ducha debe decir 208, 220 o 240 V.' }
      ]
    },
    {
      id: 'resistencia', pregunta: '¿Qué dice la etiqueta de la resistencia?',
      valores: [
        { id: 'desnuda', texto: 'No dice blindada', ayuda: 'El agua toca la resistencia. El RETIE pide que ese circuito tenga protección diferencial.' },
        { id: 'blindada', texto: 'Blindada', ayuda: 'La resistencia va dentro de un tubo y el agua no la toca. Tiene que decirlo la etiqueta o el instructivo.' }
      ]
    }
  ],
  numeros,
  armar: (elegido) => {
    const { red, resistencia } = elegido, { v, calculo } = calcular(elegido);
    const ff = red === 'ff', diferencial = resistencia !== 'blindada', voltaje = ff ? '208, 220 o 240 V, el de tu casa' : '120 V';
    return {
      parar: [
        'No hay cable de tierra hasta el baño.',
        'De ese circuito salen tomas, luces u otra cosa. La ducha necesita uno solo para ella, desde el tablero.',
        'Toca pasar cable nuevo o cambiar el breaker del tablero.',
        'El breaker se alcanza con la mano desde la ducha.',
        v ? `El cable que ya está puesto es más delgado que ${awg(v.calibre)}.` : `El cable es más delgado de lo que pide el breaker: ${cableDeCobre(30)}, ${cableDeCobre(40)} o ${cableDeCobre(50)}.`,
        'Hay cables de aluminio, quemados o resecos.'
      ],
      calculo,
      esquema: esquema(ff, diferencial, v),
      montaje: montaje(ff, diferencial, v),
      notaEsquema: 'Los números son las uniones con los cables de la ducha, en el orden en que se hacen. Cada una lleva su conector a prueba de agua.',
      materiales: [
        `Ducha de ${voltaje}, con certificado RETIE. La etiqueta debe decir la corriente en amperios y si la resistencia es blindada.`,
        `Breaker ${diferencial ? 'diferencial ' : ''}de ${ff ? 'dos polos' : 'un polo'}, solo para la ducha: ${v ? `de ${v.proteccion_A} A` : 'de 30 A o, si la etiqueta dice más, el que sigue (40 o 50 A)'}.`,
        ...(v ? [`${CABLE}: ${awg(v.calibre)} para ${ff ? 'las dos fases' : 'la fase y el neutro'}, y ${awg(v.tierra!)} para la tierra.`, ...(v.tuberia ? [`Tubo ${TUBO} de ${nombreTamano(v.tuberia.tamano)}, si hay que ponerlo.`] : [])]
          : [`Cable de cobre: ${cableDeCobre(30)}, ${cableDeCobre(40)} o ${cableDeCobre(50)}. Escribe arriba la distancia: si el tablero está lejos, va uno más grueso.`]),
        `Tres conectores a prueba de agua, ${v ? `para cable ${awg(v.calibre)}` : 'del calibre del cable'}.`,
        'Cinta de teflón para la rosca.'
      ],
      herramientas: ['Multímetro o probador de tensión.', 'Destornilladores con mango aislado.', 'Pelacables y alicate.', 'Candado o aviso para el breaker.', 'Escalera firme que no sea de metal, y zapatos secos de suela de caucho.'],
      etapas: [
        { titulo: 'Quitar la corriente', pasos: dejarSinCorriente('Apaga el de la ducha. Si no sabes cuál es, para aquí.', ff ? 'entre las dos fases, y de cada fase a tierra' : 'entre fase y neutro, entre fase y tierra, y entre neutro y tierra') },
        {
          titulo: 'Montar', pasos: [
            { id: 'etiqueta', titulo: 'Compara la etiqueta', detalle: `El voltaje de la ducha debe ser el de tu red, y su corriente no puede pasar de la del breaker. Una ducha de 40 A no va en un breaker de 30 A.` },
            { id: 'roscar', titulo: 'Enrosca la ducha', detalle: 'Cierra el agua, pon cinta de teflón en la rosca del tubo y aprieta la ducha solo con la mano. Seca la pared y los cables antes de seguir.' },
            { id: 'llenar', titulo: 'Llénala de agua', detalle: 'Con el breaker abajo, abre la llave hasta que salga un chorro parejo. Mira que no gotee por la rosca y cierra.', cuidado: 'Si le llega corriente sin agua adentro, la resistencia se quema.' }
          ]
        },
        {
          titulo: 'Conectar', pasos: [
            { id: 'tierra', titulo: 'Conexión 1: la tierra', resalta: ['tierra', 'n-tierra'], detalle: 'Une el verde o desnudo del circuito con el verde de la ducha.', cuidado: 'La tierra no se deja suelta ni se une al neutro. Es la que te protege si la ducha falla mientras te bañas.' },
            {
              id: 'neutro', titulo: `Conexión 2: ${ff ? 'la segunda fase' : 'el neutro'}`, resalta: ['neutro', 'n-neutro'],
              detalle: ff ? 'Une la segunda fase con uno de los otros dos cables de la ducha. Aquí no hay neutro.'
                : 'Une el blanco del circuito con el cable de neutro de la ducha. Mira en el instructivo cuál es: en algunas marcas el neutro es el azul y la fase es el blanco.',
              ...(!ff && diferencial && { cuidado: 'En el tablero, el neutro de la ducha va al breaker diferencial, no al barraje. Si va al barraje, el breaker se dispara apenas prendes.' })
            },
            { id: 'fase', titulo: 'Conexión 3: la fase, de última', resalta: ['fase', 'n-fase'], detalle: `Une ${ff ? 'la primera fase con el cable que queda' : 'la fase con el cable que queda'}. En tu tablero puede ser de otro color, pero nunca blanca, verde ni desnuda.` },
            { id: 'revisar', titulo: 'Revisa los conectores', detalle: 'Hala cada cable: ninguno se debe soltar ni mostrar cobre. Acomódalos más arriba de donde sale el agua.', cuidado: 'Cinta aislante sola no sirve aquí. Una unión floja se calienta y se quema.' }
          ]
        },
        {
          titulo: 'Probar', pasos: [
            { id: 'subir', titulo: 'Sube el breaker', detalle: 'Con la llave cerrada, las manos secas y nadie en la ducha.', cuidado: 'Si salta, déjalo abajo y revisa las conexiones.' },
            ...(diferencial ? [{ id: 'boton', titulo: 'Prueba el diferencial', detalle: 'Presiona TEST en el breaker: se debe disparar. Bájalo del todo y vuelve a subirlo. Repítelo cada mes.', cuidado: 'Si no se dispara, no uses la ducha hasta cambiarlo.' }] : []),
            { id: 'usar', titulo: 'Abre el agua', detalle: 'Debe salir tibia en unos segundos. Pruébala con la mano antes de meterte, porque puede salir muy caliente.' },
            { id: 'temperatura', titulo: 'Cambia la temperatura', detalle: 'Siempre con la llave cerrada, a menos que el instructivo diga otra cosa.' }
          ]
        }
      ],
      fallas: [
        { sintoma: 'Sale fría', revisar: 'El breaker, y que esté en tibio o caliente. Con muy poca agua la ducha no prende. Si nada de eso es, la resistencia puede estar quemada.' },
        ...(diferencial ? [{ sintoma: 'El diferencial se dispara apenas abres el agua', revisar: ff ? 'Hay una fuga en la ducha o en los conectores. No la uses hasta encontrarla.' : 'El neutro está en el barraje y no en el breaker, o hay una fuga en la ducha. No la uses hasta encontrarla.' }] : []),
        { sintoma: 'El breaker salta a los pocos minutos', revisar: 'La ducha pide más corriente de la que aguanta el breaker, o hay un conector flojo. No pongas uno más grande sin cambiar también el cable.' },
        { sintoma: 'El cable o el conector se calientan', revisar: 'Baja el breaker y no la uses. El conector está flojo o el cable es muy delgado.' },
        { sintoma: 'Sientes corriente en el agua o en la llave', revisar: 'Sal sin tocar la llave, baja el breaker y llama a un electricista. No la uses más.' }
      ],
      referencias: [retie('3.2.1'), retie('3.17.15'), retie('3.17.16'), NTC_RAMALES],
      fuentes: ['Lorenzetti, Loren Shower y Bella Ducha', 'Truper 49491, regadera eléctrica', ...(diferencial ? [ff ? 'Square D HOM220GFI, breaker diferencial' : 'Square D HOM115GFI, breaker diferencial'] : []), 'Homecenter Colombia, cómo instalar una ducha eléctrica']
    };
  }
};
