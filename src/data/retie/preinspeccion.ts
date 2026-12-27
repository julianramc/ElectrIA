/** Lo que conviene mirar en la obra antes de llamar al inspector. Son frases propias, no el texto de la norma: cada una lleva el numeral del RETIE
 * donde está lo que pide. No es el formato del dictamen (L4, 4.3.7) ni lo imita. */

/** Una obra puede ser de varios tipos: una casa con paneles es vivienda y solar. */
export type TipoObra = 'vivienda' | 'comercial' | 'solar' | 'mt';
export const TIPOS_OBRA: readonly { id: TipoObra; texto: string }[] = [
  { id: 'vivienda', texto: 'Vivienda' }, { id: 'comercial', texto: 'Comercio, oficina u otro' }, { id: 'solar', texto: 'Paneles solares' }, { id: 'mt', texto: 'Media tensión' }
];

export type GrupoInspeccion = 'papeles' | 'acometida' | 'tableros' | 'conductores' | 'salidas' | 'humedas' | 'tierra' | 'solar' | 'mt' | 'pruebas';
export const GRUPOS_INSPECCION: Record<GrupoInspeccion, string> = {
  papeles: 'Documentos', acometida: 'Acometida', tableros: 'Tableros', conductores: 'Conductores y tubería', salidas: 'Cajas, tomas y suiches', humedas: 'Baños, cocina y zonas húmedas',
  tierra: 'Puesta a tierra', solar: 'Sistema solar', mt: 'Media tensión y transformador', pruebas: 'Pruebas antes de energizar'
};

export interface ItemInspeccion {
  /** No se cambia: es la clave con la que se guarda en el proyecto. */
  id: string;
  grupo: GrupoInspeccion;
  tipos: readonly TipoObra[];
  texto: string;
  libro: 3 | 4;
  numeral: string;
  literal?: string;
  /** Solo sale si el proyecto tiene batería. */
  bateria?: true;
}

const USO = ['vivienda', 'comercial'] as const, TODOS = ['vivienda', 'comercial', 'solar', 'mt'] as const;
type Resto = Partial<Pick<ItemInspeccion, 'literal' | 'libro' | 'bateria'>>;
const grupo = (g: GrupoInspeccion, base: readonly TipoObra[]) => (id: string, texto: string, numeral: string, literal?: string, x: Resto & { tipos?: readonly TipoObra[] } = {}): ItemInspeccion =>
  ({ id, grupo: g, tipos: base, texto, libro: 3, numeral, ...(literal ? { literal } : {}), ...x });
const P = grupo('papeles', TODOS), A = grupo('acometida', USO), T = grupo('tableros', USO), C = grupo('conductores', USO), S = grupo('salidas', USO), H = grupo('humedas', USO), G = grupo('tierra', TODOS), F = grupo('solar', ['solar']), M = grupo('mt', ['mt']), E = grupo('pruebas', TODOS);

