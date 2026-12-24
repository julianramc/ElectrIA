import tabla from '../../norms/tables/epm-ra8-009.json';
import type { Paso, Ref, Resultado } from '../resultado';
import type { Demanda, GrupoDemanda } from './demanda';

/** Demanda diversificada de un grupo de viviendas con las curvas de EPM (RA8-009), más los locales con su factor de
 * coincidencia y las zonas comunes. Sirve para el alimentador o el transformador que atiende a varios usuarios; la
 * demanda de cada vivienda se calcula con la NTC 2050. */

export type CurvaEpm = (typeof tabla.curvas)[number]['id'];
export const CURVAS_EPM: readonly { id: string; nombre: string }[] = tabla.curvas;

export interface PedidoEpm {
  curva: string;
  viviendas: number;
  /** Locales u oficinas y la suma de sus demandas máximas, cada una ya con sus factores. */
  locales?: number;
  locales_kVA?: number;
  /** Demanda máxima de las zonas comunes. */
  comunes_kVA?: number;
}

const es = (n: number, d = 2) => n.toLocaleString('es-CO', { maximumFractionDigits: d });
const entero = (n: number) => Number.isInteger(n) && n >= 0;

/** Demanda de n viviendas. Más allá de la última fila se usa su kVA por usuario, como pide la nota de la tabla. */
export function demandaViviendas_kVA(curva: string, viviendas: number): number | undefined {
  const c = tabla.curvas.find((x) => x.id === curva), n = c?.total_kVA.length ?? 0;
  if (!c || !entero(viviendas)) return undefined;
  if (viviendas === 0) return 0;
  return viviendas <= n ? c.total_kVA[viviendas - 1] : (viviendas * c.total_kVA[n - 1]) / n;
}

export function demandaEpm({ curva, viviendas, locales = 0, locales_kVA = 0, comunes_kVA = 0 }: PedidoEpm): Resultado<Demanda | null> {
  const c = tabla.curvas.find((x) => x.id === curva), k = tabla.coincidenciaComercial, casas = demandaViviendas_kVA(curva, viviendas);
  const refs: Ref[] = [
    ...(c && viviendas > 0 ? [{ norma: tabla.norma, numeral: `Tabla ${c.tabla}`, edicion: c.edicion }] : []),
    ...(locales > 0 || comunes_kVA > 0 ? [{ norma: tabla.norma, numeral: `Numeral ${k.numeral}`, edicion: k.edicion }] : [])
  ];
  if (!c || casas === undefined || !entero(locales) || !(locales_kVA >= 0) || !(comunes_kVA >= 0) || viviendas + locales === 0) {
    return { valor: null, pasos: [], advertencias: ['Escribe cuántas viviendas atiende el tablero.'], referencias: refs };
  }
  // Con viviendas, el factor comercial solo aplica desde cinco locales; sin ellas, desde dos. Las zonas comunes de un proyecto comercial entran con los locales.
  const fc = locales >= (viviendas > 0 ? k.minimoConViviendas : k.minimoSinViviendas) ? k.factor : 1, soloComercial = viviendas === 0;
  const comercial_kVA = locales > 0 ? locales_kVA + (soloComercial ? comunes_kVA : 0) : 0, comunes = soloComercial ? 0 : comunes_kVA;
  const grupos: GrupoDemanda[] = [], pasos: Paso[] = [];
  if (viviendas > 0) {
    const cada = c.total_kVA[0] * viviendas;
    grupos.push({ nombre: `${es(viviendas, 0)} ${viviendas === 1 ? 'vivienda' : 'viviendas'}, ${c.nombre.toLowerCase()}`, conectada_VA: cada * 1000, contada_VA: cada * 1000, factor: casas / cada, demanda_VA: casas * 1000, numeral: `Tabla ${c.tabla}` });
    pasos.push({ nombre: 'Viviendas', formula: viviendas <= c.total_kVA.length ? `Curva de ${c.nombre.toLowerCase()}, ${viviendas} usuarios` : `Más de ${c.total_kVA.length} usuarios: el kVA por usuario de la última fila`, sustitucion: `${es(casas / viviendas, 3)} kVA por vivienda × ${es(viviendas, 0)}`, valor: casas, unidad: 'kVA' });
  }
  if (comercial_kVA > 0) {
    grupos.push({ nombre: `${es(locales, 0)} ${locales === 1 ? 'local' : 'locales'}${soloComercial && comunes_kVA > 0 ? ' y zonas comunes' : ''}`, conectada_VA: comercial_kVA * 1000, contada_VA: comercial_kVA * 1000, factor: fc, demanda_VA: comercial_kVA * fc * 1000, numeral: `Numeral ${k.numeral}` });
    pasos.push({ nombre: 'Locales', formula: 'Suma de demandas × factor de coincidencia', sustitucion: `${es(comercial_kVA)} × ${es(fc)}`, valor: comercial_kVA * fc, unidad: 'kVA' });
  }
  if (comunes > 0) {
    grupos.push({ nombre: 'Zonas comunes', conectada_VA: comunes * 1000, contada_VA: comunes * 1000, factor: 1, demanda_VA: comunes * 1000, numeral: `Numeral ${k.numeral}` });
    pasos.push({ nombre: 'Zonas comunes', formula: 'Factor de coincidencia 1', valor: comunes, unidad: 'kVA' });
  }
  const demanda_VA = grupos.reduce((a, g) => a + g.demanda_VA, 0);
  pasos.push({ nombre: 'Demanda máxima', formula: 'La suma de las demandas', valor: demanda_VA / 1000, unidad: 'kVA' });
  return {
    valor: { grupos, conectada_VA: grupos.reduce((a, g) => a + g.conectada_VA, 0), demanda_VA },
    pasos,
    advertencias: viviendas === 1 ? ['EPM usa estas curvas para grupos. La demanda de una sola vivienda se calcula con la NTC 2050.'] : [],
    referencias: refs
  };
}
