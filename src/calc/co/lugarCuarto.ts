import { buildingInfoOf } from '../building';
import { lugar, type Lugar } from './iluminacion';
import type { BuildingRoom, Project } from '../../types';

/** Qué fila del RETILAP le toca a cada tipo de cuarto de la app. Es un punto de partida que se cambia al iluminar el cuarto: donde caben dos filas va la más
 * exigente (un parqueadero, como abierto al público). */
const LUGAR_DE_TIPO: Record<string, string> = {
  apartment: 'vivienda', villa: 'vivienda', living: 'vivienda', bedroom: 'vivienda', kitchen: 'vivienda', bathroom: 'vivienda',
  office: '26.2', retail: '27.1', fnb: '29.3', hotel: 'hotel', lobby: '1.1', toilet: '2.4', gym: '2.3', parking: '34.5', plant: '20.4', store: '4.1'
};
const OTRO = lugar('otro')!;
const deTipo = (tipo: string) => lugar(LUGAR_DE_TIPO[tipo] ?? '') ?? OTRO;

export const lugarDeCuarto = (cuarto: Pick<BuildingRoom, 'type' | 'alumbrado'>): Lugar => lugar(cuarto.alumbrado?.lugar ?? '') ?? deTipo(cuarto.type);

/** La fila de VEEI: la escogida o la del lugar. Las zonas comunes de un edificio con viviendas tienen la suya. */
export function usoDeCuarto(p: Project, cuarto: BuildingRoom): string | undefined {
  if (cuarto.alumbrado?.uso) return cuarto.alumbrado.uso;
  const x = lugarDeCuarto(cuarto);
  if (x.uso === 'comunes' && buildingInfoOf(p).rooms.some((r) => r.buildingId === cuarto.buildingId && lugarDeCuarto(r).ref === 'vivienda')) return 'comunesResidencial';
  return x.uso && x.uso !== 'especial' ? x.uso : undefined;
}
