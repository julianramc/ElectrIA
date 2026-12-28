import { usoDe } from '../calc/co/fallaTierraProyecto';
import type { BateriaFv } from '../calc/fv/bateria';
import { proteccionBateria, type ConexionBateria, type ProteccionBateria } from '../calc/fv/proteccionBateria';
import type { Resultado } from '../calc/resultado';
import type { Feeder, Project } from '../types';

/** La batería del sistema solar con su conexión, tomadas del proyecto: para la página Solar, el unifilar y la memoria. */
export interface BateriaDeProyecto {
  bateria: BateriaFv;
  conexion: ConexionBateria;
  resultado: Resultado<ProteccionBateria | null>;
}

export function bateriaDe(p: Project): BateriaDeProyecto | undefined {
  const bateria = p.pv?.almacenamiento?.bateria, conexion = p.pv?.almacenamiento?.conexion;
  if (p.perfil !== 'co' || !bateria || !conexion) return undefined;
  return { bateria, conexion, resultado: proteccionBateria({ ...conexion, ...bateria, vivienda: usoDe(p) === 'vivienda', ambiente_C: p.ambientC }) };
}

/** El circuito del unifilar del que cuelga la batería: el de los paneles si comparten inversor; si no, el suyo. */
export const circuitoBateria = (p: Project): string | undefined => {
  const pv = p.pv, c = pv?.almacenamiento?.conexion;
  return p.perfil === 'co' && pv?.boardId && pv.almacenamiento?.bateria && c ? `${c.acople === 'hibrido' ? 'PV' : 'BAT'}-${pv.boardId}` : undefined;
};

/** La batería que se dibuja debajo de ese circuito; ausente en los demás. */
export const bateriaEn = (p: Project, f: Pick<Feeder, 'id' | 'generation'>): BateriaDeProyecto | undefined => (f.generation && circuitoBateria(p) === f.id ? bateriaDe(p) : undefined);
