/** Qué se ha hecho en Aprender. Se guarda en este equipo; si se pierde, solo se vuelve a marcar. */

export type Marca = 'la-se' | 'dudosa' | 'no-la-se';
export interface Hecho { /** La práctica se terminó. */ practica?: true; marca?: Marca; en: number }
const LLAVE = 'electria.aprender', MARCAS: readonly Marca[] = ['la-se', 'dudosa', 'no-la-se'];

export function leerProgreso(): Record<string, Hecho> {
  try {
    const v = JSON.parse(localStorage.getItem(LLAVE) ?? 'null') as Record<string, Partial<Hecho>> | null;
    if (!v || typeof v !== 'object') return {};
    return Object.fromEntries(Object.entries(v).filter(([, x]) => x && typeof x === 'object').map(([k, x]) => [k, {
      en: typeof x.en === 'number' ? x.en : 0, ...(x.practica === true && { practica: true as const }), ...(x.marca && MARCAS.includes(x.marca) && { marca: x.marca })
    }]));
  } catch { return {}; }
}
export function anotar(id: string, cambio: Partial<Omit<Hecho, 'en'>>, ahora = Date.now()): Record<string, Hecho> {
  const todo = leerProgreso(), x = { ...todo, [id]: { ...todo[id], ...cambio, en: ahora } };
  try { localStorage.setItem(LLAVE, JSON.stringify(x)); } catch { /* sin espacio: no se guarda */ }
  return x;
}
