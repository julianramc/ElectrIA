import type { Montaje } from '../equipos3d/tipos';
import type { DatosEsquema } from '../ui/design';
import { cableDeCobre, dejarSinCorriente, NTC_RAMALES, retie } from './comun';
import type { Guia } from './tipos';

/** Una luz con su suiche, o con dos conmutables. El borne común es el tornillo de otro color y los viajeros van en los dorados (Leviton 5603). */

function esquema(dos: boolean): DatosEsquema {
  const y1 = dos ? 190 : 150;
  return {
    titulo: dos ? 'Una luz con dos suiches conmutables' : 'Una luz con un suiche', ancho: 360, alto: 430,
    descripcion: dos
      ? 'La fase sale del tablero y llega al borne común del suiche 1. Dos cables, los viajeros, van del suiche 1 al suiche 2. Del común del suiche 2 sale el cable que va a la lámpara. El neutro y la tierra van directo del tablero a la lámpara.'
      : 'La fase sale del tablero y llega al suiche. Del otro tornillo del suiche sale el cable que va a la lámpara. El neutro y la tierra van directo del tablero a la lámpara.',
    aparatos: [
      ...(dos ? [{ id: 'suiche2', x: 10, y: 10, ancho: 120, alto: 84 }] : []), { id: 'suiche1', x: 10, y: y1, ancho: 120, alto: 84 },
      { id: 'lampara', x: 240, y: 10, ancho: 110, alto: 84 }, { id: 'tablero', x: 10, y: 350, ancho: 340, alto: 72 }
    ],
    hilos: [
      { id: 'tierra', color: 'verde', puntos: [[325, 350], [325, 94]] }, { id: 'neutro', color: 'blanco', puntos: [[265, 350], [265, 94]] },
      { id: 'salida', color: 'cafe', puntos: dos ? [[130, 50], [240, 50]] : [[70, 150], [70, 50], [240, 50]] },
      ...(dos ? [{ id: 'viajero-1', color: 'azul' as const, puntos: [[45, 94], [45, 190]] as [number, number][] }, { id: 'viajero-2', color: 'rojo' as const, puntos: [[95, 94], [95, 190]] as [number, number][] }] : []),
      { id: 'fase', color: 'negro', puntos: [[70, 350], [70, y1 + 84]] }
    ],
    empalmes: [
      { id: 'n-tierra', numero: 1, x: 325, y: 222 }, { id: 'n-neutro', numero: 2, x: 265, y: 222 }, { id: 'n-salida', numero: 3, x: 185, y: 50 },
      ...(dos ? [{ id: 'n-viajeros', numero: 4, x: 70, y: 142 }] : []), { id: 'n-fase', numero: dos ? 5 : 4, x: 70, y: dos ? 312 : 290 }
    ],
    rotulos: [
      { x: 295, y: 34, texto: 'Lámpara', fuerte: true }, { x: 248, y: 55, texto: 'centro', ancla: 'start' }, { x: 265, y: 84, texto: 'rosca' }, { x: 325, y: 84, texto: 'tierra' },
      ...(dos ? [{ x: 70, y: 32, texto: 'Suiche 2', fuerte: true }, { x: 124, y: 55, texto: 'común', ancla: 'end' as const }, { x: 70, y: 84, texto: 'viajeros' }, { x: 70, y: 208, texto: 'viajeros' }, { x: 70, y: 234, texto: 'Suiche 1', fuerte: true }, { x: 70, y: 262, texto: 'común' },
        { x: 36, y: 128, texto: 'azul', ancla: 'end' as const }, { x: 104, y: 128, texto: 'rojo', ancla: 'start' as const }] : [{ x: 70, y: 196, texto: 'Suiche', fuerte: true }]),
      { x: 148, y: 40, texto: 'café' }, { x: 82, y: 340, texto: 'negro', ancla: 'start' }, { x: 256, y: 150, texto: 'blanco', ancla: 'end' }, { x: 317, y: 150, texto: 'verde', ancla: 'end' },
      { x: 70, y: 368, texto: 'Fase' }, { x: 265, y: 368, texto: 'Neutro' }, { x: 325, y: 368, texto: 'Tierra' }, { x: 180, y: 392, texto: 'Tablero', fuerte: true }, { x: 180, y: 411, texto: 'Breaker de 1 polo, abajo' }
    ]
  };
}

