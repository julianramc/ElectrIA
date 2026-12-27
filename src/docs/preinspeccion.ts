import { preinspeccion, refDe, type ItemRevisado } from '../calc/co/preinspeccion';
import { GRUPOS_INSPECCION, TIPOS_OBRA, type GrupoInspeccion } from '../data/retie/preinspeccion';
import type { Project } from '../types';
import { docFooter, printDoc } from './printDoc';
import { statusSpan } from './printStyles';
import { esc } from './report';
import { reportDoc } from './reportFrame';

/** La lista de pre-inspección en una hoja vertical, para llevarla a la obra o guardarla con el proyecto. */

export const AVISO_PREINSPECCION = 'Es una lista de apoyo hecha con ElectrIA para llegar preparado a la inspección. No es el dictamen de un organismo de inspección ni la declaración de cumplimiento del RETIE, y no los reemplaza.';
export const TEXTO_ITEM: Record<ItemRevisado['estado'], string> = { cumple: 'Cumple', 'no-cumple': 'No cumple', 'no-aplica': 'No aplica', 'sin-revisar': 'Sin revisar' };
const CLASE: Record<ItemRevisado['estado'], string> = { cumple: 'ok', 'no-cumple': 'bad', 'no-aplica': '', 'sin-revisar': 'warn' };

/** 2026-12-27 → 27/12/2026 */
export const fechaCorta = (f: string | undefined) => (f && /^\d{4}-\d{2}-\d{2}$/.test(f) ? f.split('-').reverse().join('/') : '');

export function preinspeccionHtml(p: Project): string {
  const v = preinspeccion(p).valor, e = p.preinspeccion ?? {}, d = reportDoc(p, { title: 'Pre-inspección RETIE' }), grupos = [...new Set(v.items.map((i) => i.item.grupo))] as GrupoInspeccion[];
  const kv: [string, string][] = [
    ['Proyecto', d.projectName], ['Dirección', d.location ?? ''], ['Tipo de obra', TIPOS_OBRA.filter((t) => v.tipos.includes(t.id)).map((t) => t.texto).join(', ')], ['Fecha de la revisión', fechaCorta(e.fecha)], ['Revisó', e.reviso ?? ''],
    ['Resultado', `Cumple: ${v.cumple}. No cumple: ${v.noCumple}. No aplica: ${v.noAplica}. Sin revisar: ${v.sinRevisar}. Son ${v.items.length} puntos.`]
  ];
  const nota = (i: ItemRevisado) => [i.nota, i.contradice ? `El diseño dice que no cumple. ${i.propuesta!.razon}` : i.estado === 'sin-revisar' ? i.propuesta?.razon : ''].filter(Boolean).join(' ');
  let no = 0;
  const fila = (i: ItemRevisado) => `<tr><td class="n">${++no}</td><td>${esc(i.item.texto)}</td><td>${esc(`L${i.item.libro}, ${refDe(i.item).numeral}`)}</td><td class="${CLASE[i.estado]}">${CLASE[i.estado] ? statusSpan(TEXTO_ITEM[i.estado]) : TEXTO_ITEM[i.estado]}</td><td>${esc(nota(i))}</td></tr>`;
  const body = `<style>h2 { padding-top: 4mm; break-after: avoid; } table.b { margin-bottom: 2mm; } .pi td, .pi th { vertical-align: top; } .pi tr { break-inside: avoid; } .pi th:nth-child(1) { width: 5%; } .pi th:nth-child(2) { width: 41%; } .pi th:nth-child(3) { width: 14%; } .pi th:nth-child(4) { width: 12%; }</style>
<section><h1>Pre-inspección RETIE</h1><div class="box">${esc(AVISO_PREINSPECCION)}</div><table class="kv">${kv.map(([k, x]) => `<tr><td>${esc(k)}</td><td>${esc(x)}</td></tr>`).join('')}</table>
${grupos.map((g) => `<h2>${esc(GRUPOS_INSPECCION[g])}</h2><table class="b pi"><thead><tr><th>N.º</th><th>Qué se mira</th><th>RETIE</th><th>Estado</th><th>Notas</th></tr></thead><tbody>${v.items.filter((i) => i.item.grupo === g).map(fila).join('')}</tbody></table>`).join('\n')}</section>`;
  return printDoc(p, { title: `${p.name}, pre-inspección RETIE`, headRight: 'Pre-inspección RETIE', footer: `${docFooter(p)} · Lista de apoyo`, paginas: ['Página ', ' de '], body });
}
