import retie from '../../norms/tables/retie-3-12.json';
import tabla66 from '../../norms/tables/ntc-2050-250-66.json';
import type { Estado, Paso, Ref, Resultado } from '../resultado';
import { conductor, CONDUCTORES } from './conductores';

/** Puesta a tierra: resistencia de varillas y de malla, tensiones de paso y contacto, y conductor.
 *
 * El RETIE (Libro 3, 3.12.1 g) manda calcular las tensiones con el método de la IEEE 80. Las fórmulas son las de la guía
 * GM-04 de EPM, que lo resume y trae un ejemplo resuelto con el que se prueban aquí. */

const edicion = retie.edicion;
const retieL3 = (numeral: string): Ref => ({ norma: 'RETIE L3', numeral, edicion });
const GM_04: Ref = { norma: 'EPM GM-04', numeral: '6.1.3 y 6.2.1', edicion: 'Cálculo del sistema de puesta a tierra' };
const IEEE_80: Ref = { norma: 'IEEE 80', numeral: 'Capítulos 8, 14 y 16', edicion: '2013' };
const IEEE_142: Ref = { norma: 'IEEE 142', numeral: 'Fórmulas de Dwight', edicion: '2007' };
const ntc = (numeral: string): Ref => ({ norma: 'NTC 2050', numeral, edicion: 'Segunda actualización, 2020' });

const positivo = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const es = (n: number, decimales = 2) => n.toLocaleString('es-CO', { maximumFractionDigits: decimales });

// ---- El terreno ----

/** z de la distribución normal para una probabilidad del 70 % de no ser superada (GM-04, 5.4.1). */
const Z_70 = 0.524411;

/** Resistividad de diseño a partir de varias medidas: la que no se supera el 70 % de las veces, con la media y la desviación de
 * los logaritmos (GM-04, 5.4.1). */
export function resistividadDiseno(medidas_ohm_m: readonly number[]): Resultado<{ resistividad_ohm_m: number } | null> {
  const m = medidas_ohm_m.filter(positivo), n = m.length, referencias = [{ ...GM_04, numeral: '5.4.1' }, retieL3('3.12.4.1')];
  if (n === 0) return { valor: null, pasos: [], advertencias: ['Escribe al menos una medida de resistividad.'], referencias };
  const x = m.map(Math.log), media = x.reduce((s, v) => s + v, 0) / n, desviacion = Math.sqrt(x.reduce((s, v) => s + (v - media) ** 2, 0) / n);
  const resistividad_ohm_m = Math.exp(media + Z_70 * desviacion);
  return {
    valor: { resistividad_ohm_m },
    pasos: [
      { nombre: 'Media de los logaritmos', formula: 'x = Σ ln ρ / n', sustitucion: `${n} medidas`, valor: media, unidad: '' },
      { nombre: 'Desviación estándar', formula: 'S = √(Σ (ln ρ − x)² / n)', valor: desviacion, unidad: '' },
      { nombre: 'Resistividad de diseño', formula: 'ρ = e^(x + 0,5244 · S)', sustitucion: `e^(${es(media, 3)} + 0,5244 · ${es(desviacion, 3)})`, valor: resistividad_ohm_m, unidad: 'Ω·m' }
    ],
    advertencias: n < 3 ? ['Con menos de tres medidas la estadística dice poco. Mide a varias distancias y en dos direcciones.'] : [], referencias
  };
}

/** Medida con cuatro electrodos en línea (Wenner): separación a, profundidad b y la lectura del telurómetro. */
export function wenner({ separacion_m: a, profundidad_m: b, lectura_ohm }: { separacion_m: number; profundidad_m: number; lectura_ohm: number }): number | null {
  if (![a, lectura_ohm].every(positivo) || !(b >= 0)) return null;
  return (4 * Math.PI * a * lectura_ohm) / (1 + (2 * a) / Math.sqrt(a * a + 4 * b * b) - a / Math.sqrt(a * a + b * b));
}

