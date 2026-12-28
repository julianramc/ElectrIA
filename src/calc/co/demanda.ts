import tabla from '../../norms/tables/ntc-2050-220.json';
import type { Paso, Ref, Resultado } from '../resultado';
import { numeroEs } from '../numeroEs';

/** Demanda máxima de un tablero con los factores de la NTC 2050, sección 220: el método general de la parte III y el
 * opcional para una vivienda, 220.82. Todo va en VA; la corriente sale con las fases parejas, como en los ejemplos del anexo D. */

export type ClaseDemanda = 'alumbrado' | 'tomas' | 'cocina' | 'lavanderia' | 'fijo' | 'estufa' | 'secadora' | 'aire' | 'motor' | 'vehiculo' | 'otro';
export const CLASES: Record<ClaseDemanda, string> = {
  alumbrado: 'Alumbrado', tomas: 'Tomas de uso general', cocina: 'Tomas de cocina', lavanderia: 'Tomas de lavandería', fijo: 'Artefacto fijo', estufa: 'Estufa u horno',
  secadora: 'Secadora', aire: 'Aire acondicionado', motor: 'Motor o bomba', vehiculo: 'Cargador de vehículo eléctrico', otro: 'Otra carga'
};

export type UsoDemanda = (typeof tabla.alumbrado.usos)[number]['id'];
export const USOS: readonly { id: string; nombre: string }[] = tabla.alumbrado.usos;

export interface CargaDemanda {
  clase: ClaseDemanda;
  carga_VA: number;
  /** Aparatos iguales que suman esa carga. Ausente: uno. */
  cantidad?: number;
}

export interface PedidoDemanda {
  uso: string;
  /** Área construida, con las medidas exteriores y sin garajes ni balcones abiertos (220.12). */
  area_m2?: number;
  cargas: readonly CargaDemanda[];
}

/** Una fila del cuadro de demanda: lo que la norma manda contar, el factor que deja aplicar y de dónde sale. */
export interface GrupoDemanda { nombre: string; conectada_VA: number; contada_VA: number; factor: number; demanda_VA: number; numeral: string }
export interface Demanda { grupos: GrupoDemanda[]; conectada_VA: number; demanda_VA: number }

/** Un vehículo carga por horas, así que ningún factor lo baja: solo un sistema automático de gestión de carga. */
const VEHICULOS = '625.42';

const ref = (numeral: string): Ref => ({ norma: tabla.norma, numeral, edicion: tabla.edicion });
const nada = (advertencias: string[], referencias: Ref[]): Resultado<Demanda | null> => ({ valor: null, pasos: [], advertencias, referencias });
const es = (n: number, d = 0) => numeroEs(n, d);
const PENDIENTE = (t: string) => `Los valores de la Tabla ${t} que se usaron aquí están pendientes de comparar con la norma impresa.`;

type Tramo = { hasta_VA: number | null; factor_pct: number };
const TRAMOS: Record<string, Tramo[]> = tabla.factoresAlumbrado.tramos;

/** Una carga repartida en los tramos de una tabla de factores, cada parte con el suyo. */
export function porTramos(carga_VA: number, tramos: readonly Tramo[]): { demanda_VA: number; texto: string } {
  let desde = 0, demanda_VA = 0;
  const partes: string[] = [];
  for (const t of tramos) {
    const parte = Math.max(0, Math.min(carga_VA, t.hasta_VA ?? Infinity) - desde);
    if (parte > 0) { demanda_VA += (parte * t.factor_pct) / 100; partes.push(`${es(parte)} × ${es(t.factor_pct / 100, 2)}`); }
    desde = t.hasta_VA ?? Infinity;
    if (carga_VA <= desde) break;
  }
  return { demanda_VA, texto: partes.join(' + ') || '0' };
}

