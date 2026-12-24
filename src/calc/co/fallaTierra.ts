import tabla from '../../norms/tables/ntc-2050-210-8.json';
import type { Estado, Ref, Resultado } from '../resultado';

/** Dónde se exige protección de personas contra falla a tierra (GFCI o diferencial) y si la que hay sirve.
 * NTC 2050, 210.8, y los casos que agrega el RETIE. Piscinas, clínicas y obras tienen reglas propias que no están aquí. */

export type UsoInstalacion = 'vivienda' | 'otro';
export type LugarTomas = 'bano' | 'cocina' | 'lavaplatos' | 'lavanderia' | 'ducha' | 'exterior' | 'azotea' | 'garaje' | 'sotano' | 'gatera' | 'mojado' | 'vestidor' | 'botes';
/** Lo que alimenta el circuito. Los aparatos tienen regla propia, sin importar el lugar. */
export type CargaTierra = 'tomas' | 'alumbrado' | 'ducha' | 'lavavajillas' | 'vehiculo' | 'otra';

export const CARGAS_TIERRA: Record<CargaTierra, string> = {
  tomas: 'Tomacorrientes', alumbrado: 'Alumbrado', ducha: 'Ducha eléctrica sin resistencia blindada', lavavajillas: 'Lavavajillas', vehiculo: 'Cargador de vehículo eléctrico', otra: 'Otra carga'
};
interface Lugar { id: LugarTomas; nombre: string; vivienda: string | null; otro: string | null }
export const LUGARES = tabla.lugares as readonly Lugar[];
export const lugaresDe = (uso: UsoInstalacion): readonly Lugar[] => LUGARES.filter((l) => l[uso]);

const ntc = (numeral: string): Ref => ({ norma: tabla.norma, numeral, edicion: tabla.edicion });
const retie = (libro: 2 | 3, numeral: string): Ref => ({ norma: `RETIE L${libro}`, numeral, edicion: 'Resolución 40284 del 23 de junio de 2026' });
const TABLERO = retie(3, 'Artículo 3.28.1, literal h'), PERSONAS = retie(2, '2.3.17.2.1, literal a');

/** Un GFCI Clase A dispara a 6 mA. Un diferencial protege personas hasta 30 mA, RETIE L2; más arriba solo protege equipos. */
export const CLASE_A_mA = 6;
export const PERSONAS_mA = 30;

export interface PedidoTierra {
  uso: UsoInstalacion;
  carga: CargaTierra;
  lugares: readonly LugarTomas[];
  fases: 1 | 3;
  /** Entre conductores y contra tierra. */
  tension_V: number;
  tensionTierra_V: number;
  proteccion_A: number;
  /** GFCI en el propio tomacorriente. */
  enToma?: boolean;
  /** Diferencial del circuito en el tablero. */
  diferencial_mA?: number;
}

export interface ProteccionTierra {
  exige: boolean;
  motivos: { texto: string; ref: Ref }[];
  /** undefined: no la exige y no tiene. */
  estado?: Estado;
}

function motivosDe(p: PedidoTierra): ProteccionTierra['motivos'] {
  if (p.carga === 'ducha') return [{ texto: 'Ducha eléctrica sin resistencia blindada', ref: retie(3, 'Artículo 3.17.15, literal c') }];
  if (p.carga === 'vehiculo') return [{ texto: 'Punto de carga de un vehículo eléctrico', ref: retie(3, 'Artículo 3.17.7, literal l') }];
  if (p.carga === 'lavavajillas') return p.uso === 'vivienda' ? [{ texto: 'Lavavajillas en una vivienda', ref: ntc('210.8(D)') }] : [];
  if (p.carga === 'alumbrado') return p.lugares.includes('gatera') && p.tension_V <= 120 ? [{ texto: 'Alumbrado en un espacio bajo', ref: ntc('210.8(E)') }] : [];
  if (p.carga !== 'tomas') return [];
  const v = tabla.vivienda, o = tabla.otro;
  const alcanza = p.uso === 'vivienda'
    ? p.fases === 1 && p.tension_V <= v.tension_V && v.corrientes_A.includes(p.proteccion_A)
    : p.tensionTierra_V <= o.tensionTierra_V && p.proteccion_A <= (p.fases === 3 ? o.trifasico_A : o.monofasico_A);
  if (!alcanza) return [];
  return lugaresDe(p.uso).filter((l) => p.lugares.includes(l.id)).map((l) => ({
    texto: l.id === 'cocina' && p.uso === 'otro' ? 'Cocina' : l.nombre, ref: ntc(`${tabla.seccion}${l[p.uso]}`)
  }));
}

export function proteccionTierra(p: PedidoTierra): Resultado<ProteccionTierra> {
  const motivos = motivosDe(p), exige = motivos.length > 0, mA = p.diferencial_mA, advertencias: string[] = [];
  const paraPersonas = mA !== undefined && mA > 0 && mA <= PERSONAS_mA;
  const estado: Estado | undefined = p.enToma || paraPersonas ? 'cumple' : exige ? 'no-cumple' : undefined;
  if (exige && estado === 'no-cumple') {
    advertencias.push(mA ? `El diferencial de ${mA} mA protege equipos, no personas. Usa uno de ${PERSONAS_mA} mA o menos.` : 'Falta la protección. Pon un tomacorriente GFCI o un interruptor diferencial en el tablero.');
  } else if (exige && !p.enToma && mA! > CLASE_A_mA) {
    advertencias.push(`El RETIE acepta un diferencial de ${mA} mA en el tablero en vez del GFCI. La NTC 2050 define el GFCI como Clase A, que dispara a ${CLASE_A_mA} mA.`);
  }
  return {
    valor: { exige, motivos, estado }, pasos: [], advertencias,
    referencias: exige ? [...motivos.map((m) => m.ref), TABLERO, PERSONAS].filter((r, i, t) => t.findIndex((x) => x.norma === r.norma && x.numeral === r.numeral) === i) : [ntc('210.8')]
  };
}
