import { numeroEs } from '../calc/numeroEs';
import type { Montaje, Punto } from '../equipos3d/tipos';
import type { DatosEsquema } from '../ui/design';
import { retie } from './comun';
import { cadena, idsPaneles, idsSerie, techoSolar } from './solar3d';
import {
  APAGADO_RAPIDO, ARCO_Y_FUGA, AVISO_SOLAR, CABLE_SOLAR, CANALIZACION, EQUIPO_APAGADO, HERRAMIENTAS_SOLAR, materialesTecho, NTC_PANELES, ntcRevisada, PARAR_SOLAR, pasosPaneles, pasosTecho, RAYOS, ROTULO_SOLO_CONTINUA, TECHO, TIERRA_JUNTO
} from './solarComun';
import type { Guia } from './tipos';

/** Bombeo solar directo, sin baterías: el agua en el tanque es la reserva. Paneles, controlador, bomba sumergible trifásica, sonda de nivel en el pozo y
 * flotador en el tanque (Lorentz PS2). Entre el controlador y el motor no va ningún interruptor. */

const PANELES = 2;
/** Energía y paneles para subir el agua: 2,725 Wh suben 1 m³ un metro. `rendimiento`: del sol en los paneles al agua, sin contar el sistema solar. */
export function ejemploBombeo(m3Dia: number, altura_m: number, horasSol: number, rendimiento = 0.45, desempeno = 0.75) {
  const hidraulica_Wh = 2.725 * m3Dia * altura_m;
  return { hidraulica_Wh, paneles_W: hidraulica_Wh / rendimiento / (horasSol * desempeno) };
}

