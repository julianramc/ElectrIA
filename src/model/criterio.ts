import type { Project, StudyReportKind } from '../types';
import type { MainView } from '../views';

/** Con qué norma trabaja cada página, tarjeta e informe cuando el proyecto está en perfil Colombia. La app nació con normas IEC y con los
 * formularios de Dubái: lo que ya sigue el RETIE, la NTC 2050 o EPM sale sin marca; lo que sigue otra norma y sirve de referencia lleva una
 * etiqueta; lo que no aplica en Colombia se oculta. Nada se borra: en perfil IEC todo está como siempre.
 *
 * Una página nueva no compila hasta que diga aquí su criterio, y criterio.test.ts revisa que lo declarado sea lo que se ve. */

export type Criterio = 'colombia' | 'general' | 'referencia' | 'oculta';

/** La marca de lo que sirve de referencia. `corta` es la que cabe en la cinta. */
export interface Marca { etiqueta: string; corta: string; nota: string }
interface Adaptada { criterio: 'colombia'; normas: string }
interface General { criterio: 'general' }
export interface Referencia extends Marca { criterio: 'referencia' }
export interface Oculta { criterio: 'oculta'; nombre: string; porque: string; enCambio: string }
export type Ficha = Adaptada | General | Referencia | Oculta;

const general: General = { criterio: 'general' };
const co = (normas: string): Adaptada => ({ criterio: 'colombia', normas });
const marca = (etiqueta: string, corta: string) => (nota: string): Referencia => ({ criterio: 'referencia', etiqueta, corta, nota });
const iec = marca('Criterio IEC', 'IEC'), ieee = marca('Criterio IEEE', 'IEEE'), britanica = marca('Norma británica', 'BS'), tipicos = marca('Valores típicos', 'Típicos'), dubai = marca('Formato de Dubái', 'Dubái');

export const CRITERIO_VISTA: Record<MainView, Ficha> = {
  // Lo que ya sigue las normas de Colombia
  design: co('NTC 2050'),
  'load-schedule': co('NTC 2050, RETIE y EPM'),
  acometida: co('Las del operador de red; en EPM, RA8-012, RA8-020 y RA8-030'),
  transformador: co('Las del operador de red; en EPM, GM-02 y GM-05'),
  'red-aerea': co('Las del operador de red; en EPM, GM-01 y GM-12'),
  preinspeccion: co('RETIE'),
  'voltage-drop': co('RETIE y NTC 2050'),
  earthing: co('RETIE'),
  selection: co('NTC 2050'),
  coordination: co('RETIE y NTC 2050'),
  calculators: co('NTC 2050 y RETILAP'),
  solar: co('CREG 174 y NTC 2050'),
  'cable-schedule': co('NTC 2050'),
  'cable-tray': co('NTC 2050 y RETIE'),
  boq: co('NTC 2050'),
  report: co('RETIE, NTC 2050 y EPM'),
  consulta: co('RETIE'),
  guias: co('RETIE y NTC 2050'),
  // Los cinco pasos (src/orden/mapa.ts): solo salen en un proyecto de Colombia
  datos: co('NTC 2050 y las del operador de red'),
  cargas: co('NTC 2050 y RETIE'),
  revisar: co('RETIE y NTC 2050'),
  entregar: co('RETIE, NTC 2050 y EPM'),

  // Lo que no depende de una norma: archivos, dibujo, tablas y seguimiento
  projects: general, help: general, mas: general, parameters: general, titleblock: general, dashboard: general, cad: general, panels: general, sheets: general, specification: general,
  drawings: general, 'drawing-register': general, equipment: general, 'export-centre': general, revisions: general, modifications: general, review: general,
  'received-docs': general, submissions: general, database: general, inbox: general,

  // Lo que sigue otra norma y sirve de referencia
  building: tipicos('Los W/m² de cada tipo de cuarto son valores de muestra, no los de la Tabla 220.12 de la NTC 2050. Cámbialos por los tuyos. Los lux tampoco se usan: al iluminar un cuarto en el plano salen del RETILAP.'),
  'load-assessment': tipicos('Las densidades y la diversidad son valores de muestra, no la demanda de la sección 220 de la NTC 2050. Sirven para un primer tamaño: la demanda del diseño sale del cuadro de cargas.'),
  'space-planning': tipicos('Las densidades y los factores de demanda son valores de muestra, no los de la sección 220 de la NTC 2050. Sirven para repartir un edificio antes de tener circuitos.'),
  sizing: iec('Usa márgenes propios de la app y la impedancia mínima de la IEC 60076-5. Las pérdidas, el fusible y la caída con las tablas de EPM están en Transformador.'),
  'mv-side': iec('Los relés y fusibles se coordinan con curvas de la IEC 60255-151. El transformador y la red con las guías de EPM están en Transformador y en Red aérea.'),
  engines: iec('Compara el cálculo de la app con otros programas según la IEC 60909, que el RETIE acepta para el cortocircuito (L3, 3.3.1.1, literal k).'),
  busbar: iec('La diversidad por derivaciones sale de la IEC 61439-6 y los datos de la blindobarra son típicos de fabricante. El RETIE acepta esa norma para el producto (L2, 2.3.29.1).'),
  pfc: iec('El interruptor del banco se escoge con 1,43 veces su corriente, de la IEC 60831. Falta compararlo con la sección 460 de la NTC 2050.'),
  'earth-schematic': iec('Los conductores de tierra entre barrajes se revisan con la IEC 60364-5-54. La resistencia y las tensiones de paso y de contacto del RETIE están en Puesta a tierra.'),
  lightning: iec('El método sale de la IEC 62305-3, que el RETIE acepta igual que la NTC 4552-3, y pide diseñar con el método electrogeométrico, el de la esfera rodante (L3, 3.13.1.2).'),
  enclosure: iec('El ancho sale de la hoja de un fabricante para tableros Forma 4, de la IEC 61439. Es una estimación de espacio: confírmala con quien arma el tablero.'),
  'study-reports': iec('Reúne los estudios del proyecto original. Los que siguen la IEC lo dicen en su hoja. Para entregar en Colombia usa la memoria de cálculo.'),
  ups: ieee('La batería se dimensiona con la práctica de la IEEE 485. Para un sistema de emergencia, el RETIE pide además la sección 700.12(A) de la NTC 2050 (L3, 3.17.29).'),
  elv: britanica('Los detectores usan la cobertura de la BS 5839-1 y las cantidades son valores típicos. El RETIE no cubre la alarma contra incendio (L3, 3.1.1.3).'),

  // Lo que no aplica en Colombia
  'substation-area': { criterio: 'oculta', nombre: 'Área de subestación', porque: 'Es el formulario DM-D-013 de la Municipalidad de Dubái.', enCambio: 'Los espacios de una subestación en Colombia están en el RETIE, Libro 3, Título 4: búscalos en Preguntar al RETIE.' },
  'design-references': { criterio: 'oculta', nombre: 'Referencias de diseño', porque: 'Aplica al proyecto los valores de DEWA, ADDC, EtihadWE, IEC o BS 7671.', enCambio: 'En Colombia los valores salen de la NTC 2050 y del RETIE, y se cambian en Ajustes del proyecto.' }
};

