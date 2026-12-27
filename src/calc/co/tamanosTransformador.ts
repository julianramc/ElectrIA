import { EPM } from '../../norms/operadores';
import { placas } from './transformador';

/** Potencias trifásicas de la red de 13,2 kV: las de la Tabla 5 de la guía GM-02 de EPM. Es la lista que usan los estudios de demanda y de
 * transformadores cuando el proyecto está en perfil Colombia, en lugar de los tres tamaños de DEWA. */
export const TRANSFORMADORES_EPM_kVA: readonly number[] = placas(3, 13.2, EPM).map((x) => x.potencia_kVA);
export const NOMBRE_LISTA_EPM = 'EPM, de 15 a 3.750 kVA';
export const TEXTO_LISTA_EPM = 'potencia comercial de la guía GM-02 de EPM (de 15 a 3.750 kVA)';

/** El tamaño con el que empieza un transformador nuevo: el mayor de la lista que no pase de 1.250 kVA. Es un punto de partida; el que
 * alcanza lo da el estudio. */
export const inicialEPM_kVA = (lista: readonly number[]): number => Math.max(...lista.filter((x) => x <= 1250), lista[0]);
