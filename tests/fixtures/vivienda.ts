import { viviendaEjemplo } from '../../src/data/viviendaEjemplo';
import type { Project } from '../../src/types';

/** La vivienda de ejemplo con sus circuitos repetidos hasta tener n, en tantos tableros como hagan falta. */
export function casaDe(n: number): Project {
  const base = viviendaEjemplo(), [acometida] = base.feeders, ramales = base.feeders.slice(1);
  const tableros = Math.ceil(n / ramales.length), [medidor, tablero] = base.boards;
  return {
    ...base,
    name: `Vivienda de ${n} circuitos`,
    boards: [medidor, ...Array.from({ length: tableros }, (_, i) => ({ ...tablero, id: `TD-${i + 1}`, name: `Tablero ${i + 1}` }))],
    feeders: [
      ...Array.from({ length: tableros }, (_, i) => ({ ...acometida, id: `ALIM-${i + 1}`, feedsBoardId: `TD-${i + 1}`, name: `Tablero ${i + 1}` })),
      ...Array.from({ length: n }, (_, i) => ({ ...ramales[i % ramales.length], id: `C-${i + 1}`, boardId: `TD-${Math.floor(i / ramales.length) + 1}` }))
    ]
  };
}
