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