function montaje(dos: boolean): Montaje {
  const breaker = { id: 'breaker', pregunta: 'Breaker', valores: [{ id: 'arriba', texto: 'Breaker arriba' }, { id: 'abajo', texto: 'Breaker abajo' }] };
  const tecla = (id: string, nombre: string) => ({ id, pregunta: nombre, valores: [{ id: 'a', texto: `${nombre} arriba` }, { id: 'b', texto: `${nombre} abajo` }] });
  const bajo = 'Con el breaker abajo no pasa corriente. Así debe estar mientras conectas.';
  return {
    piezas: [
      { id: 'tablero', tipo: 'tablero', en: [0, -46, 0], opciones: { ancho: 64 }, rotulo: { texto: 'Tablero', en: [0, -8, 9] } },
      { id: 'lampara', tipo: 'bombillo', en: [18, 36, 0], escala: 1.6, rotulo: { texto: 'Lámpara', en: [0, 8.6, 6] } },
      ...(dos ? [
        { id: 'suiche1', tipo: 'suiche', en: [-24, -8, 2], giro: [0, 0, 180], escala: 2, rotulo: { texto: 'Suiche 1', en: [-3, 6.6, 1] } },
        { id: 'suiche2', tipo: 'suiche', en: [-24, 32, 2], escala: 2, rotulo: { texto: 'Suiche 2', en: [0, 6.6, 1] } },
        { id: 'n-viajeros', tipo: 'marca', en: [-24, 13, 5], numero: 4 }
      ] as Montaje['piezas'] : [{ id: 'suiche1', tipo: 'suiche', en: [-24, 6, 2], opciones: { conmutable: false }, escala: 2.2, rotulo: { texto: 'Suiche', en: [-1.5, 6.6, 1] } }] as Montaje['piezas']),
      { id: 'n-tierra', tipo: 'marca', en: [25, -8, 5], numero: 1 }, { id: 'n-neutro', tipo: 'marca', en: [8.5, -8, 5], numero: 2 },
      { id: 'n-salida', tipo: 'marca', en: dos ? [-3, 29, 6] : [-3, 27, 6], numero: 3 }, { id: 'n-fase', tipo: 'marca', en: [-24.5, -26, 5], numero: dos ? 5 : 4 }
    ],
    cables: [
      { id: 'fase', color: 'negro', de: 'tablero.fase', a: dos ? 'suiche1.comun' : 'suiche1.llega' },
      ...(dos ? [{ id: 'viajero-1', color: 'azul' as const, de: 'suiche1.v2', a: 'suiche2.v1' }, { id: 'viajero-2', color: 'rojo' as const, de: 'suiche1.v1', a: 'suiche2.v2' }] : []),
      { id: 'salida', color: 'cafe', de: dos ? 'suiche2.comun' : 'suiche1.sale', a: 'lampara.fase', via: dos ? [[-10, 37, 6], [-3, 29, 6], [6, 21, 5]] : [[-14, 27, 6], [-3, 27, 6], [7, 21, 5]] },
      { id: 'neutro', color: 'blanco', de: 'lampara.neutro', a: 'tablero.neutro' }, { id: 'tierra', color: 'verde', de: 'tablero.tierra', a: 'lampara.tierra' }
    ],
    funciona: dos ? {
      controles: [tecla('s1', 'Suiche 1'), tecla('s2', 'Suiche 2'), breaker],
      ver: ({ s1, s2, breaker: b }) => {
        const hay = b !== 'abajo', prende = hay && s1 === s2, viajero = s1 === 'a' ? 'viajero-1' : 'viajero-2';
        return {
          posiciones: { tablero: hay ? 'arriba' : 'abajo', suiche1: s1, suiche2: s2 }, encendidas: prende ? ['lampara'] : [],
          conCorriente: prende ? ['fase', viajero, 'salida', 'neutro'] : [],
          texto: !hay ? bajo : prende ? `Los dos suiches están en el mismo viajero, el ${s1 === 'a' ? 'azul' : 'rojo'}, y la corriente llega a la lámpara. Mueve cualquiera y se apaga.`
            : 'Cada suiche está en un viajero distinto y el camino se corta. La lámpara está apagada, pero en las dos cajas hay cables con voltaje. Mueve cualquiera y prende.'
        };
      }
    } : {
      controles: [{ id: 's1', pregunta: 'Suiche', valores: [{ id: 'a', texto: 'Prendido' }, { id: 'b', texto: 'Apagado' }] }, breaker],
      ver: ({ s1, breaker: b }) => {
        const hay = b !== 'abajo', prende = hay && s1 === 'a';
        return {
          posiciones: { tablero: hay ? 'arriba' : 'abajo', suiche1: s1 }, encendidas: prende ? ['lampara'] : [], conCorriente: prende ? ['fase', 'salida', 'neutro'] : [],
          texto: !hay ? bajo : prende ? 'El suiche une sus dos tornillos, la corriente llega a la lámpara y vuelve por el neutro.' : 'El suiche corta la fase. A la lámpara no llega corriente, pero en la caja del suiche sigue habiendo un cable con voltaje.'
        };
      }
    }
  };
}