/** Demanda de las estufas y los hornos de una vivienda, Tabla 220.55. Recibe la placa de cada uno, en kW. */
export function demandaEstufas(placas_kW: readonly number[]): { demanda_kW: number; texto: string; aviso?: string } {
  const e = tabla.estufas, n = placas_kW.length, suma = placas_kW.reduce((a, b) => a + b, 0), mayor = Math.max(0, ...placas_kW);
  const alCien = (aviso?: string) => ({ demanda_kW: suma, texto: `${es(suma, 2)} kW al 100 %`, aviso });
  if (!n) return alCien();
  if (n > e.C_kW.length || mayor > e.maximo_kW) return alCien('Las estufas se cuentan al 100 %: la tabla que trae la app no llega a esa cantidad o a esa potencia.');
  if (placas_kW.some((p) => p <= e.minimo_kW)) return alCien();
  // Nota 2: el promedio cuenta 12 kW por cada estufa de menos. Notas 1 y 2: 5 % más por cada kW, o fracción mayor, sobre 12.
  const promedio = placas_kW.reduce((a, p) => a + Math.max(p, e.limiteC_kW), 0) / n, aumento = (Math.round(promedio - e.limiteC_kW) * e.aumento_pct) / 100;
  const c = { demanda_kW: Math.min(suma, e.C_kW[n - 1] * (1 + aumento)), texto: `${es(e.C_kW[n - 1])} kW para ${n}${aumento ? `, con ${es(aumento * 100)} % más` : ''} (columna C)` };
  if (mayor > e.limiteB_kW) return c;
  // Nota 3: con todas de 8,75 kW o menos se puede sumar la placa y aplicar las columnas A y B, cada una con su cantidad.
  const a = placas_kW.filter((p) => p < e.limiteA_kW), b = placas_kW.filter((p) => p >= e.limiteA_kW);
  const parte = (x: number[], f: number[], col: string) => (x.length ? { kW: (x.reduce((s, p) => s + p, 0) * f[x.length - 1]) / 100, texto: `${es(x.reduce((s, p) => s + p, 0), 2)} kW × ${es(f[x.length - 1] / 100, 2)} (columna ${col})` } : undefined);
  const partes = [parte(a, e.A_pct, 'A'), parte(b, e.B_pct, 'B')].filter((x) => x !== undefined), ab = partes.reduce((s, x) => s + x.kW, 0);
  return ab < c.demanda_kW ? { demanda_kW: ab, texto: partes.map((x) => x.texto).join(' + ') } : c;
}

const suma = (c: readonly CargaDemanda[]) => c.reduce((a, x) => a + x.carga_VA, 0);
const unidades = (c: readonly CargaDemanda[]) => c.reduce((a, x) => a + (x.cantidad ?? 1), 0);
const una = (c: CargaDemanda) => c.carga_VA / (c.cantidad ?? 1);
const cada = (c: readonly CargaDemanda[]) => c.flatMap((x) => Array<number>(x.cantidad ?? 1).fill(una(x)));
const mala = (c: CargaDemanda) => !Number.isFinite(c.carga_VA) || c.carga_VA < 0 || (c.cantidad !== undefined && !(Number.isInteger(c.cantidad) && c.cantidad > 0));

/** Lo que piden 220.12 y 220.52 en una vivienda: alumbrado con tomas, tomas de cocina y lavandería. */
function generalVivienda(area_m2: number, de: (...k: ClaseDemanda[]) => CargaDemanda[]) {
  const v = tabla.circuitosVivienda, uso = tabla.alumbrado.usos[0], conectada_VA = suma(de('alumbrado', 'tomas')), minima_VA = area_m2 * uso.carga_VAm2;
  const cocina = de('cocina'), lavanderia = de('lavanderia'), nCocina = Math.max(cocina.length, v.minimoCocina);
  const alumbrado_VA = Math.max(conectada_VA, minima_VA), cocina_VA = nCocina * v.carga_VA;
  const lavanderia_VA = Math.max(v.minimoLavanderia * v.carga_VA, lavanderia.reduce((a, c) => a + Math.max(c.carga_VA, v.carga_VA), 0));
  const pasos: Paso[] = [
    { nombre: 'Alumbrado y tomas de uso general', formula: 'El mayor entre el área × 33 VA/m² (220.12) y lo conectado', sustitucion: `${es(area_m2, 1)} × ${uso.carga_VAm2} = ${es(minima_VA)}; conectado ${es(conectada_VA)}`, valor: alumbrado_VA, unidad: 'VA' },
    { nombre: 'Tomas de cocina', formula: `1.500 VA por circuito, mínimo ${v.minimoCocina} (220.52(A))`, sustitucion: `${nCocina} × ${es(v.carga_VA)}`, valor: cocina_VA, unidad: 'VA' },
    { nombre: 'Lavandería', formula: '1.500 VA o más por circuito, mínimo 1 (220.52(B))', valor: lavanderia_VA, unidad: 'VA' }
  ];
  const advertencias = [
    ...(cocina.length < v.minimoCocina ? [`La norma pide al menos dos circuitos de 20 A para las tomas de la cocina, 210.11(C)(1). Aquí hay ${cocina.length === 1 ? 'uno marcado' : 'cero marcados'} y se cuentan dos.`] : []),
    ...(lavanderia.length < v.minimoLavanderia ? ['La norma pide al menos un circuito de 20 A para la lavandería, 210.11(C)(2). No hay ninguno marcado y se cuenta uno.'] : [])
  ];
  return { total_VA: alumbrado_VA + cocina_VA + lavanderia_VA, conectada_VA: conectada_VA + suma(cocina) + suma(lavanderia), pasos, advertencias };
}

