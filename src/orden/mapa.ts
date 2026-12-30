import type { Project } from '../types';
import type { MainView } from '../views';

/** Dónde queda cada pantalla en el orden de cinco pasos. Es la única lista: de aquí salen la barra de la izquierda (abajo en el celular), el camino del
 * proyecto, las pestañas de cada paso y «Más herramientas», y mapa.test.ts revisa que cada pantalla esté en un solo sitio. No borra nada: la cinta
 * completa sigue en Ajustes y es la que usan los proyectos IEC. */

export type LugarId = 'proyectos' | 'instalar' | 'calcular' | 'retie' | 'aprender';
export interface Lugar { id: LugarId; nombre: string; vista: MainView }
/** Los cinco sitios fijos de la app. No dependen del proyecto abierto. */
export const LUGARES: readonly Lugar[] = [
  { id: 'proyectos', nombre: 'Proyectos', vista: 'projects' },
  { id: 'instalar', nombre: 'Instalar', vista: 'guias' },
  { id: 'calcular', nombre: 'Calcular', vista: 'calculators' },
  { id: 'retie', nombre: 'RETIE', vista: 'consulta' },
  { id: 'aprender', nombre: 'Aprender', vista: 'help' }
];

export type PasoId = 'datos' | 'cargas' | 'unifilar' | 'revisar' | 'entregar';
export interface Pestana { vista: MainView; nombre: string }
export interface Paso { id: PasoId; numero: number; nombre: string; /** Qué se hace ahí, en una frase. */ paraQue: string; /** La primera es la que abre el paso. */ pestanas: readonly Pestana[] }
/** El camino de un proyecto, en el orden en que se hace. */
export const PASOS: readonly Paso[] = [
  { id: 'datos', numero: 1, nombre: 'Datos', paraQue: 'Nombre, tensión y operador de red.', pestanas: [{ vista: 'datos', nombre: 'Datos' }] },
  {
    id: 'cargas', numero: 2, nombre: 'Cargas', paraQue: 'Los circuitos de cada tablero. La app pone breaker, cable y caída.',
    pestanas: [{ vista: 'cargas', nombre: 'Circuitos' }, { vista: 'load-schedule', nombre: 'Tabla completa' }]
  },
  {
    id: 'unifilar', numero: 3, nombre: 'Unifilar', paraQue: 'El diagrama y lo que lo alimenta: acometida, tierra, transformador y solar.',
    pestanas: [
      { vista: 'design', nombre: 'Unifilar' }, { vista: 'acometida', nombre: 'Acometida' }, { vista: 'earthing', nombre: 'Puesta a tierra' },
      { vista: 'transformador', nombre: 'Transformador' }, { vista: 'solar', nombre: 'Solar' }, { vista: 'red-aerea', nombre: 'Red aérea' }
    ]
  },
  {
    id: 'revisar', numero: 4, nombre: 'Revisar', paraQue: 'Lo que no cumple, y dónde se arregla.',
    pestanas: [
      { vista: 'revisar', nombre: 'Por revisar' }, { vista: 'voltage-drop', nombre: 'Caída de tensión' }, { vista: 'selection', nombre: 'Cables y breakers' },
      { vista: 'coordination', nombre: 'Protecciones' }, { vista: 'preinspeccion', nombre: 'Pre-inspección RETIE' }
    ]
  },
  {
    id: 'entregar', numero: 5, nombre: 'Entregar', paraQue: 'Memoria, presupuesto y planos.',
    pestanas: [
      { vista: 'entregar', nombre: 'Entregar' }, { vista: 'report', nombre: 'Memoria' }, { vista: 'boq', nombre: 'Presupuesto' }, { vista: 'drawings', nombre: 'Planos' },
      { vista: 'cable-schedule', nombre: 'Lista de cables' }, { vista: 'export-centre', nombre: 'Todos los PDF' }
    ]
  }
];

