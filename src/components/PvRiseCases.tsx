import { tr } from '../idioma';
import { useMemo } from 'react';
import { riseLightLoadPct, signedPct, vdCases } from '../calc/voltageRise';
import type { Project } from '../types';

/** The two cases under the Voltage drop tab's table, shown only when a PV, battery or wind circuit is drawn: the drop with full load
 * and the generation off, and the rise with light load and every generation circuit at its full output. The light load and the rise
 * limit (a free figure on the Source) are typed here and saved through the callbacks (blank = back to the default / no limit). */
export function PvRiseCases({ project, onLightLoad, onRiseLimit }: {
  project: Project;
  onLightLoad: (pct: number | undefined) => void;
  onRiseLimit: (pct: number | undefined) => void;
}) {
  const cases = useMemo(() => vdCases(project), [project]);
  if (!cases) return null;
  const { drop, rise } = cases;
  const num = (v: string) => (v.trim() === '' || Number.isNaN(+v) || +v < 0 ? undefined : +v);
  const at = (id: string) => (id === cases.boardId ? '' : ` (${id})`);
  return (
    <div className="tw" aria-label={tr('PV rise cases')}>
      <table>
        <thead>
          <tr>
            <th>{tr('Case')}</th><th>{tr('Loads')}</th><th>{tr('PV / battery')}</th>
            <th className="num">{cases.boardId} (%)</th><th className="num">{tr('Worst (%)')}</th><th>{tr('Limit')}</th><th>{tr('Result')}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><b>{tr('Drop')}</b></td><td>{tr('Full (demand factors)')}</td><td>{tr('Off')}</td>
            <td className="num">{signedPct(drop.boardPct[cases.boardId] ?? 0)}</td>
            <td className="num">{signedPct(drop.worstPct)}{at(drop.worstAt)}</td>
            <td>{tr`${cases.dropLimitPct} % drop`}</td>
            <td className={`st ${cases.dropOk ? 'ok' : 'bad'}`}>{cases.dropOk ? '✓' : '✕'}</td>
          </tr>
          <tr>
            <td><b>{tr('Rise')}</b></td>
            <td>{tr('Light, ')}<input type="number" aria-label={tr('Light load (% of full)')} step="5" min="0" max="100" style={{ width: 64 }} value={project.vdRiseLightLoadPct ?? ''} placeholder={String(riseLightLoadPct({}))}
              onChange={(e) => onLightLoad(num(e.target.value))} />{tr(' % of full')}</td>
            <td>{tr('Full export')}</td>
            <td className="num">{signedPct(rise.boardPct[cases.boardId] ?? 0)}</td>
            <td className="num">{signedPct(rise.worstPct)}{at(rise.worstAt)}</td>
            <td>{tr('Rise limit on the Source, ')}<input type="number" aria-label={tr('Rise limit (%)')} step="0.5" min="0" style={{ width: 64 }} value={cases.riseLimitPct ?? ''} placeholder="—"
              onChange={(e) => onRiseLimit(num(e.target.value))} /> %</td>
            <td className={`st ${cases.riseOk === undefined ? 'm' : cases.riseOk ? 'ok' : 'bad'}`}>{cases.riseOk === undefined ? tr('no limit set') : cases.riseOk ? '✓' : '✕'}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
