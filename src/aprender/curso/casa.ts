import { nuevoEnColombia } from '../../model/perfil';
import { agregarCircuito, editarCircuito, filasDe, tipoDe, type Fila, type TipoCircuito } from '../../orden/circuitos';
import { agregarConjunto, ajustarAlimentadores, armar } from '../../orden/crear';
import { newProject, type Feeder, type Project } from '../../types';
import type { SistemaBtId } from '../../calc/co/perfil';

/** Los proyectos con que se practica. Cada lección empieza en uno listo, con lo que hay que hacer o con lo que está mal. No son del usuario: la app no
 * pregunta si guardarlos. */

export const TD = 'TD-1';
export const NOMBRE_PRACTICA = 'Casa de práctica', NOMBRE_LOCAL = 'Local de práctica';
const nuevo = (nombre: string, sistema: SistemaBtId): Project => nuevoEnColombia(newProject(nombre), sistema);

/** La casa con sus seis circuitos: alumbrado, tomas, dos de cocina, lavadora y ducha. */
export const casa = (): Project => agregarConjunto(armar(nuevo(NOMBRE_PRACTICA, '1f3h-120-240'), 'casa'), TD, 'casa');
export const local = (): Project => armar(nuevo(NOMBRE_LOCAL, '3f4h-120-208'), 'local');
export const conCircuitos = (p: Project, tipos: readonly TipoCircuito[], tablero = TD): Project => ajustarAlimentadores(tipos.reduce((q, tipo) => agregarCircuito(q, tablero, { tipo }).project, p));
export const casaVacia = (): Project => armar(nuevo(NOMBRE_PRACTICA, '1f3h-120-240'), 'casa');

export const deTipo = (p: Project, tipo: TipoCircuito): Feeder[] => p.feeders.filter((f) => !f.feedsBoardId && !!f.way && tipoDe(p, f) === tipo);
export const vatiosDe = (f: Feeder | undefined): number => (f?.loadItems ?? []).reduce((s, x) => s + x.quantity * x.unitWatts, 0);
export const cambia = (p: Project, tipo: TipoCircuito, c: Parameters<typeof editarCircuito>[2]): Project => deTipo(p, tipo).slice(0, 1).reduce((q, f) => editarCircuito(q, f.id, c), p);
/** La fila de un circuito como se ve en Cargas. */
export const fila = (p: Project, nombre: string, tablero = TD): Fila => filasDe(p, tablero).find((x) => x.nombre === nombre)!;
/** Sin GFCI ni diferencial en ningún circuito. */
export const sinProteccionTierra = (p: Project): Project => ({ ...p, feeders: p.feeders.map(({ tierra: _, rcbo: __, rcdMa: ___, ...f }) => ({ ...f }) as Feeder) });
export const conTransformador = (p: Project, kVA: number): Project => ({ ...p, boards: p.boards.map((b) => (b.supply ? { ...b, supply: { ...b.supply, trafoKva: kVA } } : b)) });
