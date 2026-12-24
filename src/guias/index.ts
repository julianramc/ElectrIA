import { DUCHA } from './ducha';
import { FOTOCELDA } from './fotocelda';
import { MOTOR } from './motor';
import { SUICHE } from './suiche';
import type { Guia } from './tipos';
import { TOMA } from './toma';

/** Las guías de instalación de la app, en el orden en que se muestran. */
export const GUIAS: Guia[] = [FOTOCELDA, TOMA, SUICHE, DUCHA, MOTOR];

export { EMERGENCIA, QUIEN } from './comun';
export { porDefecto, type ContenidoGuia, type Elegido, type Guia, type PasoGuia } from './tipos';
