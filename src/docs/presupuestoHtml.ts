import { totalPresupuesto, type Aiu } from '../calc/co/presupuesto';
import { etiquetaOrigen, textoOrigen } from '../calc/co/preciosReferencia';
import type { PricedBom, PriceList } from '../model/priceList';
import type { Project } from '../types';
import { fmtDate } from '../util/format';
import { filasTotal, notasPresupuesto, pesos, pesosEnLetras, sinCobro, unidadTexto } from './presupuesto';
import { docFooter, printDoc } from './printDoc';
import { esc } from './report';
import { reportDoc } from './reportFrame';

/** El presupuesto en una hoja vertical, para enviarlo en PDF. */
export function presupuestoHtml(p: Project, bom: PricedBom, aiu: Aiu, list?: PriceList, docNo?: string): string {
  const r = totalPresupuesto(bom.subtotal, aiu), d = reportDoc(p, { title: 'Presupuesto', docNo }), pct = (n: number) => `${n.toLocaleString('es-CO', { maximumFractionDigits: 2 })} %`;
  const datos: [string, string | undefined][] = [['Proyecto', p.name], ['Dirección', d.location], ['Cliente', d.client], ['Fecha', fmtDate(new Date())]];
  const filas = bom.sections.map((s) => `<tbody><tr class="cap"><td>${esc(s.section)}</td><td colspan="4">${esc(s.title)}</td><td class="n">${esc(pesos(s.amount))}</td></tr>${s.items.map((it, i) => {
    const nota = sinCobro(it), unitario = (it.supplyCharge ? it.rate ?? 0 : 0) + (it.installCharge ? it.labour : 0);
    return `<tr><td>${esc(it.no ?? `${s.section}.${i + 1}`)}</td><td>${esc(it.description)}${it.referencia ? `<div class="origen">${esc(etiquetaOrigen(it.referencia))}</div>` : ''}</td><td>${esc(unidadTexto(it.unit))}</td><td class="n">${esc(it.qty.toLocaleString('es-CO', { maximumFractionDigits: 2 }))}</td><td class="n">${nota ? '' : it.missingRate ? 'Falta' : esc(pesos(unitario))}</td><td class="n">${nota ? esc(nota) : esc(pesos(it.amount))}</td></tr>`;
  }).join('')}</tbody>`).join('');
  const conReferencia = bom.sections.flatMap((s) => s.items.map((it, i) => ({ no: it.no ?? `${s.section}.${i + 1}`, it }))).filter(({ it }) => it.referencia);
  const anexo = conReferencia.length ? `<h3>De dónde salen los precios de referencia</h3><table class="b"><colgroup><col style="width:12mm"><col></colgroup><thead><tr><th>Ítem</th><th>Origen</th></tr></thead><tbody>${conReferencia.map(({ no, it }) => `<tr><td>${esc(no)}</td><td><b>${esc(it.description)}</b>${textoOrigen(it.referencia!).map((t) => `<div class="origen">${esc(t)}</div>`).join('')}</td></tr>`).join('')}</tbody></table>` : '';
  const body = `<style>h2 { padding-top: 3mm; } .kv { margin-bottom: 5mm; } tr.cap td { font-weight: 700; background: #f2f2f2; } .totales { width: 100mm; margin: 5mm 0 0 auto; break-inside: avoid; } .totales tr.f td { font-weight: 700; } .origen { color: #555; font-size: 8pt; }</style>
<h2>Presupuesto</h2><table class="kv">${datos.filter(([, v]) => v).map(([k, v]) => `<tr><td>${k}</td><td>${esc(v!)}</td></tr>`).join('')}</table>
<table class="b"><colgroup><col style="width:12mm"><col><col style="width:14mm"><col style="width:17mm"><col style="width:26mm"><col style="width:30mm"></colgroup><thead><tr><th>Ítem</th><th>Descripción</th><th>Unidad</th><th>Cantidad</th><th>Valor unitario</th><th>Valor total</th></tr></thead>${filas}</table>
<table class="b totales"><tbody>${filasTotal(r.valor, aiu).filter((f) => f.fuerte || f.valor > 0).map((f) => `<tr${f.fuerte ? ' class="f"' : ''}><td>${esc(f.nombre)}${f.pct ? `, ${pct(f.pct)}` : ''}</td><td class="n">${esc(pesos(f.valor))}</td></tr>`).join('')}</tbody></table>
${r.valor.total > 0 ? `<p>Son ${esc(pesosEnLetras(r.valor.total))}.</p>` : ''}
<h3>Notas</h3><ul>${notasPresupuesto(p, bom, list).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>${anexo}`;
  return printDoc(p, { title: `${p.name}, presupuesto`, headRight: 'Presupuesto', docNo, footer: `${docFooter(p, { docNo })} · Prediseño`, paginas: ['Página ', ' de '], body });
}
