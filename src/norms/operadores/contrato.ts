/** Lo que un operador de red tiene que dar para que la app calcule con sus normas.
 *
 * Cada tema va por separado: si un operador solo tiene acometidas, solo se calculan las acometidas. Un tema que falta no se rellena con el de
 * otro: la página dice «sin datos de este operador».
 *
 * Para agregar uno: un archivo en esta carpeta con sus tablas, cada valor con su numeral, y su nombre en la lista de index.ts. Las normas de los
 * operadores tienen derechos de autor: al repositorio entran solo los números verificados, no el texto (AGENTS.md). Lo que no se haya podido
 * leer no se pone. */

/** Una norma del operador. */
export interface Norma { norma: string; edicion: string }
/** Un valor con el sitio donde está. */
export interface Valor { valor: number; numeral: string; pagina?: number }

// ---- Acometidas en baja tensión ----

/** Los requisitos de sitio. Sale solo el que tenga numeral: si el operador no lo pide, se deja por fuera. */
export type RequisitoAcometida = 'visor' | 'interruptor' | 'varilla' | 'fachada' | 'sinEmpalmes' | 'sinEmpalmesVarias' | 'tuberia' | 'tuberiaVarias' | 'bajante' | 'porCaja' | 'cajaInspeccion' | 'aluminio' | 'rural';
export type RequisitoTablero = 'conTotalizador' | 'sinTotalizador' | 'compartimento' | 'cablesMedidor';

export interface TablaAcometida {
  acometidas: Norma & {
    numerales: { todo: string; cable: string; cableVarias: string; caja: string } & Partial<Record<RequisitoAcometida, string>>;
    /** Calibre en AWG. */
    calibreMinimo: { cobre: string; aluminio: string };
    /** Hasta qué calibre va en cable con neutro concéntrico. */
    concentricoHasta: { calibre: string };
    /** `factor` × la demanda, sin bajar de `minima_A`. */
    proteccion: { factor: number; minima_A: number; ruptura_kA: number };
    /** `altura_mm`: a la que queda el visor. */
    caja: { altura_mm: number; trifasicaHasta: string };
    puestaTierra: { calibreMinimo: string; profundidad_mm: number };
    aerea: { alturaVia_m: number; grapas_mm: number; distanciaPoste_m: number };
    subterranea: { bajante_m: readonly { poste_m: number; bajante_m: number }[]; tuberiaIndividual: string; cruceCalzada: string; maximoPorCaja: number };
    /** La acometida de un tablero con varios medidores. */
    multiple: { calibreCobre: string; calibresMasAluminio: number; tuberiaMinima: string; bajante_m: number; sinCaja_m: number; sinCajaCurvas: number };
    rural: { posteDesde_m: number; poste_m: number; posteRotura_kgf: number; vanoConcentrico_m: number; cajasPorPoste: number };
  };
  /** Tableros de medidores. */
  tableros: Norma & {
    numerales: { todo: string; alojamiento: string; conTransformadores: string } & Partial<Record<RequisitoTablero, string>>;
    ruptura: { residencial_kA: number };
    /** Desde cuántos medidores lleva interruptor general. */
    totalizador: { desde: number };
    ubicacion: { filas: readonly { hasta: number | null; lugar: string }[] };
    semidirecta: { compartimento_mm: readonly number[]; cableCorriente: string; cableTension: string };
  };
  medida: Norma & {
    numerales: { tipo: string; medidor: string; indirecta: string; transformadores: string };
    directaHasta_A: Valor;
    semidirectaHasta_kVA: Valor;
    /** Un transformador para una sola cuenta, desde esta potencia, lleva la medida en media tensión. */
    transformadorPropio_kVA: Valor;
    reactivaDesde_kVA: Valor;
    /** En comercio, los servicios que miden la reactiva sin importar la carga. */
    reactivaComercial: readonly string[];
    /** Los servicios que admiten transformadores de corriente. */
    conTransformadores: readonly string[];
    corto_kA: Valor;
    /** Corriente máxima de los medidores de conexión directa, de menor a mayor. */
    maximasDirecta_A: readonly number[];
    puntos: { filas: readonly { tipo: number; desde_MVA: number }[] };
    exactitud: { filas: readonly { tipo: number; activa: string; reactiva: string; corriente: string | null }[] };
    transformadores: { minimo: number; cargabilidad: number; secundaria_A: number; primarias_A: readonly number[] };
  };
}

// ---- Demanda de varios usuarios ----

export interface TablaDemanda {
  norma: string;
  curvas: readonly { id: string; nombre: string; tabla: string; edicion: string; /** Demanda de 1, 2, 3… usuarios juntos. */ total_kVA: readonly number[] }[];
  coincidenciaComercial: { numeral: string; edicion: string; factor: number; minimoConViviendas: number; minimoSinViviendas: number };
}

// ---- Red aérea de media tensión ----

export interface TablaRed {
  /** De dónde sale el método de caída y pérdidas. */
  metodo: Norma & { numeral: string };
  /** Las maneras de poner las tres fases, con su distancia media geométrica. */
  disposiciones: readonly { id: string; nombre: string; estructura: string; dmg_m: number }[];
  monofasica: { estructura: string; dmg_m: number };
  climas: Norma & { filas: readonly { id: string; nombre: string; ambiente_C: number; altitud_m: number }[] };
  /** Lo que se le reconoce a cada empresa en el nivel de tensión II. */
  perdidasMaximas_pct: Norma & { filas: Readonly<Record<string, number>> };
  cargaMaxima_pct: Norma & { numeral: string; valor: number };
  caidaMaxima_pct: Norma & { numeral: string; valor: number };
  calibreMinimo: Norma & { aluminio_mm2: number };
  k_aluminioDesnudo: Norma & { valor: number };
  /** Con lo que empieza la tarjeta mientras nadie ponga el dato del sitio. */
  ejemplo: { factorCarga: number };
}

