import { circuitoMotorCompleto, type CircuitoMotorCompleto } from '../calc/co/circuitoMotorCompleto';
import { conductor } from '../calc/co/conductores';
import { nombreTamano } from '../calc/co/tuberia';
import { numeroEs } from '../calc/numeroEs';
import type { DatosEsquema } from '../ui/design';
import type { Montaje } from '../equipos3d/tipos';
import { awg, CABLE, dejarSinCorriente, DISTANCIA, leerNumeros, limiteDeCaida, retie, sinCalcular, SITIO, TUBO } from './comun';
import type { CalculoGuia, Elegido, Guia, NumeroGuia } from './tipos';

/** Motor con guardamotor, de arranque directo. Bornes según la IEC: en triángulo se unen U1-W2, V1-U2 y W1-V2; en estrella, W2-U2-V2 (Siemens 1LG0).
 * Un motor monofásico pasa su corriente por los tres polos del guardamotor en serie, o este cree que falta una fase (Siemens; Schneider FA240644). */

type Conexion = 'triangulo' | 'estrella' | 'mono';

/** Lo que recibe un guardamotor pequeño, como el del dibujo: dial hasta 32 A y cable hasta 6 mm² en sus bornes (Schneider GV2ME, hoja técnica). */
const HASTA = { ajuste_A: 32, seccion_mm2: 6 };

function numeros({ conexion, unidad }: Elegido): NumeroGuia[] {
  const mono = conexion === 'mono', kw = unidad === 'kw';
  return [
    { id: kw ? 'potencia-kw' : 'potencia-hp', pregunta: 'Potencia de la placa', unidad: kw ? 'kW' : 'HP', ayuda: `Medio ${kw ? 'kilovatio' : 'caballo'} se escribe 0,5.`, min: 0.1, max: kw ? 75 : 100 },
    mono ? { id: 'tension-mono', pregunta: 'Voltaje de tu red', unidad: 'V', ayuda: 'Entre fase y neutro.', min: 105, max: 130, porDefecto: '120' }
      : { id: 'tension-tres', pregunta: 'Voltaje de tu red', unidad: 'V', ayuda: 'Entre dos fases. Lo más común en Colombia es 208 V; en industria, 440 o 480 V.', min: 200, max: 480, porDefecto: '208' },
    DISTANCIA,
    { id: 'placa', pregunta: 'Corriente de la placa', unidad: 'A', ayuda: 'La que está junto al voltaje de tu red. Con ella se ajusta el guardamotor.', min: 0.1, max: 200, opcional: true }
  ];
}

function calcular(elegido: Elegido): { v: CircuitoMotorCompleto | null; calculo: CalculoGuia } {
  const mono = elegido.conexion === 'mono', { valores, falta } = leerNumeros(numeros(elegido), elegido);
  if (falta.length) return { v: null, calculo: sinCalcular('Cable', falta) };
  const kw = elegido.unidad === 'kw';
  const r = circuitoMotorCompleto({
    ...SITIO, fases: mono ? 1 : 3, tension_V: valores[mono ? 'tension-mono' : 'tension-tres']!, potencia: valores[kw ? 'potencia-kw' : 'potencia-hp']!, unidad: kw ? 'kw' : 'hp',
    longitud_m: valores.distancia!, placa_A: valores.placa, dispositivo: 'interruptor', factorServicio: false
  }), v = r.valor;
  const comun = { pasos: r.pasos, referencias: [retie('3.17.22'), ...r.referencias], advertencias: r.advertencias };
  if (!v) return { v, calculo: { ...comun, advertencias: [], principal: { etiqueta: 'Cable', valor: null, unidad: '' }, partes: [], fuera: r.advertencias.join(' ') } };
  const seccion_mm2 = conductor(v.calibre)!.seccion_mm2, entra = seccion_mm2 <= HASTA.seccion_mm2, llega = v.ajuste_A <= HASTA.ajuste_A;
  return {
    v: entra && llega ? v : null,
    calculo: {
      ...comun, principal: { etiqueta: 'Cable de cobre', valor: seccion_mm2, unidad: '', texto: awg(v.calibre) }, limite: limiteDeCaida(v.regulacion),
      partes: [
        { nombre: 'Corriente', valor: `${numeroEs(v.corriente_A, 1)} A, motor de ${v.nombre_hp} HP` }, { nombre: 'Breaker', valor: `${v.proteccion_A} A, de ${mono ? 'un polo' : 'tres polos'}` },
        { nombre: 'Guardamotor', valor: `Dial en ${numeroEs(v.ajuste_A, 1)} A` }, { nombre: 'Tierra', valor: awg(v.tierra!) },
        ...(v.tuberia ? [{ nombre: 'Tubo', valor: `${TUBO} de ${nombreTamano(v.tuberia.tamano)}` }] : [])
      ],
      ...(!(entra && llega) && {
        fuera: llega ? `El cable que pide, ${awg(v.calibre)}, ya no entra en los bornes de un guardamotor pequeño, que reciben hasta ${HASTA.seccion_mm2} mm². Hay que cambiar el guardamotor o poner una bornera, y eso no está en esta guía.`
          : `Tu motor pide ${numeroEs(v.ajuste_A, 1)} A y los guardamotores pequeños llegan a ${HASTA.ajuste_A} A. A ese tamaño también hay que revisar cómo arranca.`
      })
    }
  };
}

