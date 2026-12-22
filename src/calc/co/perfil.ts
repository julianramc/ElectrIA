import type { Ref } from '../resultado';

/** Perfil Colombia: frecuencia y tensiones normalizadas. Los demás datos del país (conductores, colores) están en
 * src/norms/tables/. */

const EDICION = 'Resolución 40284 del 23 de junio de 2026';
const NIVELES: Ref = { norma: 'RETIE L3', numeral: 'Título 9', edicion: EDICION };
const COLORES: Ref = { norma: 'RETIE L3', numeral: 'Tabla 3.5.a', edicion: EDICION };

export const FRECUENCIA_HZ = 60;

export type SistemaBtId = '1f3h-120-240' | '3f4h-120-208' | '3f4h-277-480';

export interface SistemaBt {
  id: SistemaBtId;
  nombre: string;
  fases: 1 | 3;
  hilos: 3 | 4;
  /** Entre conductores activos. */
  tensionFaseFase_V: number;
  tensionFaseNeutro_V: number;
  /** Su fila en src/norms/tables/retie-3-5-a.json. */
  coloresId: string;
  referencias: Ref[];
  /** Lo que hay que tener en cuenta al usarlo. */
  aviso?: string;
}

export const SISTEMAS_BT: readonly SistemaBt[] = [
  {
    id: '1f3h-120-240', nombre: 'Monofásico trifilar 120/240 V', fases: 1, hilos: 3, tensionFaseFase_V: 240, tensionFaseNeutro_V: 120,
    coloresId: '1f-240-120', referencias: [NIVELES, COLORES]
  },
  {
    id: '3f4h-120-208', nombre: 'Trifásico 120/208 V', fases: 3, hilos: 4, tensionFaseFase_V: 208, tensionFaseNeutro_V: 120,
    coloresId: '3fy-208-120', referencias: [NIVELES, COLORES]
  },
  {
    id: '3f4h-277-480', nombre: 'Trifásico 277/480 V', fases: 3, hilos: 4, tensionFaseFase_V: 480, tensionFaseNeutro_V: 277,
    coloresId: '3fy-480-277', referencias: [COLORES, NIVELES],
    aviso: 'No es una tensión de red de uso general: requiere transformador propio y señalar la tensión en los equipos (RETIE L3, Título 9).'
  }
];

export const TENSIONES_MT_KV = [13.2, 44] as const;

export const PERFIL_CO = { frecuencia_Hz: FRECUENCIA_HZ, sistemasBt: SISTEMAS_BT, tensionesMt_kV: TENSIONES_MT_KV, referencias: [NIVELES] } as const;

export const sistemaBt = (id: SistemaBtId): SistemaBt => SISTEMAS_BT.find((s) => s.id === id)!;

/** Si los estudios de red heredados (electrical.ts, network/) sirven para este sistema. Suponen una red trifásica y sacan
 * la tensión fase-neutro como U / √3: en 120/240 V darían 139 V en vez de 120 V. Mientras no se adapten, un proyecto en
 * un sistema que no cumple esto no puede usar esos estudios. */
export const sirveMotorTrifasico = (s: Pick<SistemaBt, 'fases' | 'tensionFaseFase_V' | 'tensionFaseNeutro_V'>): boolean =>
  s.fases === 3 && Math.abs(s.tensionFaseFase_V / Math.sqrt(3) / s.tensionFaseNeutro_V - 1) < 0.01;
