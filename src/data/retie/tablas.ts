/** Las tablas del RETIE como datos: qué fila, qué columna, qué valor. Con esto la app lee el valor y el modelo no tiene que interpretar una tabla escrita en
 * renglones, que es donde se equivocaba. Los valores están como se publicaron (Resolución 40284 de 2026); `tablas.test.ts` los compara, uno por uno, con el texto de la norma.
 * Para agregar una: transcribirla de la página oficial (`paginas/`), y la prueba dice si algo no cuadra. */

/** Dónde aplica una fila en un eje numérico: valores sueltos, o desde y hasta. */
export type Rango = readonly number[] | { desde?: number; hasta?: number };
export interface Opcion { id: string; nombre: string }
export interface Eje { clave: string; nombre: string; /** Con unidad es numérico. */ unidad?: string; opciones?: readonly Opcion[] }
export interface Columna { clave: string; nombre: string; unidad: string }
export interface Fila { /** Una opción o un rango por eje. */ en: Record<string, string | Rango>; /** Cómo escribe la norma el rango: «13,8/13,2/11,4/7,6». */ rotulos?: Record<string, string>; valores: Record<string, string> }
export interface Tabla { id: string; libro: number; numeral: string; paginas: readonly number[]; titulo: string; ejes: readonly Eje[]; columnas: readonly Columna[]; filas: readonly Fila[]; notas?: readonly string[] }

const col = (clave: string, nombre: string, unidad = ''): Columna => ({ clave, nombre, unidad });
const ops = (o: Record<string, string>): Opcion[] => Object.entries(o).map(([id, nombre]) => ({ id, nombre }));
/** Los grupos de tensiones que repite el RETIE, en kV. */
const KV: Record<string, Rango> = {
  '500': [500], '230/220': [230, 220], '115/110': [115, 110], '110/115': [110, 115], '220/230': [220, 230], '66/57,5': [66, 57.5], '57,5/66': [57.5, 66], '66': [66], '57,5': [57.5], '44/34,5/33': [44, 34.5, 33], '34,5/44': [34.5, 44], '33/34,5': [33, 34.5], '44': [44],
  '13,8/13,2/11,4/7,6': [13.8, 13.2, 11.4, 7.6], '7,6/11,4/13,2/13,8': [7.6, 11.4, 13.2, 13.8], '13,8/13,2/11,4': [13.8, 13.2, 11.4], '<1': { hasta: 0.999 }, 'hasta 1': { hasta: 1 }, '0,151-7.2': { desde: 0.151, hasta: 7.2 }
};
const TENSION: Eje = { clave: 'kV', nombre: 'Tensión entre fases', unidad: 'kV' };
/** Filas de «tensión → distancia», con otro eje fijo. */
const deTension = (pares: string, mas: Record<string, string> = {}, columna = 'm'): Fila[] => pares.split(' · ').map((p) => { const [kv, v] = p.split(' = '); return { en: { ...mas, kV: KV[kv] }, rotulos: { kV: kv }, valores: { [columna]: v } }; });
const DISTANCIA = [col('m', 'Distancia mínima', 'm')];

