import acometida from '../tables/epm-acometidas.json';
import estructuras from '../tables/epm-estructuras.json';
import demanda from '../tables/epm-ra8-009.json';
import red from '../tables/epm-redes-aereas.json';
import retenidas from '../tables/epm-retenidas.json';
import transformador from '../tables/epm-transformadores.json';
import type { Con, TemaOperador } from './contrato';

/** EPM, con todos los temas. Es el operador de un proyecto mientras no se escoja otro. */
export const EPM: Con<TemaOperador> = { id: 'epm', nombre: 'EPM', zona: 'Antioquia', acometida, demanda, red, estructuras, retenidas, transformador };