/** Tarjetas con otra norma dentro de una página que sí está adaptada. */
export type Parte = 'falla-tierra' | 'selectividad' | 'cadenas' | 'canalizacion' | 'rapidos' | 'emergencia' | 'formularios';
export const CRITERIO_PARTE: Record<Parte, Referencia> = {
  'falla-tierra': iec('Los tiempos de 0,4 s y 5 s son de la IEC 60364-4-41: el RETIE y la NTC 2050 no los piden. Lo que no llega sale como advertencia, no como incumplimiento.'),
  selectividad: iec('Compara curvas B, C y D genéricas de la IEC 60898. Lo que piden el RETIE y la NTC 2050 está arriba.'),
  cadenas: iec('Las tensiones y corrientes de las cadenas se revisan con la IEC 62548. Falta confirmarlas con la sección 690 de la NTC 2050.'),
  canalizacion: iec('El tamaño y los factores salen del diámetro de los cables y de valores típicos de la IEC 60364-5-52. La tubería de cada circuito se revisa con la NTC 2050 en el circuito.'),
  rapidos: iec('Son las calculadoras generales de la app. El cortocircuito y la impedancia del transformador siguen un método IEC simplificado.'),
  emergencia: britanica('Las distancias entre luminarias siguen la BS 5266-1 y la EN 1838. En Colombia se revisan con el RETILAP y la NSR-10.'),
  formularios: dubai('Este cuadro tiene las columnas del formulario de DEWA y sirve para escribir los alimentadores. Para entregar usa el cuadro de cargas de cada tablero o la memoria de cálculo.')
};

/** Los estudios de los informes largos que siguen otra norma. Los demás usan las tablas del perfil. */
export const CRITERIO_ESTUDIO: Partial<Record<StudyReportKind, Referencia>> = {
  sizing: CRITERIO_VISTA.sizing as Referencia,
  sc: iec('El cortocircuito sigue la IEC 60909 simplificada, que el RETIE acepta (L3, 3.3.1.1, literal k).'),
  disc: iec('La selectividad se mira con curvas B, C y D genéricas de la IEC 60898. Confírmala con las curvas del fabricante.'),
  earth: CRITERIO_PARTE['falla-tierra'],
  busbar: CRITERIO_VISTA.busbar as Referencia,
  pfc: CRITERIO_VISTA.pfc as Referencia
};

type ConPerfil = Pick<Project, 'perfil'>;
const enCo = (p: ConPerfil) => p.perfil === 'co';

/** La marca de una página en este proyecto; undefined si no lleva. En perfil IEC, ninguna. */
export function marcaDe(p: ConPerfil, vista: MainView): Referencia | undefined {
  const f = CRITERIO_VISTA[vista];
  return enCo(p) && f.criterio === 'referencia' ? f : undefined;
}
export const marcaParte = (p: ConPerfil, parte: Parte): Referencia | undefined => (enCo(p) ? CRITERIO_PARTE[parte] : undefined);
export const marcaEstudio = (p: ConPerfil, estudio: StudyReportKind): Referencia | undefined => (enCo(p) ? CRITERIO_ESTUDIO[estudio] : undefined);
/** Por qué esta página no se ofrece en este proyecto; undefined si se ofrece. */
export function ocultaEn(p: ConPerfil, vista: MainView): Oculta | undefined {
  const f = CRITERIO_VISTA[vista];
  return enCo(p) && f.criterio === 'oculta' ? f : undefined;
}
/** La marca en una línea de texto, para los informes: «Criterio IEC. El interruptor…». */
export const marcaTexto = (m: Marca | undefined): string => (m ? `${m.etiqueta}. ${m.nota}` : '');
