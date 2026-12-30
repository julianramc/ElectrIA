import type { PasoId } from '../orden/mapa';
import type { MainView } from '../views';

/** «¿Cómo hago…?»: lo que más se necesita, en dos o tres toques cada cosa, con el botón que lleva allá. Se escribe a mano con los nombres que se ven en la
 * pantalla; comoSeHace.test.ts revisa que cada pantalla exista y que cada paso tenga su ayuda. */

export type GrupoAyuda = PasoId | 'proyectos' | 'otras';
export interface Ayuda { id: string; grupo: GrupoAyuda; titulo: string; pasos: readonly string[]; vista: MainView; /** Otras palabras con que se busca. */ tambien?: string }
export const NOMBRE_GRUPO: Record<GrupoAyuda, string> = { proyectos: 'Proyectos', datos: 'Paso 1, Datos', cargas: 'Paso 2, Cargas', unifilar: 'Paso 3, Unifilar', revisar: 'Paso 4, Revisar', entregar: 'Paso 5, Entregar', otras: 'Otras cosas' };

export const AYUDAS: readonly Ayuda[] = [
  { id: 'nuevo', grupo: 'proyectos', titulo: 'Empezar un proyecto', vista: 'projects', tambien: 'crear nuevo casa local', pasos: ['En Proyectos, toca «Diseñar una instalación».', 'Escoge qué es, la tensión y el operador de red.', 'Al crearlo, abre donde se empieza a escribir.'] },
  { id: 'seguir', grupo: 'proyectos', titulo: 'Volver a un proyecto', vista: 'projects', tambien: 'abrir guardado lvds', pasos: ['Está en Mis proyectos. Abre en la pantalla donde ibas.', 'Si te mandaron un archivo .lvds, toca «Abrir archivo».'] },
  { id: 'llevar', grupo: 'proyectos', titulo: 'Pasarlo del celular al computador', vista: 'projects', tambien: 'copia archivo drive enviar compartir', pasos: ['En el menú ⋯ del proyecto, toca «Guardar como…» y déjalo en tu nube.', 'En el computador, toca «Abrir archivo» en Proyectos.'] },
  { id: 'respaldo', grupo: 'proyectos', titulo: 'Guardar todos los proyectos en un archivo', vista: 'projects', tambien: 'copia de seguridad cambiar de celular desinstalar', pasos: ['En el inicio, en «Mis proyectos», toca «Respaldo de todo» y después «Guardar respaldo».', 'Lleva tus proyectos, tus precios y tus plantillas. En otro equipo, o al reinstalar, ábrelo en el mismo sitio con «Escoger archivos».'] },

  { id: 'tension', grupo: 'datos', titulo: 'Cambiar la tensión o el operador de red', vista: 'datos', tambien: 'voltaje 120 208 240 480 epm essa', pasos: ['En Datos, escoge la tensión y el operador.', 'La app vuelve a escoger los breakers y los cables.'] },
  { id: 'trafo-red', grupo: 'datos', titulo: 'Decir qué transformador te alimenta', vista: 'datos', tambien: 'cortocircuito icc poste kva', pasos: ['En Datos, escógelo en «Transformador que te alimenta». Está en la placa del transformador del poste.', 'De él sale el cortocircuito, y con el cortocircuito, cuánto deben aguantar los breakers.'] },
  { id: 'limite', grupo: 'datos', titulo: 'Cambiar la temperatura o la caída máxima', vista: 'datos', tambien: 'ambiente regulación límite', pasos: ['Están en Datos, abajo.', 'Con más temperatura, el cable aguanta menos corriente.'] },

  { id: 'circuito', grupo: 'cargas', titulo: 'Agregar un circuito', vista: 'cargas', tambien: 'tomas luces ducha equipo', pasos: ['En Cargas, toca «Agregar circuito» y escoge qué alimenta.', 'Escribe cuántas salidas tiene, los vatios de cada una y los metros de cable.', 'La app pone el breaker, el cable, la tierra y la caída.'] },
  { id: 'por-que', grupo: 'cargas', titulo: 'Saber por qué lleva ese cable', vista: 'cargas', tambien: 'calibre explicación norma', pasos: ['Toca el circuito en la tabla.', 'Abre «Por qué este cable»: sale la cuenta, el calibre anterior y por qué no sirve.'] },
  { id: 'a-mano', grupo: 'cargas', titulo: 'Poner el breaker o el cable a mano', vista: 'cargas', tambien: 'fijar calibre manual automático', pasos: ['Toca el circuito y abre «Escoger breaker y cable a mano».', 'Si no cumple, sale en rojo.', 'Con «Que los escoja la app» vuelve a ser automático.'] },
  { id: 'balancear', grupo: 'cargas', titulo: 'Emparejar las fases', vista: 'cargas', tambien: 'balance desbalance repartir', pasos: ['El desbalance está abajo de la tabla; en el celular, arriba.', 'Toca «Balancear»: los circuitos cambian de puesto y de fase.'] },
  { id: 'tablero', grupo: 'cargas', titulo: 'Agregar otro tablero', vista: 'cargas', tambien: 'subtablero segundo piso', pasos: ['En Cargas, toca «+ Tablero».', 'Queda alimentado desde el primero. Los metros de su cable se escriben en el alimentador.'] },
  { id: 'tubo', grupo: 'cargas', titulo: 'Llevar varios circuitos por un tubo', vista: 'load-schedule', tambien: 'tubería compartida canalización agrupar conduit', pasos: ['En Cargas, abre «Tabla completa».', 'Baja hasta «Juntar circuitos en una tubería» y marca los que van juntos.', 'La app cuenta los conductores, sube los calibres que ya no alcanzan y escoge el tubo.'] },
  { id: 'demanda', grupo: 'cargas', titulo: 'Escoger cómo se calcula la demanda', vista: 'load-schedule', tambien: 'factor de demanda 220 curvas epm', pasos: ['En Cargas, abre «Tabla completa».', 'Baja hasta «Demanda del tablero» y escoge el método: NTC 2050 o las curvas de EPM.'] },

  { id: 'tocar', grupo: 'unifilar', titulo: 'Cambiar un tablero en el diagrama', vista: 'design', tambien: 'propiedades barraje', pasos: ['Toca el tablero en el diagrama.', 'Sus datos salen a la derecha, y en el celular, abajo.'] },
  { id: 'acometida', grupo: 'unifilar', titulo: 'Diseñar la acometida', vista: 'acometida', tambien: 'medidor caja epm', pasos: ['En Unifilar, abre «Acometida». Toma la demanda del proyecto.', 'Escribe los metros y si va aérea o subterránea.', 'Sale el cable, el breaker, el medidor, la caja y lo que se revisa en el sitio.'] },
  { id: 'tierra', grupo: 'unifilar', titulo: 'Calcular la puesta a tierra', vista: 'earthing', tambien: 'varilla malla resistividad', pasos: ['En Unifilar, abre «Puesta a tierra».', 'Escribe la resistividad del terreno, medida en el sitio, y cuántas varillas pones.', 'Dice la resistencia y si cumple el valor del RETIE.'] },
  { id: 'trafo', grupo: 'unifilar', titulo: 'Escoger un transformador', vista: 'transformador', tambien: 'media tensión fusible kva', pasos: ['En Unifilar, abre «Transformador».', 'Revisa la demanda y cuánto va a crecer.', 'El botón «Usar … en el proyecto» lo deja puesto.'] },
  { id: 'solar', grupo: 'unifilar', titulo: 'Poner paneles solares', vista: 'solar', tambien: 'inversor batería creg 174 fotovoltaico', pasos: ['En Unifilar, abre «Solar» y escoge la ciudad.', 'Escribe la potencia, el área del techo o la energía que quieres producir.', 'Sale el arreglo, la energía del año, las protecciones y el ahorro.'] },
  { id: 'red', grupo: 'unifilar', titulo: 'Diseñar una red de 13,2 kV', vista: 'red-aerea', tambien: 'postes retenidas vano', pasos: ['En Unifilar, abre «Red aérea».', 'Toca «Ver un ramal de ejemplo» para ver cómo se llena, o agrega el primer tramo.'] },

  { id: 'arreglar', grupo: 'revisar', titulo: 'Arreglar lo que no cumple', vista: 'revisar', tambien: 'errores rojo pendientes', pasos: ['Abre Revisar: están las cosas que no cumplen y las que faltan.', 'Cada una trae el botón que la arregla, o el que te lleva a donde se arregla.'] },
  { id: 'caida', grupo: 'revisar', titulo: 'Ver la caída de tensión por tramos', vista: 'voltage-drop', tambien: 'regulación acometida alimentador ramal', pasos: ['En Revisar, abre «Caída de tensión».', 'Escoge un circuito: sale cuánto cae en la acometida, en el alimentador y en el ramal, y el límite del RETIE.'] },
  { id: 'inspeccion', grupo: 'revisar', titulo: 'Revisar la obra antes del inspector', vista: 'preinspeccion', tambien: 'dictamen certificación lista', pasos: ['En Revisar, abre «Pre-inspección RETIE» y escoge el tipo de obra.', 'Marca cada punto en el sitio y ponle nota si hace falta.', 'Se guarda en PDF.'] },

  { id: 'memoria', grupo: 'entregar', titulo: 'Sacar la memoria de cálculo', vista: 'report', tambien: 'pdf word informe', pasos: ['En Entregar, abre «Memoria».', 'Quita los capítulos que no necesites.', 'Toca «Guardar en PDF» o «Guardar en Word».'] },
  { id: 'presupuesto', grupo: 'entregar', titulo: 'Hacer el presupuesto', vista: 'boq', tambien: 'precios materiales aiu iva cotización', pasos: ['En Entregar, abre «Presupuesto».', 'Toca «Usar precios de referencia» o escribe los tuyos.', 'Escribe la administración, los imprevistos y la utilidad, y guárdalo en Excel o PDF.'] },
  { id: 'planos', grupo: 'entregar', titulo: 'Sacar el unifilar en un plano', vista: 'drawings', tambien: 'rótulo dxf autocad planchas hojas', pasos: ['En Entregar, abre «Planos» y toca «Crear hojas».', '«Exportar el juego» lo saca en PDF. En «Más exportaciones» está el DXF.'] },

  { id: 'instalar', grupo: 'otras', titulo: 'Ver cómo se instala algo', vista: 'guias', tambien: 'toma suiche conmutable ducha motor 3d', pasos: ['En Instalar, escoge la guía: trae materiales, pasos y el esquema en 3D.', 'También se abre desde un circuito, con «Cómo se instala».'] },
  { id: 'cuenta', grupo: 'otras', titulo: 'Sacar una cuenta sin abrir un proyecto', vista: 'calculators', tambien: 'ley de ohm calibre tubería motor luxes', pasos: ['En Calcular está cada cuenta con sus pasos y su norma.'] },
  { id: 'retie', grupo: 'otras', titulo: 'Buscar algo en el RETIE', vista: 'consulta', tambien: 'norma artículo numeral', pasos: ['En RETIE, pregunta con tus palabras.', 'Sale el párrafo con su numeral. Tócalo para abrir el artículo completo.'] },
  { id: 'plano-arq', grupo: 'otras', titulo: 'Trabajar sobre el plano del arquitecto', vista: 'cad', tambien: 'dwg dxf autocad medir luminarias', pasos: ['En «Más herramientas», abre «Planos CAD» y carga el DWG o el DXF.', 'Ahí se ubican las salidas, se miden los recorridos y se iluminan los cuartos.'] },
  { id: 'cinta', grupo: 'otras', titulo: 'Volver a ver la cinta con todo', vista: 'mas', tambien: 'antes completa iec avanzado', pasos: ['En Ajustes, abre Apariencia y cambia «Orden de la app».', 'Los proyectos con normas IEC siempre abren con la cinta.'] }
];

