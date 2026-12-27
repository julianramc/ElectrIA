import { tr } from '../idioma';
import { sizeText } from '../calc/cableTable';
import { izText, type FeederResult } from '../calc/electrical';
import { useState } from 'react';
import { STATUS_TEXT } from '../calc/statusText';
import { fmtUpTo, txt } from '../util/format';
import { nombreTamano } from '../calc/co/tuberia';
import { circuitosTexto } from '../calc/co/canalizacionProyecto';
import { grupoDe, tramoPropio_m } from '../calc/co/tuberiaCompartida';
import { tuberiaCircuito } from '../calc/co/tuberiaCircuito';
import type { Project } from '../types';

type Tab = 'general' | 'cable' | 'protection';
const TABS: [Tab, string][] = [['general', tr('General')], ['cable', tr('Cable')], ['protection', tr('Protection')]];

export default function SidePanel({ results, selected, project }: { results: FeederResult[]; selected: string | null; project?: Project }) {
  const [tab, setTab] = useState<Tab>('general');
  const r = results.find((r) => r.feeder.id === selected) ?? results[0];
  const grupo = project && r ? grupoDe(project, r.feeder) : undefined;
  const tubo = project && r && !(grupo && !tramoPropio_m(project, r.feeder)) ? tuberiaCircuito(project, r.feeder) : undefined, llenado = tubo?.resultado.valor;
  const passed = results.filter((r) => r.status === 'ok').length;
  const warned = results.filter((r) => r.status === 'warn').length;
  const failed = results.filter((r) => r.status === 'bad').length;
  const total = results.length || 1;
  const passPct = Math.round((passed / total) * 100);

  const C = 2 * Math.PI * 42; // circumference for r=42
  const passLen = (passed / total) * C;
  const warnLen = (warned / total) * C;
  const failLen = (failed / total) * C;

  return (
    <>
      {r && (
        <div className="pn">
          <h3>
            {tr`Feeder: ${r.feeder.id}`}
            <span className={`pill ${r.status}`}>{STATUS_TEXT[r.status]}</span>
          </h3>
          <div className="tabs ptabs" role="tablist">
            {TABS.map(([t, label]) => (
              <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{label}</button>
            ))}
          </div>
          {tab === 'general' && (
            <dl className="kv">
              <dt>{tr('Load')}</dt>
              <dd>{r.feeder.name}</dd>
              <dt>{tr('Design current')}</dt>
              <dd>{txt.current(r.breakerIb ?? r.ib)} A ({txt.loading(r.loadingPct)}%)</dd>
              <dt>{tr('Voltage drop')}</dt>
              <dd className={r.vdStatus}>{tr`${txt.pct(r.vdPct)}% feeder · ${txt.pct(r.vdTotalPct)}% total`}</dd>
            </dl>
          )}
          {tab === 'cable' && (
            <dl className="kv">
              <dt>{tr('Cable')}</dt>
              <dd>{tr`${sizeText(r.feeder.cableCsaMm2)}, ${r.feeder.cores}-core`}</dd>
              <dt>{tr('Length')}</dt>
              <dd>{r.feeder.lengthM} m</dd>
              <dt>{tr('Cable rating Iz')}</dt>
              <dd className={r.protectionStatus}>{izText(r.ampacity)} A {r.protectionStatus === 'ok' ? tr('(Ib ≤ In ≤ Iz)') : tr('(Ib ≤ In ≤ Iz fails)')}</dd>
              {grupo && (
                <>
                  <dt>{tr('Tubería compartida')}</dt>
                  <dd>{tr`${grupo.tuberia.nombre}, con los circuitos ${circuitosTexto(project!, { circuitos: grupo.circuitos.filter((f) => f.id !== r.feeder.id) })}`}</dd>
                </>
              )}
              {tubo && (
                <>
                  <dt>{tr('Tubería')}</dt>
                  <dd className={llenado?.cumple ? 'ok' : 'bad'}>{llenado ? tr`${tubo.tubos > 1 ? `${tubo.tubos} × ` : ''}${nombreTamano(llenado.tamano)} ${tubo.nombre}, llena al ${fmtUpTo(llenado.llenado_pct, 1)} %` : tubo.resultado.advertencias[0]}</dd>
                </>
              )}
              {r.tray && (
                <>
                  <dt>{tr('Grouping')}</dt>
                  <dd>{tr`× ${r.tray.factor.toFixed(2)} on cable tray route ${r.tray.route}${r.feeder.trayRoute ? tr` (path ${r.feeder.trayRoute})` : ''}`}</dd>
                </>
              )}
              <dt>{tr('Voltage drop')}</dt>
              <dd className={r.vdStatus}>{tr`${txt.pct(r.vdPct)}% feeder · ${txt.pct(r.vdTotalPct)}% total`}</dd>
            </dl>
          )}
          {tab === 'protection' && (
            <dl className="kv">
              <dt>{tr('Breaker')}</dt>
              <dd>{tr`${r.feeder.breakerRatingA} A, ${r.feeder.breakerIcuKa} kA`}</dd>
              <dt>{tr('Ib ≤ In ≤ Iz')}</dt>
              <dd className={r.protectionStatus}>{txt.current(r.breakerIb ?? r.ib)} ≤ {r.feeder.breakerRatingA} ≤ {izText(r.ampacity)} A</dd>
              <dt>{tr('Fault at breaker')}</dt>
              <dd className={r.icuStatus}>{tr`${txt.fault(r.breakerFaultKA)} kA vs Icu ${r.feeder.breakerIcuKa} kA`}</dd>
              <dt>{tr('Fault at cable end')}</dt>
              <dd>{tr`${txt.fault(r.endFaultKA)} kA`}</dd>
            </dl>
          )}
        </div>
      )}
      <div className="pn">
        <h3>{tr('Design checks')}</h3>
        <div className="dc">
          <svg width="104" height="104" viewBox="0 0 104 104" aria-hidden="true">
            <g fill="none" strokeWidth="11" transform="rotate(-90 52 52)">
              <circle cx="52" cy="52" r="42" stroke="var(--line)" />
              <circle cx="52" cy="52" r="42" stroke="var(--ok)" strokeDasharray={`${passLen} ${C - passLen}`} />
              <circle cx="52" cy="52" r="42" stroke="var(--warn)" strokeDasharray={`${warnLen} ${C - warnLen}`} strokeDashoffset={-passLen} />
              <circle cx="52" cy="52" r="42" stroke="var(--bad)" strokeDasharray={`${failLen} ${C - failLen}`} strokeDashoffset={-(passLen + warnLen)} />
            </g>
            <text x="52" y="54" textAnchor="middle" style={{ fontSize: 20, fontWeight: 600 }}>
              {passPct}%
            </text>
            <text x="52" y="68" textAnchor="middle" className="m">
              {tr('passed')}
            </text>
          </svg>
          <ul>
            <li className="ok">{tr('Passed')}<span>{passed}</span></li>
            <li className="warn">{tr('Warnings')}<span>{warned}</span></li>
            <li className="bad">{tr('Failed')}<span>{failed}</span></li>
          </ul>
        </div>
      </div>
    </>
  );
}
