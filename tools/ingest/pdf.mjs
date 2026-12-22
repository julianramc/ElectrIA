// Lee un PDF con pdf.js: líneas con su posición y los cortes de su índice interno.
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { leerTitulo, plano } from './partir.mjs';

export async function leerPdf(ruta) {
  const datos = readFileSync(ruta);
  const tarea = getDocument({ data: new Uint8Array(datos), verbosity: 0 });
  const doc = await tarea.promise;
  try {
    const lineas = [];
    const paginasMal = [];
    for (let pagina = 1; pagina <= doc.numPages; pagina++) {
      const { items } = await (await doc.getPage(pagina)).getTextContent();
      let l = null;
      const cerrar = () => { if (l?.texto.trim()) lineas.push(l); l = null; };
      let impresa = pagina;
      for (const i of items) {
        if (!('str' in i)) continue;
        if (i.str.trim()) {
          const [x, y] = [i.transform[4], i.transform[5]];
          if (!l) l = { pagina, x, y, alto: i.height, letra: i.fontName, derecha: 0, texto: '' };
          l.derecha = Math.max(l.derecha, x + i.width);
        }
        if (l) l.texto += i.str;
        if (i.hasEOL) {
          const m = /^P[áa]gina (\d+) de \d+$/.exec(l?.texto.trim() ?? '');
          if (m) impresa = Number(m[1]);
          cerrar();
        }
      }
      cerrar();
      if (impresa !== pagina) paginasMal.push(`La página ${pagina} del PDF está impresa como ${impresa}`);
    }
    return { datos, paginas: doc.numPages, lineas, cortes: await cortesDelIndice(doc), paginasMal };
  } finally {
    await tarea.destroy();
  }
}

async function cortesDelIndice(doc) {
  const cortes = [];
  const recorrer = async (nodos) => {
    for (const n of nodos ?? []) {
      const dest = typeof n.dest === 'string' ? await doc.getDestination(n.dest) : n.dest;
      if (!dest) throw new Error(`Entrada del índice sin destino: ${n.title}`);
      const y = dest[1].name === 'XYZ' ? dest[3] : dest[1].name === 'FitH' ? dest[2] : null;
      cortes.push({ pagina: (await doc.getPageIndex(dest[0])) + 1, y: y ?? Infinity, titulo: n.title });
      await recorrer(n.items);
    }
  };
  await recorrer(await doc.getOutline());
  return cortes;
}

/** Los anexos no traen índice: cada uno empieza en su título, que además se repite como rótulo del formato. */
export function cortesDeAnexos(lineas) {
  const vistos = new Set();
  return lineas.flatMap((l) => {
    const cab = leerTitulo(l.texto, null);
    if (cab?.tipo !== 'anexo' || vistos.has(cab.numeral)) return [];
    vistos.add(cab.numeral);
    // El título limpio es el rótulo; la primera aparición puede venir pegada al primer campo del formulario.
    const rotulo = lineas.find((o) => o !== l && plano(l.texto).startsWith(plano(o.texto)) && leerTitulo(o.texto, null)?.numeral === cab.numeral) ?? l;
    return [{ pagina: l.pagina, y: Infinity, titulo: rotulo.texto.trim() }];
  });
}