export const ITEMS_INSPECCION: readonly ItemInspeccion[] = [
  P('declaracion', 'La declaración de cumplimiento está firmada por quien construyó la instalación.', '3.1.1.1', 'a'),
  P('diseno', 'Hay un diseño firmado, o un esquema constructivo si la instalación es básica y pequeña.', '3.3.1'),
  P('dictamen', 'Si la instalación necesita dictamen, ya está contratado el organismo de inspección.', '4.3.2.1', undefined, { libro: 4 }),
  P('certificados', 'Están los certificados de producto de cables, tableros, interruptores, tomas y tubería.', '4.3.6.2', undefined, { libro: 4 }),
  P('rayos', 'Está la evaluación del riesgo por rayos.', '3.13.1.1'),

  A('propia', 'Cada inmueble tiene su propia acometida, su medidor y su protección. No comparte neutro ni tierra con otro.', '3.26', 'j'),
  A('caida', 'La caída no pasa del 3 % en la acometida ni del 5 % en alimentadores y ramales.', '3.26', 'f'),
  A('antifraude', 'El cable aéreo es concéntrico o trenzado: 8 AWG o más en cobre, 6 AWG o más en aluminio.', '3.26', 'd'),
  A('capacete', 'El tubo de entrada tiene capacete, y el agua lluvia no baja por el cable hasta el medidor.', '3.26', 'b y h'),
  A('fachada', 'En la fachada el cable va en tubería, o es concéntrico con cubierta XLPE o HDPE.', '3.26', 'g'),
  A('cruce', 'Si la acometida cruza una vía con carros, queda a 5,5 m o más.', '3.26', 'a'),

  T('acceso', 'Se llega al tablero sin mover nada, y su puerta abre a 90°.', '3.17.8', 'r'),
  T('espacio', 'Al frente quedan libres 0,9 m de fondo, 0,76 m de ancho y 2 m de alto, para tableros de hasta 150 V a tierra.', '3.4', 'e'),
  T('escalera', 'El tablero no está en la pared junto a los peldaños de una escalera.', '3.17.8', 'v'),
  T('tapa', 'El tablero tiene su tapa y no deja partes con tensión al alcance de la mano.', '3.17.19', 'e'),
  T('rotulo', 'Cada circuito está identificado en el tablero, a la vista.', '3.17.8', 'w'),
  T('unifilar', 'El tablero tiene pegado su unifilar y la placa con tensión, corriente y fases.', '3.17.8', 's'),
  T('interruptores', 'Ningún interruptor pasa de la corriente que aguanta su cable.', '3.27.3', 'c'),
  T('ruptura', 'Los interruptores aguantan el cortocircuito que puede haber en su tablero.', '3.17.19'),
  T('coordinacion', 'Los interruptores en serie están coordinados: ante una falla abre el más cercano.', '3.8.1', 'a'),
  T('nuevos', 'Los interruptores son nuevos, no sacados de otra instalación.', '3.17.19', 'c'),
  T('neutro', 'Cada neutro entra solo a su borne.', '3.17.8', 'aa'),
  T('altura', 'La palanca más alta queda a 2 m del piso o menos.', '3.17.19', 'g'),

  C('colores', 'Los conductores tienen el color de la norma: neutro blanco, tierra verde o desnuda y las fases según la tensión.', '3.5'),
  C('cobre', 'Los circuitos ramales son de cobre.', '3.17.13', 'l', { tipos: ['vivienda'] }),
  C('cableados', 'De 8 AWG en adelante los conductores son cables, no alambres.', '3.17.13', 'g'),
  C('empalmes', 'Los empalmes quedan dentro de cajas que se pueden abrir, con conectores certificados.', '3.17.13', 'd'),
  C('llenado', 'Ninguna tubería lleva más conductores de los permitidos.', '3.17.13', 'e'),
  C('franjas', 'La tubería a la vista tiene franjas naranjas de 10 cm.', '3.17.6.1', 'a'),
  C('soportes', 'La tubería plástica tiene soportes cada 1,2 m si es de hasta 19 mm, y cada 1,5 m entre 25 y 51 mm.', '3.17.6.6', 'c'),
  C('liviana', 'La tubería plástica liviana está embebida. No queda a la vista ni en cielo falso.', '3.17.6.6', 'f'),
  C('halogenos', 'Si el sitio reúne mucha gente, el cable es libre de halógenos y da poco humo.', '3.17.13', 'i', { tipos: ['comercial'] }),

  S('cajas', 'Las cajas están limpias, sin aberturas destapadas, y las metálicas están conectadas a tierra.', '3.17.5', 'a, f y h'),
  S('luminarias', 'Las cajas para luminarias son las de ese uso, no rectangulares.', '3.17.5', 'b'),
  S('intemperie', 'Los tomas donde llueve o salpica agua tienen tapa protectora.', '3.17.10', 'c'),
  S('polaridad', 'En los tomas horizontales, el contacto de arriba es el neutro.', '3.17.10', 'f'),
  S('ninos', 'Donde hay siempre niños menores de siete años, los tomas están protegidos.', '3.17.10', 'e'),
  S('tomas', 'Cada espacio tiene los tomas que pide la norma. En un cuarto de 9 m² o menos sirven dos dobles, en paredes opuestas.', '3.28.1', 'o', { tipos: ['vivienda'] }),

  H('gfci', 'Los tomas de baños, cocina, lavadero y exteriores tienen GFCI o diferencial, y dispara al probarlo.', '3.28.1', 'g y h'),
  H('ducha', 'La ducha eléctrica tiene un circuito solo para ella, sin derivaciones y con su tierra.', '3.17.15', 'b, d y h', { tipos: ['vivienda'] }),
  H('conector', 'La ducha está conectada con conector a prueba de agua, no con cinta.', '3.17.15', 'f', { tipos: ['vivienda'] }),
  H('altitud', 'Por encima de 1.500 m sobre el nivel del mar hay un circuito para ducha, o se ve otro medio de calentar el agua.', '3.28.1', 'm', { tipos: ['vivienda'] }),
  H('suiches', 'No hay suiches dentro de la ducha ni, en el lavamanos, a menos de 80 cm de su puerta.', '3.28.1', 'j'),
  H('estufa', 'Los circuitos de la cocina dan para al menos una estufa eléctrica.', '3.28.1', 'n', { tipos: ['vivienda'] }),

  G('electrodo', 'El electrodo tiene caja de inspección de 30 × 30 cm o más, con tapa que se quita.', '3.12.1', 'd'),
  G('union', 'La unión con el electrodo es soldadura exotérmica o un conector certificado para enterrar.', '3.12.1', 'c'),
  G('conductor', 'El conductor que va al electrodo tiene el calibre del diseño.', '3.12.2.2'),
  G('equipos', 'La tierra de equipos va por la misma tubería que las fases y llega a cada toma, caja y carcasa.', '3.12.2.3', 'd'),
  G('puente', 'Neutro y tierra se unen solo en el primer medio de desconexión. De ahí en adelante van separados.', '3.25', undefined, { tipos: USO }),
  G('unidas', 'Si hay varias puestas a tierra en el edificio, están unidas entre sí.', '3.12.1', 'e'),

  F('placa', 'Junto a la desconexión hay una placa que avisa del sistema solar, con sus tensiones, corrientes y potencia.', '3.17.23', 'a'),
  F('avisos', 'Las tuberías y cajas de continua dicen que son una fuente fotovoltaica.', '3.17.23', 'b'),
  F('desconexion', 'Hay un medio de desconexión del sistema solar en un lugar fácil de alcanzar.', '3.17.23', 'c'),
  F('conectores', 'Los paneles se unen con conectores tipo MC4 o equivalentes, con seguro y a prueba de agua.', '3.17.23', 'g'),
  F('aparte', 'Los cables de los paneles no comparten tubería ni caja con otros circuitos.', '3.17.23', 'j'),
  F('metalica', 'Dentro del edificio, la continua va en canalización metálica hasta la primera desconexión.', '3.17.23', 'l'),
  F('marcos', 'Los marcos, la estructura y los gabinetes están conectados a tierra en cobre.', '3.17.21', 'g y h'),
  F('arco', 'Con 80 V o más en continua hay protección contra arco, en el inversor o aparte.', '3.17.23', 'q'),
  F('falla', 'El lado de continua tiene protección contra falla a tierra, en el inversor o aparte.', '3.17.23', 'u'),
  F('isla', 'Si se va la red, el inversor deja de entregar en 2 segundos o menos.', '3.17.21', 'j'),
  F('caidaInversor', 'La caída entre el inversor y el punto de conexión no pasa del 3 %.', '3.17.21', 'd'),
  F('aprobada', 'La potencia instalada no pasa de la que aprobó el operador de red.', '3.18.2', 'b'),
  F('modulos', 'No hay módulos rotos, y los de un mismo arreglo son del mismo modelo.', '3.17.23', 'n y s'),
  F('acceso-techo', 'Hay por dónde llegar y caminar con seguridad para el mantenimiento.', '3.17.23', 'o'),
  F('bateria', 'La batería tiene desconexión a la vista, rotulada con su tensión y su corriente de cortocircuito.', '3.17.3', 'c', { bateria: true }),
  F('bateriaGrande', 'Si la batería pasa del umbral de su tecnología, cumple los requisitos de protección contra incendio.', '3.17.3', 'f', { bateria: true }),

  M('muros', 'La red de 13,2 kV pasa a 2,3 m o más de muros, balcones y ventanas.', '3.10.1'),
  M('vias', 'Sobre calles y zonas peatonales, la red de 13,2 kV queda a 5,6 m o más.', '3.10.2'),
  M('enterrado', 'Los postes están enterrados 60 cm más el 10 % de su longitud.', '3.20.4', 'l'),
  M('tierraPoste', 'Los postes de concreto y las estructuras metálicas tienen puesta a tierra.', '3.20.4', 'k'),
  M('cargaPoste', 'El poste del transformador tiene la carga de rotura que pide su potencia.', '3.23.3', 'a y c'),
  M('dps', 'El transformador en poste tiene protección contra sobrecorriente y DPS en el primario, cerca de los bujes.', '3.23.3', 'e y f'),
  M('proteccionTrafo', 'La protección del primario es la que da la coordinación.', '3.17.28', 'i'),
  M('neutroTrafo', 'El neutro y la carcasa del transformador están conectados sólidamente a tierra.', '3.23.3', 'g'),
  M('puerta', 'La puerta del cuarto deja 90 cm libres o más, abre hacia afuera y tiene cerradura antipánico.', '3.4', 'c y d'),
  M('barreras', 'Nadie sin autorización alcanza partes con tensión, ni con la mano ni metiendo objetos.', '3.23.2.1', 'c'),
  M('ventilacion', 'La subestación interior tiene ventilación calculada, y nada que se queme cerca de los equipos.', '3.23.2.1', 'd y m'),
  M('boveda', 'Si el transformador está en una bóveda dentro del edificio, la puerta es cortafuego.', '3.17.24'),
  M('pedestal', 'En un transformador de pedestal, el lado de media solo abre después del de baja.', '3.23.4', 'b'),

  E('resistencia', 'La resistencia de la puesta a tierra está medida, y el valor está dentro de lo que pide el diseño.', '3.12.4.2'),
  E('aislamiento', 'El aislamiento está medido con 500 V en continua o más, y da 1.000 Ω por voltio o más.', '3.17.8', 'n', { tipos: USO }),
  E('torques', 'Los tornillos de los tableros tienen el par de apriete del fabricante.', '3.17.8', 'f y n', { tipos: USO })
];
