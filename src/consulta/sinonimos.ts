/** Cómo se dice en la obra lo que la norma llama de otra manera. A la izquierda lo que escribe la persona; a la derecha lo que dice el
 * RETIE. Un grupo sirve en un solo sentido, y una expresión de varias palabras cuenta cuando están todas.
 * No lleva palabras de una pregunta en particular: solo vocabulario del oficio en Colombia. */
export const SINONIMOS: readonly (readonly [string, readonly string[]])[] = [
  // Expresiones: se cambian por lo que dice la norma antes de buscar
  ['no les aplica', ['exclusiones excepciones']], ['no le aplica', ['exclusiones excepciones']], ['no aplica', ['exclusiones excepciones']], ['no aplican', ['exclusiones excepciones']], ['no cumplo', ['incumplimiento']], ['no cumple', ['incumplimiento']],
  ['no cumplir', ['incumplimiento']], ['se va la luz', ['corte de energía']], ['se fue la luz', ['corte de energía']], ['carro electrico', ['vehículo eléctrico']], ['linea viva', ['trabajo con tensión energizado']], ['polo a tierra', ['polo a tierra']],
  ['cuanto vale', ['precio']], ['cuanto cuesta', ['precio']], ['cuanto cobra', ['precio']], ['cuanto cobran', ['precio']], ['cuanto gana', ['salario']], ['que marca', ['marca comercial recomendada']],
  // Aparatos
  ['breaker', ['interruptor automático']], ['breakers', ['interruptor automático']], ['taco', ['interruptor automático']], ['totalizador', ['interruptor automático', 'tablero general']],
  ['termomagnético', ['interruptor automático']], ['suiche', ['interruptor manual', 'interruptor']], ['swiche', ['interruptor manual', 'interruptor']], ['switch', ['interruptor']],
  ['apagador', ['interruptor manual']], ['toma', ['tomacorriente']], ['tomas', ['tomacorriente']], ['enchufe', ['tomacorriente', 'clavija']], ['plafón', ['portalámparas']],
  ['roseta', ['portalámparas']], ['bombillo', ['lámpara', 'portalámparas']], ['bombilla', ['lámpara', 'portalámparas']], ['lámpara', ['luminaria', 'alumbrado', 'portalámparas']],
  ['luces', ['alumbrado', 'luminaria', 'iluminación']], ['gfci', ['falla a tierra', 'diferencial']], ['diferencial', ['falla a tierra', 'fuga a tierra']], ['supresor', ['dps', 'sobretensión']],
  ['descargador', ['dps', 'sobretensión']], ['dps', ['sobretensión']], ['planta', ['fuente alterna', 'grupo electrógeno', 'generador', 'emergencia']], ['ups', ['potencia ininterrumpida']],
  ['transfer', ['transferencia']], ['trafo', ['transformador']], ['contador', ['medidor']], ['caja', ['tablero', 'encerramiento']], ['breakera', ['tablero']], ['tablero', ['panel']],
  ['calentador', ['ducha', 'calentador de paso']], ['ducha', ['calentador de paso']], ['extensión', ['multitoma']], ['multitoma', ['extensión']], ['bomba', ['electrobomba']],
  ['ascensor', ['elevador']], ['pararrayos', ['terminales de captación', 'rayos']], ['rayo', ['descarga atmosférica']], ['rayos', ['descargas atmosféricas']],
  ['panel', ['fotovoltaico', 'módulo']], ['paneles', ['fotovoltaico', 'módulo']], ['solar', ['fotovoltaico']], ['solares', ['fotovoltaico']], ['batería', ['acumulación', 'acumulador']],
  ['carro', ['vehículo']], ['carros', ['vehículo']], ['moto', ['vehículo']], ['cargador', ['recarga']],
  // Cables y tubería
  ['cable', ['conductor']], ['cables', ['conductor']], ['alambre', ['conductor']], ['cableado', ['alambrado', 'conductor']], ['alambrar', ['alambrado']], ['hilo', ['conductor']],
  ['calibre', ['sección', 'awg']], ['grosor', ['calibre', 'espesor']], ['grueso', ['calibre', 'espesor', 'sección', 'dimensionar']], ['tubo', ['tubería', 'canalización', 'conduit']], ['tubos', ['tubería', 'canalización', 'conduit']],
  ['tubería', ['canalización', 'tubo']], ['ducto', ['canalización']], ['canaleta', ['canal', 'canalización']], ['bandeja', ['bandeja portacables']], ['pvc', ['no metálica']],
  ['empalme', ['unión']], ['empalmar', ['empalme', 'unión']], ['pelado', ['desnudo', 'expuesto']], ['forro', ['aislamiento']], ['cinta', ['cinta aislante']],
  ['empotrado', ['embebido', 'oculto']], ['escondido', ['oculto', 'embebido']], ['enterrar', ['subterráneo', 'enterramiento', 'enterrado']], ['enterrado', ['subterráneo', 'enterramiento']],
  ['destapado', ['abierto', 'expuesto']], ['acostado', ['horizontal']], ['parado', ['vertical']], ['colgar', ['soporte', 'montaje', 'instalación']], ['sujetar', ['soporte']], ['sujeta', ['soporte']], ['amarrar', ['soporte', 'sujeción']],
  ['curva', ['curvatura', 'radio']], ['herraje', ['elementos de fijación', 'sujeción']], ['tornillo', ['borne', 'terminal']], ['gas', ['otro servicio']],
  // Tierra
  ['aterrizar', ['puesta a tierra', 'conectar a tierra']], ['aterrizado', ['puesta a tierra', 'conectado a tierra']], ['aterrizan', ['puesta a tierra', 'conectar a tierra']], ['tierra', ['puesta a tierra']],
  ['varilla', ['electrodo']], ['cooperweld', ['varilla recubrimiento cobre', 'electrodo']], ['copperweld', ['varilla recubrimiento cobre', 'electrodo']], ['malla', ['puesta a tierra']],
  ['telurómetro', ['medición resistencia', 'caída de potencial']], ['terreno', ['suelo']], ['suelo', ['terreno']], ['micras', ['recubrimiento']],
  // Redes
  ['red', ['línea', 'distribución']], ['línea', ['red', 'conductor']], ['cuerda', ['conductor', 'línea']], ['cuerdas', ['conductor', 'línea']], ['poste', ['estructura de soporte', 'apoyo']],
  ['templete', ['retenida', 'cable de guarda']], ['retenida', ['templete']], ['servidumbre', ['derecho de vía']], ['calle', ['vía', 'carretera']], ['carretera', ['vía']], ['ventana', ['balcón', 'construcción', 'muro']],
  ['balcón', ['ventana', 'construcción']], ['fachada', ['muro', 'construcción']], ['techo', ['cielo', 'cubierta']], ['río', ['agua']], ['árbol', ['vegetación', 'poda']], ['árboles', ['vegetación', 'poda']],
  ['cerca', ['cercanía']], ['concertina', ['cercas de púas']], ['acometida', ['alimentador']], ['viva', ['energizada', 'con tensión']], ['vivo', ['energizado', 'con tensión']], ['desenergizada', ['sin tensión', 'corte']],
  ['desenergizado', ['sin tensión', 'corte']],
  // Lugares y personas
  ['casa', ['vivienda', 'residencial']], ['casas', ['vivienda', 'residencial']], ['apartamento', ['vivienda', 'residencial']], ['apartamentos', ['vivienda', 'multifamiliar']], ['habitación', ['dormitorio']], ['cuarto', ['espacio']],
  ['pieza', ['dormitorio']], ['alcoba', ['dormitorio']], ['baño', ['ducha', 'bañera']], ['edificio', ['edificación', 'uso final']], ['edificios', ['edificación', 'uso final']], ['bodega', ['industrial', 'comercial']], ['local', ['comercial']],
  ['fábrica', ['industrial']], ['finca', ['rural', 'agrícola']], ['hospital', ['asistencia médica']], ['clínica', ['asistencia médica']], ['consultorio', ['asistencia médica']], ['colegio', ['enseñanza', 'centros educativos']],
  ['jardín', ['niños']], ['guardería', ['niños']], ['niño', ['niños']], ['teatro', ['reuniones públicas', 'concentración de personas']], ['iglesia', ['reuniones públicas', 'concentración de personas']], ['gente', ['personas', 'concentración de personas']], ['gasolinera', ['clasificado peligroso']],
  ['obra', ['construcción']], ['obras', ['construcción', 'instalaciones']], ['jacuzzi', ['bañera', 'piscina']], ['electricista', ['persona competente', 'técnico electricista', 'competente']], ['ingeniero', ['persona competente', 'competente']],
  ['ayudante', ['ayudantes de electricidad']], ['dueño', ['propietario', 'tenedor']], ['trabajador', ['operario', 'trabajo']], ['alguien', ['persona']],
  // Qué se hace y qué pasa
  ['provisional', ['instalación provisional', 'temporal']], ['permiso', ['licencia']], ['certificar', ['certificación', 'dictamen de inspección']], ['certificado', ['certificación']], ['certificación', ['dictamen de inspección']],
  ['dictamen', ['certificación plena', 'inspección']], ['visita', ['inspección']], ['revisar', ['inspección', 'revisión', 'mantenimiento']], ['revisión', ['inspección', 'mantenimiento']], ['renovar', ['revisión', 'revalidar']], ['volver', ['revisión', 'revalidar']], ['multa', ['sanción']], ['multan', ['sanción']],
  ['sanciona', ['sancionatorio']], ['firmar', ['suscribir', 'suscrito']], ['firma', ['suscribir', 'suscrito']], ['papeles', ['documentos', 'declaración de cumplimiento']], ['reutilizar', ['usado', 'reutilizado', 'remanufacturado']], ['usado', ['reutilizado', 'remanufacturado']], ['segunda', ['reutilizado', 'remanufacturado']],
  ['letrero', ['placa', 'aviso', 'señal', 'marcación', 'anuncio']], ['aviso', ['placa', 'advertencia', 'marcación', 'señal']], ['etiqueta', ['marcación', 'rótulo']], ['pintar', ['marcación', 'color']], ['marcado', ['marcación']], ['marca', ['marcación']], ['datos', ['información']],
  ['palanca', ['accionamiento', 'maniobra']], ['prender', ['encendido', 'energizar']], ['apagar', ['desconexión', 'apagado']], ['arrancar', ['entrar en operación', 'arranque']], ['arranca', ['entrar en operación', 'arranque']], ['respaldo', ['emergencia', 'respaldo de energía']],
  ['corrientazo', ['choque eléctrico', 'electrocución']], ['electrocuta', ['accidente', 'electrocución']], ['electrocutar', ['electrocución', 'accidente']], ['accidenta', ['accidente']], ['avisar', ['comunicar', 'notificación', 'reportar']], ['avisa', ['comunicar', 'notificación', 'reportar']],
  ['chispa', ['arco eléctrico']], ['corto', ['cortocircuito']], ['quemar', ['incendio', 'quemadura']], ['incendio', ['fuego']], ['regulación', ['caída de tensión']], ['voltaje', ['tensión']], ['voltajes', ['tensión']],
  ['amperaje', ['corriente']], ['luz', ['energía eléctrica', 'servicio de energía']], ['potencia', ['capacidad instalable', 'carga']], ['carga', ['capacidad instalable']], ['armónicos', ['cargas no lineales']],
  ['económico', ['económico pérdidas']], ['separación', ['distancia']], ['separar', ['distancia', 'separación']], ['lejos', ['distancia']], ['cerquita', ['distancia']], ['acercar', ['acercamiento', 'distancia mínima de seguridad']], ['altura', ['distancia vertical']], ['tamaño', ['dimensiones', 'dimensión']],
  ['largo', ['longitud']], ['ancho', ['anchura']], ['profundidad', ['enterramiento']], ['peso', ['peso kgf']], ['resistencia', ['rotura']], ['prohibido', ['no se permite', 'prohibición']], ['obligatorio', ['debe']], ['internet', ['comunicaciones', 'otros usos']], ['teléfono', ['comunicaciones', 'otros usos']],
  ['estudio', ['evaluación', 'análisis']], ['analizar', ['evaluación', 'análisis']], ['pasos', ['procedimiento', 'reglas']], ['construir', ['construcción', 'edificación']], ['construye', ['constructor', 'construcción']], ['señal', ['señalización']], ['triangular', ['triángulo', 'advertencia']], ['unir', ['conectar', 'unión']], ['combinar', ['combinado']], ['nuevo', ['construcción nueva']], ['nueva', ['construcción nueva']], ['pequeña', ['área menor']], ['pequeño', ['área menor']]
];