/** Qué es cada cosa de la tabla de Cargas. */
export const CAMPOS_CARGAS: readonly [string, string][] = [
  ['Un circuito por fila', 'Es lo que protege un solo breaker: las luces de una zona, unas tomas o un equipo grande.'], ['Salidas y vatios', 'Cuántas luces, tomas o equipos tiene y cuántos vatios gasta cada uno. Los de un equipo están en su placa.'],
  ['El largo', 'Los metros de cable desde el tablero hasta la última salida, por donde va el tubo y no en línea recta.'], ['Lo que pone la app', 'El breaker, el cable, la tierra y la caída. Si cambias un vatio o un metro, los vuelve a escoger.'],
  ['El estado', 'Cumple: no hay nada que hacer. Revisar: falta un dato. No cumple: abre la fila, dice qué pasa y casi siempre trae el arreglo.'], ['Desbalance', 'Qué tan distinta es la carga de una fase y otra. Con «Balancear» se emparejan.']
];

const sinTildes = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function buscarAyuda(texto: string): Ayuda[] {
  const palabras = sinTildes(texto).split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !['como', 'para', 'una', 'uno', 'los', 'las', 'del', 'hago', 'hacer', 'que', 'con'].includes(x));
  if (!palabras.length) return [...AYUDAS];
  // Primero las que lo dicen en el título o en sus otras palabras; después, las que solo lo nombran en un paso.
  const puesto = (a: Ayuda) => { const cabeza = sinTildes(`${a.titulo} ${a.tambien ?? ''}`), todo = `${cabeza} ${sinTildes(a.pasos.join(' '))}`; return palabras.every((x) => cabeza.includes(x)) ? 0 : palabras.every((x) => todo.includes(x)) ? 1 : 2; };
  return AYUDAS.filter((a) => puesto(a) < 2).sort((a, b) => puesto(a) - puesto(b));
}
