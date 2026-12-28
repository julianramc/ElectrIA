import { marcaParte } from '../../model/criterio';
import { MarcaCriterio } from '../PerfilNormas';
import { tr } from '../../idioma';
import { useMemo, useState } from 'react';
import type { Project } from '../../types';
import { INVERTER_KW, VMP_COEFF_ESTIMATE_PCT, acConnection, type PvInverter, type PvMode, type PvPanel, type PvSystem } from '../../calc/solar';
import { bateriaToSld, pvConnection, pvToSld } from '../../model/pvFeeder';
import { boardsInSupplyOrder } from '../../calc/summary';
import { buildPvReportHtml } from '../../docs/upsSolarReport';
import { safeFileName, savePdf } from '../../util/files';
import { NumField, Page } from '../ui';
import { txt } from '../../util/format';
import { letraFase } from '../../calc/co/tablero';
import { sizeText } from '../../calc/cableTable';
import { esTrifilar, fasesDe } from '../../calc/sistema';
import { instalacionFv, type InstalacionFv } from '../../calc/fv/instalacion';
import { costoSolarDelPresupuesto } from '../../calc/fv/costoPresupuesto';
import { disenoFv, tarifaCregDe } from '../../calc/fv/proyecto';
import { resumenRadiacion, type DatosSolares } from '../../calc/fv/datosSolares';
import BarrajeFuente from '../BarrajeFuente';
import BateriaConexion from '../BateriaConexion';
import ConsumoBateria from '../ConsumoBateria';
import EnergiaAnual from '../EnergiaAnual';
import ExcedentesCreg from '../ExcedentesCreg';
import FinanzasSolar from '../FinanzasSolar';
import RadiacionSitio from '../RadiacionSitio';

const f1 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 });
const f0 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 0 });
const f2 = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Solar PV: array size (by kWp, roof area or daily energy), panels, string
 * design against the inverter's voltage and current limits at the site's
 * temperature extremes, inverters, yield and savings — and the PV feeder
 * on the SLD. */
