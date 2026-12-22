// Corta el texto de un PDF de normas en artículos y fragmentos. Funciones puras: no leen archivos ni la base.
//
// Una línea es { pagina, x, y, alto, derecha, letra, texto }, con `y` hacia arriba como en el PDF.
// Un corte es { pagina, y, titulo }: dónde empieza cada artículo, según el índice interno del PDF.

export const plano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

const ENCABEZADO = /^RESOLUCI[ÓO]N N[ÚU]MERO\s+40284\b|^[“"]Por la cual se modifica el Reglamento T[ée]cnico|^P[áa]gina \d+ de \d+$/;
export const esEncabezado = (texto) => ENCABEZADO.test(texto.trim());

/** Tipo, numeral y título de una entrada del índice. null: no es un artículo (la portada del libro). */
export function leerTitulo(crudo, libro) {
  const t = crudo.replace(/\s+/g, ' ').trim();
  let m = /^T[ÍI]TULO (\d+)\s*[–-]\s*(.+)$/i.exec(t);
  if (m) return { tipo: 'titulo', numeral: `${libro}.${m[1]}`, titulo: m[2] };
  m = /^CAP[ÍI]TULO (\d+)\s*[–-]\s*(.+)$/i.exec(t);
  if (m) return { tipo: 'capitulo', numeral: `Capítulo ${m[1]}`, titulo: m[2] };
  m = /^(?:Art[íi]culo )?(\d+(?:\.\d+)+)\.?\s+(.+)$/i.exec(t);
  if (m) return { tipo: /^art/i.test(t) ? 'articulo' : 'numeral', numeral: m[1], titulo: m[2] };
  m = /^ANEXO (\d+)\.\s*(.+)$/i.exec(t);
  if (m) return { tipo: 'anexo', numeral: `Anexo ${m[1]}`, titulo: m[2] };
  return null;
}

/** Une las líneas de un párrafo. Una línea sigue a la anterior si esa llegó al margen derecho y no hay un salto. */
export function parrafos(lineas, margenDerecho) {
  const out = [];
  let antes = null;
  for (const l of lineas) {
    const salto = antes ? antes.y - l.y : 0;
    const sigue = antes && antes.pagina === l.pagina && salto > 0 && salto <= l.alto * 1.45 && antes.derecha >= margenDerecho - 25;
    if (sigue) out[out.length - 1].texto += ` ${l.texto.trim()}`;
    else out.push({ pagina: l.pagina, texto: l.texto.trim() });
    antes = l;
  }
  return out;
}

export const MAX_FRAGMENTO = 1200;

/** Agrupa párrafos de una misma página en fragmentos: cada resultado cita la página exacta, no la del comienzo. */
export function fragmentar(pars, max = MAX_FRAGMENTO) {
  const out = [];
  for (const p of pars) {
    const u = out[out.length - 1];
    if (u && u.pagina === p.pagina && u.texto.length + p.texto.length < max) u.texto += `\n${p.texto}`;
    else out.push({ ...p });
  }
  return out;
}

/** Quita el título del comienzo de las líneas. Devuelve el título completo y las líneas que quedan, o null si no está ahí. */
function quitarTitulo(lineas, crudo) {
  const recortado = /(\.\.\.|…)$/.test(crudo.trim()); // algunos índices guardan solo el comienzo de un título largo
  const meta = plano(crudo);
  let leido = '';
  let n = 0;
  while (n < lineas.length && leido.length < meta.length && meta.startsWith(leido + plano(lineas[n].texto))) leido += plano(lineas[n++].texto);
  const texto = () => lineas.slice(0, n).map((l) => l.texto.trim()).join(' ');
  if (leido === meta && !recortado) return { titulo: crudo, resto: lineas.slice(n) };
  const falta = meta.slice(leido.length);
  const l = lineas[n];
  if (!l || !plano(l.texto).startsWith(falta)) return null;
  if (recortado) {
    // El título sigue mientras no cambie la letra.
    const { letra, alto } = lineas[0];
    while (n < lineas.length && lineas[n].letra === letra && lineas[n].alto === alto) n++;
    return { titulo: texto(), resto: lineas.slice(n) };
  }
  // El título viene pegado al texto que sigue: se separa y no se pierde nada.
  let k = 0;
  while (plano(l.texto.slice(0, k)) !== falta) k++;
  return { titulo: crudo, resto: [{ ...l, texto: l.texto.slice(k).replace(/^[.\s]+/, '') }, ...lineas.slice(n + 1)].filter((x) => x.texto) };
}

const despues = (c, l) => l.pagina > c.pagina || (l.pagina === c.pagina && l.y <= c.y);

/** Reparte las líneas entre los cortes. Un problema detiene la ingesta; un aviso es algo raro de la norma misma. */
export function partir(lineas, cortes, libro) {
  const problemas = [];
  const avisos = [];
  const utiles = lineas.filter((l) => l.texto.trim() && !esEncabezado(l.texto));
  const margen = Math.max(0, ...utiles.map((l) => l.derecha));
  const orden = [...cortes].sort((a, b) => a.pagina - b.pagina || b.y - a.y);
  const grupos = orden.map((c) => ({ corte: c, lineas: [] }));
  const antesDelPrimero = [];
  for (const l of utiles) {
    let g = -1;
    for (let i = 0; i < orden.length && despues(orden[i], l); i++) g = i;
    if (g < 0) antesDelPrimero.push(l); else grupos[g].lineas.push(l);
  }
  const articulos = [];
  const vistos = new Set();
  for (const { corte, lineas: ls } of grupos) {
    const cab = leerTitulo(corte.titulo, libro);
    if (!cab) { problemas.push(`Entrada del índice sin numeral: "${corte.titulo}"`); continue; }
    if (vistos.has(cab.numeral)) avisos.push(`La norma repite el numeral ${cab.numeral} ("${cab.titulo.slice(0, 60)}", página ${corte.pagina}); se guardan los dos`);
    vistos.add(cab.numeral);
    const t = quitarTitulo(ls, corte.titulo);
    if (!t) { problemas.push(`${cab.numeral}: en la página ${corte.pagina} se lee "${ls[0]?.texto.slice(0, 80) ?? ''}" y el índice dice "${corte.titulo.slice(0, 80)}"`); continue; }
    const pars = parrafos(t.resto, margen);
    articulos.push({ ...cab, titulo: leerTitulo(t.titulo, libro).titulo, libro, pagina: corte.pagina, texto: pars.map((p) => p.texto).join('\n'), fragmentos: fragmentar(pars) });
  }
  return { articulos, problemas, avisos, antesDelPrimero };
}

const VACIAS = new Set('a al con cual cuales como cuando de del desde donde e el en entre es la las lo los me mi o para por que se si sin sobre son su sus un una unas uno unos y'.split(' '));

/** De lo que escribe la persona a una consulta FTS5. Todo va entre comillas: nada se interpreta como operador. */
export function consulta(texto, modo = 'todas') {
  const palabras = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const claves = [...new Set(palabras.filter((p) => !VACIAS.has(p)))];
  if (!claves.length) return null;
  // Sin el plural y con prefijo: "electrodos" también encuentra "electrodo".
  const raiz = (p) => (/^\d/.test(p) || p.length < 5 ? p : p.replace(/(?<=[^aeiou])es$|s$/, ''));
  const sueltas = claves.map((p) => `"${raiz(p)}"${p.length >= 5 && !/^\d/.test(p) ? '*' : ''}`).join(modo === 'todas' ? ' AND ' : ' OR ');
  // La frase tal cual suma puntaje sobre las palabras sueltas.
  return palabras.length > 1 ? `"${palabras.join(' ')}" OR (${sueltas})` : sueltas;
}