export interface Herramienta extends Pestana { paraQue: string; /** Otras palabras con que se busca. */ tambien?: string }
export interface Grupo { nombre: string; herramientas: readonly Herramienta[] }
/** Lo que no hace falta en un proyecto corriente. Se abre desde «Más herramientas». */
export const MAS: readonly Grupo[] = [
  {
    nombre: 'Edificios grandes', herramientas: [
      { vista: 'building', nombre: 'Edificio', paraQue: 'Pisos, áreas y cuartos', tambien: 'niveles apartamentos torre' },
      { vista: 'load-assessment', nombre: 'Demanda por área', paraQue: 'La carga antes de tener circuitos', tambien: 'evaluación de carga anteproyecto metros cuadrados' },
      { vista: 'space-planning', nombre: 'Reparto de espacios', paraQue: 'De las áreas a los tableros y transformadores', tambien: 'planeación densidad' },
      { vista: 'panels', nombre: 'Muchos tableros a la vez', paraQue: 'Crearlos por piso y decir quién alimenta a quién', tambien: 'jerarquía subtableros' },
      { vista: 'busbar', nombre: 'Blindobarra', paraQue: 'La barra que sube por el edificio y sus derivaciones', tambien: 'ducto de barras busway' },
      { vista: 'enclosure', nombre: 'Tamaño del gabinete', paraQue: 'El ancho de un tablero grande', tambien: 'armario celda forma 4' }
    ]
  },
  {
    nombre: 'Otros estudios', herramientas: [
      { vista: 'sizing', nombre: 'Transformador y planta', paraQue: 'La planta de emergencia de un edificio', tambien: 'generador diésel' },
      { vista: 'mv-side', nombre: 'Media tensión', paraQue: 'Celdas, transformadores y relés', tambien: 'subestación rmu fusibles' },
      { vista: 'pfc', nombre: 'Factor de potencia', paraQue: 'El banco de condensadores, en redes trifásicas', tambien: 'reactiva kvar capacitores' },
      { vista: 'ups', nombre: 'UPS y baterías', paraQue: 'El respaldo para un tiempo dado', tambien: 'autonomía' },
      { vista: 'lightning', nombre: 'Rayos', paraQue: 'Un sistema básico de protección', tambien: 'pararrayos sipra descargas' },
      { vista: 'earth-schematic', nombre: 'Esquema de tierras', paraQue: 'Barrajes, pozos y conductores de tierra', tambien: 'equipotencial' },
      { vista: 'cable-tray', nombre: 'Bandejas', paraQue: 'El ancho y el llenado', tambien: 'escalerilla portacables' },
      { vista: 'elv', nombre: 'Corrientes débiles', paraQue: 'Cámaras, alarma, datos y sonido', tambien: 'cctv citofonía incendio' },
      { vista: 'engines', nombre: 'Comparar con otros programas', paraQue: 'El mismo cálculo en OpenDSS y otros', tambien: 'flujo de carga motor' }
    ]
  },
  {
    nombre: 'Planos y tablas', herramientas: [
      { vista: 'cad', nombre: 'Planos CAD', paraQue: 'Abrir un DWG o DXF y dibujar encima', tambien: 'autocad' },
      { vista: 'titleblock', nombre: 'Rótulo', paraQue: 'El cajetín de los planos, con tu logo', tambien: 'cajetín' },
      { vista: 'drawing-register', nombre: 'Lista de planos', paraQue: 'Los planos con su número y revisión', tambien: 'registro' },
      { vista: 'sheets', nombre: 'Hojas de cálculo', paraQue: 'Tablas propias con fórmulas', tambien: 'excel' },
      { vista: 'equipment', nombre: 'Lista de equipos', paraQue: 'Tableros y transformadores en una tabla', tambien: 'inventario' }
    ]
  },
  {
    nombre: 'Seguimiento', herramientas: [
      { vista: 'dashboard', nombre: 'Resumen y etapas', paraQue: 'El proyecto completo en una página', tambien: 'tablero concepto esquemático detallado' },
      { vista: 'revisions', nombre: 'Revisiones', paraQue: 'Emitir una versión y ver qué cambió', tambien: 'versiones historial' },
      { vista: 'modifications', nombre: 'Cambios', paraQue: 'Lo que cambió desde la última revisión', tambien: 'modificaciones' },
      { vista: 'review', nombre: 'Comentarios de revisión', paraQue: 'Lo que pidió quien revisa', tambien: 'observaciones' },
      { vista: 'received-docs', nombre: 'Documentos recibidos', paraQue: 'Lo que llega de otros', tambien: 'planos arquitectónicos' },
      { vista: 'submissions', nombre: 'Entregas', paraQue: 'Qué se envió, a quién y qué respondió', tambien: 'radicado' },
      { vista: 'inbox', nombre: 'Bandeja de entrada', paraQue: 'Cargas que llegan de otra disciplina', tambien: 'importar' },
      { vista: 'specification', nombre: 'Especificación técnica', paraQue: 'El texto con lo que se exige a los materiales', tambien: 'pliego' },
      { vista: 'study-reports', nombre: 'Informes de estudios', paraQue: 'Un PDF por estudio', tambien: 'reportes' }
    ]
  },
  {
    nombre: 'Configuración', herramientas: [
      { vista: 'parameters', nombre: 'Parámetros', paraQue: 'Datos del proyecto que se repiten en los planos', tambien: 'variables' },
      { vista: 'database', nombre: 'Base de datos', paraQue: 'Cambiar equipos y cables con un Excel', tambien: 'catálogo fabricantes' }
    ]
  }
];