// ---- Lo que aguanta una persona ----

export interface CapaSuperficial { resistividad_ohm_m: number; espesor_m: number }
export interface Tolerables { contacto_V: number; paso_V: number; factorCapa: number; /** Límite del RETIE para la tensión aplicada, sin capa superficial. */ tabla_V?: number }

/** Fila de la tabla 3.12.1.a: entre dos tiempos vale la del mayor, la más exigente. */
export const contactoRetie_V = (tiempo_s: number, publico: boolean): number => {
  const f = retie.contacto.filas.find((x) => x.tiempo_s === null || tiempo_s <= x.tiempo_s + 1e-9)!;
  return publico ? f.publico_V : f.ocupacional_V;
};

export function tolerables({ resistividad_ohm_m: ro, tiempo_s: t, capa, peso_kg, publico }: { resistividad_ohm_m: number; tiempo_s: number; capa?: CapaSuperficial; peso_kg: 50 | 70; publico: boolean }): Tolerables {
  const conCapa = !!capa && positivo(capa.resistividad_ohm_m) && positivo(capa.espesor_m);
  const ros = conCapa ? capa.resistividad_ohm_m : ro, Cs = conCapa ? 1 - (0.09 * (1 - ro / ros)) / (2 * capa.espesor_m + 0.09) : 1;
  const k = (peso_kg === 70 ? 0.157 : 0.116) / Math.sqrt(t);
  return { contacto_V: k * (1000 + 1.5 * Cs * ros), paso_V: k * (1000 + 6 * Cs * ros), factorCapa: Cs, ...(conCapa ? {} : { tabla_V: contactoRetie_V(t, publico) }) };
}

// ---- Varillas ----

export type Disposicion = 'linea' | 'cuadro';
export interface PedidoVarillas {
  resistividad_ohm_m: number;
  cantidad: number;
  longitud_m: number;
  diametro_m: number;
  separacion_m: number;
  /** En línea recta, o repartidas en un cuadrado con esa separación entre vecinas. */
  disposicion: Disposicion;
  /** Qué valor del RETIE se busca (tabla 3.12.3.a). */
  uso: string;
}
export interface Varillas { resistencia_ohm: number; una_ohm: number; maximo_ohm: number; estado: Estado; /** Las que harían falta con la misma separación, si no alcanza. */ necesarias?: number }

/** Resistencia mutua entre dos varillas iguales a una distancia s, por potencial promedio. Las dos series de Dwight que trae la
 * IEEE 142, para varillas cercanas y lejanas, son aproximaciones de esta; con s igual al radio da la de una sola varilla. */
function mutua(ro: number, L: number, s: number): number {
  const x = s / (2 * L);
  return (ro / (2 * Math.PI * L)) * (Math.asinh(1 / x) + x - Math.sqrt(1 + x * x));
}

/** Dónde queda cada varilla, en metros. */
export const posicionesVarillas = (n: number, s: number, d: Disposicion): [number, number][] => {
  const lado = d === 'linea' ? n : Math.ceil(Math.sqrt(n));
  return Array.from({ length: n }, (_, i): [number, number] => [(i % lado) * s, Math.floor(i / lado) * s]);
};

/** Resistencia de n varillas unidas: todas al mismo potencial, cada una con la corriente que le toca (sistema lineal). */
function resistenciaGrupo(ro: number, L: number, a: number, puntos: [number, number][]): number {
  const n = puntos.length, propia = (ro / (2 * Math.PI * L)) * (Math.log((4 * L) / a) - 1);
  const M = puntos.map((p, i) => [...puntos.map((q, j) => (i === j ? propia : mutua(ro, L, Math.hypot(p[0] - q[0], p[1] - q[1])))), 1]);
  for (let i = 0; i < n; i++) {
    let mayor = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[mayor][i])) mayor = k;
    [M[i], M[mayor]] = [M[mayor], M[i]];
    for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  const I = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * I[j]; I[i] = s / M[i][i]; }
  return 1 / I.reduce((s, v) => s + v, 0);
}

