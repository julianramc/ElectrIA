import { marcaDe, marcaParte } from '../model/criterio';
import { tr } from '../idioma';
import { sizeUps, type UpsSystem } from '../calc/ups';
import type { LiquidacionAnio } from '../calc/co/creg174';
import type { Resultado } from '../calc/resultado';
import type { AnioFv } from '../calc/fv/anio';
import { AUTONOMIA_INICIAL_DIAS, type AnioConConsumo } from '../calc/fv/flujos';
import { PERDIDAS, perdidasEnUso } from '../calc/fv/perdidas';
import { supuestosEnTexto, type Finanzas, type RenglonId } from '../calc/fv/financiero';
import { MONTAJE_INICIAL, NOMBRE_MONTAJE, PLANO_INICIAL, supuestosDe, tarifaCregDe } from '../calc/fv/proyecto';
import type { PvResult, PvSystem } from '../calc/solar';
import { acConnection } from '../calc/solar';
import { letraFase } from '../calc/co/tablero';
import { esTrifilar } from '../calc/sistema';
import { REPORT_STATUS_TEXT, STATUS_TEXT, type ReportStatus } from '../calc/statusText';
import { pvConnection } from '../model/pvFeeder';
import type { Project } from '../types';
import { cajaMarca, docFooter, printDoc } from './printDoc';
import { statusSpan } from './printStyles';
import { esc, fig, statusWordHtml } from './report';
import { fmtUpTo } from '../util/format';
import { MESES } from '../util/meses';

/** Printable UPS / battery and solar PV sizing sheets (A4 portrait). */

