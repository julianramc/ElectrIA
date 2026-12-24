import type { Articulo, TipoArticulo } from '../../consulta/buscador';

/** El texto del RETIE, que es una norma pública. Lo escribe `npm run normas:exportar` desde los libros oficiales y va comprimido
 * (gzip en base64): 385 KB en vez de 1,1 MB. La NTC 2050 y las normas de EPM no pueden estar aquí (AGENTS.md). */

type Fila = [libro: number, tipo: number, numeral: string, titulo: string, pagina: number, texto: [pagina: number, texto: string][]];
const TIPOS: TipoArticulo[] = ['capitulo', 'titulo', 'articulo', 'numeral', 'anexo'];

export async function cargarRetie(): Promise<Articulo[]> {
  const { norma, edicion, articulos } = (await import('./texto.json')).default;
  const gzip = new DecompressionStream('gzip'), entrada = gzip.writable.getWriter();
  const bytes = Uint8Array.from(atob(articulos), (c) => c.charCodeAt(0));
  const [filas] = await Promise.all([new Response(gzip.readable).json() as Promise<Fila[]>, entrada.write(bytes), entrada.close()]);
  return filas.map(([libro, tipo, numeral, titulo, pagina, texto]) => ({ norma, edicion, libro: libro || null, tipo: TIPOS[tipo], numeral, titulo, pagina, texto: texto.map(([p, t]) => ({ pagina: p, texto: t })) }));
}