const FASES = [{ n: 1, x: 60, color: 'amarillo' as const, a: 'U1' }, { n: 2, x: 110, color: 'azul' as const, a: 'V1' }, { n: 3, x: 160, color: 'rojo' as const, a: 'W1' }];
const PUENTES: Record<'triangulo' | 'estrella', [string, string][]> = { triangulo: [['U1', 'W2'], ['V1', 'U2'], ['W1', 'V2']], estrella: [['W2', 'U2'], ['U2', 'V2']] };

const polos = (y1: number, y2: number) => FASES.flatMap(({ n, x }) => [{ x, y: y1, texto: String(2 * n - 1) }, { x, y: y2, texto: String(2 * n) }]);

function esquema(c: Conexion, v: CircuitoMotorCompleto | null): DatosEsquema {
  const breaker = v ? ` de ${v.proteccion_A} A` : '', medidas = v ? ` El breaker es de ${v.proteccion_A} A, el cable ${awg(v.calibre)}, la tierra ${awg(v.tierra!)} y el guardamotor va en ${numeroEs(v.ajuste_A, 1)} A.` : '';
  const apagado = v ? `Guardamotor en ${numeroEs(v.ajuste_A, 1)} A` : 'Guardamotor, apagado';
  if (c === 'mono') {
    return {
      titulo: 'Motor monofásico de 120 V con guardamotor', ancho: 360, alto: 420,
      descripcion: 'La fase sale del breaker, entra al borne 1 del guardamotor y pasa por sus tres polos, uno tras otro: el 2 se une con el 3 y el 4 con el 5. Del 6 sale hacia el motor. El neutro y la tierra van directo del tablero al motor.' + medidas,
      aparatos: [{ id: 'tablero', x: 10, y: 10, ancho: 340, alto: 76 }, { id: 'guardamotor', x: 20, y: 160, ancho: 226, alto: 86 }, { id: 'motor', x: 100, y: 330, ancho: 250, alto: 80 }],
      hilos: [
        { id: 'fase', color: 'negro', puntos: [[60, 86], [60, 160]] }, { id: 'neutro', color: 'blanco', puntos: [[275, 86], [275, 330]] }, { id: 'tierra', color: 'verde', puntos: [[325, 86], [325, 330]] },
        { id: 'serie-1', color: 'negro', puntos: [[60, 246], [60, 266], [16, 266], [16, 136], [110, 136], [110, 160]] },
        { id: 'serie-2', color: 'negro', puntos: [[110, 246], [110, 266], [254, 266], [254, 136], [160, 136], [160, 160]] },
        { id: 'salida', color: 'negro', puntos: [[160, 246], [160, 330]] }
      ],
      empalmes: [{ id: 'n-tierra', numero: 1, x: 325, y: 208 }, { id: 'n-neutro', numero: 2, x: 275, y: 208 }, { id: 'n-salida', numero: 3, x: 160, y: 300 }, { id: 'n-serie', numero: 4, x: 207, y: 136 }, { id: 'n-fase', numero: 5, x: 60, y: 112 }],
      rotulos: [
        { x: 180, y: 32, texto: 'Tablero', fuerte: true }, { x: 180, y: 51, texto: `Breaker de 1 polo${breaker}, abajo` }, { x: 60, y: 76, texto: 'Fase' }, { x: 275, y: 76, texto: 'Neutro' }, { x: 325, y: 76, texto: 'Tierra' },
        ...polos(178, 238), { x: 133, y: 208, texto: apagado, fuerte: true },
        { x: 266, y: 320, texto: 'blanco', ancla: 'end' }, { x: 317, y: 296, texto: 'verde', ancla: 'end' }, ...(v ? [{ x: 176, y: 318, texto: awg(v.calibre), ancla: 'start' as const }, { x: 320, y: 280, texto: awg(v.tierra!), ancla: 'end' as const }] : []), { x: 78, y: 116, texto: 'negro', ancla: 'start' }, { x: 30, y: 284, texto: 'puente', ancla: 'start' }, { x: 224, y: 284, texto: 'puente' },
        { x: 160, y: 348, texto: 'Fase' }, { x: 275, y: 348, texto: 'Neutro' }, { x: 325, y: 348, texto: 'Tierra' }, { x: 225, y: 378, texto: 'Motor', fuerte: true }, { x: 225, y: 397, texto: 'caja de conexiones' }
      ]
    };
  }
  const tri = c === 'triangulo';
  return {
    titulo: `Motor trifásico en ${tri ? 'triángulo' : 'estrella'}, con guardamotor`, ancho: 360, alto: 470,
    descripcion: `Las tres fases salen del breaker, entran al guardamotor por los bornes 1, 3 y 5, y salen por 2, 4 y 6 hacia los bornes U1, V1 y W1 del motor. En la caja del motor, tres láminas unen ${tri ? 'U1 con W2, V1 con U2 y W1 con V2' : 'W2, U2 y V2 entre sí'}. La tierra va directo del tablero a la carcasa.`
      .replace('tres láminas unen W2', 'dos láminas unen W2') + medidas,
    aparatos: [
      { id: 'tablero', x: 10, y: 10, ancho: 340, alto: 76 }, { id: 'guardamotor', x: 20, y: 156, ancho: 230, alto: 80 },
      { id: 'motor', x: 20, y: 310, ancho: 330, alto: 32 }, { id: 'motor-abajo', x: 20, y: 384, ancho: 330, alto: 76 }
    ],
    hilos: [
      { id: 'tierra', color: 'verde', puntos: [[320, 86], [320, 310]] },
      ...FASES.flatMap(({ n, x, color }) => [{ id: n === 1 ? 'fase' : `fase-${n}`, color, puntos: [[x, 86], [x, 156]] as [number, number][] }, { id: `salida-${n}`, color, puntos: [[x, 236], [x, 310]] as [number, number][] }]),
      ...(tri ? FASES.map(({ n, x }) => ({ id: `puente-${n}`, color: 'naranja' as const, puntos: [[x, 342], [x, 384]] as [number, number][] }))
        : [60, 110].map((x, i) => ({ id: `puente-${i + 1}`, color: 'naranja' as const, puntos: [[x, 384], [x, 364], [x + 50, 364], [x + 50, 384]] as [number, number][] })))
    ],
    empalmes: [{ id: 'n-tierra', numero: 1, x: 320, y: 196 }, { id: 'n-puentes', numero: 2, x: 110, y: 363 }, { id: 'n-salida', numero: 3, x: 110, y: 284 }, { id: 'n-fase', numero: 4, x: 110, y: 112 }],
    rotulos: [
      { x: 180, y: 32, texto: 'Tablero', fuerte: true }, { x: 180, y: 51, texto: `Breaker de 3 polos${breaker}, abajo` }, { x: 110, y: 76, texto: 'Fases 1, 2 y 3' }, { x: 320, y: 76, texto: 'Tierra' },
      ...polos(174, 228), { x: 135, y: 201, texto: apagado, fuerte: true },
      { x: 178, y: 140, texto: 'amarillo, azul, rojo', ancla: 'start' }, { x: 178, y: 268, texto: 'los mismos', ancla: 'start' }, { x: 310, y: 268, texto: 'verde', ancla: 'end' }, ...(v ? [{ x: 178, y: 286, texto: awg(v.calibre), ancla: 'start' as const }, { x: 310, y: 286, texto: awg(v.tierra!), ancla: 'end' as const }] : []), { x: 180, y: 368, texto: 'láminas de unión', ancla: 'start' },
      ...FASES.map(({ x, a }) => ({ x, y: 331, texto: a })), { x: 320, y: 331, texto: 'Tierra' }, ...['W2', 'U2', 'V2'].map((t, i) => ({ x: 60 + i * 50, y: 403, texto: t })),
      { x: 240, y: 420, texto: 'Motor', fuerte: true }, { x: 240, y: 439, texto: 'caja de bornes' }
    ]
  };
}

