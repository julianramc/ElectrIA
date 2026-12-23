import { forgetNetworks } from './network';

/** Perfil del proyecto abierto: 'co' usa las tablas de la NTC 2050 y calibres AWG; sin perfil, las IEC de siempre.
 * Se fija al abrir o cambiar el proyecto, igual que sus filas de cable (setProjectCables). */
export type Perfil = 'co';
let activo: Perfil | undefined;

export const enColombia = (): boolean => activo === 'co';
/** Circuitos por diferencial cuando el tablero no dice cuántos: 6 en los formularios de Dubái. En Colombia no se agrupan
 * por defecto: la protección contra falla a tierra se elige en cada circuito. */
export const circuitosPorDiferencial = (): 0 | 6 => (activo === 'co' ? 0 : 6);

export function setPerfil(perfil: unknown): void {
  const nuevo = perfil === 'co' ? 'co' : undefined;
  if (nuevo === activo) return;
  activo = nuevo;
  forgetNetworks();
}