/** Las que no tienen sitio en Colombia porque su formulario es de otro país. Siguen en un proyecto IEC, con la cinta. */
export const SOLO_IEC: readonly MainView[] = ['substation-area', 'design-references'];

export const lugarDe = (v: MainView): Lugar | undefined => LUGARES.find((l) => l.vista === v);
export const pasoDe = (v: MainView): Paso | undefined => PASOS.find((p) => p.pestanas.some((t) => t.vista === v));
export const paso = (id: PasoId): Paso => PASOS.find((p) => p.id === id)!;
export const grupoDe = (v: MainView): Grupo | undefined => MAS.find((g) => g.herramientas.some((h) => h.vista === v));

/** El nombre de la pantalla en este orden. */
export const nombreDe = (v: MainView): string =>
  v === 'mas' ? 'Más herramientas' : lugarDe(v)?.nombre ?? pasoDe(v)?.pestanas.find((t) => t.vista === v)?.nombre ?? grupoDe(v)?.herramientas.find((h) => h.vista === v)?.nombre ?? '';

/** Cómo se llega, para decírselo a alguien: «Paso 3, Unifilar › Acometida». undefined si no está en este orden. */
export function rutaDe(v: MainView): string | undefined {
  const l = lugarDe(v), p = pasoDe(v), g = grupoDe(v);
  if (l) return `${l.nombre}, en la barra de la app`;
  if (p) return `Paso ${p.numero}, ${p.nombre}${p.pestanas[0].vista === v ? '' : ` › ${nombreDe(v)}`}`;
  return g && `Más herramientas › ${g.nombre} › ${nombreDe(v)}`;
}

const sinTildes = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Las herramientas que nombran lo que se escribe, con sus grupos. Sin texto, todas. */
export function buscarHerramienta(texto: string): Grupo[] {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
  return MAS.map((g) => ({ ...g, herramientas: g.herramientas.filter((h) => { const t = sinTildes(`${h.nombre} ${h.paraQue} ${h.tambien ?? ''} ${g.nombre}`); return palabras.every((x) => t.includes(x)); }) })).filter((g) => g.herramientas.length);
}

/** Pasos o cinta: lo que la persona escogió en Ajustes. */
export type Navegacion = 'pasos' | 'cinta';
let activa: Navegacion = 'cinta';
/** Lo pone la app al abrir; lo leen los textos que dicen dónde queda algo. */
export const usarNavegacion = (n: Navegacion): void => { activa = n; };
export const navegacion = (): Navegacion => activa;

/** Si un proyecto se ve con los cinco pasos: es de Colombia y no es un estudio suelto, que solo tiene su página. */
export const conPasos = (p: Pick<Project, 'perfil' | 'purpose'>): boolean => p.perfil === 'co' && !p.purpose;