function montaje(c: Conexion, v: CircuitoMotorCompleto | null): Montaje {
  const mono = c === 'mono', gx = -18, cable = (id: string) => (!v || id.startsWith('puente') ? {} : {
    calibre: id === 'tierra' ? v.tierra! : v.calibre,
    ...(id === (mono ? 'neutro' : 'salida-3') && { rotulo: { texto: awg(v.calibre), a: mono ? 0.82 : 0.6 } }), ...(id === 'tierra' && v.tierra !== v.calibre && { rotulo: { texto: `Tierra ${awg(v.tierra!)}`, a: 0.7 } })
  });
  return {
    piezas: [
      { id: 'tablero', tipo: 'tablero', en: [0, 46, 0], opciones: { ancho: mono ? 72 : 60, polos: mono ? 1 : 3, orden: mono ? 'fase,neutro,tierra' : 'fase,tierra', salida: 'abajo' }, rotulo: { texto: v ? `Breaker de ${v.proteccion_A} A` : 'Tablero', en: [0, 9, 9] } },
      { id: 'guardamotor', tipo: 'guardamotor', en: [mono ? -28 : gx, 10, 0], escala: 1.8, rotulo: { texto: v ? `Guardamotor en ${numeroEs(v.ajuste_A, 1)} A` : 'Guardamotor', en: [7.6, 1.5, 3] } },
      { id: 'motor', tipo: 'motor', en: [0, -32, 15], escala: 1.5, opciones: { conexion: mono ? 'mono' : 'tres' }, rotulo: { texto: 'Motor', en: [0, -11.6, 9] } },
      { id: 'n-tierra', tipo: 'marca', en: [mono ? 25 : 20, 3, 8], numero: 1 },
      ...(mono ? [{ id: 'n-neutro', tipo: 'marca', en: [0.5, 3, 8], numero: 2 }, { id: 'n-salida', tipo: 'marca', en: [-18, -8, 13], numero: 3 }, { id: 'n-serie', tipo: 'marca', en: [-27, 1.5, 17], numero: 4 }, { id: 'n-fase', tipo: 'marca', en: [-28, 27, 8], numero: 5 }] as Montaje['piezas']
        : [{ id: 'n-puentes', tipo: 'marca', en: [11, -26.5, 32], numero: 2 }, { id: 'n-salida', tipo: 'marca', en: [-10, -8, 20], numero: 3 }, { id: 'n-fase', tipo: 'marca', en: [gx, 27, 9], numero: 4 }] as Montaje['piezas'])
    ],
    cables: ([
      { id: 'tierra', color: 'verde', de: 'tablero.tierra', a: 'motor.tierra', via: [[mono ? 26 : 21, 8, 5]] },
      ...(mono ? [
        { id: 'fase', color: 'negro', de: 'tablero.fase', a: 'guardamotor.1' },
        { id: 'serie-1', color: 'negro', de: 'guardamotor.2', a: 'guardamotor.3', via: [[-29.6, 10, 17]] },
        { id: 'serie-2', color: 'negro', de: 'guardamotor.4', a: 'guardamotor.5', via: [[-26.4, 10, 17]] },
        { id: 'salida', color: 'negro', de: 'guardamotor.6', a: 'motor.L' },
        { id: 'neutro', color: 'blanco', de: 'motor.N', a: 'tablero.neutro' }
      ] as Montaje['cables'] : [
        ...FASES.flatMap(({ n, color, a }) => [
          { id: n === 1 ? 'fase' : `fase-${n}`, color, de: n === 1 ? 'tablero.fase' : `tablero.fase${n}`, a: `guardamotor.${2 * n - 1}` }, { id: `salida-${n}`, color, de: `guardamotor.${2 * n}`, a: `motor.${a}` }
        ]),
        ...PUENTES[c].map(([a, b], i) => ({ id: `puente-${i + 1}`, color: 'naranja' as const, de: `motor.${a}p`, a: `motor.${b}p` }))
      ])
    ] as Montaje['cables']).map((x) => ({ ...x, ...cable(x.id) })),
    funciona: {
      controles: [
        { id: 'perilla', pregunta: 'Guardamotor', valores: [{ id: 'prendido', texto: 'Prendido' }, { id: 'apagado', texto: 'Apagado' }, { id: 'disparado', texto: 'Motor trabado' }] },
        { id: 'breaker', pregunta: 'Breaker', valores: [{ id: 'arriba', texto: 'Breaker arriba' }, { id: 'abajo', texto: 'Breaker abajo' }] }
      ],
      ver: ({ perilla, breaker }) => {
        const hay = breaker !== 'abajo', gira = hay && perilla === 'prendido';
        return {
          posiciones: { tablero: hay ? 'arriba' : 'abajo', guardamotor: perilla === 'prendido' ? 'prendido' : 'apagado' }, encendidas: gira ? ['motor'] : [],
          conCorriente: gira ? (mono ? ['fase', 'serie-1', 'serie-2', 'salida', 'neutro'] : [...FASES.flatMap(({ n }) => [n === 1 ? 'fase' : `fase-${n}`, `salida-${n}`]), ...PUENTES[c].map((_, i) => `puente-${i + 1}`)]) : [],
          texto: !hay ? 'Con el breaker abajo no pasa corriente. Así debe estar mientras conectas.'
            : perilla === 'disparado' ? 'Un motor trabado pide mucha más corriente de la normal. El guardamotor se calienta por dentro y corta antes de que el motor se queme.'
              : gira ? (mono ? 'La corriente pasa por los tres polos del guardamotor, trabaja en el motor y vuelve por el neutro.'
                : c === 'triangulo' ? 'Cada bobina queda entre dos fases y recibe todo el voltaje de la red.' : 'Las tres bobinas se juntan en un punto y cada una recibe menos voltaje que el que hay entre dos fases.')
                : 'El motor está quieto, pero los bornes de arriba del guardamotor tienen voltaje.'
        };
      }
    }
  };
}