export const USOS_TIERRA = retie.resistencia.filas;
export const MAX_VARILLAS = 30;
const LONGITUD_MINIMA_M = 2.4, SEPARACION_MINIMA_M = 1.8;

export function varillas(p: PedidoVarillas): Resultado<Varillas | null> {
  const referencias = [retieL3('3.12.3, Tabla 3.12.3.a'), ntc('250.53(A)'), IEEE_142];
  const sin = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias });
  const { resistividad_ohm_m: ro, longitud_m: L, diametro_m: d, separacion_m: s, cantidad: n } = p;
  if (![ro, L, d].every(positivo)) return sin('Escribe la resistividad del terreno y las medidas de la varilla, mayores que cero.');
  if (!Number.isInteger(n) || n < 1 || n > MAX_VARILLAS) return sin(`La cantidad de varillas va de 1 a ${MAX_VARILLAS}.`);
  if (n > 1 && !positivo(s)) return sin('Escribe la separación entre las varillas.');
  const uso = USOS_TIERRA.find((u) => u.id === p.uso) ?? USOS_TIERRA[0], a = d / 2, una = (ro / (2 * Math.PI * L)) * (Math.log((4 * L) / a) - 1);
  const grupo = (k: number) => resistenciaGrupo(ro, L, a, posicionesVarillas(k, s, p.disposicion));
  const resistencia_ohm = n === 1 ? una : grupo(n), cumple = resistencia_ohm <= uso.maximo_ohm;
  const pasos: Paso[] = [{ nombre: 'Una varilla', formula: 'R = ρ / (2π · L) · [ln(4L / a) − 1]', sustitucion: `${es(ro)} / (2π · ${es(L)}) · [ln(4 · ${es(L)} / ${es(a, 5)}) − 1]`, valor: una, unidad: 'Ω' }];
  if (n > 1) pasos.push({ nombre: `${n} varillas unidas`, formula: 'Mismo potencial en todas, con la resistencia mutua según su distancia', sustitucion: `Separadas ${es(s)} m. Sin esa influencia serían ${es(una / n)} Ω`, valor: resistencia_ohm, unidad: 'Ω' });
  let necesarias: number | undefined;
  if (!cumple && positivo(s)) for (let k = n + 1; k <= MAX_VARILLAS; k++) if (grupo(k) <= uso.maximo_ohm) { necesarias = k; break; }
  const advertencias: string[] = [];
  if (!cumple) advertencias.push(necesarias ? `Pasa de ${uso.maximo_ohm} Ω. Con ${necesarias} varillas a la misma separación se llega.` : `Pasa de ${uso.maximo_ohm} Ω, y con ${MAX_VARILLAS} varillas a esta separación tampoco se llega. Prueba con varillas más largas, tratamiento del terreno o una malla.`);
  if (L < LONGITUD_MINIMA_M) advertencias.push('La varilla debe medir 2,4 m o más (RETIE L2, 2.3.15.1.1 f).');
  if (n > 1 && s < SEPARACION_MINIMA_M) advertencias.push('Las varillas deben ir a 1,8 m o más una de otra (NTC 2050, 250.53(A)(3)).');
  else if (n > 1 && s < 2 * L) advertencias.push(`Separadas dos veces su largo, ${es(2 * L)} m, se estorban menos.`);
  if (p.uso === 'bt' && n === 1 && una > 25) advertencias.push('Con más de 25 Ω, una sola varilla necesita un electrodo adicional (NTC 2050, 250.53(A)(2)).');
  const estado: Estado = !cumple || L < LONGITUD_MINIMA_M || (n > 1 && s < SEPARACION_MINIMA_M) ? 'revisar' : 'cumple';
  return { valor: { resistencia_ohm, una_ohm: una, maximo_ohm: uso.maximo_ohm, estado, ...(necesarias ? { necesarias } : {}) }, pasos, advertencias, referencias };
}