const n = (v: number, d = 1) => (Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—');
const CSS = `
  h1 { font-size: 13pt; margin: 0 0 2mm; }
  h2 { font-size: 9.5pt; margin: 4mm 0 1.5mm; color: #000; border-bottom: 0.8pt solid #000; text-transform: none; letter-spacing: 0; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 2mm; } th, td { border: 0.4pt solid #000; padding: 1mm 1.8mm; text-align: left; }
  th { background: #f2f2f2; width: 42%; font-weight: 600; } td b { font-size: 9pt; }
  .note { color: #444; font-size: 7.5pt; } .sheet { break-after: page; } .sheet:last-child { break-after: auto; }`;
const head = (title: string) => `<h1>${esc(title)}</h1>`;
const rows = (r: [string, string][]) => `<table><tbody>${r.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table>`;

export function buildUpsReportHtml(project: Project, systems: UpsSystem[]): string {
  const pages = systems.map((s) => {
    const r = sizeUps(project, s);
    const loads = s.boardId || !s.loads.length ? '' : `<h2>${tr('Loads')}</h2><table><thead><tr><th style="width:auto">${tr('Load')}</th><th class="n">${tr('Qty')}</th><th class="n">${tr('W each')}</th><th class="n">${tr('VA each')}</th><th class="n">${tr('PF')}</th></tr></thead><tbody>${s.loads.map((l) => `<tr><td>${esc(l.name)}</td><td class="n">${l.qty}</td><td class="n">${fmtUpTo(l.w)}</td><td class="n">${fmtUpTo(l.va)}</td><td class="n">${fig.ratio(l.pf ?? 0.9)}</td></tr>`).join('')}</tbody></table>`;
    return `<section class="sheet">${head(tr`UPS & battery sizing — ${s.name}`)}
      <h2>${tr('Load')}</h2>${rows([
        [tr('Load from'), s.boardId ? tr`Board ${esc(s.boardId)} (its maximum demand)` : tr('List of loads (below)')],
        [tr('Load'), `<b>${fig.power(r.loadKva)} kVA · ${fig.power(r.loadKw)} kW</b>`],
        [tr('Growth / design loading'), `${s.growthPct} % / ${s.maxLoadingPct} %`],
        [tr('Design requirement'), `${fig.power(r.designKva)} kVA · ${fig.power(r.designKw)} kW`]
      ])}${loads}
      <h2>${tr('UPS')}</h2>${rows([
        [tr('Selected UPS'), r.upsKva ? `<b>${r.upsKva} kVA / ${fig.plain(r.upsKw!, 1)} kW</b> (output PF ${fig.ratio(s.outputPf)})` : '<span class="bad">Above the largest standard size — parallel modules</span>'],
        [tr('Loading today'), r.loadingPct !== undefined ? `<b>${fig.loading(r.loadingPct)} %</b> — governed by ${r.loadingBy} (${fig.loading(r.loadingKvaPct!)} % of ${r.upsKva} kVA · ${fig.loading(r.loadingKwPct!)} % of ${fig.plain(r.upsKw!)} kW)` : '—'],
        [tr('Inverter efficiency'), `${n(s.inverterEff * 100)} %`]
      ])}
      ${s.surge ? `<h2>${tr('Inverter starting-load check')}</h2>${rows([
        [tr('Model / overload source'), esc(s.surge.source)],
        [tr('Total starting demand before growth'), tr`${n(s.surge.totalKw ?? NaN)} kW / ${n(s.surge.totalKva ?? NaN)} kVA for ${n(s.surge.durationSeconds ?? NaN)} s (includes running loads)`],
        [tr('Starting demand with growth'), `${fig.power(r.surge.kw ?? NaN)} kW / ${fig.power(r.surge.kva ?? NaN)} kVA`],
        [tr('Entered peak duty'), tr`${n(s.surge.ratedKw ?? NaN)} kW / ${n(s.surge.ratedKva ?? NaN)} kVA for ${n(s.surge.ratedSeconds ?? NaN)} s`],
        [tr('Result'), `${(() => { const st: ReportStatus = r.surge.status === 'pass' ? 'ok' : r.surge.status === 'fail' ? 'bad' : 'nc'; return statusWordHtml(st, REPORT_STATUS_TEXT[st]); })()} — ${esc(r.surge.issue)}`]
      ])}<p class="note">${tr('Use the same overload duty and conditions for the selected inverter model. Continuous UPS selection is unchanged. Battery/BMS transient current and voltage dip are not verified by this check.')}</p>` : ''}
      <h2>${tr('Battery')}</h2>${rows([
        [tr('Type'), s.chem === 'vrla' ? tr`VRLA lead-acid, end voltage ${s.endCellV ?? 1.75} V/cell` : tr('Lithium-ion (LFP)')],
        [tr('Backup time'), `${s.autonomyMin} min`],
        [tr('DC power from the battery'), tr`${fig.power(r.dcKw)} kW = load kW with growth ÷ ${s.inverterEff}`],
        ...(r.busMismatch
          ? [[tr('DC bus (requested)'), `${s.dcVoltage} V`], [tr('Battery string (actual)'), `<b class="bad">${r.blocksPerString} × ${s.blockV} V = ${fig.volts(r.stringV)} V ≠ ${s.dcVoltage} V — configuration not valid; figures below are for the ${fig.volts(r.stringV)} V string, UPS compatibility not verified</b>`]] as [string, string][]
          : [[tr('DC bus'), `${s.dcVoltage} V = ${r.blocksPerString} × ${s.blockV} V`]] as [string, string][]),
        [tr('Calculation basis'), esc(r.batteryBasis)],
        ...(s.powerTable ? [[tr('Manufacturer data'), `${esc(s.powerTable.model)} · ${esc(s.powerTable.source)} · ${s.powerTable.temperatureC} °C · ${s.powerTable.endCellV} V/cell`], [tr('Table duty'), tr`${r.tableWattsPerBlock ?? '—'} W/block at ${r.tableMinutes ?? '—'} min (conservative next row)`]] as [string, string][] : []),
        [tr('Capacity at this rate'), tr`${n(r.rate * 100, 0)} % of C10 (${s.rateCapacityPct ? tr('user override') : tr('typical')})`],
        [tr('Factors'), tr`ageing ${s.ageing} · temperature ${s.tempFactor} · design margin ${s.designMargin}`],
        [s.powerTable ? tr('Generic Ah estimate (not used for selection)') : tr('Required capacity (C10)'), tr`${n(r.requiredAh)} Ah = P × t ÷ ${fig.volts(r.stringV)} V (string) ÷ rate × factors`],
        ...(r.batteryIssue ? [[tr('Battery data issue'), esc(r.batteryIssue)] as [string, string]] : []),
        ...(s.chem === 'li-ion' ? [[tr('SOC window / usable energy'), tr`${s.startSocPct ?? 100} % to ${s.minSocPct ?? 0} % · ${fig.energy(r.usableEnergyKwh)} kWh nominal within SOC window`], [tr('BMS continuous discharge'), `${fig.current(r.stringCurrentA)} A/string · ${r.bmsOk === undefined ? tr('Not checked') : r.bmsOk ? tr('Within entered current limit') : tr('Failed')}`]] as [string, string][] : []),
        [tr('Selected battery'), r.busMismatch && r.blockAh ? `<span class="bad">${tr('Not valid (DC bus mismatch)')}</span> — candidate ${r.strings > 1 ? `${r.strings} strings × ` : ''}${r.blocksPerString} × ${s.blockV} V ${r.blockAh} Ah, ${fig.energy(r.energyKwh)} kWh at ${fig.volts(r.stringV)} V` : r.blockAh ? `<b>${r.strings > 1 ? `${r.strings} strings × ` : ''}${r.blocksPerString} × ${s.blockV} V ${r.blockAh} Ah</b> — ${r.totalBlocks} ${s.chem === 'vrla' ? 'blocks' : 'modules'}, ${fig.energy(r.energyKwh)} kWh` : '<span class="bad">No block size fits</span>'],
        [tr('Backup with this battery'), r.runtimeMin !== undefined ? `<span class="${!r.busMismatch && !r.batteryIssue && r.runtimeMin >= s.autonomyMin ? 'ok' : 'bad'}">${n(r.runtimeMin, 0)} min</span>` : '—'],
        [tr('Maximum DC current / battery-bus DC breaker'), tr`${fig.current(r.dcCurrentMaxA)} A (end of discharge, all strings) / ${r.dcBreakerNoFit ? `<b class="bad">No suitable DC breaker in the list — ${fig.current(r.dcBreakerRequiredA)} A needed (1.25 × I), largest listed ${r.dcBreakerMaxA} A</b>` : r.dcBreakerA ? tr`${r.dcBreakerA} A (≥ 1.25 × I; confirm DC voltage, poles and breaking capacity)` : '—'}`]
      ])}
      ${s.chargerCurrentA !== undefined ? `<h2>${tr('Recharge estimate')}</h2>${rows([
        [tr('Charger / concurrent DC load'), `${n(s.chargerCurrentA)} A / ${n(s.rechargeLoadA ?? 0)} A; net ${fig.current(r.rechargeNetA ?? 0)} A`],
        [tr('SOC / efficiency / absorption allowance'), `${s.rechargeFromSocPct ?? 20} % → ${s.rechargeToSocPct ?? 100} % / ${s.chargeEfficiencyPct ?? 95} % / ${s.absorptionHours ?? 0} h`],
        [tr('Bulk + absorption estimate'), r.rechargeIssue ? esc(r.rechargeIssue) : r.rechargeHours !== undefined ? `${n(r.rechargeHours)} h` : '—']
      ])}` : ''}
      ${r.notes.length ? `<p>${esc(r.notes.join(' · '))}</p>` : ''}
      <p class="note">${tr('Generic Ah sizing is a preliminary estimate. Entered constant-power tables apply only to the stated battery model, end voltage and reference temperature; runtime is bounded by the supplied rows. Confirm battery and UPS compatibility, temperature correction and charge limits with the manufacturer.')}</p>
    </section>`;
  }).join('');
  return printDoc(project, { title: tr`${project.name} — UPS sizing`, headRight: tr('UPS & battery sizing'), footer: docFooter(project), marca: marcaDe(project, 'ups'), body: `<style>${CSS}</style>${pages}` });
}

const co = (x: number, dec = 0) => x.toLocaleString('es-CO', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const porMes = (kWh: number[]) => `<table><thead><tr>${MESES.map((m) => `<th style="width:auto">${m.slice(0, 3)}</th>`).join('')}</tr></thead><tbody><tr>${kWh.map((x) => `<td>${co(x)}</td>`).join('')}</tr></tbody></table>`;

/** Cuánto del consumo cubren los paneles, y qué hace la batería. */
function consumoYBateria(s: PvSystem, flujos: Resultado<AnioConConsumo | null>): string {
  const a = s.almacenamiento, v = flujos.valor, b = a?.bateria;
  if (!a || !v) return `<p>${flujos.advertencias.map(esc).join(' · ')}</p>`;
  const forma = !a.consumo.curva ? 'curva medida en 19 casas de estrato 4 de Bogotá (Universidad Distrital, 2017)' : a.consumo.curva.every((x) => x === a.consumo.curva![0]) ? 'igual todo el día' : 'escrita hora por hora';
  return `${rows([
    ['Consumo', `${co(a.consumo.mensual_kWh, 0)} kWh al mes; ${forma}`],
    ['Sistema', a.aislado ? `Aislado, sin red, con ${co(a.autonomia_dias ?? AUTONOMIA_INICIAL_DIAS, 1)} días de autonomía` : 'Conectado a la red'],
    ['Batería', b ? `${co(b.capacidad_kWh, 1)} kWh y ${co(b.potencia_kW, 1)} kW; descarga ${co(b.descarga_pct)} %, rendimiento ${co(b.rendimiento_pct)} %` : 'Sin batería'],
    ['Consumo que cubre el sol', `<b>${co(v.cubierto_pct)} %</b>: ${co(v.directo_kWh)} kWh en el momento${b ? ` y ${co(v.descargado_kWh)} kWh de la batería` : ''}`],
    [a.aislado ? 'Sin servicio' : 'De la red', `${co(v.falta_kWh)} kWh al año${a.aislado ? `, en ${co(v.horasConFalta)} horas` : ''}`],
    [a.aislado ? 'Sobra y se pierde' : 'Sobra y va a la red', `${co(v.sobra_kWh)} kWh al año. Autoconsumo: ${co(v.autoconsumo_pct)} %`],
    ...(v.bateriaNecesaria_kWh !== undefined ? [['Batería necesaria', `${co(v.bateriaNecesaria_kWh, 1)} kWh para la autonomía pedida`] as [string, string]] : []),
    ...(v.panelesNecesarios_kWp !== undefined ? [['Paneles necesarios', `${co(v.panelesNecesarios_kWp, 1)} kWp para cubrir el mes de menos sol`] as [string, string]] : [])
  ])}
  ${porMes(v.mensualFalta_kWh)}
  <p class="note">${a.aislado ? 'Energía sin servicio de cada mes' : 'Energía de la red en cada mes'}, en kWh. ${flujos.advertencias.map(esc).join(' ')} Supone que todos los días se consume igual y promedia cada hora.</p>`;
}

/** La factura con y sin paneles, con la tarifa que escribió el usuario. */
function excedentes(s: PvSystem, v: LiquidacionAnio): string {
  const t = tarifaCregDe(s), cop = (x: number) => `$ ${co(x)}`, suma = (f: (m: LiquidacionAnio['meses'][number]) => number) => v.meses.reduce((a, m) => a + f(m), 0);
  const precios = [['CUv', t.cuv_COPkWh], ['Cv', t.cv_COPkWh], ['T', t.t_COPkWh], ['D', t.d_COPkWh], ['PR', t.pr_COPkWh], ['R', t.r_COPkWh], ['bolsa', t.bolsa_COPkWh]] as const;
  return `${rows([
    ['Tarifa, en pesos por kWh', `${precios.filter(([, x]) => x !== undefined).map(([k, x]) => `${k} ${co(x!, 2)}`).join(' · ')}${t.mes ? ` (${esc(t.mes)})` : ' (sin mes ni comercializador)'}`],
    ['Crédito de energía', `${co(v.credito_kWh)} kWh al año, con un costo de ${cop(suma((m) => m.costoCredito_COP))}`],
    ['Venta de lo que pasa del crédito', `${co(v.venta_kWh)} kWh al año, por ${cop(suma((m) => m.venta_COP))}`],
    ['Factura de energía al año', `Sin paneles ${cop(v.sinSolar_COP)}; con paneles ${v.conSolar_COP >= 0 ? cop(v.conSolar_COP) : `${cop(-v.conSolar_COP)} a favor`}`],
    ['Ahorro al año', `<b>${cop(v.ahorro_COP)}</b>`]
  ])}
  <p class="note">Resolución CREG 174 de 2021, artículos 25 y 26, con los cambios de las Resoluciones CREG 101 072 y 101 087 de 2025. Misma tarifa todo el año y un solo precio de bolsa. No incluye subsidio, contribución, alumbrado público ni impuestos.</p>`;
}

/** Si el sistema se paga, con todos los supuestos y el flujo de cada año. */
function finanzasHtml(s: PvSystem, v: Finanzas, liquidacion?: Resultado<LiquidacionAnio | null>): string {
  const cop = (x: number) => `${x < 0 ? '−' : ''}$ ${co(Math.abs(x))}`, anios = (x: number | null) => (x === null ? 'No se recupera' : `${co(x, 1)} años`);
  const suma = (ids: readonly RenglonId[]) => v.flujo_COP.map((_, k) => v.renglones.reduce((t, r) => t + (ids.includes(r.id) ? r.valores_COP[k] : 0), 0));
  const grupos = ([['Inversión e IVA', ['inversion', 'iva', 'exclusionIva']], ['Ahorro', ['ahorro']], ['Mantenimiento y cambios', ['mantenimiento', 'inversor', 'bateria']], ['Renta e incentivos', ['rentaAhorro', 'depreciacion', 'deduccion', 'depreciacionAcelerada']]] as const)
    .map(([t, ids]) => [t, suma(ids)] as const).filter(([, g]) => g.some((x) => x !== 0));
  return `${rows([
    ...supuestosEnTexto(supuestosDe(s, liquidacion)).map(([k, x]) => [k, esc(x)] as [string, string]),
    ['La inversión se recupera en', `<b>${anios(v.retorno_anios)}</b>${v.vpn_COP === null ? '' : `; con descuento: ${anios(v.retornoDescontado_anios).toLowerCase()}`}`],
    ['Valor presente neto', v.vpn_COP === null ? 'Sin tasa de descuento' : `<b>${cop(v.vpn_COP)}</b>`],
    ['Tasa interna de retorno', v.tir_pct === null ? 'No hay una sola' : `<b>${co(v.tir_pct, 1)} % al año</b>`]
  ])}
  <table><thead><tr>${['Año', ...grupos.map(([t]) => t), 'Flujo', 'Acumulado'].map((t) => `<th class="n" style="width:auto">${t}</th>`).join('')}</tr></thead><tbody>${v.flujo_COP.map((f, k) => `<tr>${[String(k), ...grupos.map(([, g]) => cop(g[k])), cop(f), cop(v.acumulado_COP[k])].map((x) => `<td class="n">${x}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p class="note">No incluye crédito del banco ni lo que valga el sistema al final. Los incentivos de la Ley 1715 de 2014 piden el certificado de la UPME. Es una estimación: revísala con un contador.</p>`;
}

/** La energía del año simulado con los datos del sitio, con cada supuesto que la mueve. */
function energiaDelAnio(project: Project, s: PvSystem, anio: Resultado<AnioFv | null>, ahorro?: number): string {
  const d = project.radiacion, v = anio.valor;
  if (!d) return '';
  if (!v) return `<p>${anio.advertencias.map((a) => esc(a)).join(' · ')}</p>`;
  const plano = { inclinacion_deg: s.inclinacion_deg ?? PLANO_INICIAL.inclinacion_deg, azimut_deg: s.azimut_deg ?? PLANO_INICIAL.azimut_deg };
  const usadas = perdidasEnUso(s.perdidas_pct);
  return `${rows([
    ['Datos del sitio', `${esc(d.sitio)}, ${esc(d.conjunto)}`],
    ['Paneles', `${co(plano.inclinacion_deg)}° de inclinación, ${co(plano.azimut_deg)}° de azimut (180° es sur). Montaje: ${esc(NOMBRE_MONTAJE[s.montaje ?? MONTAJE_INICIAL].toLowerCase())}`],
    ['Energía que entrega el inversor', `<b>${co(v.ac_kWh)} kWh al año · ${co(v.diario_kWh, 1)} kWh al día</b> (${co(v.especifico_kWhkWp)} kWh/kWp)`],
    ['Desempeño (PR)', `${co(v.pr_pct, 1)} %, con ${co(v.plano_kWhm2)} kWh/m² al año en el panel`],
    ['Energía recortada por el inversor', `${co(v.recorte_kWh)} kWh al año`],
    ['Pérdidas del sistema', PERDIDAS.map((p) => `${p.nombre} ${co(usadas[p.id], 1)} %`).join(' · ')],
    ...(s.tariff !== undefined && ahorro !== undefined ? [['Ahorro', `${co(ahorro)} al año, a ${co(s.tariff, 2)} por kWh${s.almacenamiento?.consumo.mensual_kWh ? ', solo por la energía que se deja de comprar' : ''}`] as [string, string]] : []),
    ...(s.gridKgPerKwh > 0 ? [['CO₂ evitado', `${co((v.ac_kWh * s.gridKgPerKwh) / 1000, 1)} t al año, a ${co(s.gridKgPerKwh, 3)} kg/kWh`] as [string, string]] : [])
  ])}
  ${porMes(v.mensual_kWh)}
  <p class="note">Energía de cada mes en kWh. ${anio.advertencias.map((a) => esc(a)).join(' ')} Simulación hora por hora con las ecuaciones de pvlib; ${anio.referencias.map((x) => esc([x.norma, x.edicion].filter(Boolean).join(', '))).join('; ')}. Es una estimación: un año real puede dar más o menos y las sombras del sitio no están en los datos. Los valores del panel y del inversor son los escritos en la página.</p>`;
}

export function buildPvReportHtml(project: Project, s: PvSystem, r: PvResult, anio?: Resultado<AnioFv | null>, flujos?: Resultado<AnioConConsumo | null>, liquidacion?: Resultado<LiquidacionAnio | null>, finanzas?: Resultado<Finanzas | null>): string {
  const board = s.boardId ?? project.boards.find((b) => !b.upstreamId)?.id ?? project.boards[0]?.id;
  const conn = board && r.inverters ? pvConnection(project, s, r, board) : undefined;
  const ok = (b: boolean) => `<span class="${b ? 'ok' : 'bad'}">${statusSpan(b ? STATUS_TEXT.ok : STATUS_TEXT.bad)}</span>`;
  const mppt = (b: boolean) => (r.vmpBasis === 'estimated' ? `<span class="${b ? 'warn' : 'bad'}">${statusSpan(b ? STATUS_TEXT.warn : STATUS_TEXT.bad)}</span>${tr(' (estimated)')}` : ok(b));
  const body = `<style>${CSS}</style>
  <section class="sheet">${head(tr('Solar PV sizing — panels and inverters'))}
  <h2>${tr('Array')}</h2>${rows([
    [tr('Sized by'), s.mode === 'kwp' ? tr`Target ${s.targetKwp} kWp` : s.mode === 'area' ? tr`Roof area ${s.roofAreaM2} m² (${s.roofUsePct} % usable)` : tr`Daily energy ${s.dailyKwh} kWh`],
    [tr('PV panel'), tr`${esc(s.panel.name)} — ${s.panel.pmaxW} W, Voc ${s.panel.vocV} V, Vmp ${s.panel.vmpV} V, Isc ${s.panel.iscA} A, ${s.panel.lengthM} × ${s.panel.widthM} m`],
    [tr('Array'), tr`<b>${r.panels} panels = ${fig.power(r.kwp)} kWp</b> in ${r.strings} strings of ${r.perString}`],
    [tr('Panel area / roof needed'), `${fig.size(r.arrayAreaM2)} m² / ≈ ${fig.size(r.roofNeededM2)} m²`]
  ])}
  <h2>${tr('Inverters')}</h2>${rows([
    [tr('Inverter'), tr`${esc(s.inverter.name)} — ${s.inverter.acKw} kW, ${s.inverter.phases}-phase, max DC ${s.inverter.maxDcV} V, MPPT ${s.inverter.mpptMinV}–${s.inverter.mpptMaxV} V, ${s.inverter.mppts} MPPTs × ${s.inverter.maxInputA} A`],
    [tr('Selected'), `<b>${r.inverters} × ${s.inverter.acKw} kW = ${fig.plain(r.inverters * s.inverter.acKw, 1)} kW AC</b>, DC/AC ${r.dcAcRatio.toFixed(2)}`],
    [tr('AC connection'), `${fig.current(r.acCurrentA)} A → ${r.acBreakerNoFit ? tr`<b class="bad">No suitable breaker in the available list — ${fig.current(r.acBreakerRequiredA)} A needed (1.25 × I), largest available ${r.acBreakerMaxA} A</b>` : r.acBreakerA ? tr`${r.acBreakerA} A breaker` : tr('no breaker (no generation)')} (${acConnection(s, project.voltageV, project).text}${s.inverter.phases === 1 ? `${s.acPhase ? tr`, phase ${letraFase(project, s.acPhase)}` : esTrifilar(project) ? '' : tr(', phase not set')}${r.inverters > 1 ? tr`; ${r.inverters} inverters counted together` : ''}` : ''})`],
    ...(conn ? [[tr('SLD connection'), conn.ok ? esc(conn.text) : `<b class="bad">${esc(conn.text)}</b>`] as [string, string]] : []),
  ])}
  <h2>${tr('String design (IEC 62548)')}</h2>${cajaMarca(marcaParte(project, 'cadenas'))}${rows([
    [tr('Site temperatures'), tr`min ${s.tMinC} °C, max ${s.tMaxC} °C → max cell ${n(r.tCellMaxC, 0)} °C (NOCT ${s.panel.noctC} °C)`],
    [tr('Temperature coefficients'), tr`Voc ${s.panel.betaVocPct} %/°C (maximum DC voltage) · Vmp ${r.vmpCoeffPct} %/°C (MPPT window)${r.vmpBasis === 'estimated' ? tr(' — <b class="warn">ESTIMATED: no datasheet Vmp coefficient; typical crystalline-silicon value, MPPT checks not verified</b>') : tr(' (datasheet)')} · Pmax ${s.panel.gammaPmaxPct} %/°C (yield). Linear approximation V(T) = V<sub>STC</sub> × (1 + coefficient × (T − 25 °C)).`],
    [tr`String Voc at ${s.tMinC} °C`, `${r.perString} × ${n(r.vocColdV, 2)} = ${fig.volts(r.perString * r.vocColdV)} V ≤ ${s.inverter.maxDcV} V ${ok(r.perString * r.vocColdV <= s.inverter.maxDcV)}`],
    [tr`String Vmp at ${n(r.tCellMaxC, 0)} °C`, `${r.perString} × ${n(r.vmpHotV, 2)} = ${fig.volts(r.perString * r.vmpHotV)} V ≥ ${s.inverter.mpptMinV} V ${mppt(r.perString * r.vmpHotV >= s.inverter.mpptMinV)}`],
    [tr`String Vmp at ${s.tMinC} °C`, `${r.perString} × ${n(r.vmpColdV, 2)} = ${fig.volts(r.perString * r.vmpColdV)} V ≤ ${s.inverter.mpptMaxV} V ${mppt(r.perString * r.vmpColdV <= s.inverter.mpptMaxV)}`],
    [tr('MPPT current'), `${r.stringsPerMppt} × 1.25 × ${s.panel.iscA} A = ${fig.current(r.mpptCurrentA)} A ≤ ${s.inverter.maxInputA} A ${ok(r.mpptCurrentA <= s.inverter.maxInputA)}`],
    [tr('Panels per string that fit'), `${r.minPerString} – ${r.maxPerString}`]
  ])}
  <h2>${anio ? 'Energía del año' : tr('Energy')}</h2>${anio ? energiaDelAnio(project, s, anio, r.savings) : project.perfil === 'co' ? '<p>Falta elegir la ciudad o cargar los datos de radiación del sitio para calcular la energía.</p>' : rows([
    [tr('Peak sun hours'), `${s.peakSunHours} kWh/m²/day`],
    [tr('Losses'), tr`temperature ${n(r.tempLossPct)} % · soiling ${s.soilingPct} % · mismatch ${s.mismatchPct} % · DC cable ${s.dcCablePct} % · AC cable ${s.acCablePct} % · inverter ${n(100 - s.inverter.efficiencyPct)} %`],
    [tr('Performance ratio'), `${n(r.prPct)} %`],
    [tr('Yield'), `<b>${fig.energy(r.dailyKwh)} kWh/day · ${fig.energy(r.annualKwh)} kWh/year</b> (${n(r.specificYield, 0)} kWh/kWp)`],
    [tr('Savings'), r.savings !== undefined ? tr`${fig.fixed(r.savings, 2)} per year at ${s.tariff} per kWh` : '—'],
    ['CO₂ avoided', tr`${n(r.co2Tonnes)} t/year at ${s.gridKgPerKwh} kg/kWh`]
  ])}
  ${flujos ? `<h2>Consumo y batería</h2>${consumoYBateria(s, flujos)}` : ''}
  ${liquidacion?.valor ? `<h2>Excedentes y ahorro (CREG 174)</h2>${excedentes(s, liquidacion.valor)}` : ''}
  ${finanzas?.valor ? `<h2>¿Se paga?</h2>${finanzasHtml(s, finanzas.valor, liquidacion)}` : ''}
  ${r.notes.length ? `<p>${esc(r.notes.join(' · '))}</p>` : ''}
  ${anio || project.perfil === 'co' ? '' : `<p class="note">${tr('Yield = kWp × peak sun hours × performance ratio (first estimate; confirm with a detailed yield simulation for the final design). Panel and inverter values from the datasheets entered.')}</p>`}
  </section>`;
  return printDoc(project, { title: tr`${project.name} — Solar PV sizing`, headRight: tr('Solar PV sizing'), footer: docFooter(project), body });
}

// The same sheet style for other one-off calculation sheets (e.g. lightning protection).
export { CSS as SHEET_CSS, head as sheetHead, rows as sheetRows };