export default function SolarStudy({ project, onChange, onStatus, onGuia }: {
  project: Project;
  onChange: (p: Project, step?: boolean) => void;
  onStatus: (m: string) => void;
  /** Colombia: abre la guía de instalación de este sistema, con sus números. */
  onGuia?: (g: InstalacionFv) => void;
}) {
  const { pv: s, r, anio, flujos, liquidacion, finanzas, hayEnergia } = disenoFv(project);
  const trifilar = esTrifilar(project), co = project.perfil === 'co', conSitio = co || !!project.radiacion;
  const set = (p: Partial<PvSystem>, step = false) => onChange({ ...project, pv: { ...s, ...p } }, step);
  const setPanel = (p: Partial<PvPanel>) => set({ panel: { ...s.panel, ...p } });
  const setInv = (p: Partial<PvInverter>) => set({ inverter: { ...s.inverter, ...p } });
  // Otro sitio trae otras temperaturas: las de la cadena salen de sus datos y se pueden cambiar después.
  const setSitio = (radiacion: DatosSolares) => {
    const v = resumenRadiacion(radiacion).valor;
    onChange({ ...project, radiacion, ...(project.pv && v ? { pv: { ...s, tMinC: v.ambienteMin_C, tMaxC: v.ambienteMax_C, tAvgC: v.ambienteDia_C } } : {}) }, true);
  };
  const boards = boardsInSupplyOrder(project);
  const target = s.boardId ?? boards[0]?.id ?? '';
  const pvId = `PV-${target}`;
  const existing = project.feeders.find((f) => f.id === pvId);
  const acKw = r.inverters * s.inverter.acKw;
  const [busy, setBusy] = useState(false);
  const presupuesto = useMemo(() => (co && project.pv ? costoSolarDelPresupuesto(project) : null), [co, project]);
  const conn = r.inverters ? pvConnection(project, s, r, target) : undefined;
  const guia = co && onGuia ? instalacionFv(project, conn?.ok ? conn.text : undefined) : undefined;

  function addToSld() {
    const res = pvToSld(project, s, r, target);
    if (!res) return;
    if (res.unresolved) {
      onStatus(tr`Not ${res.existing ? tr('updated') : tr('added')}: ${pvId} on ${target} can't be sized as one ${txt.plain(acKw, 1)} kW connection — ${res.unresolved}. Configure separate inverter groups / feeders explicitly.`);
      return;
    }
    const sized = res.feeder;
    onChange(res.project, true);
    onStatus(tr`${res.existing ? tr('Updated') : tr('Added')} ${pvId} on ${target}: ${txt.plain(acKw, 1)} kW ${s.inverter.phases === 3 ? tr('three-phase') : sized.phase === 'RYB' ? tr('on both phases, 240 V') : tr`one-phase${sized.phase ? tr` on ${sized.phase}` : tr(' (phase not set)')}`}, ${sized.breakerRatingA} A, ${sized.cores}C × ${sizeText(sized.cableCsaMm2)} — press Run (F5)`);
  }
  function bateriaAlUnifilar() {
    const res = bateriaToSld(project, s, target);
    if (!res) return;
    if (res.unresolved) { onStatus(`La batería no se puso en ${target}: ${res.unresolved}.`); return; }
    onChange(res.project, true);
    onStatus(`${res.existing ? 'Se actualizó' : 'Se agregó'} ${res.feeder.id} en ${target}: interruptor de ${res.feeder.breakerRatingA} A y ${sizeText(res.feeder.cableCsaMm2)}.`);
  }
  async function exportPdf() {
    setBusy(true);
    try {
      const m = await savePdf(tr`${safeFileName(project.name)} - Solar PV sizing.pdf`, buildPvReportHtml(project, s, r, anio, flujos, liquidacion, finanzas), { pageSize: 'A4', landscape: false, cssPages: true }, { output: 'pvReport', project });
      if (m) onStatus(m);
    } finally {
      setBusy(false);
    }
  }

  const check = (ok: boolean) => <td className={ok ? 'ok' : 'bad'}>{ok ? 'OK' : tr('Fail')}</td>;
  // MPPT checks rest on the Vmp coefficient: without a datasheet value they are estimates, not verified.
  const mpptCheck = (ok: boolean) => (r.vmpBasis === 'estimated'
    ? <td className={ok ? 'warn' : 'bad'} title={tr('Estimated Vmp temperature coefficient — enter the datasheet value to verify')}>{ok ? tr('OK (estimated)') : tr('Fail (estimated)')}</td>
    : check(ok));
  const vmpNote = tr` · Vmp coefficient ${r.vmpCoeffPct} %/°C${r.vmpBasis === 'estimated' ? tr(' (estimated)') : ''}`;

  return (
    <Page
      title={tr('Solar PV — panels and inverter')}
      intro={conSitio
        ? tr('Size the array by kWp, by roof area or by daily energy; the string length comes from the panel voltages at the site\'s coldest and hottest cell temperatures against the inverter\'s DC and MPPT limits (IEC 62548). The energy of the year is simulated hour by hour with the radiation data of the site. Enter the chosen panel\'s and inverter\'s datasheet values — the defaults are generic.')
        : tr('Size the array by kWp, by roof area or by daily energy; the string length comes from the panel voltages at the site\'s coldest and hottest cell temperatures against the inverter\'s DC and MPPT limits (IEC 62548). Yield = kWp × peak sun hours × performance ratio. Enter the chosen panel\'s and inverter\'s datasheet values — the defaults are generic.')}
      actions={<>
        {guia && <button className="chip" onClick={() => onGuia!(guia)}>Cómo se instala</button>}
        <button className="chip primary" disabled={busy || !r.panels} onClick={exportPdf}>{busy ? tr('Exporting…') : tr('Export PDF')}</button>
      </>}
    >
      <div className="ed-pareja">
        <RadiacionSitio datos={project.radiacion} onCambio={setSitio} onEstado={onStatus} />
        {conSitio && <EnergiaAnual datos={project.radiacion} pv={s} r={r} anio={anio} onCambio={(p) => set(p, true)} />}
      </div>
      {anio?.valor && <ConsumoBateria pv={s} flujos={flujos} onCambio={(almacenamiento) => set({ almacenamiento }, true)} />}
      {liquidacion && flujos?.valor && <ExcedentesCreg tarifa={tarifaCregDe(s)} capacidadAC_kW={acKw} flujos={flujos.valor} liquidacion={liquidacion} onCambio={(tarifaCreg) => set({ tarifaCreg, tariff: undefined }, true)} />}
      {co && anio?.valor && <FinanzasSolar pv={s} finanzas={finanzas} presupuesto={presupuesto} liquidacion={liquidacion} onCambio={(x) => set({ finanzas: x }, true)} />}
      <div className="sr-grid">
        <section className="sr-box">
          <h4>{tr('Array')}</h4>
          <label className="nf"><span>{tr('Size by')}</span>
            <select value={s.mode} onChange={(e) => set({ mode: e.target.value as PvMode }, true)}>
              <option value="kwp">{tr('Target kWp')}</option>
              <option value="area">{tr('Roof area')}</option>
              <option value="energy">{tr('Daily energy')}</option>
            </select>
          </label>
          {s.mode === 'kwp' && <NumField label={tr('Target')} unit="kWp" value={s.targetKwp} min={0} onSet={(v) => set({ targetKwp: v })} />}
          {s.mode === 'area' && <NumField label={tr('Roof area')} unit="m²" value={s.roofAreaM2} min={0} onSet={(v) => set({ roofAreaM2: v })} />}
          {s.mode === 'energy' && <NumField label={tr('Energy')} unit="kWh/day" value={s.dailyKwh} min={0} onSet={(v) => set({ dailyKwh: v })} />}
          <NumField label={tr('Roof usable for panels')} unit="%" value={s.roofUsePct} min={10} max={100} onSet={(v) => set({ roofUsePct: v ?? 60 })} title={tr('Access paths, setbacks, row spacing and shading')} />
          <NumField label={tr('DC / AC ratio')} value={s.dcAcRatio} min={0.8} max={1.6} onSet={(v) => set({ dcAcRatio: v ?? 1.2 })} />
          <h4 className="sr-sub">{conSitio ? tr('Site temperatures') : tr('Site (Dubai defaults)')}</h4>
          {!conSitio && <NumField label={tr('Peak sun hours')} unit="kWh/m²/day" value={s.peakSunHours} min={1} onSet={(v) => set({ peakSunHours: v ?? 5.8 })} />}
          <NumField label={tr('Min ambient')} unit="°C" value={s.tMinC} onSet={(v) => set({ tMinC: v ?? 10 })} />
          <NumField label={tr('Max ambient')} unit="°C" value={s.tMaxC} onSet={(v) => set({ tMaxC: v ?? 48 })} />
          {conSitio && <p className="m">{tr('The minimum is the lowest of the year of data. If you know a lower one at the site, enter it: cold raises the string voltage.')}</p>}
          {!conSitio && <>
            <NumField label={tr('Average daytime ambient')} unit="°C" value={s.tAvgC} onSet={(v) => set({ tAvgC: v ?? 35 })} />
            <h4 className="sr-sub">{tr('Losses')}</h4>
            <NumField label={tr('Soiling')} unit="%" value={s.soilingPct} min={0} onSet={(v) => set({ soilingPct: v ?? 0 })} />
            <NumField label={tr('Mismatch')} unit="%" value={s.mismatchPct} min={0} onSet={(v) => set({ mismatchPct: v ?? 0 })} />
            <NumField label={tr('DC cable')} unit="%" value={s.dcCablePct} min={0} onSet={(v) => set({ dcCablePct: v ?? 0 })} />
            <NumField label={tr('AC cable')} unit="%" value={s.acCablePct} min={0} onSet={(v) => set({ acCablePct: v ?? 0 })} />
          </>}
          {!co && <NumField label={tr('Tariff')} unit={tr('per kWh')} value={s.tariff} optional onSet={(v) => set({ tariff: v })} />}
          <NumField label={tr('Grid emission factor')} unit="kg CO₂/kWh" value={s.gridKgPerKwh} min={0} onSet={(v) => set({ gridKgPerKwh: v ?? 0.4 })} />
        </section>

        <section className="sr-box">
          <h4>{tr('Panel (datasheet)')}</h4>
          <label className="nf"><span>{tr('Model')}</span><input key={s.panel.name} defaultValue={s.panel.name} onBlur={(e) => e.target.value !== s.panel.name && setPanel({ name: e.target.value })} /></label>
          <NumField label={tr('Pmax')} unit="W" value={s.panel.pmaxW} min={1} onSet={(v) => setPanel({ pmaxW: v ?? 550 })} />
          <NumField label={tr('Voc')} unit="V" value={s.panel.vocV} min={1} onSet={(v) => setPanel({ vocV: v ?? 49.6 })} />
          <NumField label={tr('Vmp')} unit="V" value={s.panel.vmpV} min={1} onSet={(v) => setPanel({ vmpV: v ?? 41.7 })} />
          <NumField label={tr('Isc')} unit="A" value={s.panel.iscA} min={0.1} onSet={(v) => setPanel({ iscA: v ?? 14 })} />
          <NumField label={tr('Imp')} unit="A" value={s.panel.impA} min={0.1} onSet={(v) => setPanel({ impA: v ?? 13.2 })} />
          <NumField label={tr('Voc temp. coefficient')} unit="%/°C" value={s.panel.betaVocPct} onSet={(v) => setPanel({ betaVocPct: v ?? -0.27 })} />
          <NumField label={tr('Vmp temp. coefficient')} unit="%/°C" value={s.panel.betaVmpPct} optional placeholder={tr('not set')} onSet={(v) => setPanel({ betaVmpPct: v })}
            title={tr`From the panel datasheet — used for the MPPT window (hot and cold Vmp). Blank: estimated at ${VMP_COEFF_ESTIMATE_PCT} %/°C (typical crystalline silicon), shown as not verified.`} />
          <NumField label={tr('Pmax temp. coefficient')} unit="%/°C" value={s.panel.gammaPmaxPct} onSet={(v) => setPanel({ gammaPmaxPct: v ?? -0.35 })} />
          <NumField label={tr('NOCT')} unit="°C" value={s.panel.noctC} onSet={(v) => setPanel({ noctC: v ?? 45 })} />
          <NumField label={tr('Length')} unit="m" value={s.panel.lengthM} min={0.1} onSet={(v) => setPanel({ lengthM: v ?? 2.278 })} />
          <NumField label={tr('Width')} unit="m" value={s.panel.widthM} min={0.1} onSet={(v) => setPanel({ widthM: v ?? 1.134 })} />
        </section>

        <section className="sr-box">
          <h4>{tr('Inverter (datasheet)')}</h4>
          <label className="nf"><span>{tr('Model')}</span><input key={s.inverter.name} defaultValue={s.inverter.name} onBlur={(e) => e.target.value !== s.inverter.name && setInv({ name: e.target.value })} /></label>
          <label className="nf"><span>{tr('AC rating')}</span>
            <select value={s.inverter.acKw} onChange={(e) => setInv({ acKw: +e.target.value })}>
              {[...new Set([...INVERTER_KW, s.inverter.acKw])].sort((a, b) => a - b).map((k) => <option key={k} value={k}>{tr`${k} kW`}</option>)}
            </select>
          </label>
          <label className="nf"><span>{tr('Phases')}</span>
            <select value={s.inverter.phases} onChange={(e) => setInv({ phases: +e.target.value as 1 | 3 })}>
              {(!trifilar || s.inverter.phases === 3) && <option value={3}>{tr('3-phase')}</option>}<option value={1}>{tr('1-phase')}</option>
            </select>
          </label>
          {s.inverter.phases === 1 && (
            <label className="nf" title={tr('Which phase the one-phase connection uses. Not set: the generation is spread evenly over R / Y / B in the board\'s phase totals.')}>
              <span>{tr('Connected to')}</span>
              <select value={s.acPhase ?? ''} onChange={(e) => set({ acPhase: (e.target.value || undefined) as PvSystem['acPhase'] })}>
                <option value="">{trifilar ? tr('Both phases, 240 V') : tr('Phase not set')}</option>{fasesDe(project).map((f) => <option key={f} value={f}>{letraFase(project, f)}</option>)}
              </select>
            </label>
          )}
          <NumField label={tr('Max DC voltage')} unit="V" value={s.inverter.maxDcV} min={100} onSet={(v) => setInv({ maxDcV: v ?? 1100 })} />
          <NumField label={tr('MPPT min')} unit="V" value={s.inverter.mpptMinV} min={10} onSet={(v) => setInv({ mpptMinV: v ?? 200 })} />
          <NumField label={tr('MPPT max')} unit="V" value={s.inverter.mpptMaxV} min={10} onSet={(v) => setInv({ mpptMaxV: v ?? 1000 })} />
          <NumField label={tr('MPPTs')} value={s.inverter.mppts} min={1} onSet={(v) => setInv({ mppts: Math.round(v ?? 4) })} />
          <NumField label={tr('Max input current / MPPT')} unit="A" value={s.inverter.maxInputA} min={1} onSet={(v) => setInv({ maxInputA: v ?? 40 })} />
          <NumField label={tr('Efficiency')} unit="%" value={s.inverter.efficiencyPct} min={80} max={100} onSet={(v) => setInv({ efficiencyPct: v ?? 98 })} />
        </section>
      </div>

      <div className="plan-cards">
        <div><span>{tr('Array')}</span><b>{tr`${r.panels} × ${s.panel.pmaxW} W = ${txt.power(r.kwp)} kWp`}</b><small>{tr`${r.strings} strings × ${r.perString} panels`}</small></div>
        <div><span>{tr('Inverters')}</span><b>{tr`${r.inverters} × ${s.inverter.acKw} kW = ${txt.plain(acKw, 1)} kW`}</b><small>{tr`DC/AC ${r.dcAcRatio.toFixed(2)} · ${r.stringsPerMppt} string${r.stringsPerMppt === 1 ? '' : 's'} per MPPT`}</small></div>
        <div><span>{tr('Area')}</span><b>{tr`${txt.size(r.arrayAreaM2)} m² of panels`}</b><small>{tr`≈ ${txt.size(r.roofNeededM2)} m² of roof at ${s.roofUsePct} % use`}</small></div>
        {hayEnergia && <div><span>{tr('Energy')}</span><b>{tr`${txt.energy(r.dailyKwh)} kWh/day · ${txt.energy(r.annualKwh / 1000)} MWh/yr`}</b><small>{tr`${f0(r.specificYield)} kWh/kWp · PR ${f1(r.prPct)} %`}</small></div>}
        {hayEnergia && (!co || r.savings !== undefined || r.co2Tonnes > 0) && <div><span>{tr('Savings / CO₂')}</span><b>{r.savings !== undefined ? tr`${txt.fixed(r.savings, 2)} per year` : '—'}</b><small>{tr`${f1(r.co2Tonnes)} t CO₂ avoided per year`}</small></div>}
        {conn && <div><span>{tr('SLD connection')}</span><b className={conn.ok ? '' : 'bad'}>{conn.ok ? tr('Can be built') : tr('Not as one connection')}</b><small className={conn.ok ? '' : 'bad'}>{conn.text}</small></div>}
        <div><span>{tr('AC connection')}</span><b className={r.acBreakerNoFit ? 'bad' : ''}>{txt.current(r.acCurrentA)} A · {r.acBreakerNoFit ? tr('No suitable breaker in the available list') : r.acBreakerA ? tr`${r.acBreakerA} A breaker` : tr('no breaker (no generation)')}</b>{r.acBreakerNoFit && <small className="bad">{tr`needs ${txt.current(r.acBreakerRequiredA)} A (1.25 × I); largest available ${r.acBreakerMaxA} A`}</small>}<small>{acConnection(s, project.voltageV, project).text}{s.inverter.phases === 1 && r.inverters > 1 ? tr` · ${r.inverters} inverters counted together on one phase connection` : ''}</small></div>
      </div>

      <h3 className="section-title">{tr('String design check')}</h3>
      <MarcaCriterio marca={marcaParte(project, 'cadenas')} />
      <table className="schedule pv-check">
        <thead><tr><th className="l">{tr('Check')}</th><th>{tr('Value')}</th><th>{tr('Limit')}</th><th>{tr('Result')}</th></tr></thead>
        <tbody>
          <tr><td className="l">{tr`String Voc at ${s.tMinC} °C (${r.perString} × ${f2(r.vocColdV)} V)`}</td><td>{txt.volts(r.perString * r.vocColdV)} V</td><td>{tr`≤ ${s.inverter.maxDcV} V max DC`}</td>{check(r.perString * r.vocColdV <= s.inverter.maxDcV)}</tr>
          <tr><td className="l">{tr`String Vmp at ${f0(r.tCellMaxC)} °C cell (${r.perString} × ${f2(r.vmpHotV)} V)${vmpNote}`}</td><td>{txt.volts(r.perString * r.vmpHotV)} V</td><td>{tr`≥ ${s.inverter.mpptMinV} V MPPT min`}</td>{mpptCheck(r.perString * r.vmpHotV >= s.inverter.mpptMinV)}</tr>
          <tr><td className="l">{tr`String Vmp at ${s.tMinC} °C (${r.perString} × ${f2(r.vmpColdV)} V)${vmpNote}`}</td><td>{txt.volts(r.perString * r.vmpColdV)} V</td><td>{tr`≤ ${s.inverter.mpptMaxV} V MPPT max`}</td>{mpptCheck(r.perString * r.vmpColdV <= s.inverter.mpptMaxV)}</tr>
          <tr><td className="l">{tr`MPPT input current (${r.stringsPerMppt} × 1.25 × Isc)`}</td><td>{txt.current(r.mpptCurrentA)} A</td><td>≤ {s.inverter.maxInputA} A</td>{check(r.mpptCurrentA <= s.inverter.maxInputA)}</tr>
          <tr><td className="l">{tr('Panels per string that fit')}</td><td>{r.minPerString} – {r.maxPerString}</td><td>{tr`chosen ${r.perString}`}</td>{check(r.perString >= r.minPerString && r.perString <= r.maxPerString && r.perString > 0)}</tr>
        </tbody>
      </table>
      {r.notes.length > 0 && <p className={r.status === 'bad' ? 'bad' : 'm'}>{r.notes.join(' · ')}</p>}

      <h3 className="section-title">{tr('On the SLD')}</h3>
      <div className="dm-head">
        <label>{tr('Connect to board')}
          <select value={target} onChange={(e) => set({ boardId: e.target.value }, true)}>
            {boards.map((b) => <option key={b.id} value={b.id}>{b.id}</option>)}
          </select>
        </label>
        <button className="chip primary" disabled={!r.inverters} onClick={addToSld}>{existing ? tr`Update ${pvId}` : tr`Add ${pvId} to the SLD`}</button>
        <span className="m">{tr`A generation feeder of ${txt.plain(acKw, 1)} kW with its breaker and cable sized — it then appears in the studies and schedules.`}</span>
      </div>
      {co && s.almacenamiento?.bateria && <BateriaConexion project={project} pv={s} tablero={target} onUnifilar={bateriaAlUnifilar}
        onCambio={(conexion) => set({ boardId: target, almacenamiento: { ...s.almacenamiento!, conexion } }, true)} />}
      {co && conn?.ok && <BarrajeFuente project={project.pv ? project : { ...project, pv: s }} onChange={onChange} />}
    </Page>
  );
}