// ---- Malla ----

/** Los conductores de la malla y sus varillas repartidas por el borde, para dibujarla. */
export function posicionesMalla(largo_m: number, ancho_m: number, separacion_m: number, varillas: number): { largo_m: number; ancho_m: number; x: number[]; y: number[]; varillas: [number, number][] } {
  const reparte = (lado: number) => { const n = Math.min(200, Math.max(1, Math.ceil(lado / separacion_m - 1e-9))); return Array.from({ length: n + 1 }, (_, i) => (i * lado) / n); };
  if (![largo_m, ancho_m, separacion_m].every(positivo)) return { largo_m: 0, ancho_m: 0, x: [], y: [], varillas: [] };
  const borde = 2 * (largo_m + ancho_m), n = Math.max(0, Math.min(100, Math.round(varillas || 0)));
  const enBorde = (s: number): [number, number] => (s <= largo_m ? [s, 0] : s <= largo_m + ancho_m ? [largo_m, s - largo_m] : s <= 2 * largo_m + ancho_m ? [2 * largo_m + ancho_m - s, ancho_m] : [0, borde - s]);
  const esquinas: [number, number][] = [[0, 0], [largo_m, ancho_m], [largo_m, 0], [0, ancho_m]];
  return { largo_m, ancho_m, x: reparte(largo_m), y: reparte(ancho_m), varillas: n <= 4 ? esquinas.slice(0, n) : Array.from({ length: n }, (_, i) => enBorde((i * borde) / n)) };
}

export interface PedidoMalla {
  resistividad_ohm_m: number;
  largo_m: number;
  ancho_m: number;
  /** Separación entre conductores paralelos. */
  separacion_m: number;
  profundidad_m: number;
  diametro_m: number;
  varillas: number;
  longitudVarilla_m: number;
  /** Con varillas en las esquinas o a lo largo del borde, la IEEE 80 toma Kii = 1. Sin marcarlo se usa el criterio de la guía
   * GM-04 para pocas varillas, que da una tensión de malla mayor. */
  varillasEnBorde: boolean;
  /** Corriente que sale por la malla al terreno (IG). La da el estudio del operador. */
  corriente_A: number;
  tiempo_s: number;
  capa?: CapaSuperficial;
  peso_kg: 50 | 70;
  publico: boolean;
  uso: string;
}

export interface Malla {
  resistencia_ohm: number;
  maximo_ohm: number;
  /** Elevación de potencial de la malla: R · IG. */
  elevacion_V: number;
  contacto_V: number;
  paso_V: number;
  tolerable: Tolerables;
  conductor_m: number;
  /** Conductores paralelos equivalentes (n de la IEEE 80). */
  paralelos: number;
  estadoContacto: Estado;
  estadoPaso: Estado;
  estadoResistencia: Estado;
  estado: Estado;
}

