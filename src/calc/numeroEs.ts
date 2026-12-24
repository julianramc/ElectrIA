const formatos = new Map<string, Intl.NumberFormat>();

/** Un número como se escribe en Colombia: 1.234,5. Con `fijos`, siempre esa cantidad de decimales: 1.234,50. Lo mismo que
 * toLocaleString('es-CO'), pero sin armar el formato cada vez: en un recálculo de 50 circuitos eso era más del 80 % del tiempo. */
export function numeroEs(n: number, decimales: number, fijos = false): string {
  const clave = `${decimales}${fijos}`;
  let f = formatos.get(clave);
  if (!f) formatos.set(clave, f = new Intl.NumberFormat('es-CO', { minimumFractionDigits: fijos ? decimales : 0, maximumFractionDigits: decimales }));
  return f.format(n);
}
