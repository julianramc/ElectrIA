import type { Project } from '../types';
import { AVISO, TEXTO_ESTADO, valorPaso, type Calculo, type Capitulo, type Celda, type Memoria, type Tabla } from './memoria';
import { destMarker } from './outline';
import { docFooter, printDoc } from './printDoc';
import { statusSpan } from './printStyles';
import { esc } from './report';
import { reportDoc, type ReportDoc } from './reportFrame';

/** La memoria de cálculo en una hoja vertical, con el pie y las tablas de los demás informes. */

const CLASE = { cumple: 'ok', revisar: 'warn', 'no-cumple': 'bad' } as const;
const celda = (c: Celda) => (typeof c === 'string' ? `<td${c.length <= 22 ? ' class="nw"' : ''}>${esc(c)}</td>` : `<td class="${CLASE[c.estado]}">${statusSpan(esc(c.texto))}</td>`);
const tabla = (t: Tabla) => (!t.filas.length ? '' : `${t.titulo ? `<h3>${esc(t.titulo)}</h3>` : ''}<table class="b"><thead><tr>${t.encabezados.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.filas.map((f) => `<tr>${f.map(celda).join('')}</tr>`).join('')}</tbody></table>`);
const datos = (d: [string, string][]) => `<table class="kv">${d.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>`;

function calculo({ titulo, principal, estado, resultado: r }: Calculo): string {
  return `<div class="calculo"><h3>${esc(titulo)}</h3>
${principal || estado ? `<p><b>${esc(principal ?? '')}</b>${principal && estado ? ' · ' : ''}${estado ? `<span class="${CLASE[estado]}">${statusSpan(TEXTO_ESTADO[estado])}</span>` : ''}</p>` : ''}
${r.pasos.length ? `<table class="b pasos"><thead><tr><th>Paso</th><th>Fórmula</th><th>Con los números</th><th>Resultado</th></tr></thead><tbody>${r.pasos.map((p) => `<tr><td>${esc(p.nombre)}</td><td>${esc(p.formula)}</td><td>${esc(p.sustitucion ?? '')}</td><td class="n">${esc(`${valorPaso(p.valor)} ${p.unidad}`.trim())}</td></tr>`).join('')}</tbody></table>` : ''}
${r.advertencias.length ? `<ul>${r.advertencias.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
${r.referencias.length ? `<p class="small">Normas: ${esc([...new Set(r.referencias.map((x) => `${x.norma}, ${x.numeral}`))].join('; '))}.</p>` : ''}</div>`;
}

const seccion = (no: number, titulo: string, cuerpo: string) => `<section id="cap-${no}"><h2>${destMarker(`cap-${no}`, `${no}. ${titulo}`)}${no}. ${esc(titulo)}</h2>${cuerpo}</section>`;
const capitulo = (c: Capitulo) => `${c.datos ? datos(c.datos) : ''}${c.tablas.map(tabla).join('')}${c.calculos.map(calculo).join('')}${c.notas.map((x) => `<p class="small">${esc(x)}</p>`).join('')}`;

/** Lo que va en la portada. Lo que falte queda en blanco para llenarlo a mano. */
export function portada(d: ReportDoc): [string, string][] {
  return [
    ['Proyecto', d.projectName], ['Dirección', d.location ?? ''], ['Propietario', d.client ?? ''], ['Ingeniero responsable', d.preparedBy ?? ''], ['Matrícula profesional', ''], ['Firma', ''],
    ['Documento', [d.docNo, d.revision].filter(Boolean).join(', revisión ')], ['Fecha', d.date]
  ];
}

export const secciones = (m: Memoria): string[] => [...m.capitulos.map((c) => c.titulo), 'Por revisar', 'Normas usadas'];

export function memoriaHtml(p: Project, m: Memoria, docNo?: string): string {
  const d = reportDoc(p, { title: 'Memoria de cálculo', docNo }), k = m.capitulos.length, titulos = secciones(m);
  const cuerpo = `<section class="cover"><div class="top"><div class="co">${esc(d.company ?? '')}</div></div>
<div class="mid"><p class="k">Diseño eléctrico</p><h1>Memoria de cálculo</h1><p class="pn">${esc(d.projectName)}</p>${datos(portada(d))}</div>
<div class="box">${esc(AVISO)}</div></section>
<section class="page"><h2>${destMarker('contenido', 'Contenido')}Contenido</h2><table class="contents">${titulos.map((t, i) => `<tr><td class="n">${i + 1}</td><td><a href="#cap-${i + 1}">${esc(t)}</a></td></tr>`).join('')}</table></section>
${m.capitulos.map((c, i) => seccion(i + 1, c.titulo, capitulo(c))).join('\n')}
${seccion(k + 1, 'Por revisar', m.pendientes.length ? tabla({ encabezados: ['Dónde', 'Qué'], filas: m.pendientes.map((x) => [x.donde, x.texto]) }) : '<p>Ningún cálculo de esta memoria dejó advertencias.</p>')}
${seccion(k + 2, 'Normas usadas', `${tabla({ encabezados: ['Norma', 'Edición', 'Numerales'], filas: m.normas.map((x) => [x.norma, x.edicion, x.numerales.join('; ')]) })}<div class="box">${esc(AVISO)}</div>`)}`;
  return printDoc(p, { title: `${p.name}, memoria de cálculo`, headRight: 'Memoria de cálculo', docNo, footer: `${docFooter(p, { docNo })} · Prediseño`, paginas: ['Página ', ' de '], body: `<style>
h2 { padding-top: 5mm; } h3 { padding-top: 3mm; break-after: avoid; } .calculo h3 { margin-top: 0; } .calculo { break-inside: avoid; margin: 0 0 5mm; } .calculo ul { font-size: 7.6pt; } .pasos th:nth-child(1), .pasos td:nth-child(1) { width: 27%; } .pasos td:nth-child(2) { width: 27%; } .pasos td:nth-child(3) { width: 28%; overflow-wrap: anywhere; }
.kv { margin-bottom: 4mm; } .cover .kv td { height: 9mm; vertical-align: middle; } .contents td.n { text-align: left !important; } table.b { margin-bottom: 3mm; }
</style>${cuerpo}` });
}