export function malla(p: PedidoMalla): Resultado<Malla | null> {
  const referencias = [retieL3('3.12.1, literal g, y Tabla 3.12.1.a'), retieL3('3.12.3, Tabla 3.12.3.a'), IEEE_80, GM_04];
  const sin = (motivo: string): Resultado<null> => ({ valor: null, pasos: [], advertencias: [motivo], referencias });
  const { resistividad_ohm_m: ro, largo_m: Lx, ancho_m: Ly, separacion_m: D, profundidad_m: h, diametro_m: d, corriente_A: IG, tiempo_s: t } = p;
  if (![ro, Lx, Ly, D, h, d].every(positivo)) return sin('Escribe la resistividad del terreno y las medidas de la malla, mayores que cero.');
  if (!positivo(IG) || !positivo(t)) return sin('Escribe la corriente de falla que sale por la malla y el tiempo de despeje. Los da el operador de red.');
  if (D > Math.min(Lx, Ly) + 1e-9) return sin('La separación entre conductores no puede ser mayor que el lado de la malla.');
  const N = Math.max(0, Math.round(p.varillas || 0)), Lr = N && positivo(p.longitudVarilla_m) ? p.longitudVarilla_m : 0;
  // Un número entero de cuadros por lado, sin pasar de la separación pedida.
  const cx = Math.ceil(Lx / D - 1e-9), cy = Math.ceil(Ly / D - 1e-9), Dx = Lx / cx, Dy = Ly / cy, Dm = Math.sqrt(Dx * Dy), Dmax = Math.max(Dx, Dy);
  const A = Lx * Ly, Lc = (cx + 1) * Ly + (cy + 1) * Lx, LR = N * Lr, LT = Lc + LR, Lp = 2 * (Lx + Ly);
  const R = ro * (1 / LT + (1 / Math.sqrt(20 * A)) * (1 + 1 / (1 + h * Math.sqrt(20 / A)))), GPR = R * IG;
  const tol = tolerables({ resistividad_ohm_m: ro, tiempo_s: t, capa: p.capa, peso_kg: p.peso_kg, publico: p.publico });
  const n = ((2 * Lc) / Lp) * Math.sqrt(Lp / (4 * Math.sqrt(A)));
  const Kii = N > 0 && p.varillasEnBorde ? 1 : 1 / (2 * n) ** (2 / n), Kh = Math.sqrt(1 + h), Ki = 0.644 + 0.148 * n;
  const Km = (1 / (2 * Math.PI)) * (Math.log((Dmax * Dmax) / (16 * h * d) + (Dmax + 2 * h) ** 2 / (8 * Dmax * d) - h / (4 * d)) + (Kii / Kh) * Math.log(8 / (Math.PI * (2 * n - 1))));
  const Lm = N > 0 ? Lc + (1.55 + 1.22 * (Lr / Math.hypot(Lx, Ly))) * LR : Lc, Vm = (ro * IG * Km * Ki) / Lm;
  const Ks = (1 / Math.PI) * (1 / (2 * h) + 1 / (Dm + h) + (1 / Dm) * (1 - 0.5 ** (n - 2))), Ls = 0.75 * Lc + 0.85 * LR, Vp = (ro * IG * Ks * Ki) / Ls;
  const uso = USOS_TIERRA.find((u) => u.id === p.uso) ?? USOS_TIERRA[1];
  // Sin capa superficial el RETIE no deja pasar de su tabla, que mide la tensión aplicada a la persona, sin contar los pies.
  const limite_V = tol.tabla_V === undefined ? tol.contacto_V : Math.min(tol.contacto_V, tol.tabla_V);
  const bajoTodo = GPR <= limite_V, estadoContacto: Estado = bajoTodo || Vm <= limite_V ? 'cumple' : 'no-cumple', estadoPaso: Estado = bajoTodo || Vp <= tol.paso_V ? 'cumple' : 'no-cumple';
  const estadoResistencia: Estado = R <= uso.maximo_ohm ? 'cumple' : 'revisar';
  const advertencias: string[] = [];
  if (estadoContacto === 'no-cumple') advertencias.push('La tensión de contacto pasa de lo que aguanta una persona. Acerca los conductores, agrega varillas en el borde o pon una capa de gravilla.');
  if (estadoPaso === 'no-cumple') advertencias.push('La tensión de paso pasa de lo que aguanta una persona. Entierra más el borde de la malla o agranda el área.');
  if (estadoResistencia === 'revisar') advertencias.push(`La resistencia pasa del valor de referencia de ${uso.maximo_ohm} Ω. El RETIE la acepta si las tensiones de paso, contacto y transferidas cumplen.`);
  if (h < 0.25 || h > 2.5 || d >= 0.25 * h || Dmax < 2.5 || n > 25) advertencias.push('La malla se sale del rango de las fórmulas de la IEEE 80: profundidad de 0,25 a 2,5 m, separación de 2,5 m o más y hasta 25 conductores en paralelo. Confírmala con un programa de elementos finitos.');
  if (Math.abs(Dx - Dy) / Dmax > 0.1) advertencias.push(`Los cuadros quedan de ${es(Dx)} por ${es(Dy)} m. La tensión de contacto se calcula con el lado mayor.`);
  advertencias.push('El terreno se toma uniforme. Falta revisar las tensiones transferidas por tuberías, neutros y pantallas, y medir paso y contacto en la obra (RETIE L3, 3.12.4).');
  const estado: Estado = estadoContacto === 'no-cumple' || estadoPaso === 'no-cumple' ? 'no-cumple' : estadoResistencia;
  const pasos: Paso[] = [
    { nombre: 'Conductor enterrado', formula: 'Lc = conductores a lo largo + a lo ancho', sustitucion: `${cx + 1} de ${es(Ly)} m y ${cy + 1} de ${es(Lx)} m${LR ? `, más ${N} varillas de ${es(Lr)} m` : ''}`, valor: LT, unidad: 'm' },
    { nombre: 'Resistencia (Sverak)', formula: 'R = ρ · [1/L + 1/√(20A) · (1 + 1/(1 + h·√(20/A)))]', sustitucion: `ρ = ${es(ro)} Ω·m, L = ${es(LT)} m, A = ${es(A)} m², h = ${es(h)} m`, valor: R, unidad: 'Ω' },
    { nombre: 'Elevación de potencial', formula: 'GPR = R · IG', sustitucion: `${es(R, 3)} · ${es(IG, 0)}`, valor: GPR, unidad: 'V' },
    ...(p.capa && tol.factorCapa !== 1 ? [{ nombre: 'Efecto de la capa superficial', formula: 'Cs = 1 − 0,09 · (1 − ρ/ρs) / (2hs + 0,09)', sustitucion: `ρs = ${es(p.capa.resistividad_ohm_m)} Ω·m, hs = ${es(p.capa.espesor_m)} m`, valor: tol.factorCapa, unidad: '' }] : []),
    { nombre: 'Contacto que aguanta una persona', formula: `(1000 + 1,5 · Cs · ρs) · ${p.peso_kg === 70 ? '0,157' : '0,116'} / √t`, sustitucion: `t = ${es(t)} s, ${p.peso_kg} kg`, valor: tol.contacto_V, unidad: 'V' },
    ...(tol.tabla_V !== undefined ? [{ nombre: 'Límite del RETIE sin capa superficial', formula: 'Tabla 3.12.1.a', sustitucion: `${p.publico ? 'Público en general' : 'Personal ocupacional'}, ${es(t)} s`, valor: tol.tabla_V, unidad: 'V' }] : []),
    { nombre: 'Paso que aguanta una persona', formula: `(1000 + 6 · Cs · ρs) · ${p.peso_kg === 70 ? '0,157' : '0,116'} / √t`, valor: tol.paso_V, unidad: 'V' },
    { nombre: 'Factor de geometría Km', formula: 'IEEE 80, ecuación de Km', sustitucion: `D = ${es(Dmax)} m, d = ${es(d, 4)} m, n = ${es(n)}, Kii = ${es(Kii, 3)}, Kh = ${es(Kh, 3)}`, valor: Km, unidad: '' },
    { nombre: 'Tensión de contacto en la malla', formula: 'Vm = ρ · IG · Km · Ki / Lm', sustitucion: `Ki = ${es(Ki, 3)}, Lm = ${es(Lm)} m`, valor: Vm, unidad: 'V' },
    { nombre: 'Tensión de paso', formula: 'Vp = ρ · IG · Ks · Ki / Ls', sustitucion: `Ks = ${es(Ks, 3)}, Ls = ${es(Ls)} m`, valor: Vp, unidad: 'V' }
  ];
  return { valor: { resistencia_ohm: R, maximo_ohm: uso.maximo_ohm, elevacion_V: GPR, contacto_V: Vm, paso_V: Vp, tolerable: { ...tol, contacto_V: limite_V }, conductor_m: Lc, paralelos: n, estadoContacto, estadoPaso, estadoResistencia, estado }, pasos, advertencias, referencias };
}

