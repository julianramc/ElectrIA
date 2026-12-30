import { numeroEs as n } from '../../calc/numeroEs';
import { corrienteDeCarga } from '../../calc/co/herramientas';
import { recinto } from '../../calc/co/alumbradoRecinto';
import { barrajeSolar } from '../../calc/co/barrajeSolar';
import { RAMAL_EJEMPLO, redDeProyecto } from '../../calc/co/redAereaProyecto';
import { datosDelProyecto, pedidoTransformador, transformador } from '../../calc/co/transformadorProyecto';
import { pvDe } from '../../calc/fv/proyecto';
import { balancePhases } from '../../model/schedule';
import { EPM } from '../../norms/operadores';
import { filasDe, totalDe } from '../../orden/circuitos';
import { revisar } from '../../orden/pendientes';
import type { Project } from '../../types';
import { cambia, casa, casaVacia, conCircuitos, conTransformador, deTipo, fila, local, TD, vatiosDe } from './casa';
import { NTC, RETIE, type Leccion } from './tipos';

/** Módulos 3 y 4: en la obra, y proyectos más grandes. */

const NOMBRE_FINAL = 'Proyecto final', TGD = 'TGD';
const raiz_kVA = (p: Project) => p.boards.find((b) => b.supply)?.supply?.trafoKva;

