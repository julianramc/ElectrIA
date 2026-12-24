import { DUCHA } from './ducha';
import { FOTOCELDA } from './fotocelda';
import { MOTOR } from './motor';
import { SOLAR_AISLADO } from './solarAislado';
import { SOLAR_HIBRIDO } from './solarHibrido';
import { SOLAR_RED } from './solarRed';
import { SUICHE } from './suiche';
import type { Guia } from './tipos';
import { TOMA } from './toma';

/** Las guías de instalación de la app, en el orden en que se muestran. */
export const GUIAS: Guia[] = [FOTOCELDA, TOMA, SUICHE, DUCHA, MOTOR, SOLAR_RED, SOLAR_AISLADO, SOLAR_HIBRIDO];

export { EMERGENCIA, QUIEN } from './comun';
export { porDefecto, type ContenidoGuia, type Elegido, type Guia, type PasoGuia } from './tipos';
