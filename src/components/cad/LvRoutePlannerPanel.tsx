import { tr } from '../../idioma';
import type { LvRoutePlan, LvRoutePrecision } from '../../model/lvRoutePlanner';
import { LV_ROUTE_LIMITS } from '../../model/lvRoutePlanner';

export type LvRouteMode = 'manual' | 'optimal';

export default function LvRoutePlannerPanel({ mode, onMode, options, onOptions, precision, onPrecision, plan, selected, onSelected, pickingStart, impact, canApprove, onApprove, onReset }: {
  mode: LvRouteMode;
  onMode: (mode: LvRouteMode) => void;
  options: number;
  onOptions: (count: number) => void;
  precision: LvRoutePrecision;
  onPrecision: (precision: LvRoutePrecision) => void;
  plan: LvRoutePlan | null;
  selected: number;
  onSelected: (index: number) => void;
  pickingStart: boolean;
  impact?: { currentM: number; proposedM: number; detail: string };
  canApprove: boolean;
  onApprove: () => void;
  onReset: () => void;
}) {
  const memory = plan?.ok ? `${(plan.stats.approxBytes / 1024 / 1024).toFixed(1)} MB` : '';
  return (
    <>
      <label>{tr('Routing')}<select aria-label={tr('Cable routing method')} value={mode} onChange={(e) => onMode(e.target.value as LvRouteMode)}>
        <option value="manual">{tr('Manual points')}</option>
        <option value="optimal">{tr('Optimal LV route')}</option>
      </select></label>
      {mode === 'manual' ? <span className="m">{tr('Click the route\'s points, Enter to finish.')}</span> : <>
        <label>{tr('Alternatives')}<select aria-label={tr('LV route alternatives')} value={options} onChange={(e) => onOptions(Number(e.target.value))}>
          {Array.from({ length: LV_ROUTE_LIMITS.maxOptions }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}{i === 0 ? tr(' (least work)') : ''}</option>)}
        </select></label>
        <label>{tr('Precision')}<select aria-label={tr('LV route precision')} value={precision} onChange={(e) => onPrecision(e.target.value as LvRoutePrecision)}>
          <option value="fast">{tr('Fast · 0.50 m')}</option>
          <option value="balanced">{tr('Balanced · 0.25 m')}</option>
          <option value="detailed">{tr('Detailed · 0.15 m')}</option>
        </select></label>
        <span className="m">{pickingStart ? tr('Start point set — click the destination.') : plan ? tr('Choose an option below, then approve it.') : tr('Click the source point, then the destination. Only Wall layers are obstacles.')}</span>
        {plan && !plan.ok && <span className="warn">{plan.message}</span>}
        {plan?.ok && <>
          {plan.routes.map((route, i) => <label key={i}>
            <input type="radio" name="lv-route-option" checked={selected === i} onChange={() => onSelected(i)} />
            {tr`Route ${String.fromCharCode(65 + i)}${i === 0 ? tr(' · Recommended') : ''} · ${route.lengthM.toFixed(1)} m · ${route.bends} bend${route.bends === 1 ? '' : 's'}`}
          </label>)}
          {impact && <span className="m">{tr`Feeder length ${impact.currentM} → ${impact.proposedM} m`}<br />{impact.detail}</span>}
          <span className="m">{tr`Bounded search: ${plan.stats.cells.toLocaleString()} / ${LV_ROUTE_LIMITS.maxCells.toLocaleString()} cells · ${memory} working arrays · ${plan.stats.gridM.toFixed(2)} m grid.`}</span>
          <div className="cad-devbtns">
            <button className="chip primary" disabled={!canApprove} onClick={onApprove}>{tr`Approve route ${String.fromCharCode(65 + selected)}`}</button>
            <button className="chip" onClick={onReset}>{tr('Start again')}</button>
          </div>
        </>}
        {!plan?.ok && plan && <div className="cad-devbtns"><button className="chip" onClick={onReset}>{tr('Start again')}</button></div>}
        <span className="m">{tr('Maximum 3 alternatives. The main typed arrays are reused; schedules change only when a route is approved.')}</span>
      </>}
    </>
  );
}