export const OBRA: readonly Leccion[] = [
  {
    id: 'c-sin-tension', modulo: 'obra', titulo: 'Sin tensión y el primer toma', aprendes: 'Dejar un circuito sin tensión, comprobarlo y conectar un toma.',
    arma: () => ({
      bloques: [
        { es: 'texto', t: 'Antes de tocar un cable, el circuito se deja sin tensión y se comprueba. Las cinco reglas de oro del RETIE son las mismas en una subestación y en una casa.' },
        { es: 'lista', filas: [
          ['Cortar', 'Baja el breaker. Mira si hay otra fuente: una planta, una UPS o paneles solares.'],
          ['Bloquear', 'Ponle candado o cinta y un aviso: «No energizar».'],
          ['Comprobar', 'Prueba el probador donde sí haya tensión, mide todos los cables entre sí y a tierra, y vuelve a probar el probador.'],
          ['Poner a tierra', 'Los conductores que otra fuente pueda energizar se unen entre ellos y a tierra. Es lo normal en redes y subestaciones.'],
          ['Señalizar', 'Marca la zona donde se trabaja, para que nadie entre ni suba el breaker.']
        ] },
        { es: 'figura', id: 'toma', pie: 'Un toma de 120 V, de frente. La ranura larga es el neutro.' },
        { es: 'lista', filas: [
          ['Neutro', 'Blanco.'], ['Tierra', 'Verde o desnudo.'], ['Fase', 'Otro color, que nunca es blanco ni verde. En 120/208 V trifásico son amarillo, azul y rojo.']
        ] },
        { es: 'texto', t: 'La tierra se conecta primero y la fase de última. Al desconectar es al revés: así el aparato nunca queda con fase y sin tierra.' },
        { es: 'ojo', t: 'Confiar en un probador que no prende. Puede tener la pila gastada: por eso se prueba antes y después, en algo que sí tenga tensión.' },
        { es: 'normas', refs: [RETIE('3.15.5'), RETIE('Tabla 3.5.a')] }
      ],
      ejercicios: [
        { es: 'orden', titulo: 'Vas a cambiar un toma. Toca los pasos en orden.', pasos: ['Bajar el breaker y mirar si hay otra fuente', 'Bloquearlo y poner el aviso', 'Probar el probador donde sí hay tensión', 'Medir los cables del toma: todo en cero', 'Volver a probar el probador'], bien: 'Así, si el probador falla en la mitad, te das cuenta antes de tocar el cable.' },
        { es: 'parejas', titulo: '¿A qué tornillo va cada cable?', pares: [['El negro, la fase', 'Dorado'], ['El blanco, el neutro', 'Plateado'], ['El verde o desnudo, la tierra', 'Verde']], bien: 'El dorado es el de la ranura corta, que queda con tensión.' }
      ],
      preguntas: [
        { p: 'Mides en un toma recién puesto. Entre la ranura corta y la tierra hay 0 V, y entre la larga y la tierra, 120 V. ¿Qué pasó?', opciones: ['Está bien', 'La fase y el neutro quedaron cambiados', 'Falta la tierra'], buena: 1, porque: 'La ranura corta es la fase: contra tierra debe dar 120 V. Con los cables cambiados, una lámpara apagada sigue con tensión en la rosca.' },
        { p: 'Bajaste el breaker y el probador no marca nada. ¿Ya puedes tocar los cables?', opciones: ['Sí', 'Todavía no: primero compruebo el probador', 'Sí, si uso guantes'], buena: 1, porque: 'Un probador dañado tampoco marca. Vuelve a probarlo donde sí hay tensión.' }
      ],
      guias: ['toma']
    })
  },
  {
    id: 'c-luces', modulo: 'obra', titulo: 'Luces y suiches', aprendes: 'Conectar una luz con un suiche, y con dos.',
    arma: () => ({
      bloques: [
        { es: 'texto', t: 'El suiche corta la fase, nunca el neutro. El neutro va directo del tablero a la lámpara. Si el suiche cortara el neutro, la lámpara se apagaría pero quedaría con tensión.' },
        { es: 'texto', t: 'Para prender una luz desde dos sitios se usan dos suiches conmutables. Cada uno tiene tres tornillos: el común y dos para los viajeros.' },
        { es: 'figura', id: 'conmutable', pie: 'La fase entra por el común de uno y sale por el común del otro. Los dos cables del medio son los viajeros.' },
        { es: 'lista', filas: [
          ['Común', 'El tornillo de otro color, casi siempre oscuro, o marcado COM. Su lugar cambia de una marca a otra.'],
          ['Viajeros', 'Los dos cables que van de un suiche al otro. No importa cuál va en cuál.'],
          ['Retorno', 'El cable que va del último suiche a la lámpara. Es fase cuando la luz está prendida.']
        ] },
        { es: 'ojo', t: 'Usar el cable blanco como retorno y no marcarlo. El que abra esa caja después va a creer que es el neutro. Márcalo con cinta de otro color en las dos puntas.' }
      ],
      ejercicios: [
        { es: 'parejas', titulo: 'Una luz con dos suiches conmutables. ¿Dónde va cada cable?', pares: [['La fase que llega del tablero', 'Común del suiche 1'], ['Los dos viajeros', 'De un suiche al otro'], ['El que sale a la lámpara', 'Común del suiche 2'], ['El neutro', 'Directo a la rosca de la lámpara']], bien: 'Si queda así, cada suiche cambia la luz sin importar cómo esté el otro.' }
      ],
      practica: {
        id: 'c-luces', titulo: 'Luces y suiches', proyecto: casa, abre: 'cargas',
        tareas: [
          { id: 'guia', en: 'guias', toca: ['Alumbrado', 'Cómo se instala'], haz: 'Toca «Alumbrado» en la tabla y abre «Cómo se instala».', bien: 'En el montaje 3D puedes mover los dos suiches y ver por dónde pasa la corriente en cada caso.', hecha: (m) => m.vista === 'guias' }
        ],
        fin: 'Desde cualquier circuito se abre la guía para instalarlo: materiales, pasos y qué revisar si no funciona.'
      },
      preguntas: [
        { p: 'La luz se apaga bien, pero al cambiar el bombillo el probador marca tensión. ¿Qué está mal?', opciones: ['El bombillo', 'El suiche corta el neutro y no la fase', 'El breaker es muy grande'], buena: 1, porque: 'Con el neutro cortado la luz se apaga, y la fase sigue llegando hasta la lámpara. El suiche va en la fase.' },
        { p: 'Con dos conmutables, la luz solo prende si uno de los suiches está en cierta posición. ¿Qué revisas primero?', opciones: ['El breaker', 'Que el común no esté cambiado con un viajero', 'El neutro'], buena: 1, porque: 'Es el error más común. El común se reconoce por el color o la marca del tornillo, no por el lugar.' }
      ],
      guias: ['suiche', 'fotocelda']
    })
  },
  {
    id: 'c-equipos', modulo: 'obra', titulo: 'Ducha y motor', aprendes: 'Armar los dos circuitos que más fallan en una casa.',
    arma: () => {
      const p = conCircuitos(casa(), ['motor']), m20 = fila(p, 'Motor o bomba'), m45 = fila(cambia(p, 'motor', { largo_m: 45 }), 'Motor o bomba'), d = fila(cambia(casa(), 'ducha', { vatios: 5500 }), 'Ducha eléctrica');
      return {
        bloques: [
          { es: 'texto', t: 'La ducha es el equipo que más corriente pide en una casa, con agua y una persona debajo. Por eso el RETIE la trata aparte.' },
          { es: 'lista', filas: [
            ['Circuito propio', `Sin derivaciones. Una de 5.500 W a 240 V pide ${n(d.corriente_A, 1)} A: breaker de ${d.breaker_A} A y cable ${d.cable}.`],
            ['Si aún no hay ducha', 'El circuito se calcula con 30 A.'],
            ['Protección diferencial', 'Si la resistencia no es blindada. Es lo normal.'],
            ['El breaker', 'Fuera del alcance de quien se está bañando.'],
            ['Los empalmes', 'Con conector a prueba de agua. La cinta sola no se permite si la conexión queda a la vista.']
          ] },
          { es: 'texto', t: 'Un motor, al arrancar, pide varias veces la corriente de su placa durante unos segundos. Por eso lleva dos protecciones. El breaker cuida el cable y deja pasar el arranque. El guardamotor se ajusta a la corriente de la placa y apaga el motor si se traba.' },
          { es: 'ojo', t: 'Subir el dial del guardamotor para que no se dispare. Si se dispara, el motor está forzado, trabado o le falta una fase. Con el dial arriba, se quema.' },
          { es: 'normas', refs: [RETIE('3.17.15'), NTC('430.32'), NTC('430.52')] }
        ],
        ejercicios: [
          { es: 'orden', titulo: 'Instala la ducha. Toca los pasos en orden.', pasos: ['Bajar el breaker y medir que no haya tensión', 'Enroscarla y llenarla de agua', 'Conectar la tierra', 'Conectar el neutro, o la segunda fase', 'Conectar la fase', 'Subir el breaker y probar el diferencial'], bien: 'Se llena antes de darle tensión porque, sin agua, la resistencia se quema en segundos.' }
        ],
        practica: {
          id: 'c-equipos', titulo: 'Ducha y motor', proyecto: casa, abre: 'cargas',
          tareas: [
            { id: 'bomba', en: 'cargas', toca: ['Agregar circuito', 'Circuito', 'Qué alimenta', 'Agregar'], haz: 'Agrega la bomba del tanque: «Motor o bomba».', bien: `Pide ${n(m20.corriente_A, 1)} A y quedó con breaker de ${m20.breaker_A} A y cable ${m20.cable}.`, hecha: (m) => deTipo(m.project, 'motor').length > 0 },
            { id: 'lejos', en: 'cargas', toca: ['Motor o bomba', 'Largo del cable'], haz: 'El tanque está en el patio de atrás. Toca la bomba y escribe 45 en «Largo del cable».', bien: `La caída quedó en ${n(m45.caida_pct, 2)} % con cable ${m45.cable}. A un motor con poca tensión le cuesta arrancar y se calienta.`, hecha: (m) => deTipo(m.project, 'motor').some((f) => f.lengthM === 45) },
            { id: 'guia', en: 'guias', toca: ['Motor o bomba', 'Cómo se instala'], haz: 'En ese mismo circuito, abre «Cómo se instala».', bien: 'Trae las conexiones según la placa, cómo ajustar el guardamotor y qué hacer si gira al revés.', hecha: (m) => m.vista === 'guias' }
          ],
          fin: 'La ducha pide un circuito propio y protección diferencial. El motor, breaker para el cable y guardamotor para él.'
        },
        preguntas: [
          { p: 'El breaker de la ducha se dispara a los cinco minutos de uso. Es de 20 A y la ducha, de 5.500 W a 240 V. ¿Qué pasa?', opciones: ['Hay un cortocircuito', 'El breaker es chico para esa ducha', 'El diferencial está dañado'], buena: 1, porque: `Pide ${n(d.corriente_A, 1)} A. Un cortocircuito dispara al instante; una sobrecarga, a los minutos. Hay que cambiar el breaker y también el cable.` },
          { p: '¿Quién protege al motor si el eje se traba?', opciones: ['El breaker', 'El guardamotor', 'La puesta a tierra'], buena: 1, porque: 'El breaker se escoge para que deje pasar el arranque, así que tarda mucho. El guardamotor está ajustado a la placa y corta a tiempo.' }
        ],
        guias: ['ducha', 'motor']
      };
    }
  }
];