export const SUICHE: Guia = {
  id: 'suiche',
  titulo: 'Luz con suiche conmutable',
  resumen: 'Prender y apagar una luz desde dos sitios, como en una escalera o un corredor. También con un solo suiche.',
  opciones: [{
    id: 'sitios', pregunta: '¿Desde cuántos sitios se prende?',
    valores: [
      { id: 'dos', texto: 'Desde dos', ayuda: 'Dos suiches conmutables, de tres tornillos cada uno sin contar el verde. Entre las dos cajas van dos cables, los viajeros.' },
      { id: 'uno', texto: 'Desde uno', ayuda: 'Un suiche sencillo, de dos tornillos sin contar el verde.' }
    ]
  }],
  armar: ({ sitios }) => {
    const dos = sitios !== 'uno';
    return {
      parar: [
        'No sabes cuál cable es la fase y cuál el neutro.',
        ...(dos ? ['Entre las dos cajas no hay dos cables libres para los viajeros, y toca pasar cable nuevo por la pared.'] : []),
        'Hay cables de aluminio, pelados o quemados.',
        'La lámpara es de metal y no hay cable de tierra.',
        'La lámpara queda en un sitio alto al que no llegas con una escalera firme.'
      ],
      esquema: esquema(dos),
      montaje: montaje(dos),
      notaEsquema: 'Los números son las conexiones, en el orden en que se hacen. Los colores azul, rojo y café son de ejemplo: puede ser cualquiera, menos blanco, verde o desnudo.',
      materiales: [
        dos ? 'Dos suiches conmutables de 10 o 15 A. En la caja puede decir "conmutable", "3 vías" o "3-way".' : 'Un suiche sencillo de 10 o 15 A.',
        dos ? 'La tapa de cada suiche.' : 'La tapa del suiche.',
        'Portalámparas y bombillo.',
        `Cable de cobre: ${cableDeCobre(15)}, o ${cableDeCobre(20)}. Usa un color distinto para cada función.`,
        'Conectores de empalme, si hay que unir cables dentro de las cajas.'
      ],
      herramientas: ['Multímetro o probador de tensión.', 'Destornilladores con mango aislado.', 'Pelacables y pinzas de punta.', 'Cinta de colores para marcar cables, y candado o aviso para el breaker.', 'Escalera firme que no sea de metal.'],
      etapas: [
        { titulo: 'Quitar la corriente', pasos: dejarSinCorriente('Apaga el de esa luz. Si no sabes cuál es, déjala prendida y baja breakers hasta que se apague.', `en ${dos ? 'cada caja de suiche' : 'la caja del suiche'} y en la lámpara, de cada cable a tierra y entre todos ellos`) },
        {
          titulo: 'Preparar', pasos: [
            ...(dos ? [{ id: 'comun', titulo: 'Busca el borne común', detalle: 'En cada conmutable hay un tornillo de otro color, casi siempre negro u oscuro, o marcado C o COM. Ese es el común. Los otros dos, iguales entre sí, son para los viajeros.', cuidado: 'La posición de los tornillos cambia de una marca a otra. Guíate por el color o la marca, no por el lugar.' }] : []),
            { id: 'marcar', titulo: 'Marca los cables', detalle: dos ? 'Ponles cinta de color: la fase, los dos viajeros y el que va a la lámpara. Así no los confundes al conectarlos.' : 'Ponles cinta de color: la fase que llega y el que va a la lámpara.' }
          ]
        },
        {
          titulo: 'Conectar', pasos: [
            { id: 'tierra', titulo: 'Conexión 1: la tierra', resalta: ['tierra', 'n-tierra'], detalle: `Lleva el verde o desnudo a la lámpara y al tornillo verde ${dos ? 'de cada' : 'del'} suiche, si lo trae. Las cajas de metal también van a tierra.` },
            { id: 'neutro', titulo: 'Conexión 2: el neutro', resalta: ['neutro', 'n-neutro'], detalle: 'El blanco va directo del tablero a la rosca del portalámparas. No pasa por ningún suiche.', cuidado: 'Si el suiche corta el neutro y no la fase, la lámpara se apaga pero queda con voltaje.' },
            { id: 'salida', titulo: 'Conexión 3: del suiche a la lámpara', resalta: ['salida', 'n-salida'], detalle: `Une ${dos ? 'el común del suiche 2' : 'un tornillo del suiche'} con el contacto del centro del portalámparas.` },
            ...(dos ? [{ id: 'viajeros', titulo: 'Conexión 4: los viajeros', resalta: ['viajero-1', 'viajero-2', 'n-viajeros'], detalle: 'Lleva los dos viajeros de los tornillos dorados del suiche 1 a los dorados del suiche 2. No importa cuál va en cuál.' }] : []),
            { id: 'fase', titulo: `Conexión ${dos ? 5 : 4}: la fase, de última`, resalta: ['fase', 'n-fase'], detalle: `La fase que llega del tablero va ${dos ? 'al común del suiche 1' : 'al otro tornillo del suiche'}.` },
            { id: 'cerrar', titulo: 'Aprieta, revisa y tapa', detalle: 'Hala cada cable: no se debe mover ni verse cobre por fuera. Guarda los cables sin forzarlos, atornilla y pon las tapas.' }
          ]
        },
        {
          titulo: 'Probar', pasos: [
            { id: 'subir', titulo: 'Sube el breaker', detalle: 'Con las tapas puestas y sin nadie en la escalera.', cuidado: 'Si salta, déjalo abajo y revisa las conexiones.' },
            { id: 'combinar', titulo: dos ? 'Prueba las cuatro combinaciones' : 'Prende y apaga', detalle: dos ? 'Cada suiche debe cambiar la luz sin importar cómo esté el otro: si está prendida la apaga, y si está apagada la prende.' : 'La luz debe prender completa y apagarse del todo.' }
          ]
        }
      ],
      fallas: [
        ...(dos ? [{ sintoma: 'Un suiche solo sirve cuando el otro está en cierta posición', revisar: 'En uno de los dos, el común está cambiado con un viajero. Baja el breaker y revisa el tornillo oscuro de cada uno.' }] : []),
        { sintoma: 'No prende nunca', revisar: 'El bombillo, el breaker y que el neutro sí llegue a la lámpara.' },
        { sintoma: 'El LED queda con un brillo débil al apagarlo', revisar: 'El suiche está cortando el neutro y no la fase, o es un suiche con luz piloto.' },
        { sintoma: 'El breaker salta al mover un suiche', revisar: 'Hay un blanco o un verde conectado a un suiche, o dos cables se tocan dentro de la caja.' },
        { sintoma: 'El suiche chispea, suena o se calienta', revisar: 'Baja el breaker. Hay un tornillo flojo o el suiche está dañado: cámbialo.' }
      ],
      referencias: [retie('3.2.1'), retie('3.14.2'), retie('3.15.5'), retie('3.17.5'), retie('3.17.16'), retie('3.17.20'), NTC_RAMALES],
      fuentes: dos ? ['Leviton 5603, conmutable de 3 vías'] : ['Leviton 5603, serie de suiches de tecla']
    };
  }
};
