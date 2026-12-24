import { sinTildes } from './raiz';

/** Los rasgos con que el buscador entrenado reconoce un texto: sus palabras y los pedazos de cuatro letras de cada una, para que «electrodos», «electrodo» y un error de dedo se parezcan. */
export function rasgos(texto: string): string[] {
  const p = sinTildes(texto).toLowerCase().match(/\d+(?:[.,]\d+)?|[a-zñ]+/g) ?? [], salida: string[] = [];
  for (const x of p) {
    if (x.length < 2) continue;
    salida.push(x);
    if (x.length > 4 && !/\d/.test(x)) { const y = `<${x}>`; for (let i = 0; i + 4 <= y.length; i++) salida.push(`#${y.slice(i, i + 4)}`); }
  }
  return salida;
}

/** Lo que se entrenó con tools/ia/entrenar.mjs: una lista de números por palabra, en 8 bits. */
export interface DatosVectores { dim: number; escala: number; palabras: string; datos: string }
export interface Vectores { /** El texto como un punto: dos textos de lo mismo quedan cerca. */ de(texto: string): Float32Array; parecido(a: Float32Array, b: Float32Array): number }

export function crearVectores({ dim, escala, palabras, datos }: DatosVectores): Vectores {
  const id = new Map(palabras.split(' ').map((p, i) => [p, i])), crudo = atob(datos), m = Int8Array.from(crudo, (c) => c.charCodeAt(0));
  return {
    de(texto) {
      const v = new Float32Array(dim);
      for (const r of new Set(rasgos(texto))) { const i = id.get(r); if (i !== undefined) for (let k = 0; k < dim; k++) v[k] += m[i * dim + k] * escala; }
      const n = Math.hypot(...v) || 1;
      return v.map((x) => x / n);
    },
    parecido: (a, b) => { let d = 0; for (let k = 0; k < dim; k++) d += a[k] * b[k]; return d; }
  };
}