/** Un local con todo colgado de la fase A, como lo deja quien no reparte. */
export const localEnUnaFase = (): Project => {
  const p = conCircuitos(local(), ['alumbrado', 'alumbrado', 'tomas', 'tomas', 'aire', 'aire']);
  return { ...p, feeders: p.feeders.map((f) => (f.way && f.phase !== 'RYB' ? { ...f, phase: 'R' as const } : f)) };
};
const localGrande = (): Project => conTransformador(conCircuitos(local(), ['alumbrado', 'alumbrado', 'tomas', 'tomas', 'aire', 'aire']), 30);

export const GRANDES: readonly Leccion[] = [
  {
    id: 'c-local', modulo: 'grandes', titulo: 'Local trifásico', aprendes: 'Repartir las cargas en tres fases y calcular la iluminación.',
    arma: () => {
      const mal = localEnUnaFase(), bien = balancePhases(mal, TD), A = (p: Project) => Math.max(...filasDe(p, TGD).map((f) => f.corriente_A)), db = (p: Project) => n(totalDe(p, TD).desbalance_pct, 0);
      const r = recinto({ lugar: '27.1', largo_m: 8, ancho_m: 5, altura_m: 2.8, flujo_lm: 4000, potencia_W: 36, mantenimiento: 0.8, reflectancias: '753' }), v = r.valor!;
      return {
        bloques: [
          { es: 'texto', t: 'Un local suele recibir tres fases y un neutro, a 120/208 V. Entre una fase y el neutro hay 120 V. Entre dos fases hay 208 V y no 240, porque las fases están corridas un tercio de ciclo: 120 × √3 = 208.' },
          { es: 'figura', id: 'trifasica', pie: 'La misma carga, mal y bien repartida.' },
          { es: 'cuenta', titulo: 'El alimentador del local de práctica', filas: [
            { que: 'Todo en una fase', da: `${n(A(mal), 1)} A` }, { que: 'Repartido en las tres', da: `${n(A(bien), 1)} A` }
          ], entonces: 'El cable y el breaker trabajan con la fase más cargada. Repartir no cuesta nada, y el mismo cable alcanza para más.' },
          { es: 'cuenta', titulo: 'Las luces de un local de 8 × 5 m, con paneles LED de 36 W', filas: [
            { que: 'Lo que pide el RETILAP en una zona de ventas', da: `${n(v.minima_lux ?? 0, 0)} lx` },
            { que: 'Luminarias', como: `${v.filas} filas de ${v.columnas}`, da: `${v.luminarias}` },
            { que: 'Queda en', da: `${n(v.iluminancia_lux ?? 0, 0)} lx` },
            { que: 'VEEI', como: `máximo ${n(v.veeiMaximo ?? 0, 1)}`, da: n(v.veei ?? 0, 2) }
          ], entonces: 'El VEEI son los vatios por metro cuadrado que cuesta cada 100 lx: entre menor, mejor. Esta cuenta está en «Calcular», para el recinto que quieras.' },
          { es: 'ojo', t: 'Repartir los circuitos por cantidad y no por carga. Dos circuitos en cada fase no quedan parejos si en una van los dos aires.' },
          { es: 'normas', refs: r.referencias.slice(0, 2) }
        ],
        practica: {
          id: 'c-local', titulo: 'Local trifásico', proyecto: localEnUnaFase, abre: 'cargas',
          tareas: [
            { id: 'balancear', en: 'cargas', toca: ['Balancear'], haz: 'Los seis circuitos quedaron en la fase A. Toca «Balancear».', bien: `El desbalance bajó de ${db(mal)} % a ${db(bien)} %, y el alimentador de ${n(A(mal), 1)} A a ${n(A(bien), 1)} A.`, hecha: (m) => totalDe(m.project, TD).desbalance_pct < 50 },
            { id: 'tablero', en: 'cargas', toca: ['Tablero'], haz: 'La bodega del fondo necesita el suyo: toca «+ Tablero».', bien: 'Quedó alimentado desde el tablero general. Así los circuitos de la bodega son cortos y se apagan sin tocar el local.', hecha: (m) => m.project.boards.length >= 3 },
            { id: 'bodega', en: 'cargas', toca: ['Agregar circuito', 'Circuito', 'Qué alimenta', 'Agregar'], haz: 'En el tablero nuevo, TD-2, agrega un circuito de alumbrado.', bien: 'El alimentador de ese tablero se ajusta solo cada vez que le agregas algo.', hecha: (m) => m.project.feeders.some((f) => f.boardId === 'TD-2' && !!f.way) }
          ],
          fin: 'Un edificio es lo mismo más veces: un tablero general, un tablero por piso o por local, y las fases parejas en cada uno.'
        },
        preguntas: [
          { p: '¿Cuánta tensión hay entre dos fases en una red de 120/208 V?', opciones: ['240 V', '208 V', '120 V'], buena: 1, porque: 'Los 240 V son de la red de una casa, con dos fases opuestas. En trifásica es 120 × √3 = 208 V: revisa que los equipos lo acepten.' },
          { p: 'Un local tiene 30 A en la fase A, 8 A en la B y 7 A en la C. ¿Con cuál escoges el alimentador?', opciones: ['Con el promedio, 15 A', 'Con la más cargada, 30 A', 'Con la suma, 45 A'], buena: 1, porque: 'El breaker se dispara por la fase que más lleva. Primero balancea y después escoge.' }
        ]
      };
    }
  },
  {
    id: 'c-trafo', modulo: 'grandes', titulo: 'Transformador y red de 13,2 kV', aprendes: 'Escoger un transformador por la demanda y leer una red aérea.',
    arma: () => {
      const p = localGrande(), de = (demanda_kVA: number) => transformador(pedidoTransformador({ demanda_kVA }, datosDelProyecto(p), EPM), EPM), t = de(60), c = t.capacidad.valor!, x = t.proteccion!.valor!;
      const red = redDeProyecto({ ...p, redAerea: RAMAL_EJEMPLO }).calculo.valor!, km = RAMAL_EJEMPLO.tramos.reduce((s, y) => s + y.longitud_m, 0) / 1000;
      const peor = Math.max(...red.tramos.map((y) => y.acumulada_pct));
      return {
        bloques: [
          { es: 'texto', t: 'Cuando la carga es grande, el operador ya no entrega en baja tensión: entrega en 13,2 kV y el transformador es del cliente. En media tensión la corriente es pequeña, y por eso los cables son delgados.' },
          { es: 'figura', id: 'subestacion', pie: 'Una subestación en poste, de la red al tablero.', valores: [`${n(c.placa.potencia_kVA, 0)} kVA`] },
          { es: 'lista', filas: [
            ['Descargadores', 'Los DPS llevan a tierra la sobretensión de un rayo. Van lo más cerca posible de los bujes del transformador.'],
            ['Cortacircuitos', 'Fusible y seccionador a la vez. Al abrir se ve el corte desde el piso.'],
            ['Transformador', 'Baja de 13,2 kV a la tensión de uso.'],
            ['Puesta a tierra', 'Une los descargadores, el neutro y la carcasa. El valor de referencia es 10 Ω.'],
            ['Interruptor de baja', 'El primer corte de la instalación.']
          ] },
          { es: 'cuenta', titulo: 'Una demanda de 60 kVA en 120/208 V', filas: [
            { que: 'En cinco años, con el crecimiento de la guía de EPM', da: `${n(c.futura_kVA, 1)} kVA` },
            { que: 'Transformador', da: `${n(c.placa.potencia_kVA, 0)} kVA` },
            { que: 'Corriente en 13,2 kV', da: `${n(x.primaria_A, 1)} A` },
            { que: 'Corriente en 208 V', da: `${n(x.secundaria_A, 0)} A` }
          ], entonces: 'Uno muy grande también es un error: cuesta más y gasta energía en el núcleo las 24 horas, aunque no haya carga.' },
          { es: 'ojo', t: 'Dejar el descargador lejos, con un cable largo a tierra. Cada metro de más suma tensión en los bujes justo cuando cae el rayo.' },
          { es: 'normas', refs: [RETIE('3.23.3'), RETIE('3.12.3'), NTC('450.3')] }
        ],
        practica: {
          id: 'c-trafo', titulo: 'Transformador y red de 13,2 kV', proyecto: localGrande, abre: 'transformador',
          tareas: [
            { id: 'demanda', en: 'transformador', toca: ['Unifilar', 'Transformador', 'Demanda'], haz: 'El local va a ser un supermercado. En «Demanda», escribe 60.', bien: `Con el crecimiento de cinco años son ${n(c.futura_kVA, 1)} kVA, y el comercial que alcanza es el de ${n(c.placa.potencia_kVA, 0)} kVA.`, hecha: (m) => m.project.transformadorCo?.demanda_kVA === 60 },
            { id: 'usar', en: 'transformador', toca: ['Unifilar', 'Transformador', `Usar ${n(c.placa.potencia_kVA, 0)} kVA en el proyecto`], haz: `Toca «Usar ${n(c.placa.potencia_kVA, 0)} kVA en el proyecto».`, bien: 'Con otro transformador cambia el cortocircuito de todos los tableros. Revisar lo vuelve a comprobar.', hecha: (m) => raiz_kVA(m.project) === c.placa.potencia_kVA },
            { id: 'red', en: 'red-aerea', toca: ['Unifilar', 'Red aérea', 'Ver un ramal de ejemplo'], haz: 'Ahora la red que lo alimenta: abre «Red aérea» y toca «Ver un ramal de ejemplo».', bien: `Son ${n(km, 1)} km en ${red.tramos.length} tramos, y la mayor caída es ${n(peor, 2)} %. Cada tramo dice su corriente y cuánto usa del conductor.`, hecha: (m) => (m.project.redAerea?.tramos.length ?? 0) > 1 }
          ],
          fin: 'El transformador sale de la demanda, y con él vuelves a revisar el cortocircuito de los tableros.'
        },
        preguntas: [
          { p: 'Un transformador de 75 kVA entrega 208 A en baja tensión. ¿Por qué en 13,2 kV pide solo 3 A?', opciones: ['Porque pierde el resto', 'Porque la potencia es casi la misma, con mucha más tensión', 'Porque el fusible la limita'], buena: 1, porque: 'La potencia que entra y la que sale son casi iguales. Con unas 63 veces la tensión, pasa unas 63 veces menos corriente.' },
          { p: 'Abriste los cortacircuitos del transformador. ¿Ya se puede trabajar en él?', opciones: ['Sí, el corte se ve', 'No: falta comprobar que no hay tensión y ponerlo a tierra', 'Sí, si es de día'], buena: 1, porque: 'Una planta en la baja tensión lo energiza al revés. Se comprueba y se pone a tierra y en cortocircuito por los dos lados.' }
        ]
      };
    }
  },
  {
    id: 'c-solar', modulo: 'grandes', titulo: 'Solar conectado a la red', aprendes: 'Qué lleva un sistema solar y revisar si el tablero lo aguanta.',
    arma: () => {
      const kW = pvDe(casa()).inverter.acKw, A = corrienteDeCarga({ fases: 1, tension_V: 240, activa_kW: kW, factorPotencia: 1 }).valor!.corriente_A, b = barrajeSolar({ barraje_A: 100, principal_A: 90, salida_A: A, lugar: 'opuesta' }).valor!;
      const punta = b.caminos.find((c) => c.literal === 'b')!;
      return {
        bloques: [
          { es: 'texto', t: 'Los paneles dan corriente continua. El inversor la pasa a alterna y la entrega en el tablero, como si fuera otra fuente. De día la casa usa primero la del sol; lo que sobra sale a la red, y el operador lo reconoce en la factura con las reglas de la CREG 174.' },
          { es: 'figura', id: 'solar', pie: 'Sin baterías. Los paneles van en serie, en una o varias cadenas.' },
          { es: 'lista', filas: [
            ['Cadena', 'Paneles en serie: las tensiones se suman. Con frío la tensión sube, y no puede pasar del máximo del inversor.'],
            ['Protecciones de continua', 'Seccionador y DPS del lado de los paneles. Son para corriente continua: uno de alterna no apaga ese arco.'],
            ['Inversor', 'Si se va la red, se apaga. Así no le llega corriente a quien repara la línea.'],
            ['Breaker del tablero', 'El inversor entra por un breaker propio, en la punta opuesta al principal.'],
            ['Medidor bidireccional', 'Cuenta lo que entra y lo que sale.']
          ] },
          { es: 'cuenta', titulo: `¿Aguanta el barraje? De 100 A, con principal de 90 A e inversor de ${n(kW, 0)} kW`, filas: [
            { que: 'Corriente del inversor', como: `${n(kW * 1000, 0)} ÷ 240`, da: `${n(A, 1)} A` },
            { que: 'La fuente, al 125 %', como: `1,25 × ${n(A, 1)}`, da: `${n(b.fuente_A, 1)} A` },
            { que: 'Más el principal', como: `${n(b.fuente_A, 1)} + 90`, da: `${n(punta.suma_A, 1)} A` },
            { que: 'Máximo: 120 % del barraje', como: '1,2 × 100', da: `${n(punta.limite_A, 0)} A` }
          ], entonces: 'Cumple solo si el breaker del inversor va en la punta opuesta al principal. Así ninguna parte del barraje lleva la suma de las dos.' },
          { es: 'ojo', t: 'Creer que con el breaker abajo ya no hay peligro en el techo. Mientras haya sol, los cables de los paneles tienen tensión, y no se apaga con ningún breaker.' },
          { es: 'normas', refs: [NTC('705.12(B)(2)(3)'), NTC('690.7'), RETIE('3.17.21')] }
        ],
        practica: {
          id: 'c-solar', titulo: 'Solar conectado a la red', proyecto: casa, abre: 'solar',
          tareas: [
            { id: 'ciudad', en: 'solar', toca: ['Unifilar', 'Solar', 'Ciudad'], haz: 'Escoge tu ciudad en «Radiación del sitio».', bien: 'Trae un año de sol, hora por hora. Con eso, más abajo sale cuánta energía da cada mes.', hecha: (m) => !!m.project.radiacion },
            { id: 'barraje', en: 'solar', toca: ['Unifilar', 'Solar', 'Corriente nominal del barraje'], haz: 'Baja hasta «¿El barraje aguanta las dos fuentes?» y escribe 100 en «Corriente nominal del barraje».', bien: 'Ese dato está en la placa del tablero. Sin él, la app no puede decir si cumple.', hecha: (m) => m.project.boards.some((x) => x.barraje?.corriente_A === 100) },
            { id: 'unifilar', en: 'solar', toca: ['Unifilar', 'Solar', 'Agregar PV-MEDIDOR al unifilar'], haz: 'Toca «Agregar PV-MEDIDOR al unifilar».', bien: 'Entró como una fuente, con su breaker y su cable. Ya cuenta en el cortocircuito y en la memoria.', hecha: (m) => m.project.feeders.some((f) => !!f.generation) },
            { id: 'ver', en: 'design', toca: ['Unifilar'], haz: 'Abre la pestaña «Unifilar» y búscalo.', bien: 'El tablero quedó con dos fuentes. En la obra va un letrero que lo diga, al lado del breaker principal.', hecha: (m) => m.vista === 'design' }
          ],
          fin: 'En Instalar están las guías de cada tipo de sistema: con red, aislado, híbrido, con microinversores y para bombeo.'
        },
        preguntas: [
          { p: 'Se va la luz un mediodía soleado. La casa tiene paneles y no tiene baterías. ¿Qué pasa?', opciones: ['Sigue con luz mientras haya sol', 'Queda sin luz', 'Solo funcionan los tomas'], buena: 1, porque: 'El inversor se apaga cuando no ve la red, para no electrocutar a quien repara la línea. Para tener respaldo hacen falta un inversor híbrido y baterías.' },
          { p: '¿Cuándo da más tensión una cadena de paneles?', opciones: ['Al mediodía, con calor', 'En una mañana fría y despejada', 'De noche'], buena: 1, porque: 'La tensión de un panel sube cuando la celda está fría. Con ese valor se cuenta cuántos caben en serie.' }
        ],
        guias: ['solar-red', 'solar-hibrido', 'solar-aislado']
      };
    }
  },
  {
    id: 'c-final', modulo: 'grandes', titulo: 'Proyecto final', aprendes: 'Hacer una casa completa, sin que nadie te diga qué tocar.',
    arma: () => ({
      bloques: [
        { es: 'texto', t: 'Fuiste a la visita y anotaste esto. Haz el proyecto completo. Esta vez la app no te señala nada: solo te dice si cada parte quedó.' },
        { es: 'lista', filas: [
          ['Circuitos', 'Alumbrado, tomas, dos de cocina, zona de ropas, ducha, aire y una bomba.'],
          ['Alumbrado', '12 luces LED de 15 W.'],
          ['Ducha', '5.500 W, a 18 m del tablero.'],
          ['Bomba', '750 W, en el patio, a 40 m.'],
          ['Red', 'El transformador del poste es de 50 kVA.'],
          ['Entrega', 'Con el nombre del cliente, la dirección y el tuyo, y la memoria lista.']
        ] },
        { es: 'texto', t: 'Si te trabas, en cada paso está el botón Ayuda. Y si algo no te cumple, léelo: dice qué pasa y casi siempre trae el arreglo.' }
      ],
      practica: {
        id: 'c-final', titulo: NOMBRE_FINAL, proyecto: () => ({ ...casaVacia(), name: NOMBRE_FINAL }), abre: 'cargas',
        tareas: [
          { id: 'circuitos', en: 'cargas', haz: 'Escribe los ocho circuitos de la visita.', bien: 'Están todos, con los mínimos de la norma en la cocina y la zona de ropas.', hecha: (m) => deTipo(m.project, 'cocina').length >= 2 && (['alumbrado', 'tomas', 'lavanderia', 'ducha', 'aire', 'motor'] as const).every((t) => deTipo(m.project, t).length > 0) },
          { id: 'datos', en: 'cargas', haz: 'Pon los datos que anotaste: las luces, la ducha y la bomba.', bien: 'Con los datos de la obra, los breakers y los cables ya son los de este proyecto y no los de ejemplo.', hecha: (m) => vatiosDe(deTipo(m.project, 'alumbrado')[0]) === 180 && deTipo(m.project, 'ducha').some((f) => vatiosDe(f) === 5500 && f.lengthM === 18) && deTipo(m.project, 'motor').some((f) => vatiosDe(f) === 750 && f.lengthM === 40) },
          { id: 'red', en: 'datos', haz: 'Dile a la app qué transformador alimenta la casa.', bien: 'De ahí sale el cortocircuito. La app ya escogió breakers que lo aguantan.', hecha: (m) => raiz_kVA(m.project) === 50 },
          { id: 'cumple', en: 'revisar', haz: 'Deja el proyecto sin nada pendiente en Revisar.', bien: 'Todo cumple. Así se entrega.', hecha: (m) => m.vista === 'revisar' && revisar(m.project).pendientes.length === 0 },
          { id: 'portada', en: 'datos', haz: 'Llena lo que va en la portada.', bien: 'Con eso, la memoria y los planos salen con los nombres que son.', hecha: (m) => revisar(m.project).enBlanco.length === 0 },
          { id: 'memoria', en: 'report', haz: 'Saca la memoria y léela completa.', bien: 'Si puedes explicar cada número que hay ahí, el proyecto es tuyo.', hecha: (m) => m.vista === 'report' }
        ],
        fin: 'Hiciste un proyecto completo sin ayuda. Si lo quieres conservar, toca «Guardar» antes de volver.'
      },
      preguntas: [
        { p: 'El cliente pide cambiar la ducha por una de 7.500 W cuando ya entregaste. ¿Qué cambia?', opciones: ['Solo la ducha', 'El circuito de la ducha, y hay que revisar el alimentador y la memoria', 'Nada, si el breaker no se dispara'], buena: 1, porque: 'Cambian su breaker y su cable, y sube la demanda. En la app cambias los vatios y vuelves a revisar todo.' },
        { p: '¿Cuál es el orden de un proyecto?', opciones: ['Unifilar, cargas, revisión y entrega', 'Datos, cargas, unifilar, revisión y entrega', 'Memoria, datos y unifilar'], buena: 1, porque: 'Son los cinco pasos de la app. Cada uno usa lo del anterior.' }
      ]
    })
  }
];
