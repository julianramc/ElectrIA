const formatos = new Map<string, Intl.NumberFormat>();

/** Un número como se escribe en Colombia: 1.234,5. Con `fijos`, siempre esa cantidad de decimales: 1.234,50. Lo mismo que
 * toLocaleString('es-CO'), pero sin armar el formato cada vez: en un recálculo de 50 circuitos eso era más del 80 % del tiempo. */
export function numeroEs(n: number, decimales: number, fijos = false): string {
  const clave = `${decimales}${fijos}`;
  let f = formatos.get(clave);
  if (!f) formatos.set(clave, f = new Intl.NumberFormat('es-CO', { minimumFractionDigits: fijos ? decimales : 0, maximumFractionDigits: decimales }));
  return f.format(n);
}

/** Lee lo que se escribe en un campo: 12,5 o 12.5. NaN si no se entiende. "1.234" también da NaN:
 * puede ser mil doscientos treinta y cuatro o uno coma dos, y aquí no se adivina. */
export function leerNumero(texto: string): number {
  const t = texto.trim();
  if (!/^-?\d+([.,]\d+)?$/.test(t) || /^-?[1-9]\d{0,2}\.\d{3}$/.test(t)) return NaN;
  return Number(t.replace(',', '.'));
}