// ---- Conductores ----

export const MATERIALES_MALLA = retie.conductor.filas;

/** Conductor de la malla y su bajante en media tensión: A = I · Kf · √t / 1,9737 (RETIE L3, 3.12.2.2). */
export function conductorMalla({ corriente_A, tiempo_s, material }: { corriente_A: number; tiempo_s: number; material: string }): Resultado<{ seccion_mm2: number; calibre: string | null } | null> {
  const m = MATERIALES_MALLA.find((x) => x.id === material), referencias = [retieL3('3.12.2.2, Tabla 3.12.2.2.a'), { norma: 'RETIE L2', numeral: '2.3.15.1.1, Tabla 2.3.15.1.1.a', edicion }];
  if (!m || !positivo(corriente_A) || !positivo(tiempo_s)) return { valor: null, pasos: [], advertencias: ['Escribe la corriente de falla y el tiempo de despeje.'], referencias };
  const termica_mm2 = ((corriente_A / 1000) * m.kf * Math.sqrt(tiempo_s)) / 1.9737, seccion_mm2 = Math.max(termica_mm2, retie.conductor.minimo_mm2), calibre = CONDUCTORES.find((c) => c.seccion_mm2 >= seccion_mm2)?.calibre ?? null;
  return {
    valor: { seccion_mm2, calibre }, referencias, advertencias: seccion_mm2 > termica_mm2 ? [`Por calentamiento bastan ${es(termica_mm2)} mm². Manda el mínimo del RETIE para un cable enterrado como electrodo, ${retie.conductor.minimo_mm2} mm².`] : [],
    pasos: [{ nombre: 'Sección por calentamiento', formula: 'A = I · Kf · √t / 1,9737', sustitucion: `${es(corriente_A / 1000, 3)} · ${es(m.kf)} · √${es(tiempo_s)} / 1,9737`, valor: termica_mm2, unidad: 'mm²' }]
  };
}

