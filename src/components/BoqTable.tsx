import { tr } from '../idioma';
import { enColombia } from '../calc/perfilActivo';
import { sizeText } from '../calc/cableTable';
import { runsOf, type FeederResult } from '../calc/electrical';
import { cableTypeOf, cableTypeDef } from '../model/cableTypes';
import type { Project } from '../types';
import { cableRatePerM, breakerRateAed, monedaBase } from '../data/rates';
import { saveCsv } from '../util/files';
import { fmtFixed } from '../util/format';

interface Row {
  id: string; name: string; type: string; fireRated: boolean; cableCsaMm2: number; runs: number; lengthM: number;
  cableRate: number; cableCost: number; breakerRatingA: number; breakerCost: number; total: number;
}

function buildRows(results: FeederResult[], project?: Project): Row[] {
  return results.map((r) => {
    const f = r.feeder;
    const t = project ? cableTypeOf(project, f) : cableTypeDef(f.cableType);
    const cableRate = cableRatePerM(f.cableCsaMm2);
    const cableCost = cableRate * f.lengthM * runsOf(f); // every run in parallel
    const breakerCost = breakerRateAed(f.breakerRatingA);
    return {
      id: f.id, name: f.name, type: t.code, fireRated: !!t.fireRated, cableCsaMm2: f.cableCsaMm2, runs: runsOf(f), lengthM: f.lengthM,
      cableRate, cableCost, breakerRatingA: f.breakerRatingA, breakerCost, total: cableCost + breakerCost
    };
  });
}

const money = (n: number) => (n === 0 && enColombia() ? '—' : fmtFixed(n, 2)); // en Colombia, 0 es «sin precio»

/** The circuit bill as CSV rows, with a grand-total row. */
function csvRows(rows: Row[]): { headers: string[]; data: unknown[][] } {
  const headers = [tr('Circuit'), tr('Description'), tr('Cable type'), tr('Cable (mm²)'), tr('Length (m)'), tr`Cable rate (${monedaBase()}/m)`, tr`Cable cost (${monedaBase()})`, tr('Breaker (A)'), tr`Breaker cost (${monedaBase()})`, tr`Total (${monedaBase()})`];
  const data: unknown[][] = rows.map((r) => [r.id, r.name, r.type, r.runs > 1 ? `${r.runs} x ${r.cableCsaMm2}` : r.cableCsaMm2, r.lengthM, r.cableRate, r.cableCost.toFixed(2), r.breakerRatingA, r.breakerCost.toFixed(2), r.total.toFixed(2)]);
  data.push(['', '', '', '', '', '', '', '', tr('Grand total'), rows.reduce((s, r) => s + r.total, 0).toFixed(2)]);
  return { headers, data };
}

export default function BoqTable({ results, projectName, project }: { results: FeederResult[]; projectName: string; project?: Project }) {
  const rows = buildRows(results, project);
  // Cable length by type (fire-rated priced and ordered separately).
  const byType = [...rows.reduce((m, r) => m.set(r.type, (m.get(r.type) ?? 0) + r.lengthM * r.runs), new Map<string, number>())];
  const grandTotal = rows.reduce((s, r) => s + r.total, 0);

  function exportCsv() {
    const { headers, data } = csvRows(rows);
    void saveCsv(`${projectName} boq`, headers, data, { output: 'boq' });
  }

  return (
    <div className="tw">
      <div className="boq-head">
        <span className="m">{enColombia() ? tr('Each circuit with the prices of your Cables and Breakers files; without them, the cost stays blank.') : tr('Typical built-in rates for a quick check — your own rates go in the Bill of quantities price list.')}</span>
        <button className="chip" onClick={exportCsv}>{tr('Export CSV')}</button>
      </div>
      {byType.length > 1 && <p className="m">{tr('Cable by type: ')}{byType.map(([t, m]) => `${t} ${Math.round(m)} m`).join(' · ')}.</p>}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{tr('Circuit')}</th><th>{tr('Description')}</th><th>{tr('Type')}</th><th>{tr('Cable')}</th><th>{tr('Length')}</th>
              <th>{tr('Cable rate')}</th><th>{tr('Cable cost')}</th><th>{tr('Breaker')}</th><th>{tr('Breaker cost')}</th><th>{tr('Total')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td><td>{r.name}</td><td className={r.fireRated ? 'fr-cell' : undefined}>{r.type}</td><td>{r.runs > 1 ? `${r.runs} × ` : ''}{sizeText(r.cableCsaMm2)}</td><td>{r.lengthM} m</td>
                <td>{r.cableRate || !enColombia() ? `${r.cableRate}/m` : '—'}</td><td>{money(r.cableCost)}</td>
                <td>{r.breakerRatingA} A</td><td>{money(r.breakerCost)}</td>
                <td><b>{money(r.total)}</b></td>
              </tr>
            ))}
            <tr>
              <td colSpan={9} style={{ textAlign: 'right', fontWeight: 600 }}>{tr('Grand total')} ({monedaBase()})</td>
              <td style={{ fontWeight: 700 }}>{money(grandTotal)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
