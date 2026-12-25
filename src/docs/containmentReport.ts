import { marcaParte } from '../model/criterio';
import { tr } from '../idioma';
import type { Project } from '../types';
import { CONTAINMENT_LABEL, containmentSvg, type ContainmentInput, type ContainmentResult } from '../calc/containment';
import { docFooter, printDoc } from './printDoc';
import { esc, fig } from './report';

/** Custom containment report: inputs, cables, the selected size, cross-section and notes. */
export function containmentReportHtml(project: Project, i: ContainmentInput, r: ContainmentResult): string {
  const settings: [string, string][] = [[tr('Containment'), CONTAINMENT_LABEL[r.type]]];
  if (r.type === 'tray' || r.type === 'ladder' || r.type === 'basket') settings.push([tr('Laying'), i.layout === 'spaced' ? tr('Spaced one diameter apart') : i.layout === 'touching' ? tr('Touching, single layer') : tr`Fill ≤ ${i.fillPct} %`], [tr('Side height'), `${i.depthMm} mm`], [tr('Spare'), `${i.sparePct} %`]);
  if (r.type === 'conduit') settings.push([tr('Fill limit'), i.conduitFillPct !== undefined ? `${i.conduitFillPct} % (entered)` : tr('53 / 31 / 40 % by cables in each conduit')]);
  if (r.type === 'trunking') settings.push([tr('Space factor'), `${i.fillPct} %`], [tr('Spare'), `${i.sparePct} %`]);
  if (r.type === 'trench' || r.type === 'ducts') settings.push([tr('Burial depth'), `${i.burialDepthM} m`], [tr('Soil thermal resistivity'), `${i.soilResistivity} K·m/W`], [tr('Ground temperature'), `${i.groundTempC} °C`]);
  const body = `<style>
  h1 { font-size: 14pt; margin: 0 0 2mm; }
  h2 { font-size: 10pt; margin: 4mm 0 1.5mm; color: #000; border-bottom: 0.8pt solid #000; text-transform: none; letter-spacing: 0; } .m { color: #444; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 2mm; } th, td { border: 0.3pt solid #999; padding: 1mm 1.8mm; text-align: left; } thead th { background: #f2f2f2; color: #000; } th.k { background: #f2f2f2; width: 32%; }
  .big { font-size: 12pt; font-weight: 700; } svg { width: 100%; max-height: 85mm; color: #000; }
  </style>
  <h1>${esc(CONTAINMENT_LABEL[r.type])}${i.title ? ` — ${esc(i.title)}` : ''}</h1>
  ${r.status === 'fail' ? `<p class="big">${tr('No standard size fits')}</p><p>${esc(r.noFit ?? '')}</p>` : `<p class="big">${esc(r.size)}${r.fillPct ? ` — fill ${r.fillPct.toFixed(0)} %` : ''}${r.soil ? ` — derating × ${r.soil.total.toFixed(2)}` : ''}</p>`}
  <h2>${tr('Basis')}</h2><table><tbody>${settings.map(([k, v]) => `<tr><th class="k">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
  <h2>${tr('Cables')}</h2><table><thead><tr><th>${tr('Cable')}</th><th>${tr('Size')}</th><th class="n">${tr('Qty')}</th><th class="n">${tr('OD (mm)')}</th><th class="n">${tr('kg/m each')}</th></tr></thead><tbody>${r.lines.map((l) => `<tr><td>${esc(l.name)}</td><td>${l.cores}C × ${l.csaMm2} mm²</td><td class="n">${l.qty}</td><td class="n">${fig.fixed(l.od, 1)}${l.estimated ? ' *' : ''}</td><td class="n">${fig.weight(l.kg)}</td></tr>`).join('')}
  <tr><td colspan="2"><b>${tr('Total')}</b></td><td class="n"><b>${r.count}</b></td><td class="n">Σ ${fig.fixed(r.sumOdMm, 0)}</td><td class="n">${fig.weight(r.kgPerM)}</td></tr></tbody></table>
  ${r.status === 'fail' ? '' : `<h2>${tr('Cross-section (to scale)')}</h2>${containmentSvg(r, i, 520, true)}`}
  ${r.allocation && r.runs > 1 ? `<h2>${tr('Cables in each run')}</h2><table><thead><tr><th class="n">${tr('Run')}</th><th>${tr('Cables (OD mm)')}</th><th class="n">${tr('Fill (%)')}</th></tr></thead><tbody>${r.allocation.map((run, k) => `<tr><td class="n">${k + 1}</td><td>${run.map((d) => d.toFixed(1)).join(', ')}</td><td class="n">${fig.loading((run.reduce((s, d) => s + (Math.PI * d * d) / 4, 0) / (r.type === 'conduit' ? (Math.PI * r.widthMm * r.widthMm) / 4 : r.widthMm * r.heightMm)) * 100)}</td></tr>`).join('')}</tbody></table>` : ''}
  ${r.soil ? `<h2>${tr('Derating for buried cables')}</h2><table><tbody><tr><th class="k">Ground temperature ${i.groundTempC} °C</th><td>× ${r.soil.temp.toFixed(2)}</td></tr><tr><th class="k">Soil ${i.soilResistivity} K·m/W</th><td>× ${r.soil.resistivity.toFixed(2)}</td></tr><tr><th class="k">Grouping, ${r.count} circuits</th><td>× ${r.soil.group.toFixed(2)}</td></tr><tr><th class="k">${tr('Total')}</th><td><b>× ${r.soil.total.toFixed(2)}</b> on each cable's buried current rating</td></tr></tbody></table>` : ''}
  ${r.groupFactor !== undefined ? `<p>Grouping factor for the cables on the tray: <b>${r.groupFactor.toFixed(2)}</b> (IEC 60364-5-52 Table B.52.20).</p>` : ''}
  ${r.notes.length ? `<h2>${tr('Notes')}</h2><ul>${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
  <p class="m">Factors are typical IEC 60364-5-52 values; confirm with the cable manufacturer's data. * diameter from the next size in the cable data.</p>`;
  return printDoc(project, { title: `${project.name} — ${CONTAINMENT_LABEL[r.type]}${i.title ? ` — ${i.title}` : ''}`, headRight: CONTAINMENT_LABEL[r.type], footer: docFooter(project), marca: marcaParte(project, 'canalizacion'), body });
}