export const TABLAS: readonly Tabla[] = [
  // ---------------------------------------------------------------- Libro 1
  {
    id: '1.3.3.2.a', libro: 1, numeral: '1.3.3.2', paginas: [30], titulo: 'Proporciones en las dimensiones del símbolo de riesgo eléctrico',
    ejes: [{ clave: 'h', nombre: 'Altura h', unidad: 'mm' }], columnas: [col('a', 'a'), col('B', 'B'), col('c', 'c'), col('d', 'd'), col('E', 'E')],
    filas: ['25 1 6,25 12,75 5 4', '50 2 12,5 25,5 10 8', '75 3 18,75 38,25 15 12', '100 4 25 51 20 16', '125 5 31 64 25 20', '150 6 37,5 76,5 30 24', '175 7 43,75 89,25 35 28', '200 8 50 102 40 32'].map((r) => { const [h, a, B, c, d, E] = r.split(' '); return { en: { h: [Number(h)] }, rotulos: { h }, valores: { a, B, c, d, E } }; })
  },
  {
    id: '1.3.3.3.a', libro: 1, numeral: '1.3.3.3', paginas: [31], titulo: 'Clasificación y colores para las señales de seguridad',
    ejes: [{ clave: 'senal', nombre: 'Tipo de señal', opciones: ops({ advertencia: 'Advertencia y precaución', prohibicion: 'Prohibición', obligacion: 'Obligación', incendio: 'Información contra incendios', salvamento: 'Salvamento o socorro' }) }],
    columnas: [col('forma', 'Forma'), col('pictograma', 'Color del pictograma'), col('fondo', 'Color de la señal'), col('borde', 'Color del borde'), col('banda', 'Color de la banda')],
    filas: [
      { en: { senal: 'advertencia' }, valores: { forma: 'Triangular', pictograma: 'Negro', fondo: 'Amarillo', borde: 'Negro', banda: '---' } },
      { en: { senal: 'prohibicion' }, valores: { forma: 'Redonda', pictograma: 'Negro', fondo: 'Blanco', borde: 'Rojo', banda: 'Rojo' } },
      { en: { senal: 'obligacion' }, valores: { forma: 'Redonda', pictograma: 'Blanco', fondo: 'Azul', borde: 'Blanco o Azul', banda: '---' } },
      { en: { senal: 'incendio' }, valores: { forma: 'Rectangular o cuadrada', pictograma: 'Blanco', fondo: 'Rojo', borde: '---', banda: '---' } },
      { en: { senal: 'salvamento' }, valores: { forma: 'Rectangular o cuadrada', pictograma: 'Blanco', fondo: 'Verde', borde: 'Blanco o Verde', banda: '---' } }
    ]
  },
  {
    id: '1.3.3.3.b', libro: 1, numeral: '1.3.3.3', paginas: [31, 32], titulo: 'Principales señales de seguridad',
    ejes: [{ clave: 'uso', nombre: 'Uso', opciones: ops({ inflamable: 'Materiales inflamables o temperaturas altas', toxico: 'Materiales tóxicos', corrosivo: 'Materiales corrosivos', radiactivo: 'Materiales radiactivos', electrico: 'Riesgo eléctrico', prohibido: 'Prohibido el paso', pies: 'Uso obligatorio de protección de los pies', cabeza: 'Uso obligatorio de protección para la cabeza', ojos: 'Uso obligatorio de protección para los ojos', oidos: 'Uso obligatorio de protección para los oídos', manos: 'Uso obligatorio de protección para las manos', auxilios: 'Equipo de primeros auxilios' }) }],
    columnas: [col('pictograma', 'Pictograma')],
    filas: Object.entries({ inflamable: 'Llama', toxico: 'Calavera con tibias cruzadas', corrosivo: 'Mano Carcomida', radiactivo: 'Un trébol convencional', electrico: 'Un rayo o arco', prohibido: 'Peatón caminando con línea transversal sobrepuesta', pies: 'Botas con símbolo de riesgo eléctrico', cabeza: 'Cabeza de persona con casco', ojos: 'Cabeza de persona con gafas', oidos: 'Cabeza de persona con auriculares', manos: 'Guante', auxilios: 'Cruz griega' }).map(([uso, pictograma]) => ({ en: { uso }, valores: { pictograma } }))
  },
  {
    id: '1.5.1.2.a', libro: 1, numeral: '1.5.1.2', paginas: [36], titulo: 'Porcentaje de personas que se protegen según la corriente de disparo',
    ejes: [{ clave: 'persona', nombre: 'Personas', opciones: ops({ hombres: 'Hombres', mujeres: 'Mujeres', ninos: 'Niños' }) }, { clave: 'mA', nombre: 'Corriente de disparo', unidad: 'mA' }], columnas: [col('pct', 'Personas protegidas')],
    filas: Object.entries({ hombres: ['100 %', '98,5 %', '7,5 %', '0 %'], mujeres: ['99,5 %', '60 %', '0 %', '0 %'], ninos: ['92,5 %', '7,5 %', '0 %', '0 %'] }).flatMap(([persona, v]) => v.map((pct, i) => ({ en: { persona, mA: [[6, 10, 20, 30][i]] }, rotulos: { mA: String([6, 10, 20, 30][i]) }, valores: { pct } })))
  },
  {
    id: '1.5.1.2.b', libro: 1, numeral: '1.5.1.2', paginas: [36], titulo: 'Relación entre energía específica y efectos fisiológicos',
    ejes: [{ clave: 'i2t', nombre: 'Energía específica I²t', unidad: 'A²s × 10⁻⁶' }], columnas: [col('efecto', 'Percepciones y reacciones')],
    filas: ([[4, 8, 'Sensaciones leves en dedos y en tendones de los pies.'], [10, 30, 'Rigidez muscular suave en dedos, muñecas y codos.'], [15, 45, 'Rigidez muscular en dedos, muñecas, codos y hombros. Sensación en las piernas.'], [40, 80, 'Rigidez muscular y dolor en brazos y piernas.'], [70, 120, 'Rigidez muscular, dolor y ardor en brazos, hombros y piernas.']] as const).map(([desde, hasta, efecto]) => ({ en: { i2t: { desde, hasta } }, rotulos: { i2t: `${desde} a ${hasta}` }, valores: { efecto } }))
  },
  {
    id: '1.5.1.4.1.a', libro: 1, numeral: '1.5.1.4.1', paginas: [42], titulo: 'Matriz para análisis de riesgos',
    ejes: [{ clave: 'consecuencia', nombre: 'Consecuencia', opciones: ops({ 5: 'Una o más muertes (5)', 4: 'Incapacidad parcial permanente (4)', 3: 'Incapacidad temporal de más de un día (3)', 2: 'Lesión menor sin incapacidad (2)', 1: 'Molestia funcional (1)' }) },
      { clave: 'probabilidad', nombre: 'Probabilidad', opciones: ops({ E: 'No ha ocurrido en el sector (E)', D: 'Ha ocurrido en el sector (D)', C: 'Ha ocurrido en la empresa (C)', B: 'Sucede varias veces al año en la empresa (B)', A: 'Sucede varias veces al mes en la empresa (A)' }) }],
    columnas: [col('nivel', 'Nivel de riesgo')],
    filas: Object.entries({ 5: 'MEDIO ALTO ALTO ALTO MUY_ALTO', 4: 'MEDIO MEDIO MEDIO ALTO ALTO', 3: 'BAJO MEDIO MEDIO MEDIO ALTO', 2: 'BAJO BAJO MEDIO MEDIO MEDIO', 1: 'MUY_BAJO BAJO BAJO BAJO MEDIO' }).flatMap(([consecuencia, v]) => v.split(' ').map((nivel, i) => ({ en: { consecuencia, probabilidad: 'EDCBA'[i] }, valores: { nivel: nivel.replace('_', ' ') } })))
  },
  {
    id: '1.5.1.4.1.b', libro: 1, numeral: '1.5.1.4.1', paginas: [42], titulo: 'Decisiones y acciones para controlar el riesgo',
    ejes: [{ clave: 'nivel', nombre: 'Nivel de riesgo', opciones: ops({ muyalto: 'Muy alto', alto: 'Alto', medio: 'Medio', bajo: 'Bajo', muybajo: 'Muy bajo' }) }], columnas: [col('decision', 'Decisión y control'), col('permiso', 'Permiso'), col('trabajo', 'Para ejecutar el trabajo')],
    filas: [
      { en: { nivel: 'muyalto' }, valores: { decision: 'Inadmisible para trabajar. Hay que eliminar fuentes potenciales, hacer reingeniería o minimizarlo y volver a valorarlo en grupo, hasta reducirlo.', permiso: 'Requiere permiso especial de trabajo.', trabajo: 'Buscar procedimientos alternativos si se decide hacer el trabajo. La alta dirección participa y aprueba el Análisis de Trabajo Seguro – ATS y autoriza su realización, mediante un Permiso Especial de Trabajo – PES.' } },
      { en: { nivel: 'alto' }, valores: { decision: 'Minimizarlo. Buscar alternativas que presenten menor riesgo. Demostrar cómo se va a controlar el riesgo, aislar con barreras o distancia, usar EPP.', permiso: 'Requiere permiso especial de trabajo.', trabajo: 'El jefe o supervisor del área involucrada, aprueba el Análisis de Trabajo Seguro – ATS y el Permiso de Trabajo – PT presentados por el líder a cargo del trabajo.' } },
      { en: { nivel: 'medio' }, valores: { decision: 'Aceptarlo. Aplicar los sistemas de control (Minimizar, aislar, suministrar EPP, procedimientos, protocolos, lista de verificación, usar EPP).', permiso: 'Requiere permiso de trabajo.', trabajo: 'El líder de grupo de trabajo diligencia el Análisis de Trabajo Seguro – ATS y el jefe de área aprueba el Permiso de Trabajo – PT según procedimiento establecido.' } },
      { en: { nivel: 'bajo' }, valores: { decision: 'Asumirlo. Hacer control administrativo rutinario. Seguir los procedimientos establecidos. Utilizar EPP.', permiso: 'No requiere permiso especial de trabajo.', trabajo: 'El líder del trabajo debe verificar:' } },
      { en: { nivel: 'muybajo' }, valores: { decision: 'Vigilar posibles cambios.', permiso: '', trabajo: 'No afecta la secuencia de las actividades.' } }
    ]
  },
  // ---------------------------------------------------------------- Libro 2
  {
    id: '2.3.15.1.1.a', libro: 2, numeral: '2.3.15.1.1', paginas: [51], titulo: 'Requisitos para electrodos de puesta a tierra',
    ejes: [{ clave: 'tipo', nombre: 'Tipo de electrodo', opciones: ops({ varilla: 'Varilla', tubo: 'Tubo', fleje: 'Fleje o cinta sólida', cable: 'Cable trenzado', alambre: 'Alambre redondo', placa: 'Placa sólida' }) },
      { clave: 'material', nombre: 'Material', opciones: ops({ cobre: 'Cobre', aleacion: 'Aleaciones de cobre', inoxidable: 'Acero inoxidable', galvanizado: 'Acero galvanizado en caliente', electrodepositado: 'Acero con recubrimiento electrodepositado de cobre', recubierto: 'Acero con recubrimiento total en cobre', zincado: 'Cobre zincado' }) }],
    columnas: [col('diametro', 'Diámetro mínimo', 'mm'), col('area', 'Área mínima', 'mm²'), col('espesor', 'Espesor mínimo', 'mm'), col('recubrimiento', 'Recubrimiento mínimo', 'µm')],
    filas: ([['varilla', 'cobre', '12,7'], ['varilla', 'aleacion', '12,7'], ['varilla', 'inoxidable', '15'], ['varilla', 'galvanizado', '16', '', '', '70'], ['varilla', 'electrodepositado', '14', '', '', '250'], ['varilla', 'recubierto', '15', '', '', '2.000'],
      ['tubo', 'cobre', '20', '', '2'], ['tubo', 'inoxidable', '25', '', '2'], ['tubo', 'galvanizado', '25', '', '2', '55'], ['fleje', 'cobre', '', '50', '2'], ['fleje', 'inoxidable', '', '100', '3'], ['fleje', 'zincado', '', '50', '2', '40'],
      ['cable', 'cobre', '1,8 para cada hilo', '50'], ['cable', 'galvanizado', '1,8 para cada hilo', '70'], ['alambre', 'cobre', '8', '50'], ['alambre', 'galvanizado', '10', '78,5', '', '70'], ['alambre', 'inoxidable', '10'], ['alambre', 'recubierto', '10', '', '', '250'],
      ['placa', 'cobre', '', '250.000', '1,5'], ['placa', 'inoxidable', '', '360.000', '6']] as string[][]).map(([tipo, material, diametro = '', area = '', espesor = '', recubrimiento = '']) => ({ en: { tipo, material }, valores: { diametro, area, espesor, recubrimiento } }))
  },
  {
    id: '2.3.26.2.2.1.a', libro: 2, numeral: '2.3.26.2.2.1', paginas: [83], titulo: 'Requisitos de galvanizado para láminas, pletinas y elementos roscados',
    ejes: [{ clave: 'elemento', nombre: 'Elemento', opciones: ops({ laminas: 'Pletinas y láminas', roscados: 'Elementos Roscados' }) }], columnas: [col('promedio', 'Promedio', 'g/m²'), col('promedio_um', 'Promedio', 'µm'), col('minimo', 'Mínimo', 'g/m²'), col('minimo_um', 'Mínimo', 'µm')],
    filas: [{ en: { elemento: 'laminas' }, valores: { promedio: '458', promedio_um: '65,4', minimo: '381', minimo_um: '54,4' } }, { en: { elemento: 'roscados' }, valores: { promedio: '397', promedio_um: '56,6', minimo: '336', minimo_um: '48' } }]
  },
  {
    id: '2.3.29.4.1.a', libro: 2, numeral: '2.3.29.4.1', paginas: [94], titulo: 'Espesores mínimos de tubos no metálicos y metálicos',
    ejes: [{ clave: 'pulgadas', nombre: 'Diámetro nominal', unidad: 'pulgadas' }],
    columnas: [col('sch80', 'No metálico rígido SCH 80, tipo pesado', 'mm'), col('sch40', 'No metálico rígido SCH 40, tipo intermedio', 'mm'), col('liviano', 'No metálico rígido, tipo liviano', 'mm'), col('pesado', 'Metálico tipo pesado', 'mm'), col('intermedio', 'Metálico tipo intermedio', 'mm'), col('emt', 'Metálico tipo liviano o EMT', 'mm')],
    filas: ([['½', 0.5, '3,73', '2,77', '1,52', '2,64', '1,79-2,16', '1,07'], ['¾', 0.75, '3,91', '2,87', '1,52', '2,72', '1,9 – 2,29', '1,24'], ['1', 1, '4,55', '3,38', '1,52', '3,2', '2,16-2,54', '1,45'], ['1 ¼', 1.25, '4,85', '3,56', '1,78', '3,38', '2,16-2,67', '1,65'], ['1 ½', 1.5, '5,08', '3,68', '2,03', '3,51', '2,29-2,79', '1,65'], ['2', 2, '5,54', '3,91', '2,54', '3,71', '2,41-2,92', '1,65'],
      ['2 ½', 2.5, '7,01', '5,16', '2,80', '4,9', '3,56-4,06', '1,83'], ['3', 3, '7,62', '5,49', '3,18', '5,21', '3,56-4,06', '1,83'], ['3 ½', 3.5, '8,08', '5,74', '3,68', '5,46', '3,56-4,06', '2,11'], ['4', 4, '8,56', '6,02', '3,80', '5,72', '3,56-4,06', '2,11'], ['5', 5, '9,52', '6,55', '6,55', '6,22', 'NA', 'NA'], ['6', 6, '10,97', '7,11', '7,11', '6,76', 'NA', 'NA']] as const).map(([r, n, sch80, sch40, liviano, pesado, intermedio, emt]) => ({ en: { pulgadas: [n] }, rotulos: { pulgadas: r }, valores: { sch80, sch40, liviano, pesado, intermedio, emt } }))
  },
  // ---------------------------------------------------------------- Libro 3
  {
    id: '3.5.a', libro: 3, numeral: '3.5', paginas: [26], titulo: 'Código de colores para conductores de corriente alterna',
    ejes: [{ clave: 'sistema', nombre: 'Sistema', opciones: ops({ m120: 'monofásico de 120 V, dos hilos', m240: 'monofásico de 480/240/120 V, tres hilos', y208: 'trifásico en estrella de 208/120 V', d240: 'trifásico en delta de 240 V', dd240: 'trifásico en delta de 240/208/120 V, cuatro hilos', y380: 'trifásico en estrella de 380/220 V', y480: 'trifásico en estrella de 480/277 V', d480: 'trifásico en delta de 480 a 440 V', dmt: 'trifásico en delta de más de 1.000 V', ymt: 'trifásico en estrella de más de 1.000 V' }) }],
    columnas: [col('fases', 'Fases'), col('neutro', 'Neutro'), col('tierra', 'Tierra de protección'), col('aislada', 'Tierra aislada')],
    filas: ([['m120', 'Color fase o negro', 'Blanco', 'Desnudo o verde', 'Verde o Verde/ amarillo'], ['m240', 'Color fases o 1 Negro', 'Blanco', 'Desnudo o verde', 'Verde o Verde/ amarillo'], ['y208', 'Amarillo, Azul y Rojo', 'Blanco', 'Desnudo o verde', 'Verde o Verde/ amarillo'], ['d240', 'Negro, Azul y Rojo', 'No aplica', 'Desnudo o verde', 'No aplica'], ['dd240', 'Negro, Naranja y Azul', 'Blanco', 'Desnudo o verde', 'Verde o Verde/ amarillo'], ['y380', 'Café, Negro y Amarillo', 'Blanco', 'Desnudo o verde', 'Verde o Verde/ amarillo'],
      ['y480', 'Café, Naranja y Amarillo', 'Blanco o Gris', 'Desnudo o verde', 'No aplica'], ['d480', 'Café, Naranja y Amarillo', 'No aplica', 'Desnudo o verde', 'No aplica'], ['dmt', 'Violeta, Café y Rojo', 'No aplica', 'Desnudo o verde', 'No aplica'], ['ymt', 'Amarillo, Violeta y Rojo', 'No aplica', 'No aplica', 'No aplica']]).map(([sistema, fases, neutro, tierra, aislada]) => ({ en: { sistema }, valores: { fases, neutro, tierra, aislada } }))
  },
  {
    id: '3.5.b', libro: 3, numeral: '3.5', paginas: [27], titulo: 'Código de colores para conductores de corriente continua',
    ejes: [{ clave: 'sistema', nombre: 'Sistema', opciones: ops({ mtns: 'con conductor medio, TN-S', mtnc: 'con conductor medio, TN-C y T-T', stns: 'sin conductor medio, TN-S', stnc: 'sin conductor medio, TN-C y T-T', it: 'tierra aislada, IT' }) }],
    columnas: [col('positivo', 'Conductor positivo'), col('negativo', 'Conductor negativo'), col('medio', 'Conductor medio'), col('tierra', 'Tierra de protección')],
    filas: ([['mtns', 'Rojo', 'Azul / Negro*', 'Blanco', 'Verde o Verde/Amarillo'], ['mtnc', 'Rojo', 'Azul / Negro*', 'Blanco', 'No aplica'], ['stns', 'Rojo', 'Negro / Blanco**', 'No aplica', 'Verde o Verde/Amarillo'], ['stnc', 'Rojo', 'Blanco', 'No aplica', 'No aplica'], ['it', 'Rojo', 'Blanco', 'No aplica', 'No aplica']]).map(([sistema, positivo, negativo, medio, tierra]) => ({ en: { sistema }, valores: { positivo, negativo, medio, tierra } })),
    notas: ['* En conductores que no sean el punto de conexión del puesto a tierra y de calibre 6 AWG o inferior.', '** En sistemas fotovoltaicos depende de si el inversor tiene transformador de aislamiento.']
  },
  {
    id: '3.10.1.a', libro: 3, numeral: '3.10.1', paginas: [33], titulo: 'Distancias mínimas de seguridad en zonas con construcciones',
    ejes: [{ clave: 'donde', nombre: 'Distancia', opciones: ops({ a: 'vertical «a», sobre techos y proyecciones de muy difícil acceso a personas', b: 'horizontal «b», a muros, balcones, salientes, ventanas y otras áreas', c: 'vertical «c», sobre o debajo de balcones o techos de fácil acceso, y sobre techos accesibles a vehículos de máximo 2,45 m de altura', d: 'vertical «d», a carreteras, calles, callejones, zonas peatonales y áreas de tráfico, para vehículos de más de 2,45 m de altura' }) }, TENSION], columnas: DISTANCIA,
    filas: [...deTension('44/34,5/33 = 3,8 · 13,8/13,2/11,4/7,6 = 3,8 · <1 = 0,45', { donde: 'a' }), ...deTension('66/57,5 = 2,5 · 44/34,5/33 = 2,3 · 13,8/13,2/11,4/7,6 = 2,3 · <1 = 1,7', { donde: 'b' }), ...deTension('44/34,5/33 = 4,1 · 13,8/13,2/11,4/7,6 = 4,1 · <1 = 3,5', { donde: 'c' }), ...deTension('115/110 = 6,1 · 66/57,5 = 5,8 · 44/34,5/33 = 5,6 · 13,8/13,2/11,4/7,6 = 5,6 · <1 = 5', { donde: 'd' })],
    notas: ['No se permite construir debajo de redes públicas o de uso general.', 'La distancia «a» solo aplica si el dueño de la instalación tiene control absoluto de ella y de la edificación.']
  },
  {
    id: '3.10.2.a', libro: 3, numeral: '3.10.2', paginas: [34, 35], titulo: 'Distancias mínimas de seguridad para diferentes situaciones',
    ejes: [{ clave: 'donde', nombre: 'Situación', opciones: ops({ cruce: 'altura en cruces con carreteras, calles, callejones, zonas peatonales y áreas de tráfico vehicular', avenida: 'cruce de líneas de baja tensión en grandes avenidas', recorre: 'altura de líneas que recorren avenidas, carreteras y calles', cultivo: 'altura en bosques de arbustos, cultivos, pastos y huertos con la altura de las copas controlada', bosque: 'distancia «e», en bosques y huertos sin control de las copas, con maquinaria agrícola de gran altura o en cruces de ferrocarriles sin electrificar', tren: 'distancia vertical «f», en cruces con ferrocarriles electrificados, teleféricos, tranvías y trolebuses', rio: 'altura «g» sobre ríos y canales navegables, para embarcaciones de más de 2 m y menos de 7 m', quebrada: 'altura «g» sobre ríos y canales no adecuados para embarcaciones de más de 2 m', cancha: 'altura sobre campos deportivos abiertos, sin graderías ni casetas', graderia: 'distancia horizontal a campos deportivos con graderías, casetas u otras edificaciones' }) }, TENSION], columnas: DISTANCIA,
    filas: [...deTension('500 = 11,5 · 230/220 = 8,5 · 115/110 = 6,1 · 66/57,5 = 5,8 · 44/34,5/33 = 5,6 · 13,8/13,2/11,4/7,6 = 5,6 · <1 = 5,0', { donde: 'cruce' }), ...deTension('<1 = 5,6', { donde: 'avenida' }), ...deTension('500 = 11,5 · 230/220 = 8,0 · 115/110 = 6,1 · 66/57,5 = 5,8 · 44/34,5/33 = 5,6 · 13,8/13,2/11,4/7,6 = 5,6 · <1 = 5,0', { donde: 'recorre' }),
      ...deTension('500 = 8,6 · 230/220 = 6,8 · 115/110 = 6,1 · 66/57,5 = 5,8 · 44/34,5/33 = 5,6 · 13,8/13,2/11,4/7,6 = 5,6 · <1 = 5,0', { donde: 'cultivo' }), ...deTension('500 = 11,1 · 230/220 = 9,3 · 115/110 = 8,6 · 66/57,5 = 8,3 · 44/34,5/33 = 8,1 · 13,8/13,2/11,4/7,6 = 8,1 · <1 = 7,5', { donde: 'bosque' }),
      ...deTension('500 = 4,8 · 230/220 = 3,0 · 115/110 = 2,3 · 66/57,5 = 2,0 · 44/34,5/33 = 1,8 · 13,8/13,2/11,4/7,6 = 1,8 · <1 = 1,2', { donde: 'tren' }), ...deTension('500 = 12,9 · 230/220 = 11,3 · 115/110 = 10,6 · 66/57,5 = 10,4 · 44/34,5/33 = 10,2 · 13,8/13,2/11,4/7,6 = 10,2 · <1 = 9,6', { donde: 'rio' }),
      ...deTension('500 = 7,9 · 230/220 = 6,3 · 115/110 = 5,6 · 66/57,5 = 5,4 · 44/34,5/33 = 5,2 · 13,8/13,2/11,4/7,6 = 5,2 · <1 = 4,6', { donde: 'quebrada' }), ...deTension('500 = 14,6 · 230/220 = 12,8 · 115/110 = 12 · 66/57,5 = 12 · 44/34,5/33 = 12 · 13,8/13,2/11,4/7,6 = 12 · <1 = 12', { donde: 'cancha' }), ...deTension('500 = 11,1 · 230/220 = 9.3 · 115/110 = 7,0 · 66/57,5 = 7,0 · 44/34,5/33 = 7,0 · 13,8/13,2/11,4/7,6 = 7,0 · <1 = 7,0', { donde: 'graderia' })]
  },
  {
    id: '3.10.3.a', libro: 3, numeral: '3.10.3', paginas: [35, 36], titulo: 'Distancias verticales mínimas en vanos con líneas de diferentes tensiones',
    ejes: [{ clave: 'superior', nombre: 'Línea de arriba', unidad: 'kV' }, { clave: 'inferior', nombre: 'Línea de abajo', unidad: 'kV' }], columnas: [col('m', 'Distancia vertical mínima', 'm')],
    // Las líneas de comunicaciones van como 0 kV.
    filas: ([['500', '4,8 4,2 4,2 4,2 4,3 4,3 4,6 5,3 7,1'], ['230/220', '3,0 2,4 2,4 2,4 2,5 2,6 2,9 3,6'], ['115/110', '2,3 1,7 1,7 1,7 1,8 1,9 2,2'], ['66', '2,0 1,4 1,4 1,4 1,5 1,5'], ['57,5', '1,9 1,3 1,3 1,3 1,4'], ['44/34,5/33', '1,8 1,2 1,2 1,3'], ['13,8/13,2/11,4/7,6', '1,8 1,2 0,6'], ['<1', '1,2 0,6'], ['comunicaciones', '0,6']] as const).flatMap(([arriba, v]) => v.split(' ').map((m, i) => {
      const abajo = ['comunicaciones', '<1', '13,8/13,2/11,4/7,6', '44/34,5/33', '57,5', '66', '115/110', '230/220', '500'][i], de = (x: string): Rango => (x === 'comunicaciones' ? [0] : x === '<1' ? { desde: 0.001, hasta: 0.999 } : KV[x]);
      return { en: { superior: de(arriba), inferior: de(abajo) }, rotulos: { superior: arriba, inferior: abajo }, valores: { m } };
    })),
    notas: ['Si el circuito de abajo tiene cable de guarda, se usa la columna de menos de 1 kV.']
  },
  {
    id: '3.10.4.a', libro: 3, numeral: '3.10.4', paginas: [36, 37], titulo: 'Distancia horizontal entre conductores soportados en la misma estructura de apoyo',
    ejes: [{ clave: 'circuito', nombre: 'Conductores', opciones: ops({ comunicacion: 'de comunicación expuestos', ferrea: 'alimentadores de vías férreas', mismo: 'de suministro del mismo circuito', diferente: 'de suministro de diferente circuito' }) }, { clave: 'kV', nombre: 'Tensión entre los conductores', unidad: 'kV' }], columnas: [col('cm', 'Distancia horizontal mínima', 'cm')],
    filas: [
      { en: { circuito: 'comunicacion', kV: { hasta: 0.999 } }, rotulos: { kV: 'comunicaciones' }, valores: { cm: '15' } },
      { en: { circuito: 'ferrea', kV: { hasta: 0.75 } }, rotulos: { kV: '0 a 750 V (4/0 AWG o mayor calibre)' }, valores: { cm: '15' } }, { en: { circuito: 'ferrea', kV: { hasta: 0.75 } }, rotulos: { kV: '0 a 750 V (calibre menor de 4/0 AWG)' }, valores: { cm: '30' } }, { en: { circuito: 'ferrea', kV: { desde: 0.751, hasta: 8.7 } }, rotulos: { kV: 'Entre 750 V y 8,7 kV' }, valores: { cm: '30' } },
      { en: { circuito: 'mismo', kV: { hasta: 8.7 } }, rotulos: { kV: '0 a 8,7 kV' }, valores: { cm: '30' } }, { en: { circuito: 'mismo', kV: { desde: 8.701, hasta: 50 } }, rotulos: { kV: 'Entre 8,7 y 50 kV' }, valores: { cm: '30 más 1 cm por kV sobre 8,7 kV' } }, { en: { circuito: 'mismo', kV: { desde: 50.001 } }, rotulos: { kV: 'Más de 50 kV' }, valores: { cm: 'Debe atender normas internacionales' } },
      { en: { circuito: 'diferente', kV: { hasta: 8.7 } }, rotulos: { kV: '0 a 8,7 kV' }, valores: { cm: '30' } }, { en: { circuito: 'diferente', kV: { desde: 8.701, hasta: 50 } }, rotulos: { kV: 'Entre 8,7 y 50 kV' }, valores: { cm: '30 más 1 cm por kV sobre 8,7 kV' } }, { en: { circuito: 'diferente', kV: { desde: 50.001, hasta: 814 } }, rotulos: { kV: 'Entre 50 kV y 814 kV' }, valores: { cm: '71,5 más 1 cm por kV sobre 50 kV' } }
    ],
    notas: ['En comunicaciones se permiten 7,5 cm donde se ha usado regularmente un espaciamiento entre pines menor a 15 cm.', 'Para más de 57,5 kV se aumenta 3 % por cada 300 m sobre 1.000 m de altura.']
  },
  {
    id: '3.10.4.b', libro: 3, numeral: '3.10.4', paginas: [37], titulo: 'Distancia vertical mínima entre conductores sobre la misma estructura',
    ejes: [{ clave: 'inferior', nombre: 'Conductores de abajo', unidad: 'kV' }, { clave: 'superior', nombre: 'Conductores de arriba', unidad: 'kV' }], columnas: [col('m', 'Distancia vertical mínima', 'm')],
    filas: ([['comunicaciones', [0], '0,4', '0,4 más 0,01 m por kV sobre 7,6 kV'], ['Hasta 1 kV', { desde: 0.001, hasta: 1 }, '0,4', '0,4 más 0,01 m por kV sobre 7,6 kV'], ['Entre 1 kV y 7,6 kV', { desde: 1.001, hasta: 7.6 }, 'No permitido', '0,4 más 0,01 m por kV sobre 7,6 kV'], ['Entre 11,4 kV y 34,5 kV', { desde: 11.4, hasta: 34.5 }, 'No permitido', '0,6 más 0,01 m por kV sobre 7,6 kV'], ['Entre 44 kV y 66 kV', { desde: 44, hasta: 66 }, 'No permitido', '0,6 más 0,01 m por kV sobre 7,6 kV']] as [string, Rango, string, string][]).flatMap(([rotulo, inferior, bt, mt]) => [
      { en: { inferior, superior: { hasta: 1 } }, rotulos: { inferior: rotulo, superior: 'HASTA 1 kV' }, valores: { m: bt } }, { en: { inferior, superior: { desde: 7.6, hasta: 66 } }, rotulos: { inferior: rotulo, superior: 'ENTRE 7,6 Y 66 kV' }, valores: { m: mt } }]),
    notas: ['Es para circuitos de una misma empresa. Entre empresas diferentes se aumenta 0,6 m.']
  },
  {
    id: '3.10.5.b', libro: 3, numeral: '3.10.5', paginas: [38], titulo: 'Distancias mínimas para trabajos en o cerca de partes energizadas en corriente alterna',
    ejes: [TENSION], columnas: [col('movil', 'Límite de aproximación seguro, parte móvil expuesta', 'm'), col('fija', 'Límite de aproximación seguro, parte fija expuesta', 'm'), col('restringida', 'Límite de aproximación restringida', 'm')],
    filas: ([['50 V – 300 V', 0.05, 0.3, '3,0 1,0 0,30'], ['301 V – 750 V', 0.301, 0.75, '3,0 1,0 0,30'], ['751 V – 15 kV', 0.751, 15, '3,0 1,5 0,7'], ['15,1 kV – 36 kV', 15.1, 36, '3,0 1,8 0,8'], ['36,1 kV – 46 kV', 36.1, 46, '3,0 2,5 0,8'], ['46,1 kV - 72,5 kV', 46.1, 72.5, '3,0 2,5 1,0'], ['72,6 kV – 121 kV', 72.6, 121, '3,3 2,5 1,0'], ['138 kV - 145 kV', 138, 145, '3,4 3,0 1,2'], ['161 kV - 169 kV', 161, 169, '3,6 3,6 1,3'], ['230 kV - 242 kV', 230, 242, '4,0 4,0 1,7'], ['345 kV - 362 kV', 345, 362, '4,7 4,7 2,8'], ['500 kV – 550 kV', 500, 550, '5,8 5,8 3,6']] as const).map(([r, desde, hasta, v]) => { const [movil, fija, restringida] = v.split(' '); return { en: { kV: { desde, hasta } }, rotulos: { kV: r }, valores: { movil, fija, restringida } }; })
  },
  {
    id: '3.10.5.c', libro: 3, numeral: '3.10.5', paginas: [39], titulo: 'Distancias mínimas para trabajos en o cerca de partes energizadas en corriente continua',
    ejes: [{ clave: 'kV', nombre: 'Tensión', unidad: 'kV' }], columnas: [col('movil', 'Límite de aproximación seguro, parte móvil expuesta', 'm'), col('fija', 'Límite de aproximación seguro, parte fija expuesta', 'm'), col('restringida', 'Límite de aproximación restringida', 'm')],
    filas: ([['100 V – 300 V', 0.1, 0.3, '3,0 1,0 0,3'], ['301 V – 1 kV', 0.301, 1, '3,0 1,0 0,3'], ['1,1 kV – 5 kV', 1.1, 5, '3,0 1,5 0,5'], ['5,1 kV – 15 kV', 5.1, 15, '3,0 1,5 0,7'], ['15,1 kV – 45 kV', 15.1, 45, '3,0 2,5 0,8'], ['45,1 kV – 75 kV', 45.1, 75, '3,0 2,5 1,0'], ['75,1 kV – 150 kV', 75.1, 150, '3,3 3,0 1,2'], ['150,1 kV – 250 kV', 150.1, 250, '3,6 3,6 1,6'], ['250,1 kV – 500 kV', 250.1, 500, '6,0 6,0 3,5'], ['500,1 kV – 800 kV', 500.1, 800, '8,0 8,0 5,0']] as const).map(([r, desde, hasta, v]) => { const [movil, fija, restringida] = v.split(' '); return { en: { kV: { desde, hasta } }, rotulos: { kV: r }, valores: { movil, fija, restringida } }; })
  },
  {
    id: '3.11.1.a', libro: 3, numeral: '3.11.1', paginas: [40], titulo: 'Valores límites de exposición a campos electromagnéticos',
    ejes: [{ clave: 'quien', nombre: 'Exposición', opciones: ops({ ocupacional: 'ocupacional, en un día de trabajo de ocho horas', publico: 'del público en general' }) }], columnas: [col('campo', 'Intensidad de campo eléctrico', 'kV/m'), col('flujo', 'Densidad de flujo magnético', 'µT')],
    filas: [{ en: { quien: 'ocupacional' }, valores: { campo: '8,3', flujo: '1.000' } }, { en: { quien: 'publico' }, valores: { campo: '4,16', flujo: '200' } }]
  },
  {
    id: '3.12.1.a', libro: 3, numeral: '3.12.1', paginas: [44], titulo: 'Máxima tensión de contacto admisible para un ser humano',
    ejes: [{ clave: 'ms', nombre: 'Tiempo de despeje de la falla', unidad: 'ms' }], columnas: [col('publico', 'Público en general (IEC, 95 % de la población)', 'V'), col('ocupacional', 'Ocupacional (IEEE, personas de 50 kg)', 'V')],
    filas: ([['Mayor a 2 s', { desde: 2000 }, '50', '82'], ['1 s', [1000], '55', '116'], ['700 ms', [700], '70', '138'], ['500 ms', [500], '80', '164'], ['400 ms', [400], '130', '183'], ['300 ms', [300], '200', '211'], ['200 ms', [200], '270', '259'], ['150 ms', [150], '300', '299'], ['100 ms', [100], '320', '366'], ['50 ms', [50], '345', '518']] as [string, Rango, string, string][]).map(([r, ms, publico, ocupacional]) => ({ en: { ms }, rotulos: { ms: r }, valores: { publico, ocupacional } }))
  },
  {
    id: '3.12.2.2.a', libro: 3, numeral: '3.12.2.2', paginas: [45], titulo: 'Constantes de materiales para el conductor de puesta a tierra',
    ejes: [{ clave: 'material', nombre: 'Material', opciones: ops({ blando: 'Cobre blando', exotermica: 'Cobre duro cuando se utiliza soldadura exotérmica.', mecanico: 'Cobre duro cuando se utiliza conector mecánico.', acero40: 'Alambre de acero recubierto de cobre 40', acero30: 'Alambre de acero recubierto de cobre 30', varillacobre: 'Varilla de acero recubierta de cobre', aluminioec: 'Aluminio grado EC', al5005: 'Aleación de aluminio 5005', al6201: 'Aleación de aluminio 6201', aceroal: 'Alambre de acero recubierto de aluminio', acero1020: 'Acero 1020', varillainox: 'Varilla de acero recubierta en acero inoxidable', galvanizada: 'Varilla de acero con baño de zinc (galvanizado)', inox304: 'Acero inoxidable 304' }) }],
    columnas: [col('conductividad', 'Conductividad', '%'), col('tm', 'Temperatura de fusión Tm', '°C'), col('kf', 'Constante KF')],
    filas: ([['blando', '100', '1.083', '7'], ['exotermica', '97', '1.084', '7,06'], ['mecanico', '97', '250', '11,78'], ['acero40', '40', '1.084', '10,45'], ['acero30', '30', '1.084', '14,64'], ['varillacobre', '20', '1.084', '14,64'], ['aluminioec', '61', '657', '12,12'], ['al5005', '53,5', '652', '12,41'], ['al6201', '52,5', '654', '12,47'], ['aceroal', '20,3', '657', '17,2'], ['acero1020', '10,8', '1.510', '15,95'], ['varillainox', '9,8', '1.400', '14,72'], ['galvanizada', '8,5', '419', '28,96'], ['inox304', '2,4', '1.400', '30,05']]).map(([material, conductividad, tm, kf]) => ({ en: { material }, valores: { conductividad, tm, kf } }))
  },
  {
    id: '3.12.3.a', libro: 3, numeral: '3.12.3', paginas: [47], titulo: 'Valores de referencia para resistencia de puesta a tierra',
    ejes: [{ clave: 'para', nombre: 'Aplicación', opciones: ops({ estructura: 'Estructuras y torrecillas metálicas de líneas o redes con cable de guarda', at: 'Subestaciones de alta y extra alta tensión.', mt: 'Subestaciones de media tensión.', rayos: 'Protección contra rayos.', bt: 'Punto neutro de acometida en baja tensión.', electronicos: 'Redes para equipos electrónicos o sensibles' }) }], columnas: [col('ohm', 'Resistencia máxima', 'Ω')],
    filas: Object.entries({ estructura: '20', at: '1', mt: '10', rayos: '10', bt: '25', electronicos: '10' }).map(([para, ohm]) => ({ en: { para }, valores: { ohm } })),
    notas: ['Son valores de referencia: cumplirlos no reemplaza revisar las tensiones de paso, de contacto y transferidas.']
  },
  {
    id: '3.12.6.a', libro: 3, numeral: '3.12.6', paginas: [51], titulo: 'Máximo período entre mantenimientos de un sistema de puesta a tierra',
    ejes: [{ clave: 'nivel', nombre: 'Nivel de tensión', opciones: ops({ baja: 'Baja', media: 'Media', alta: 'Alta y Extra Alta' }) }], columnas: [col('visual', 'Inspección visual', 'años'), col('medicion', 'Inspección visual y mediciones', 'años'), col('critico', 'Sistemas críticos, inspección visual y mediciones', 'años')],
    filas: [{ en: { nivel: 'baja' }, valores: { visual: '1', medicion: '5', critico: '1' } }, { en: { nivel: 'media' }, valores: { visual: '3', medicion: '6', critico: '1' } }, { en: { nivel: 'alta' }, valores: { visual: '2', medicion: '4', critico: '1' } }],
    notas: ['Los sistemas críticos los define cada empresa o usuario. Los intervalos pueden variar por el clima, las fallas o las exigencias de seguros y de la empresa.']
  },
  {
    id: '3.13.1.3.2.a', libro: 3, numeral: '3.13.1.3.2', paginas: [53, 54], titulo: 'Características de los terminales de captación y bajantes',
    ejes: [{ clave: 'material', nombre: 'Material', opciones: ops({ cobre: 'Cobre', aluminio: 'Aluminio o aluminio recubierto de cobre', aleacion: 'Aleación de aluminio', galvanizado: 'Acero galvanizado en caliente o acero recubierto de cobre', inoxidable: 'Acero inoxidable', bronce: 'Bronce' }) }, { clave: 'forma', nombre: 'Configuración', opciones: ops({ cinta: 'Cinta sólida', alambre: 'Alambre', cable: 'Cable', varilla: 'Varilla', tubo: 'Tubo' }) }],
    columnas: [col('area', 'Área mínima', 'mm²'), col('medida', 'Medida mínima')],
    filas: Object.entries({ cobre: 'cinta 50 2 mm de espesor · alambre 50 8 mm de diámetro · cable 50 1,7 mm de diámetro por hilo · varilla 200 16 mm de diámetro', aluminio: 'cinta 70 3 mm de espesor · alambre 50 8 mm de diámetro · cable 50 1,7 mm de diámetro por hilo', aleacion: 'cinta 50 2,5 mm de espesor · alambre 50 8 mm de diámetro · cable 50 1,7 mm de diámetro por hilo · varilla 200 16 mm de diámetro', galvanizado: 'cinta 50 2,5 mm de espesor · alambre 50 8 mm de diámetro · cable 50 1,7 mm de diámetro por hilo · varilla 200 16 mm de diámetro', inoxidable: 'cinta 50 2,5 mm de espesor · alambre 50 8 mm de diámetro · cable 70 1,7 mm de diámetro por hilo · varilla 200 16 mm de diámetro', bronce: 'alambre 50 8 mm de diámetro · tubo 50 4 mm de espesor · varilla 200 16 mm de diámetro' }).flatMap(([material, t]) => t.split(' · ').map((x) => { const [forma, area, ...medida] = x.split(' '); return { en: { material, forma }, valores: { area, medida: medida.join(' ') } }; })),
    notas: ['Se aumentan a 60 mm² para cinta sólida y a 78 mm² para alambre si hay exigencias técnicas o mecánicas. En espesor, ancho y diámetro se admite ±10 %.', 'En varilla de acero galvanizado o recubierto de cobre, la capa es de 50 µm.']
  },
  {
    id: '3.13.1.3.2.b', libro: 3, numeral: '3.13.1.3.2', paginas: [54], titulo: 'Distancias recomendadas para separación de bajantes y anillos',
    ejes: [{ clave: 'npr', nombre: 'Nivel de protección contra rayos (NPR)', opciones: ops({ I: 'I', II: 'II', III: 'III', IV: 'IV' }) }], columnas: [col('m', 'Distancia recomendada', 'm')], filas: Object.entries({ I: '10', II: '10', III: '15', IV: '20' }).map(([npr, m]) => ({ en: { npr }, valores: { m } }))
  },
  {
    id: '3.15.6.a', libro: 3, numeral: '3.15.6', paginas: [61], titulo: 'Distancias mínimas de seguridad para trabajos cerca a redes y líneas energizadas',
    ejes: [TENSION], columnas: DISTANCIA, filas: deTension('hasta 1 = 0,80 · 7,6/11,4/13,2/13,8 = 0,95 · 33/34,5 = 1,10 · 44 = 1,20 · 57,5/66 = 1,40 · 110/115 = 1,80 · 220/230 = 2,8 · 500 = 5,5'),
    notas: ['Es para personas competentes, que conocen los riesgos del trabajo.', 'Vale hasta 900 m sobre el nivel del mar. Para más de 57,5 kV se aumenta 3 % por cada 300 m. No se interpola entre tensiones.']
  },
  {
    id: '3.15.8.a', libro: 3, numeral: '3.15.8', paginas: [62], titulo: 'Distancias mínimas a las que se puede acercar una persona no competente a un elemento energizado',
    ejes: [{ clave: 'kV', nombre: 'Tensión de la instalación', unidad: 'kV' }], columnas: DISTANCIA,
    filas: ([['Instalaciones menores a 1.000 V', { hasta: 0.999 }, '0,4'], ['Mayor o igual a 1 kV y menor a 57,5 kV', { desde: 1, hasta: 57.499 }, '3'], ['Mayor o igual a 57,5 kV y menor a 110 kV', { desde: 57.5, hasta: 109.999 }, '4'], ['Mayor o igual a 110 kV y menor a 220 kV', { desde: 110, hasta: 219.999 }, '5'], ['Mayor o igual a 220 kV', { desde: 220 }, '8']] as [string, Rango, string][]).map(([r, kV, m]) => ({ en: { kV }, rotulos: { kV: r }, valores: { m } })),
    notas: ['Vale si esa persona no está haciendo trabajos cerca.']
  },
  {
    id: '3.17.3.a', libro: 3, numeral: '3.17.3', paginas: [68], titulo: 'Energía de umbral de los sistemas de almacenamiento de baterías',
    ejes: [{ clave: 'bateria', nombre: 'Tecnología', opciones: ops({ flujo: 'Baterías de flujo', plomo: 'Plomo Acido, todos los tipos', litio: 'Litio, todos los tipos', niquel: 'Níquel Cadmio', sodio: 'Sodio, todos los tipos', otra: 'Otras tecnologías de baterías' }) }], columnas: [col('kWh', 'Capacidad de energía', 'kWh')],
    filas: Object.entries({ flujo: '20', plomo: '70', litio: '20', niquel: '70', sodio: '20', otra: '10' }).map(([bateria, kWh]) => ({ en: { bateria }, valores: { kWh } })),
    notas: ['Si se supera esa energía, se atienden los requisitos de la sección 1207.1 del International Fire Code 2021.', 'Para iones de sodio son 70 kWh.', 'Los kWh son la tensión por los amperios-hora, dividido entre 1.000.']
  },
  {
    id: '3.17.6.2.a', libro: 3, numeral: '3.17.6.2', paginas: [72, 73], titulo: 'Área de ocupación permisible para cables multiconductores en bandejas portacables',
    ejes: [{ clave: 'mm', nombre: 'Ancho interior de la bandeja', unidad: 'mm' }], columnas: [col('escalera', 'Escalera o fondo ventilado, columna 1', 'miles de mm²'), col('escalera2', 'Escalera o fondo ventilado, columna 2', 'miles de mm²'), col('solido', 'Fondo sólido, columna 3', 'miles de mm²'), col('solido2', 'Fondo sólido, columna 4', 'miles de mm²')],
    filas: ['50 1,5 1,2', '100 3 2,3', '150 4,5 3,5', '200 6 4,5', '225 6,8 5,1', '300 9 7,1', '400 12 9,4', '450 13,5 10,6', '500 15 11,8', '600 18 14,2', '750 22,5 17,7', '900 27 21,3'].map((r) => { const [mm, e, s] = r.split(' '); return { en: { mm: [Number(mm)] }, rotulos: { mm }, valores: { escalera: e, escalera2: `${e} - (30 Sd)`, solido: s, solido2: `${s} - (25 Sd)` } }; }),
    notas: ['La tabla publicada dice «mm²». Por el tamaño de las bandejas, las cifras son miles de mm².']
  },
  {
    id: '3.17.6.2.b', libro: 3, numeral: '3.17.6.2', paginas: [73], titulo: 'Área de ocupación permisible para cables de un solo conductor en bandejas tipo malla, escalera o fondo ventilado',
    ejes: [{ clave: 'mm', nombre: 'Ancho interior de la bandeja', unidad: 'mm' }], columnas: [col('c1', 'Columna 1', 'miles de mm²'), col('c2', 'Columna 2', 'miles de mm²')],
    filas: ['50 1,4 1,4', '100 2,8 2,8', '150 4,2 4,2', '200 5,6 5,6', '225 6,1 6,1', '300 8,4 8,4', '400 11,2 11,2', '450 12,6 12,6', '500 14 14', '600 16,8 16,8', '750 21 21', '900 25 25,2'].map((r) => { const [mm, a, b] = r.split(' '); return { en: { mm: [Number(mm)] }, rotulos: { mm }, valores: { c1: a, c2: `${b} - (28 Sd)` } }; }),
    notas: ['La tabla publicada dice «mm²». Por el tamaño de las bandejas, las cifras son miles de mm².']
  },
  {
    id: '3.17.9.a', libro: 3, numeral: '3.17.9', paginas: [82], titulo: 'Distancias mínimas de seguridad de cercas eléctricas a circuitos de distribución',
    ejes: [{ clave: 'kV', nombre: 'Tensión de la red', unidad: 'kV' }], columnas: DISTANCIA,
    filas: [{ en: { kV: { hasta: 0.999 } }, rotulos: { kV: '< 1' }, valores: { m: '3' } }, { en: { kV: { desde: 1, hasta: 32.999 } }, rotulos: { kV: '> 1 y < 33' }, valores: { m: '4' } }, { en: { kV: { desde: 33 } }, rotulos: { kV: '≥33' }, valores: { m: '8' } }]
  },
  {
    id: '3.19.1.a', libro: 3, numeral: '3.19.1', paginas: [110, 111], titulo: 'Ancho de la zona de servidumbre de líneas de transmisión',
    ejes: [{ clave: 'estructura', nombre: 'Estructura', opciones: ops({ torres: 'Torres', postes: 'Postes' }) }, { clave: 'kV', nombre: 'Tensión', unidad: 'kV' }, { clave: 'circuitos', nombre: 'Circuitos', opciones: ops({ 1: 'un circuito', 2: 'dos circuitos' }) }], columnas: [col('m', 'Ancho mínimo', 'm')],
    filas: ([['ambas', [500, 400], '500 (2 Ctos.) 400 (2 Ctos.)', '2', '65'], ['ambas', [500, 400], '500 (1 Cto.) 400 (1 Cto.)', '1', '60'], ['ambas', [345, 300], '345 (2 Ctos.) 300 (2 Ctos.)', '2', '37'], ['ambas', [345, 300], '345 (1 Cto.) 300 (1 Cto.)', '1', '34'], ['torres', [220, 230, 200], '220/230 (2 Ctos.) 200 (2 Ctos.)', '2', '32'], ['torres', [220, 230, 200], '220/230 (1 Cto.) 200 (1 Cto.)', '1', '30'], ['postes', [220, 230, 200], '220/230 (2 Ctos.) 200 (2 Ctos.)', '2', '30'], ['postes', [220, 230, 200], '220/230 (1 Cto.) 200 (1 Cto.)', '1', '28'],
      ['torres', [110, 115], '110/115 (2 Ctos.)', '2', '20'], ['torres', [110, 115], '110/115 (1 Cto.)', '1', '20'], ['postes', [110, 115], '110/115 (2 Ctos.)', '2', '15'], ['postes', [110, 115], '110/115 (1 Cto.)', '1', '15'], ['ambas', [57.5, 66], '57,5/66 (1 o 2 Ctos.)', 'ambos', '15']] as [string, number[], string, string, string][]).flatMap(([e, kV, r, c, m]) => (e === 'ambas' ? ['torres', 'postes'] : [e]).flatMap((estructura) => (c === 'ambos' ? ['1', '2'] : [c]).map((circuitos) => ({ en: { estructura, kV, circuitos }, rotulos: { kV: r }, valores: { m } })))),
    notas: ['Con circuitos de diferente tensión en la misma estructura, manda el de mayor tensión.']
  },
  {
    id: '3.22.1.a', libro: 3, numeral: '3.22.1', paginas: [133], titulo: 'Distancias de seguridad entre el cerramiento y las partes energizadas de una subestación exterior',
    ejes: [TENSION], columnas: [col('m', 'Distancia «R»', 'm')], filas: deTension('0,151-7.2 = 3,0 · 13,8/13,2/11,4 = 3,1 · 34,5/44 = 3,2 · 66/57,5 = 3,5 · 115/110 = 4,0 · 230/220 = 4,7 · 500 = 5,3')
  },
  {
    id: '3.22.1.b', libro: 3, numeral: '3.22.1', paginas: [133], titulo: 'Distancia horizontal entre la pared y elementos energizados',
    ejes: [{ clave: 'V', nombre: 'Tensión a tierra', unidad: 'V' }], columnas: DISTANCIA,
    filas: ([['601 - 2.500', { desde: 601, hasta: 2500 }, '1,2'], ['2.501 - 9.000', { desde: 2501, hasta: 9000 }, '1,5'], ['9.001 - 25.000', { desde: 9001, hasta: 25000 }, '1,8'], ['25.001 - 75.000', { desde: 25001, hasta: 75000 }, '2,4'], ['Más de 75.000', { desde: 75001 }, '3']] as [string, Rango, string][]).map(([r, V, m]) => ({ en: { V }, rotulos: { V: r }, valores: { m } }))
  },
  {
    id: '3.22.1.c', libro: 3, numeral: '3.22.1', paginas: [135], titulo: 'Distancias de seguridad en el aire en subestaciones, según el BIL',
    ejes: [{ clave: 'bil', nombre: 'BIL de la subestación', unidad: 'kV' }], columnas: [col('iec', 'Distancia mínima según IEC', 'm'), col('basico', 'Valor básico', 'm'), col('conexiones', 'Circulación de personal bajo conexiones', 'm'), col('horizontal', 'Zona de trabajo, horizontal', 'm'), col('vertical', 'Zona de trabajo, vertical', 'm')],
    filas: ['60 0,09 0,10 (*) (*) (*)', '75 0,12 0,13 (*) (*) (*)', '95 0,16 0,18 (*) (*) (*)', '125 0,22 0,24 (*) (*) (*)', '170 0,32 0,35 (*) (*) (*)', '200 0,38 0,42 (*) (*) (*)', '250 0,48 0,53 (*) (*) (*)', '325 0,63 0,70 (*) (*) (*)', '380 0,75 0,83 3,08 (*) (*)', '450 0,90 1,00 3,25 (*) (*)', '550 1,10 1,21 3,46 2,96 (*)', '650 1,30 1,43 3,68 3,18 (*)', '750 1,50 1,65 3,9 3,40 2,90', '850 1,70 1,87 4,12 3,62 3,12', '950 1,90 2,09 4,34 3,84 3,34', '1.050 2,10 2,31 4,56 4,06 3,56', '1.175 2,35 2,59 4,84 4,34 3,84', '1.300 2,60 2,86 5,11 4,61 4,11', '1.425 2,85 3,02 5,27 4,77 4,27', '1.550 3,10 3,29 5,54 5,04 4,54'].map((r) => { const [bil, iec, basico, conexiones, horizontal, vertical] = r.split(' '); return { en: { bil: [Number(bil.replace('.', ''))] }, rotulos: { bil }, valores: { iec, basico, conexiones, horizontal, vertical } }; })
  },
  {
    id: '3.23.3.a', libro: 3, numeral: '3.23.3', paginas: [139], titulo: 'Requerimientos estructurales para la instalación de transformadores en subestaciones tipo poste',
    ejes: [{ clave: 'kVA', nombre: 'Potencia del transformador', unidad: 'kVA' }], columnas: [col('peso', 'Peso del transformador'), col('rotura', 'Carga de rotura del poste')],
    filas: [{ en: { kVA: { hasta: 112.5 } }, rotulos: { kVA: 'Menor o igual a 112,5 kVA' }, valores: { peso: 'Menor a 600 kgf', rotura: 'Mayor o igual a 510 kgf' } }, { en: { kVA: { desde: 112.501, hasta: 150 } }, rotulos: { kVA: 'Mayor a 112,5 kVA y menor o igual a 150 kVA' }, valores: { peso: 'Menor a 700 kgf', rotura: 'Mayor o igual a 750 kgf' } }, { en: { kVA: { desde: 150.001, hasta: 250 } }, rotulos: { kVA: 'Mayor a 150 kVA y menor o igual a 250 kVA' }, valores: { peso: 'Menor 800 kgf', rotura: 'Mayor o igual a 1.050 kgf' } }],
    notas: ['Es para un solo poste en área urbana. En zonas rurales, los transformadores de hasta 25 kVA van en postes de 510 kgf o más.', 'Los elementos de fijación deben soportar por lo menos 2,5 veces el peso del transformador.']
  },
  {
    id: '3.28.4.7.a', libro: 3, numeral: '3.28.4.7', paginas: [168], titulo: 'Límites de temperatura de las partes accesibles del equipo eléctrico',
    ejes: [{ clave: 'parte', nombre: 'Parte accesible', opciones: ops({ control: 'Elementos de control manual', tocar: 'Previstas para ser tocadas, más no destinadas a ser tomadas con la mano.', no: 'No destinadas a ser tocadas en servicio normal.' }) }, { clave: 'material', nombre: 'Material', opciones: ops({ metal: 'Metálicos', nometal: 'No metálicos' }) }], columnas: [col('C', 'Temperatura máxima', '°C')],
    filas: ([['control', '55', '65'], ['tocar', '70', '80'], ['no', '80', '90']]).flatMap(([parte, metal, nometal]) => [{ en: { parte, material: 'metal' }, valores: { C: metal } }, { en: { parte, material: 'nometal' }, valores: { C: nometal } }])
  }
];