type Curva = readonly (readonly number[])[];
interface MontajeTabla { id: string; poste_kgf: number; retenidas: number; plano_m: number; separacion_m?: number }
export interface TablaEstructuras {
  /** Va antes del código de cada estructura: «EPM NC-RA2-111». */
  norma: string;
  /** El ACSR que hace las veces de cada AAAC. */
  equivalentes: Readonly<Record<string, string>>;
  /** Un conductor sin curva propia usa la de este otro. */
  sinCurva: Readonly<Record<string, string>>;
  puestaTierra: Norma & { numeral: string; cadaApoyos: number };
  /** Lo que se entierra un poste: `fraccion` de su largo más `fijo_m`. */
  empotramiento: { fraccion: number; fijo_m: number };
  estructuras: readonly {
    codigo: string; disposicion: string; configuracion: string; edicion: string; pagina: number; postes: number; alto_m: number; cruceta_mm?: number;
    /** Donde la línea sigue: el vano máximo para cada ángulo, por conductor. */
    montajes?: readonly (MontajeTabla & { cable: string; peso_m: Readonly<Record<string, number | undefined>>; curvas: Readonly<Record<string, Curva | undefined>> })[];
    /** Donde termina. */
    terminales?: readonly (MontajeTabla & { cables: readonly string[]; deFases: number; posteAuxiliar?: { alto_m: number; carga_kgf: number }; puntos: Readonly<Record<string, { vano_m: number; cable_pulg: string; angulo_deg: number } | undefined>> })[];
  }[];
}

export interface TablaRetenidas {
  /** Módulo de elasticidad y dilatación según los hilos del conductor. */
  conductores: { modulo_kgfmm2: Readonly<Record<string, number>>; dilatacion_porC: Readonly<Record<string, number>> };
  /** Con cuánto se templa cada conductor, en porcentaje de su rotura. */
  tensado: Norma & { numeral: string; viento_pct: number; eds_pct: Readonly<Record<string, number>> };
  neutro: { porFase: Readonly<Record<string, string>> };
  guarda: { nombre: string; peso_kgkm: number; diametro_mm: number; flechaDeFase: number; seccion_mm2: number; rotura_kgf: number; modulo_kgfmm2: number; dilatacion_porC: number };
  viento: { velocidad_kmh: number; Q0: number; Q_porKm: number };
  cables: { norma: string; uso_pct: number; rotura_kgf: { '1/4': number; '3/8': number; '1/2': number } };
  /** Lo que aguanta cada varilla según el ángulo con el suelo y el suelo. */
  anclaje: Norma & { numeral: string; suelos: readonly string[]; filas: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> };
  montaje: { alturaAislador_m: number; anguloMinimo_deg: number; piezas: readonly (readonly (string | number)[])[] };
}

// ---- Transformadores de distribución ----

type FilasPlaca = { tabla: string; /** kVA, corriente sin carga en %, pérdidas en el núcleo y en los devanados en W, e impedancia en %. */ filas: readonly (readonly number[])[] };
export interface TablaTransformador {
  perdidas: Norma & { numeral: string; monofasico15kV: FilasPlaca; monofasico35kV: FilasPlaca; trifasico15kV: FilasPlaca; trifasico46kV: FilasPlaca };
  /** Tensiones de su red entre los dos bornes del primario, la más común primero. */
  primarios_kV: { monofasico: readonly number[]; trifasico: readonly number[] };
  maximaPerdida_pct: { valor: number };
  potenciaReal: Norma & { tabla: string; monofasico: readonly (readonly number[])[]; trifasico: readonly (readonly number[])[] };
  factorK: { filas: readonly { menorDe_pct: number; k: number }[] };
  crecimiento: Norma & { numeralCrece: string; numeralReserva: string; anios: number; reservaMinima_pct: number; reservaMaxima_pct: number };
  regulacion: Norma & { numeral: string };
  /** Con lo que empieza la tarjeta mientras nadie ponga el dato del sitio. */
  ejemplo: { tasa_pct: number; factorCarga: number };
  fusibleLimitador: Norma & { numeral: string; filas: readonly (readonly number[])[] };
}

// ---- El operador ----

export interface TablasOperador { acometida: TablaAcometida; demanda: TablaDemanda; red: TablaRed; estructuras: TablaEstructuras; retenidas: TablaRetenidas; transformador: TablaTransformador }
export type TemaOperador = keyof TablasOperador;

export interface Operador extends Partial<TablasOperador> {
  /** No se cambia: es lo que se guarda en el proyecto. */
  id: string;
  /** Como lo conoce la gente. Sale en las tarjetas y en la memoria. */
  nombre: string;
  /** Dónde presta el servicio. */
  zona: string;
}
/** Un operador que sí tiene ese tema. Los cálculos piden esto: sin las tablas, no compilan. */
export type Con<T extends TemaOperador> = Operador & Pick<TablasOperador, T>;
