/** Idioma de la interfaz.
 *
 * El código conserva los textos en inglés del proyecto original como clave y `tr` los cambia por los del diccionario. La
 * app activa el español en `main.tsx`; las pruebas, la línea de comandos y el servidor MCP siguen en inglés.
 * Solo se envuelven textos de la app, nunca lo que escribió el usuario. Un texto sin traducir sale en inglés. */

export type Diccionario = Readonly<Record<string, string>>;

let diccionario: Diccionario | null = null;

export function usarDiccionario(d: Diccionario | null): void { diccionario = d; }

/** Si la interfaz está en español. */
export const enEspanol = (): boolean => diccionario !== null;

const poner = (texto: string, valores: readonly unknown[]) => texto.replace(/\{(\d+)\}/g, (m, i: string) => (+i < valores.length ? String(valores[+i]) : m));

/** El inglés pega la «s» del plural como un valor ("{0} sheet{1}"). En la traducción, "{0} hoja(s){1}" la usa para elegir
 * entre «hoja» y «hojas», en todas las palabras de ese tramo que llevan "(s)", "(es)" o "(n)". */
const plural = (texto: string, valores: readonly unknown[]) => texto.replace(/([^{}]*\((?:s|es|n)\)[^{}]*)\{(\d+)\}/g, (m, tramo: string, i: string) => {
  const v = valores[+i];
  if (v !== '' && v !== 's' && v !== 'es') return m;
  return tramo.replace(/ón\(es\)/g, v ? 'ones' : 'ón').replace(/\((s|es|n)\)/g, v ? '$1' : '');
});

/** El texto en el idioma activo. Con valores, como etiqueta: tr`Board ${id}` busca "Board {0}". Los espacios de los extremos se conservan. */
export function tr(texto: string | TemplateStringsArray, ...valores: unknown[]): string {
  if (typeof texto === 'string') {
    if (!diccionario) return texto;
    const clave = texto.trim();
    const es = diccionario[clave];
    return es === undefined ? texto : texto.replace(clave, () => es);
  }
  const clave = texto.reduce((s, x, i) => (i ? `${s}{${i - 1}}${x}` : x), '');
  return poner(diccionario ? plural(tr(clave), valores) : clave, valores);
}