function esquema(): DatosEsquema {
  return {
    titulo: 'Bombeo solar de un pozo a un tanque', ancho: 360, alto: 576,
    descripcion: 'Dos paneles en serie bajan a la caja de continua y de ahí al controlador. Del controlador salen las tres fases y la tierra a la bomba sumergible, un cable a la sonda de nivel del pozo y otro al flotador del tanque. La caja, el controlador y los marcos van a la varilla de tierra.',
    aparatos: [
      { id: 'panel1', x: 10, y: 10, ancho: 165, alto: 56 }, { id: 'panel2', x: 185, y: 10, ancho: 165, alto: 56 }, { id: 'continua', x: 10, y: 136, ancho: 340, alto: 56 }, { id: 'controlador', x: 10, y: 250, ancho: 312, alto: 72 },
      { id: 'bomba', x: 10, y: 410, ancho: 158, alto: 60 }, { id: 'sonda', x: 174, y: 410, ancho: 54, alto: 60 }, { id: 'flotador', x: 234, y: 410, ancho: 70, alto: 60 }, { id: 'varilla', x: 256, y: 532, ancho: 94, alto: 34 }
    ],
    hilos: [
      { id: 'serie-1', color: 'negro', puntos: [[145, 66], [145, 82], [215, 82], [215, 66]] }, { id: 'mas', color: 'rojo', puntos: [[40, 66], [40, 136]] }, { id: 'menos', color: 'negro', puntos: [[300, 66], [300, 104], [120, 104], [120, 136]] },
      { id: 'tierra-paneles', color: 'verde', puntos: [[335, 66], [335, 136]] }, { id: 'mas-controlador', color: 'rojo', puntos: [[40, 192], [40, 250]] }, { id: 'menos-controlador', color: 'negro', puntos: [[120, 192], [120, 250]] },
      { id: 'fase', color: 'amarillo', puntos: [[34, 322], [34, 410]] }, { id: 'fase-2', color: 'azul', puntos: [[68, 322], [68, 410]] }, { id: 'fase-3', color: 'rojo', puntos: [[102, 322], [102, 410]] }, { id: 'tierra-motor', color: 'verde', puntos: [[146, 322], [146, 410]] },
      { id: 'sonda', color: 'naranja', puntos: [[203, 322], [203, 410]] }, { id: 'flotador', color: 'cafe', puntos: [[258, 322], [258, 410]] }, { id: 'tierra-controlador', color: 'verde', puntos: [[312, 322], [312, 532]] }, { id: 'tierra', color: 'verde', puntos: [[338, 192], [338, 532]] }
    ],
    empalmes: [{ id: 'n-tierra', numero: 1, x: 325, y: 500 }, { id: 'n-continua', numero: 2, x: 80, y: 221 }, { id: 'n-sensores', numero: 3, x: 230, y: 366 }, { id: 'n-motor', numero: 4, x: 124, y: 366 }, { id: 'n-paneles', numero: 5, x: 80, y: 118 }],
    rotulos: [
      { x: 92, y: 32, texto: 'Panel 1', fuerte: true }, { x: 268, y: 32, texto: 'Panel 2', fuerte: true }, { x: 40, y: 58, texto: '+' }, { x: 145, y: 58, texto: '−' }, { x: 215, y: 58, texto: '+' }, { x: 300, y: 58, texto: '−' },
      { x: 230, y: 160, texto: 'Caja de continua', fuerte: true }, { x: 230, y: 180, texto: 'seccionador y DPS' }, { x: 40, y: 153, texto: '+' }, { x: 120, y: 153, texto: '−' }, { x: 40, y: 185, texto: '+' }, { x: 120, y: 185, texto: '−' },
      { x: 40, y: 267, texto: '+' }, { x: 120, y: 267, texto: '−' }, { x: 215, y: 280, texto: 'Controlador', fuerte: true }, { x: 34, y: 315, texto: 'L1' }, { x: 68, y: 315, texto: 'L2' }, { x: 102, y: 315, texto: 'L3' }, { x: 146, y: 315, texto: 'T' }, { x: 203, y: 315, texto: 'sonda' }, { x: 258, y: 315, texto: 'tanque' }, { x: 312, y: 315, texto: 'T' },
      { x: 89, y: 438, texto: 'Bomba', fuerte: true }, { x: 89, y: 457, texto: 'dentro del pozo' }, { x: 201, y: 438, texto: 'Sonda', fuerte: true }, { x: 201, y: 457, texto: 'del pozo' }, { x: 269, y: 438, texto: 'Flotador', fuerte: true }, { x: 269, y: 457, texto: 'del tanque' },
      { x: 303, y: 554, texto: 'Varilla', fuerte: true }
    ]
  };
}

