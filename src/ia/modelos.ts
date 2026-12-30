import catalogo from '../../tools/ia/modelos.json';

/** Los modelos que ofrece la app y para qué equipo es cada uno. Los datos salen de tools/ia/modelos.json, el mismo archivo con que se miden: lo que se midió
 * es lo que se baja, byte por byte. Agregar uno aquí exige haberlo medido (docs/ia-local.md). */

export interface ModeloIA { id: string; nombre: string; repo: string; revision: string; archivo: string; bytes: number; sha256: string; licencia: string }
export interface Oferta extends ModeloIA { /** Memoria del celular desde la que va cómodo, GB. */ ram_GB: number; paraQue: string }

export const MOTOR_IA = catalogo.motor;
const TODOS = catalogo.modelos as ModeloIA[];
const de = (id: string, ram_GB: number, paraQue: string): Oferta => ({ ...TODOS.find((m) => m.id === id)!, ram_GB, paraQue });

/** Del más pesado al más liviano. En 12 GB se sugiere E2B: acierta lo mismo dentro del error de la medición (docs/ia-local.md, quinto examen). */
export const MODELOS: readonly Oferta[] = [
  de('gemma-4-e4b', 15, 'Tarda casi el doble y ocupa más, para acertar casi lo mismo. Para celulares de 16 GB de memoria.'),
  de('gemma-4-e2b', 7, 'El que mejor rinde: rápido y liviano. Para celulares de 8 y 12 GB.')
];

export const direccionDe = (m: ModeloIA) => `https://huggingface.co/${m.repo}/resolve/${m.revision}/${m.archivo}`;
/** El que se recomienda para la memoria del equipo. undefined: no alcanza para ninguno. */
export const recomendado = (ram_GB: number | undefined): Oferta | undefined => (ram_GB === undefined ? MODELOS[MODELOS.length - 1] : MODELOS.find((m) => ram_GB >= m.ram_GB));
export const tamano = (bytes: number) => `${(bytes / 1e9).toFixed(1).replace('.', ',')} GB`;
