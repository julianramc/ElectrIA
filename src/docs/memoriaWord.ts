import { BorderStyle, Document, Footer, Header, HeadingLevel, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import type { Project } from '../types';
import { AVISO, TEXTO_ESTADO, valorPaso, type Calculo, type Capitulo, type Celda, type Memoria } from './memoria';
import { portada } from './memoriaHtml';
import { docFooter } from './printDoc';
import { reportDoc } from './reportFrame';

// Aparte de memoria.ts para que la librería docx solo cargue al exportar.
/** La misma memoria en Word, para corregirla y firmarla. */

const borde = { style: BorderStyle.SINGLE, size: 4, color: '000000' }, bordes = { top: borde, bottom: borde, left: borde, right: borde };
const texto = (t: string, { conLoQueSigue = false, ...o }: { bold?: boolean; size?: number; italics?: boolean; conLoQueSigue?: boolean } = {}) => new Paragraph({ keepNext: conLoQueSigue, children: [new TextRun({ text: t, size: 18, ...o })] });
const celda = (c: Celda, cabeza = false) => {
  const t = typeof c === 'string' ? c : c.texto, fuerte = cabeza || (typeof c !== 'string' && c.estado !== 'cumple');
  return new TableCell({ borders: bordes, shading: cabeza ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F2F2F2' } : undefined, children: [texto(t, { bold: fuerte, size: 16 })] });
};
const tabla = (encabezados: string[] | undefined, filas: Celda[][]) => new Table({
  width: { size: 100, type: WidthType.PERCENTAGE },
  rows: [...(encabezados ? [new TableRow({ tableHeader: true, children: encabezados.map((h) => celda(h, true)) })] : []), ...filas.map((f) => new TableRow({ cantSplit: true, children: f.map((c, i) => celda(c, !encabezados && i === 0)) }))]
});
const titulo = (t: string, nivel: (typeof HeadingLevel)[keyof typeof HeadingLevel], salto = false) => new Paragraph({ heading: nivel, keepNext: true, pageBreakBefore: salto, spacing: { before: 200, after: 100 }, children: [new TextRun(t)] });

function calculo({ titulo: t, principal, estado, resultado: r }: Calculo): (Paragraph | Table)[] {
  const normas = [...new Set(r.referencias.map((x) => `${x.norma}, ${x.numeral}`))].join('; '), linea = [principal, estado && TEXTO_ESTADO[estado]].filter(Boolean).join(' · ');
  return [
    titulo(t, HeadingLevel.HEADING_2), ...(linea ? [texto(linea, { bold: true, conLoQueSigue: r.pasos.length > 0 })] : []),
    ...(r.pasos.length ? [tabla(['Paso', 'Fórmula', 'Con los números', 'Resultado'], r.pasos.map((p) => [p.nombre, p.formula, p.sustitucion ?? '', `${valorPaso(p.valor)} ${p.unidad}`.trim()]))] : []),
    ...r.advertencias.map((a) => new Paragraph({ bullet: { level: 0 }, children: [new TextRun({ text: a, size: 18 })] })), ...(normas ? [texto(`Normas: ${normas}.`, { italics: true, size: 16 })] : [])
  ];
}
const capitulo = (c: Capitulo, no: number): (Paragraph | Table)[] => [
  titulo(`${no}. ${c.titulo}`, HeadingLevel.HEADING_1, no === 1), ...(c.datos ? [tabla(undefined, c.datos)] : []),
  ...c.tablas.filter((t) => t.filas.length).flatMap((t) => [...(t.titulo ? [titulo(t.titulo, HeadingLevel.HEADING_2)] : [texto('')]), tabla(t.encabezados, t.filas)]),
  ...c.calculos.flatMap(calculo), ...c.notas.map((x) => texto(x, { italics: true }))
];

export function memoriaDocx(p: Project, m: Memoria, docNo?: string): Document {
  const d = reportDoc(p, { title: 'Memoria de cálculo', docNo }), k = m.capitulos.length, chico = (t: string) => new TextRun({ text: t, size: 14 });
  return new Document({
    creator: 'ElectrIA', title: `${p.name}, memoria de cálculo`,
    sections: [{
      properties: { titlePage: true, page: { margin: { top: 1100, bottom: 1000, left: 1000, right: 1000 } } },
      headers: { default: new Header({ children: [new Paragraph({ children: [chico(`${p.name} · Memoria de cálculo`)] })] }), first: new Header({ children: [] }) },
      footers: {
        default: new Footer({ children: [new Paragraph({ children: [chico(`${docFooter(p, { docNo })} · Prediseño · Página `), new TextRun({ children: [PageNumber.CURRENT], size: 14 }), chico(' de '), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 14 })] })] }),
        first: new Footer({ children: [] })
      },
      children: [
        titulo('Memoria de cálculo', HeadingLevel.TITLE), texto(p.name, { size: 28 }), tabla(undefined, portada(d)), texto(''), texto(AVISO, { italics: true }),
        ...m.capitulos.flatMap((c, i) => capitulo(c, i + 1)),
        titulo(`${k + 1}. Por revisar`, HeadingLevel.HEADING_1),
        m.pendientes.length ? tabla(['Dónde', 'Qué'], m.pendientes.map((x) => [x.donde, x.texto])) : texto('Ningún cálculo de esta memoria dejó advertencias.'),
        titulo(`${k + 2}. Normas usadas`, HeadingLevel.HEADING_1), tabla(['Norma', 'Edición', 'Numerales'], m.normas.map((x) => [x.norma, x.edicion, x.numerales.join('; ')])), texto(''), texto(AVISO, { italics: true })
      ]
    }]
  });
}