function montaje(techo: string): Montaje {
  const arriba = { paneles: PANELES, tipo: techo, en: [-16, 62, 24] as Punto };
  const panel = ['mas', ...idsSerie(PANELES), 'menos', 'mas-controlador', 'menos-controlador'], motor = ['fase', 'fase-2', 'fase-3'];
  const alMotor = (x: number): Punto[] => [[x, -10, 9], [x, -30, 9]];
  return {
    piezas: [
      ...techoSolar(arriba),
      { id: 'continua', tipo: 'cajaContinua', en: [-38, 14, 0], rotulo: { texto: 'Caja de continua', en: [0, 9, 9] } },
      { id: 'controlador', tipo: 'inversor', en: [6, 14, 0], opciones: { ancho: 36, alto: 28, bornes: 'tierra,,mas,menos,,L1,L2,L3,T,,sonda,flotador' }, rotulo: { texto: 'Controlador', en: [0, 10, 15] } },
      { id: 'pozo', tipo: 'pozo', en: [8, -24, 0], rotulo: { texto: 'Bomba en el pozo', en: [-24, -58, 12] } },
      { id: 'tanque', tipo: 'tanque', en: [47, -8, 0], rotulo: { texto: 'Tanque', en: [0, -17, 11] } },
      { id: 'agua', tipo: 'tubo', en: [0, 0, 0], opciones: { puntos: '8,-20,5;8,-15,5;27,-14,5;28.5,-10,5;28.5,9,6;30,13,6;38,13.4,6;39,9,6' } },
      { id: 'varilla', tipo: 'varilla', en: [-32, -34, 0], opciones: { largo: 24 }, rotulo: { texto: 'Varilla', en: [0, -16, 11] } },
      { id: 'n-tierra', tipo: 'marca', en: [-29, -20, 10], numero: 1 }, { id: 'n-continua', tipo: 'marca', en: [-18, -8, 12], numero: 2 }, { id: 'n-sensores', tipo: 'marca', en: [22, -9, 12], numero: 3 },
      { id: 'n-motor', tipo: 'marca', en: [2, -13, 13], numero: 4 }, { id: 'n-paneles', tipo: 'marca', en: [-44, 37, 18], numero: 5 }
    ],
    cables: [
      ...cadena(arriba, -38, 14),
      { id: 'mas-controlador', color: 'rojo', de: 'continua.masSale', a: 'controlador.mas', via: [[-44, -6, 6], [-28, -10, 7], [-7, -8, 8]] },
      { id: 'menos-controlador', color: 'negro', de: 'controlador.menos', a: 'continua.menosSale', via: [[-6, -6, 9], [-28, -6.5, 8], [-40, -3, 6]] },
      { id: 'fase', color: 'amarillo', de: 'controlador.L1', a: 'pozo.L1', via: alMotor(5.6) }, { id: 'fase-2', color: 'azul', de: 'controlador.L2', a: 'pozo.L2', via: alMotor(7.2) }, { id: 'fase-3', color: 'rojo', de: 'controlador.L3', a: 'pozo.L3', via: alMotor(8.8) },
      { id: 'tierra-motor', color: 'verde', de: 'controlador.T', a: 'pozo.tierra', via: alMotor(10.4) },
      { id: 'sonda', color: 'naranja', de: 'controlador.sonda', a: 'pozo.sonda', via: [[14.6, -12, 8], [14, -30, 7]] },
      { id: 'flotador', color: 'cafe', de: 'controlador.flotador', a: 'tanque.flotador', via: [[23, -6, 10], [26, 6, 10], [34, 17, 9], [50, 18, 8]] },
      { id: 'tierra', color: 'verde', de: 'continua.tierra', a: 'varilla.tierra' }, { id: 'tierra-controlador', color: 'verde', de: 'controlador.tierra', a: 'varilla.tierra', via: [[-10, -14, 4], [-26, -24, 4]] }
    ],
    funciona: {
      controles: [
        { id: 'sol', pregunta: 'Afuera', valores: [{ id: 'dia', texto: 'Hay sol' }, { id: 'noche', texto: 'Es de noche' }] },
        { id: 'tanque', pregunta: 'Tanque', valores: [{ id: 'bajo', texto: 'Le falta agua' }, { id: 'lleno', texto: 'Lleno' }] },
        { id: 'pozo', pregunta: 'Pozo', valores: [{ id: 'agua', texto: 'Con agua' }, { id: 'seco', texto: 'Muy bajo' }] }
      ],
      ver: ({ sol, tanque, pozo }) => {
        const dia = sol !== 'noche', lleno = tanque === 'lleno', seco = pozo === 'seco', sube = dia && !lleno && !seco;
        return {
          noche: !dia, posiciones: { tanque: lleno ? 'lleno' : 'bajo', pozo: seco ? 'bajo' : 'agua', continua: 'arriba' }, conCorriente: sube ? [...panel, ...motor] : [],
          encendidas: [...(dia ? ['controlador'] : []), ...(sube ? ['tanque', ...idsPaneles(PANELES)] : [])],
          texto: !dia ? 'De noche no bombea. La casa usa el agua que quedó en el tanque: esa es la batería de este sistema.'
            : seco ? 'El agua quedó por debajo de la sonda y el controlador para la bomba. En seco se quemaría en minutos, porque el agua la enfría y la lubrica.'
              : lleno ? 'El flotador subió y el controlador paró. Cuando baje el nivel arranca solo.' : 'El controlador hace tres fases con la continua de los paneles. Con más sol la bomba gira más rápido y sube más agua; con una nube, baja la velocidad.'
        };
      }
    }
  };
}