export const MOTOR: Guia = {
  id: 'motor',
  titulo: 'Motor eléctrico',
  resumen: 'Conectar un motor pequeño, como el de una bomba, con su guardamotor. Trifásico o de 120 V.',
  opciones: [{
    id: 'conexion', pregunta: '¿Qué dice la placa del motor junto al voltaje de tu red?',
    valores: [
      { id: 'triangulo', texto: 'Triángulo Δ', ayuda: 'Motor trifásico de seis bornes. Si la placa dice 220 V Δ / 380 V Y y tu red es de 220 V, es esta.' },
      { id: 'estrella', texto: 'Estrella Y', ayuda: 'Motor trifásico de seis bornes. Es esta si tu red es la del voltaje que está junto a la Y, casi siempre el mayor.' },
      { id: 'mono', texto: '120 V', ayuda: 'Motor monofásico: la placa dice 1 fase, 1~ o 1 PH, y se puede conectar a 110, 115 o 120 V.' }
    ]
  }, {
    id: 'unidad', pregunta: 'La potencia de la placa está en', conNumeros: true,
    valores: [{ id: 'hp', texto: 'HP', ayuda: 'También puede decir CV o caballos.' }, { id: 'kw', texto: 'kW', ayuda: 'Si está en vatios, 750 W son 0,75 kW.' }]
  }],
  numeros,
  armar: (elegido) => {
    const { conexion } = elegido, { v, calculo } = calcular(elegido);
    const c: Conexion = conexion === 'mono' ? 'mono' : conexion === 'estrella' ? 'estrella' : 'triangulo';
    const mono = c === 'mono', tri = c === 'triangulo';
    const salidas = mono ? ['salida', 'n-salida'] : ['salida-1', 'salida-2', 'salida-3', 'n-salida'], bobinas = PUENTES.triangulo.map((_, i) => `puente-${i + 1}`);
    return {
      aviso: 'Un motor no es para una primera vez. Usa esta guía para entender el trabajo y acompañar a quien lo haga.',
      parar: [
        'La placa no se puede leer, o el voltaje de tu red no aparece en ella.',
        mono ? 'El motor es solo para 208, 220 o 240 V: lleva dos fases y se conecta distinto.' : 'Del motor salen 3, 9 o 12 cables, y no seis: se conectan distinto.',
        'Mueve bandas, rodillos, poleas o cuchillas. El RETIE pide una parada de emergencia con su letrero, y esta guía no la trae.',
        'Es de una bomba contra incendios, o va donde hay gas, combustible o polvo que se pueda prender.',
        'Estuvo guardado mucho tiempo o se mojó. Antes de conectarlo hay que medirle el aislamiento.',
        'Es grande o arranca con mucho peso. Puede necesitar otro tipo de arranque.'
      ],
      calculo,
      esquema: esquema(c, v),
      montaje: montaje(c, v),
      notaEsquema: 'Los números son las conexiones, en el orden en que se hacen. La caja del motor y el guardamotor se dibujan abiertos.',
      materiales: [
        `Motor con certificado RETIE y placa legible.${mono ? '' : ' De seis bornes: U1, V1, W1, U2, V2 y W2.'} Si es para una bomba de agua, IP55 o más.`,
        `Guardamotor con su caja. Su rango de ajuste debe incluir ${v ? `${numeroEs(v.ajuste_A, 1)} A, la corriente de la ${elegido.placa ? 'placa' : 'norma. Confírmala con la placa'}` : 'la corriente de la placa'}.`,
        `Breaker de ${mono ? 'un polo' : 'tres polos'}, solo para el motor${v ? `: de ${v.proteccion_A} A.${v.soloCortos ? ' Pasa de lo que aguanta el cable porque deja pasar el arranque y solo corta los cortos. De la sobrecarga cuida el guardamotor.' : ''}` : '. Escribe arriba la potencia y la distancia para saber de cuánto, y qué cable lleva.'}`,
        ...(v ? [`${CABLE}: ${awg(v.calibre)} para ${mono ? 'la fase, el neutro y los puentes del guardamotor' : 'las tres fases'}, y ${awg(v.tierra!)} para la tierra.`, ...(v.tuberia ? [`Tubo ${TUBO} de ${nombreTamano(v.tuberia.tamano)}.`] : [])] : []),
        'Terminales de ojo para los bornes, y prensaestopas para la entrada del cable.'
      ],
      herramientas: ['Multímetro que soporte el voltaje de tu red.', 'Pinza amperimétrica.', 'Destornilladores y llaves con mango aislado.', 'Pelacables y ponchadora de terminales.', 'Candado o aviso para el breaker.'],
      etapas: [
        { titulo: 'Quitar la corriente', pasos: dejarSinCorriente('Apaga el del motor. Si no sabes cuál es, para aquí.', mono ? 'entre fase y neutro, entre fase y tierra, y entre neutro y tierra' : 'entre cada par de fases, y de cada fase a tierra') },
        {
          titulo: 'Preparar', pasos: [
            { id: 'placa', titulo: 'Lee la placa', detalle: `Tómale una foto. Anota el voltaje, la corriente en amperios y ${mono ? 'el dibujo de los cables para 120 V. A veces está en la tapa, por dentro.' : 'el símbolo que está junto al voltaje de tu red: Δ es triángulo, Y es estrella.'}` },
            { id: 'fijar', titulo: 'Fija el motor', detalle: 'En una base firme y en la posición que dice el fabricante. Gira el eje con la mano: debe moverse suave. Deja libre la entrada de aire del ventilador.' }
          ]
        },
        {
          titulo: 'Conectar', pasos: [
            { id: 'tierra', titulo: 'Conexión 1: la tierra', resalta: ['tierra', 'n-tierra'], detalle: 'Une el verde o desnudo del tablero con el tornillo de tierra de la caja del motor. Si la caja del guardamotor es de metal, también va a tierra.' },
            ...(mono ? [
              { id: 'neutro', titulo: 'Conexión 2: el neutro', resalta: ['neutro', 'n-neutro'], detalle: 'Lleva el blanco del tablero al cable del motor que la placa manda al neutro. No pasa por el guardamotor.' }
            ] : [{
              id: 'puentes', titulo: `Conexión 2: las láminas en ${tri ? 'triángulo' : 'estrella'}`, resalta: [...bobinas, 'n-puentes'],
              detalle: tri ? 'Pon tres láminas a lo largo: U1 con W2, V1 con U2 y W1 con V2.' : 'Pon las láminas a lo ancho y une W2, U2 y V2. A esos tres no llega ningún cable de la red.',
              cuidado: tri ? 'Triángulo es solo para el voltaje que está junto a Δ. Con uno mayor, el motor se quema.' : 'Estrella es solo para el voltaje que está junto a la Y. Con uno menor, el motor queda sin fuerza y se calienta.'
            }]),
            {
              id: 'salida', titulo: 'Conexión 3: del guardamotor al motor', resalta: salidas,
              detalle: mono ? 'Lleva el borne 6 del guardamotor al cable de fase del motor.' : 'Lleva los bornes 2, 4 y 6 del guardamotor a U1, V1 y W1.'
            },
            ...(mono ? [{ id: 'serie', titulo: 'Conexión 4: los puentes del guardamotor', resalta: ['serie-1', 'serie-2', 'n-serie'], detalle: 'Une el 2 con el 3, y el 4 con el 5, con cable del mismo calibre. Así la corriente pasa por los tres polos.', cuidado: 'Si usas un solo polo, el guardamotor cree que falta una fase y se dispara sin razón.' }] : []),
            {
              id: 'fase', titulo: `Conexión ${mono ? '5: la fase' : '4: las fases'}, de última`, resalta: mono ? ['fase', 'n-fase'] : ['fase', 'fase-2', 'fase-3', 'n-fase'],
              detalle: mono ? 'Lleva la fase del breaker al borne 1 del guardamotor.' : 'Lleva las tres fases del breaker a los bornes 1, 3 y 5 del guardamotor. A 208 V son amarillo, azul y rojo; a 440 o 480 V, café, naranja y amarillo.'
            },
            { id: 'ajustar', titulo: 'Ajusta el guardamotor', detalle: `Gira el dial hasta la corriente que la placa da para tu voltaje${elegido.placa && v ? `: ${numeroEs(v.ajuste_A, 1)} A` : ''}.`, cuidado: 'Subirlo para que no se dispare deja el motor sin protección.' },
            { id: 'cerrar', titulo: 'Aprieta y tapa', detalle: 'Hala cada cable: ninguno se debe mover. Cierra la caja del motor con su empaque y la del guardamotor con su tapa.' }
          ]
        },
        {
          titulo: 'Probar', pasos: [
            { id: 'arrancar', titulo: 'Arráncalo un segundo', detalle: 'Que nadie esté cerca del eje. Sube el breaker, prende el guardamotor y apágalo enseguida. Mira hacia qué lado gira.', cuidado: 'Si zumba y no gira, apágalo ya. Así se quema en poco tiempo.' },
            { id: 'sentido', titulo: 'Corrige el giro si va al revés', detalle: mono ? 'La placa dice qué cables cambiar adentro del motor. Cambiar la fase con el neutro no lo invierte. Baja el breaker y mide antes de abrir.' : 'Baja el breaker, mide otra vez y cambia entre sí dos de las tres fases. Cualquier par sirve.' },
            { id: 'corriente', titulo: 'Mide la corriente trabajando', detalle: `Con la pinza, y con la carga puesta. No debe pasar la de la placa${mono ? '' : ', y las tres fases deben marcar parecido'}.` }
          ]
        }
      ],
      fallas: [
        { sintoma: 'Zumba y no arranca', revisar: mono ? 'Apágalo. La carga está trabada o el condensador de arranque está dañado.' : 'Apágalo. Falta una fase o la carga está trabada.' },
        { sintoma: 'El guardamotor se dispara', revisar: `El dial está por debajo de la placa, el motor trabaja forzado${mono ? ', o faltan los puentes entre los polos' : ', o falta una fase'}.` },
        { sintoma: 'El breaker salta apenas arranca', revisar: 'Hay un corto, o el breaker no es para el arranque de ese motor. No pongas uno más grande por tu cuenta: eso se calcula.' + (v && v.maximo_A > v.proteccion_A ? ` Con este motor la norma llega hasta ${v.maximo_A} A, y lo decide un electricista.` : '') },
        { sintoma: 'Se calienta mucho', revisar: `${mono ? 'La conexión no es la de 120 V' : 'La conexión no es la de tu voltaje'}, tiene demasiada carga o el ventilador está tapado.` },
        { sintoma: 'Se siente corriente al tocarlo', revisar: 'No lo toques más. Baja el breaker y llama a un electricista.' }
      ],
      referencias: [retie('3.2.1'), retie('3.17.22'), retie('3.17.16'), ...(mono ? [retie('3.17.20')] : [retie('Tabla 3.5.a')])],
      fuentes: ['WEG, manual de motores W60', 'Schneider Electric, hoja técnica del guardamotor GV2ME', ...(mono ? ['Siemens, guía técnica para el instalador electricista', 'Schneider Electric, guardamotor con motor monofásico'] : ['Siemens 1LG0, instructivo de motores'])]
    };
  }
};