/** Método general, parte III de la sección 220: cada tipo de carga con su factor, más el 25 % del motor mayor (430.24). */
export function demandaGeneral({ uso, area_m2, cargas }: PedidoDemanda): Resultado<Demanda | null> {
  const u = tabla.alumbrado.usos.find((x) => x.id === uso), refs = [ref(`Tabla ${tabla.alumbrado.tabla}`), ref(`Tabla ${tabla.factoresAlumbrado.tabla}`)];
  if (!u) return nada(['Ese uso no está en la tabla.'], refs);
  if (!(area_m2! > 0) || !Number.isFinite(area_m2)) return nada(['Escribe el área construida: la norma pide contar el alumbrado por metro cuadrado.'], refs);
  if (cargas.some(mala)) return nada(['Hay un circuito con una carga que no es un número de 0 en adelante.'], refs);
  const de = (...k: ClaseDemanda[]) => cargas.filter((c) => k.includes(c.clase)), vivienda = u.id === 'vivienda';
  const grupos: GrupoDemanda[] = [], pasos: Paso[] = [], advertencias: string[] = [], area = area_m2!;
  const grupo = (nombre: string, conectada_VA: number, contada_VA: number, demanda_VA: number, numeral: string, formula?: string, sustitucion?: string) => {
    if (!(contada_VA > 0)) return;
    grupos.push({ nombre, conectada_VA, contada_VA, factor: demanda_VA / contada_VA, demanda_VA, numeral });
    pasos.push({ nombre: `Demanda: ${nombre.toLowerCase()}`, formula: formula ?? `100 % (${numeral})`, ...(sustitucion && { sustitucion }), valor: demanda_VA, unidad: 'VA' });
  };
  const alCien = (nombre: string, c: CargaDemanda[], numeral: string) => grupo(nombre, suma(c), suma(c), suma(c), numeral);

  if (vivienda) {
    const g = generalVivienda(area, de), t = porTramos(g.total_VA, TRAMOS.vivienda), f = tabla.artefactosFijos, fijos = de('fijo'), nFijos = unidades(fijos);
    pasos.push(...g.pasos);
    advertencias.push(...g.advertencias);
    grupo('Alumbrado, tomas, cocina y lavandería', g.conectada_VA, g.total_VA, t.demanda_VA, 'Tabla 220.42', 'Primeros 3.000 VA al 100 %, hasta 120.000 al 35 % y el resto al 25 %', t.texto);
    const factor = nFijos >= f.desde ? f.factor_pct / 100 : 1;
    grupo('Artefactos fijos', suma(fijos), suma(fijos), suma(fijos) * factor, f.numeral, `Con ${f.desde} o más, ${f.factor_pct} % (${f.numeral})`, `${nFijos} artefactos: ${es(suma(fijos))} × ${es(factor, 2)}`);
    const estufas = de('estufa'), r = demandaEstufas(cada(estufas).map((x) => x / 1000));
    grupo('Estufas y hornos', suma(estufas), suma(estufas), r.demanda_kW * 1000, 'Tabla 220.55', 'Tabla 220.55', r.texto);
    if (r.aviso) advertencias.push(r.aviso);
    if (unidades(estufas) > 1) advertencias.push(PENDIENTE(tabla.estufas.tabla));
    const secadoras = de('secadora'), contada = cada(secadoras).reduce((a, x) => a + Math.max(x, tabla.secadora.minimo_VA), 0);
    grupo('Secadoras', suma(secadoras), contada, contada, tabla.secadora.numeral, `La placa, y al menos ${es(tabla.secadora.minimo_VA)} VA cada una`);
  } else {
    const alumbrado = suma(de('alumbrado')), minima = area * u.carga_VAm2, contada = Math.max(alumbrado, minima), t = porTramos(contada, TRAMOS[u.tramos]);
    pasos.push({ nombre: 'Alumbrado', formula: `El mayor entre el área × ${u.carga_VAm2} VA/m² (220.12) y lo conectado`, sustitucion: `${es(area, 1)} × ${u.carga_VAm2} = ${es(minima)}; conectado ${es(alumbrado)}`, valor: contada, unidad: 'VA' });
    grupo('Alumbrado', alumbrado, contada, t.demanda_VA, 'Tabla 220.42', 'Factores de la Tabla 220.42', t.texto);
    // En un local, las tomas de cocina y lavandería son tomas como las demás: los 1.500 VA son solo de viviendas.
    const tomas = suma(de('tomas', 'cocina', 'lavanderia')), minTomas = u.id === 'oficina' ? area * tabla.tomasOficina.carga_VAm2 : 0, contadas = Math.max(tomas, minTomas), tt = porTramos(contadas, tabla.factoresTomas.tramos);
    if (minTomas > tomas) pasos.push({ nombre: 'Tomas', formula: `Al menos ${tabla.tomasOficina.carga_VAm2} VA/m² en oficinas (${tabla.tomasOficina.numeral})`, sustitucion: `${es(area, 1)} × ${tabla.tomasOficina.carga_VAm2}`, valor: contadas, unidad: 'VA' });
    grupo('Tomas', tomas, contadas, tt.demanda_VA, 'Tabla 220.44', 'Primeros 10.000 VA al 100 % y el resto al 50 %', tt.texto);
    const cocina = de('estufa'), n = unidades(cocina), k = tabla.cocinaComercial, factor = (k.factor_pct[Math.min(n, k.factor_pct.length) - 1] ?? 100) / 100;
    const dosMayores = cada(cocina).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
    grupo('Equipos de cocina', suma(cocina), suma(cocina), Math.max(suma(cocina) * factor, dosMayores), 'Tabla 220.56', 'Factor por cantidad de equipos; nunca menos que los dos mayores', `${n} equipos: ${es(suma(cocina))} × ${es(factor, 2)}; los dos mayores ${es(dosMayores)}`);
    if (n > 2) advertencias.push(PENDIENTE(k.tabla));
    alCien('Artefactos fijos', de('fijo', 'secadora'), '220.14(A)');
    if (contada > 0) advertencias.push('El alumbrado de un local suele quedar prendido tres horas o más. Si es así, el alimentador y su protección se escogen con el 125 % de esa parte (215.2 y 215.3).');
  }
  if (u.pendiente) advertencias.push(PENDIENTE(`${tabla.alumbrado.tabla}${u.tramos === 'demas' ? '' : ' y la Tabla 220.42'}`));
  alCien('Aire acondicionado', de('aire'), '220.50');
  alCien('Motores', de('motor'), '220.50');
  alCien('Cargadores de vehículos', de('vehiculo'), VEHICULOS);
  alCien('Otras cargas', de('otro'), '220.14');
  const motores = de('aire', 'motor'), mayor = Math.max(0, ...motores.map(una)), extra = mayor * (tabla.motorMayor.factor_pct / 100 - 1);
  if (extra > 0) {
    grupos.push({ nombre: 'Motor mayor, 25 % más', conectada_VA: 0, contada_VA: extra, factor: 1, demanda_VA: extra, numeral: tabla.motorMayor.numeral });
    pasos.push({ nombre: 'Motor mayor', formula: `25 % del motor de más corriente (${tabla.motorMayor.numeral})`, sustitucion: `${es(mayor)} × 0,25`, valor: extra, unidad: 'VA' });
  }
  return cerrar(grupos, pasos, advertencias, cargas);
}

