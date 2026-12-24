import { FOTOCELDA } from './fotocelda';
import type { Guia } from './tipos';

/** Las guías de instalación de la app, en el orden en que se muestran. */
export const GUIAS: Guia[] = [FOTOCELDA];

export { EMERGENCIA, QUIEN } from './comun';
export { porDefecto, type ContenidoGuia, type Elegido, type Guia, type PasoGuia } from './tipos';
