// Vuelve párrafos las líneas del PDF. Función pura, aparte para poder probarla.

const EMPIEZA = /^(?:[a-zñ]\.|[a-zñ]\)|\d{1,2}\.(?!\d)|[ivx]{1,4}\)|[IVX]{1,4}\.|Par[áa]grafo|Nota\b|Tabla \d|Figura \d|Fuente:|Excepci[óo]n|•|–|-|\d+(?:,\d+)?(?:\/\d+(?:,\d+)?)+ |[<>≥≤]\s?\d)\s?/;
const TABLA = /^Tabla \d[\d.]*\.?\s*[a-z]?\b\.?/;

/** trozos: [{ pagina, texto }]. Devuelve [[pagina, texto]], uno por página, con un párrafo por renglón. Las filas de una tabla
 * quedan cada una en su renglón, y un párrafo que sigue en la página siguiente se corta ahí para no perder la cita. */
export function reunir(trozos) {
  const paginas = [];
  let enTabla = false;
  for (const { pagina, texto } of trozos) {
    if (!texto) continue;
    let p = paginas[paginas.length - 1];
    if (!p || p[0] !== pagina) paginas.push(p = [pagina, []]);
    const renglones = p[1];
    for (const crudo of texto.split('\n')) {
      const l = crudo.replace(/\s+/g, ' ').trim();
      if (!l) continue;
      if (TABLA.test(l) && !/[.;]$/.test(l.replace(TABLA, '').trim() || 'x')) enTabla = true;
      const antes = renglones[renglones.length - 1];
      const nuevo = antes === undefined || EMPIEZA.test(l) || enTabla || (/[.:;]$/.test(antes) && /^[A-ZÁÉÍÓÚÑ¿“"(]/.test(l));
      if (nuevo) renglones.push(l); else renglones[renglones.length - 1] = `${antes} ${l}`;
      if (/^Fuente:/.test(l)) enTabla = false;
    }
  }
  return paginas.map(([pagina, r]) => [pagina, r.join('\n')]);
}
