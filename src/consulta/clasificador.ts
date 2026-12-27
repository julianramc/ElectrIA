import { llano } from './raiz';

/** Escoge entre unas pocas respuestas por las palabras de la pregunta. Es lo más sencillo que se entrena (una regresión logística): cada palabra vota por cada clase. Se entrena con
 * tools/ia/entrenarPantallas.mjs y responde en menos de una milésima. */
export interface DatosClasificador { clases: string[]; rasgos: string; /** Los votos, en 8 bits: una fila por rasgo y una columna por clase. */ votos: string; escala: number }

const raizCorta = (x: string) => (x.length > 5 ? x.slice(0, -1).replace(/[aeos]+$/, '') : x.replace(/s$/, ''));
/** Las palabras sin su terminación, las parejas de palabras y los pedazos de cinco letras de las largas. Las cifras cuentan como una sola cosa. */
export function rasgosDePregunta(texto: string): string[] {
  const p = (llano(texto).replace(/(\d)\.(\d{3})\b/g, '$1$2').match(/\d+(?:[.,]\d+)?|[a-zñ]+/g) ?? []).map((x) => (/^\d/.test(x) ? '0' : raizCorta(x))), f = new Set<string>();
  p.forEach((x, i) => {
    if (x.length > 1) f.add(x);
    if (i) f.add(`${p[i - 1]}_${x}`);
    if (i > 1) f.add(`${p[i - 2]}*${x}`);
    if (x.length > 5) { const y = `<${x}>`; for (let k = 0; k + 5 <= y.length; k++) f.add(`#${y.slice(k, k + 5)}`); }
  });
  return [...f];
}

/** Qué tan probable es cada clase. */
export function crearClasificador({ clases, rasgos, votos, escala }: DatosClasificador): (pregunta: string) => Map<string, number> {
  const id = new Map(rasgos.split(' ').map((r, i) => [r, i])), crudo = atob(votos), m = Int8Array.from(crudo, (c) => c.charCodeAt(0)), K = clases.length;
  return (pregunta) => {
    const van = rasgosDePregunta(pregunta).map((r) => id.get(r)).filter((i) => i !== undefined), s = new Float64Array(K), n = Math.sqrt(van.length) || 1;
    for (const i of van) for (let k = 0; k < K; k++) s[k] += (m[i * K + k] * escala) / n;
    const mayor = Math.max(...s), e = Array.from(s, (x) => Math.exp(x - mayor)), t = e.reduce((a, b) => a + b, 0);
    return new Map(clases.map((c, k) => [c, e[k] / t]));
  };
}