/** Método opcional para una vivienda, 220.82: 10 kVA al 100 % y el resto al 40 %, más el aire acondicionado al 100 %. */
export function demandaOpcional({ area_m2, cargas }: Omit<PedidoDemanda, 'uso'>): Resultado<Demanda | null> {
  const o = tabla.opcionalVivienda;
  if (!(area_m2! > 0) || !Number.isFinite(area_m2)) return nada(['Escribe el área construida: la norma pide contar el alumbrado por metro cuadrado.'], [ref(o.numeral)]);
  if (cargas.some(mala)) return nada(['Hay un circuito con una carga que no es un número de 0 en adelante.'], [ref(o.numeral)]);
  const de = (...k: ClaseDemanda[]) => cargas.filter((c) => k.includes(c.clase)), g = generalVivienda(area_m2!, de), placa = de('fijo', 'estufa', 'secadora', 'motor', 'otro'), aire = suma(de('aire')), vehiculos = suma(de('vehiculo'));
  const total = g.total_VA + suma(placa), t = porTramos(total, [{ hasta_VA: o.primeros_VA, factor_pct: 100 }, { hasta_VA: null, factor_pct: o.resto_pct }]);
  const grupos: GrupoDemanda[] = [
    { nombre: 'Cargas generales', conectada_VA: g.conectada_VA + suma(placa), contada_VA: total, factor: t.demanda_VA / total, demanda_VA: t.demanda_VA, numeral: '220.82(B)' },
    ...(aire > 0 ? [{ nombre: 'Aire acondicionado', conectada_VA: aire, contada_VA: aire, factor: 1, demanda_VA: aire, numeral: '220.82(C)' }] : []),
    ...(vehiculos > 0 ? [{ nombre: 'Cargadores de vehículos', conectada_VA: vehiculos, contada_VA: vehiculos, factor: 1, demanda_VA: vehiculos, numeral: VEHICULOS }] : [])
  ];
  const pasos: Paso[] = [
    ...g.pasos,
    { nombre: 'Aparatos fijos, estufas, secadoras y motores', formula: 'La placa de cada uno, 220.82(B)(3) y (4)', valor: suma(placa), unidad: 'VA' },
    { nombre: 'Demanda: cargas generales', formula: 'Primeros 10.000 VA al 100 % y el resto al 40 %', sustitucion: t.texto, valor: t.demanda_VA, unidad: 'VA' },
    ...(aire > 0 ? [{ nombre: 'Demanda: aire acondicionado', formula: '100 % (220.82(C)(1))', valor: aire, unidad: 'VA' }] : []),
    ...(vehiculos > 0 ? [{ nombre: 'Demanda: cargadores de vehículos', formula: `100 %, es carga continua (${VEHICULOS})`, valor: vehiculos, unidad: 'VA' }] : [])
  ];
  return cerrar(grupos, pasos, g.advertencias, cargas, [ref(o.numeral)]);
}

function cerrar(grupos: GrupoDemanda[], pasos: Paso[], advertencias: string[], cargas: readonly CargaDemanda[], refs?: Ref[]): Resultado<Demanda> {
  const demanda_VA = grupos.reduce((a, g) => a + g.demanda_VA, 0), numerales = [...new Set(grupos.map((g) => g.numeral))];
  return {
    valor: { grupos, conectada_VA: suma(cargas), demanda_VA },
    pasos: [...pasos, { nombre: 'Demanda máxima', formula: 'La suma de las demandas', sustitucion: grupos.map((g) => es(g.demanda_VA)).join(' + '), valor: demanda_VA, unidad: 'VA' }],
    advertencias, referencias: refs ?? [ref(`Tabla ${tabla.alumbrado.tabla}`), ...numerales.map(ref)]
  };
}