const enPiso = (techo: string) => techo === 'placa';
export const SOLAR_BOMBEO: Guia = {
  id: 'solar-bombeo',
  titulo: 'Bombeo solar de un pozo',
  resumen: 'Paneles, controlador y bomba sumergible hasta un tanque. Sin baterías: el agua se guarda de día.',
  opciones: [{ ...TECHO, valores: [{ id: 'placa', texto: 'En el piso', ayuda: 'Estructura con bases de concreto cerca del pozo, cercada para que no se arrime el ganado.' }, ...TECHO.valores.filter((v) => v.id !== 'placa')] }],
  armar({ techo }) {
    const ej = ejemploBombeo(5, 40, 4.5);
    return {
      aviso: `${AVISO_SOLAR} Agua y corriente van juntas aquí: nada se toca con el sistema encendido.`,
      parar: [...(enPiso(techo) ? ['Vas a bajar o sacar la bomba sin otra persona, sin trípode o sin lazo de seguridad.'] : PARAR_SOLAR.slice(0, 2)), PARAR_SOLAR[2], PARAR_SOLAR[3], 'Hay que entrar al pozo. Nadie entra: puede faltar el aire.'],
      previo: [
        {
          titulo: 'Los tamaños', puntos: [
            'Altura total: del nivel del agua cuando bombea hasta la entrada del tanque, más lo que se pierde por fricción en el tubo. El nivel baja al bombear, así que pide la prueba de caudal del pozo.',
            `Energía: cada m³ que sube un metro pide 2,725 Wh. Subir 5 m³ al día a 40 m son ${numeroEs(ej.hidraulica_Wh, 0)} Wh en el agua. Con una bomba que aproveche el 45 % y 4,5 horas de sol pico, hacen falta cerca de ${numeroEs(Math.round(ej.paneles_W / 10) * 10, 0)} W de paneles.`,
            'Bomba: escógela en la curva del fabricante con ese caudal y esa altura. La bomba no puede sacar más de lo que da el pozo.',
            'Paneles en serie: la suma de los Voc en la madrugada más fría, por debajo del máximo del controlador. Cada modelo tiene el suyo, desde 50 hasta 375 V.',
            'Tanque: agua para dos o tres días sin sol.', ...(enPiso(techo) ? [] : [APAGADO_RAPIDO]), RAYOS
          ]
        },
        { titulo: 'El permiso del agua', puntos: ['Pregunta a la corporación ambiental de tu zona si el pozo necesita permiso o concesión de aguas subterráneas.'] }
      ],
      esquema: esquema(),
      notaEsquema: 'Los números son el orden en que se conecta: 1 tierras, 2 continua sin voltaje, 3 sonda y flotador, 4 bomba, 5 paneles. La sonda y el flotador llevan cada uno un cable de dos hilos.',
      montaje: montaje(techo),
      materiales: [
        'Bomba sumergible para solar y su controlador, de la misma marca y modelo compatible', 'Paneles iguales: misma marca, modelo y potencia', ...materialesTecho(techo),
        'Caja de continua: seccionador de dos polos para el Voc de la cadena y DPS para fotovoltaica', ARCO_Y_FUGA, ...(enPiso(techo) ? [] : [EQUIPO_APAGADO]), CABLE_SOLAR, 'Conectores MC4 de la misma marca que los del panel, con sus tapas',
        'Cable sumergible de cuatro hilos para la bomba, del calibre que da la tabla del fabricante para ese largo', 'Kit de empalme sumergible: resina o termoencogible con pegante', 'Sonda de nivel para el pozo y flotador para el tanque, con cable de dos hilos para exterior',
        'Lazo de seguridad de acero inoxidable o polipropileno', 'Tubería de presión, cheque, tapa sanitaria para el pozo y amarres plásticos', 'Varilla de tierra de cobre con su grapa y cable de cobre verde', CANALIZACION, 'Rótulos y placa del sistema'
      ],
      herramientas: [...HERRAMIENTAS_SOLAR.filter((h) => !enPiso(techo) || !h.startsWith('Arnés')), 'Trípode o diferencial para bajar la bomba', 'Megóhmetro de 500 V', 'Cinta con plomada para medir el nivel del agua'],
      etapas: [
        {
          titulo: '1. Estructura y equipos', pasos: [
            ...pasosTecho(techo).map((p) => (enPiso(techo) && p.id === 'anclajes' ? { id: p.id, titulo: 'Fija la estructura al piso', detalle: 'Sobre bases de concreto calculadas para el viento, con los paneles inclinados 10° o más. Deja el borde de abajo separado del suelo, para que no lo tapen el pasto ni las salpicaduras, y cerca el sitio.' } : enPiso(techo) && p.id === 'sombra' ? { ...p, detalle: p.detalle.replace(' Deja 30 cm hasta los bordes del techo y un paso para el mantenimiento.', ' Ubícalos cerca del pozo, para que el cable de la bomba sea corto.') } : p)),
            { id: 'colgar', titulo: 'Cuelga el controlador y la caja', detalle: 'A la sombra, vertical, lejos de donde llegue el agua y a la vista de los paneles. Al sol se calienta y baja la velocidad de la bomba.' }
          ]
        },
        {
          titulo: '2. Dejar todo abierto', pasos: [
            { id: 'probador', titulo: 'Comprueba que el multímetro sirve', detalle: 'En voltios de continua, mide un panel al sol: debe dar cerca del Voc de la etiqueta. Si no marca, no lo uses.' },
            { id: 'cortar', titulo: 'Abre el seccionador y bloquéalo', detalle: 'Los paneles sin conectar entre ellos y con sus tapas. Si ya había otra bomba, baja su breaker y bloquéalo con un aviso.' },
            { id: 'medir', titulo: 'Mide que no haya voltaje', detalle: 'En los bornes del controlador, entre + y −, y entre L1, L2 y L3. Todo debe dar cero.' }
          ]
        },
        {
          titulo: '3. Bajar la bomba', pasos: [
            { id: 'empalme', titulo: 'Haz el empalme sumergible', detalle: 'Une el cable de la bomba con el que baja, color con color, cada hilo con su conector y escalonados para que no queden juntos. Séllalo con el kit y déjalo curar el tiempo que diga.', cuidado: 'Cinta aislante no sirve bajo el agua. Es la falla más común, y toca sacar toda la bomba.' },
            { id: 'aislamiento', titulo: 'Mide el aislamiento antes de bajarla', detalle: 'Con el empalme metido en un balde de agua y el megóhmetro en 500 V, entre cada fase y tierra debe dar varios megaohmios. Anótalo. Que el controlador no esté conectado: el megóhmetro lo daña.' },
            { id: 'bajar', titulo: 'Bájala con el lazo, nunca del cable', detalle: 'Amarra el cable al tubo cada 3 m, sin tensarlo. La bomba queda por debajo del nivel más bajo del agua y a unos metros del fondo, para que no chupe arena. La sonda va amarrada al tubo por encima de la bomba. Amarra el lazo en la boca y tapa el pozo.' }
          ]
        },
        {
          titulo: '4. Conectar', pasos: [
            { id: 'tierra', titulo: 'Conexión 1: las tierras', resalta: ['tierra', 'tierra-paneles', 'tierra-controlador', 'n-tierra'], detalle: 'Clava la varilla cerca del controlador. Llegan a ella los marcos de los paneles, la caja de continua y el controlador. ' + TIERRA_JUNTO },
            { id: 'continua', titulo: 'Conexión 2: la continua, sin voltaje todavía', resalta: ['mas-controlador', 'menos-controlador', 'n-continua'], detalle: 'De la caja de continua al controlador: rojo al +, negro al −.', cuidado: 'Al revés puedes dañar el controlador.' },
            { id: 'sensores', titulo: 'Conexión 3: la sonda y el flotador', resalta: ['sonda', 'flotador', 'n-sensores'], detalle: 'Cada uno a su par de bornes. De fábrica suelen traer un puente: quítalo solo donde conectes el sensor. El flotador debe abrir cuando el tanque se llena.', cuidado: 'No dejes el puente en lugar de la sonda. Sin ella la bomba puede trabajar en seco, y se quema.' },
            { id: 'fase', titulo: 'Conexión 4: la bomba', resalta: ['tierra-motor', 'fase', 'fase-2', 'fase-3', 'n-motor'], detalle: 'Primero la tierra, y después los tres hilos de la bomba a L1, L2 y L3. Guíate por los nombres, porque los colores cambian con la marca.', cuidado: 'Entre el controlador y la bomba no va breaker, contactor ni suiche: abrirlo en marcha daña el controlador. El corte es el seccionador de los paneles.' }
          ]
        },
        { titulo: '5. Paneles', pasos: pasosPaneles(5, PANELES, [...idsSerie(PANELES), 'mas', 'menos', 'n-paneles']) },
        {
          titulo: '6. Rotular y encender', pasos: [
            { id: 'rotulos', titulo: 'Pon los rótulos', detalle: ROTULO_SOLO_CONTINUA + (enPiso(techo) ? '' : ' Di también cómo se activa el apagado rápido.') },
            { id: 'encender', titulo: 'Enciende con sol', detalle: 'Cierra el seccionador y prende el controlador. Debe salir agua en pocos minutos. Mide el caudal con un balde y un reloj, y compáralo con la curva para esa altura.' },
            { id: 'giro', titulo: 'Revisa el sentido de giro', detalle: 'Si sale poca agua aunque haya sol, la bomba puede estar girando al revés. Apaga, abre el seccionador, espera el tiempo que dice el controlador e intercambia dos de las tres fases.' },
            { id: 'probar-sensores', titulo: 'Prueba la sonda y el flotador', detalle: 'Levanta el flotador con la mano: la bomba debe parar, y volver al soltarlo. Suelta un hilo de la sonda: también debe parar, con aviso de pozo seco.', cuidado: 'Si no para con la sonda suelta, no la dejes trabajando sola.' }
          ]
        }
      ],
      fallas: [
        { sintoma: 'No arranca con sol', revisar: 'El seccionador abierto, la polaridad, el flotador trabado arriba o la sonda por fuera del agua. El controlador lo muestra con una luz.' },
        { sintoma: 'Arranca y para muchas veces', revisar: 'El pozo se está quedando sin agua: pasa cuando la bomba saca más de lo que entra. Baja la velocidad máxima en el controlador.' },
        { sintoma: 'Sale poca agua', revisar: 'Giro al revés, sombra en un panel, el filtro tapado o un tubo roto adentro del pozo.' },
        { sintoma: 'Sale agua con arena', revisar: 'La bomba está muy cerca del fondo o saca demasiado. Para, porque la arena la desgasta.' },
        { sintoma: 'Marca falla de tierra o sobrecorriente', revisar: 'Entró agua al empalme. Con el controlador desconectado mide el aislamiento: si es bajo, hay que sacar la bomba.' }
      ],
      referencias: [retie('3.17.23'), retie('3.17.22'), retie('Tabla 3.5.b'), ...NTC_PANELES],
      fuentes: ['Lorentz PS2, bombas sumergibles con controlador', 'Stäubli, conectores MC4', 'LONGi, instalación de paneles', ...(enPiso(techo) ? [] : ['Enstall ClickFit EVO, estructura'])],
      salvedad: ntcRevisada('artículo 690')
    };
  }
};
