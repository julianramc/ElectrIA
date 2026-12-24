/** Dónde está la imagen de cada página del RETIE que tiene una tabla o una figura: «3-51» es la página 51 del Libro 3. Las escribe
 * tools/consulta/paginas.py. Van importadas, y no en public/, para que la versión web también las guarde para usarla sin internet. */
export const PAGINAS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./paginas/*.webp', { eager: true, query: '?url', import: 'default' })).map(([archivo, url]) => [archivo.replace(/^.*\/|\.webp$/g, ''), url])
);