/** Conductor de cobre que une el electrodo con el barraje de tierra en baja tensión (NTC 2050, 250.66). */
export function conductorElectrodo({ calibreFase, material, conductoresPorFase = 1, soloVarillas }: { calibreFase: string; material: 'cobre' | 'aluminio'; conductoresPorFase?: number; soloVarillas: boolean }): Resultado<{ calibre: string } | null> {
  const c = conductor(calibreFase), referencias = [ntc('250.66 y Tabla 250.66'), retieL3('3.12.2.2')];
  if (!c) return { valor: null, pasos: [], advertencias: [`El calibre ${calibreFase} no está en la tabla.`], referencias };
  const total_mm2 = c.seccion_mm2 * Math.max(1, Math.round(conductoresPorFase));
  const deTabla = tabla66.filas.find((f) => { const h = material === 'cobre' ? f.hastaCobre_mm2 : f.hastaAluminio_mm2; return h === null || total_mm2 <= h + 0.01; })!.calibre;
  const tope = conductor(tabla66.varillas.calibreMaximo)!, dado = conductor(deTabla)!, final = soloVarillas && dado.seccion_mm2 > tope.seccion_mm2 ? tope : dado;
  return {
    valor: { calibre: final.calibre }, referencias, advertencias: [],
    pasos: [{ nombre: 'Conductor del electrodo', formula: `Tabla 250.66${final !== dado ? '; hasta varillas no se exige más de 6 AWG' : ''}`, sustitucion: `Acometida de ${es(total_mm2)} mm² en ${material}: ${deTabla} ${dado.unidad}`, valor: final.seccion_mm2, unidad: 'mm²' }]
  };
}
