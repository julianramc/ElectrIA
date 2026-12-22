import { forgetNetworks } from './network';

/** Perfil del proyecto abierto: 'co' usa las tablas de la NTC 2050 y calibres AWG; sin perfil, las IEC de siempre.
 * Se fija al abrir o cambiar el proyecto, igual que sus filas de cable (setProjectCables). */
export type Perfil = 'co';
let activo: Perfil | undefined;

export const enColombia = (): boolean => activo === 'co';
export function setPerfil(perfil: unknown): void {
  const nuevo = perfil === 'co' ? 'co' : undefined;
  if (nuevo === activo) return;
  activo = nuevo;
  forgetNetworks();
}
