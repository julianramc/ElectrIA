import { tr } from '../../idioma';
import { useMemo, useState } from 'react';
import type { Project } from '../../types';
import { breakerTypeOf } from '../../calc/earthing';

import TccChart from '../TccChart';
import { evaluateSelectivity } from '../../calc/protection';
import { faultWithUnits, impedanceToBoard } from '../../calc/electrical';
import { Page, ResultCard, ResultCards, StatusCell, StatusCounts } from '../ui';
import { txt } from '../../util/format';

export default function CoordinationStudy({ project, board, onBoard }: { project: Project; /** Picked in the panel tree. */ board?: string; onBoard?: (id: string) => void }) {
  const incomers = project.feeders.filter((f) => f.feedsBoardId);
  const [own, setOwn] = useState(incomers[0]?.feedsBoardId ?? '');
  const boardId = board && incomers.some((f) => f.feedsBoardId === board) ? board : own;
  const setBoardId = (id: string) => (onBoard ? onBoard(id) : setOwn(id));
  const all = useMemo(() => evaluateSelectivity(project), [project]);

  const incomer = incomers.find((f) => f.feedsBoardId === boardId);
  const outgoing = project.feeders.filter((f) => f.boardId === boardId);
  const busFaultKA = boardId ? faultWithUnits(project, boardId, impedanceToBoard(project, boardId)).ikKa : 0;
  const curves = incomer ? [incomer, ...outgoing] : outgoing;

  return (
    <Page
      title={tr('Protection coordination')}
      intro={tr('Selectivity between each sub-board\'s incoming breaker and its outgoing breakers: overload selectivity needs In(up) ÷ In(down) ≥ 1.6; short-circuit selectivity is total when the upstream breaker\'s magnetic no-trip threshold is above the maximum fault at the downstream breaker, otherwise partial up to that threshold. The curves are generic shapes for comparison, not manufacturer data — confirm final coordination with the manufacturer\'s selectivity tables.')}
    >
      {incomers.length === 0 ? (
        <p className="m">{tr('Add a sub-board (fed through an incomer) to see coordination between breakers.')}</p>
      ) : (
        <>
          <ResultCards>
            <ResultCard label={tr('Breaker pairs')} value={String(all.length)} sub={<StatusCounts statuses={all.map((r) => r.status)} />} />
            <ResultCard label={tr('Overload ratio under 1.6')} value={String(all.filter((r) => !r.ratioOk).length)} sub={tr('In upstream ÷ In downstream')} />
            <ResultCard label={tr('Partial short-circuit selectivity')} value={String(all.filter((r) => r.shortCircuit === 'partial').length)} sub={tr('up to the upstream no-trip threshold')} />
            {boardId && <ResultCard label={tr`Fault level at ${boardId}`} value={`${txt.fault(busFaultKA)} kA`} sub={tr('maximum, at the busbar')} />}
          </ResultCards>
          <label className="setting">
            {tr('Board')}
            <select value={boardId} onChange={(e) => setBoardId(e.target.value)}>
              {incomers.map((f) => (
                <option key={f.id} value={f.feedsBoardId}>{f.feedsBoardId}{tr` (incomer ${f.id})`}</option>
              ))}
            </select>
          </label>
          <TccChart feeders={curves} faultKA={busFaultKA} bold={incomer?.id} label={(f, n) => `${f.id} — ${f.breakerRatingA} A ${breakerTypeOf(f)}${n === 0 && incomer ? ' (incomer)' : ''}`} />
        </>
      )}

      <table>
        <thead>
          <tr>
            <th>{tr('Upstream')}</th><th>{tr('Downstream')}</th><th>{tr('In ratio')}</th><th>{tr('Overload')}</th><th>{tr('Fault at downstream (kA)')}</th>
            <th>{tr('Selectivity limit (kA)')}</th><th>{tr('Short circuit')}</th><th>{tr('Status')}</th>
          </tr>
        </thead>
        <tbody>
          {all.map((r) => (
            <tr key={`${r.upstream.id}-${r.downstream.id}`} onClick={() => setBoardId(r.upstream.feedsBoardId!)} className={r.upstream.feedsBoardId === boardId ? 'sel' : ''}>
              <td>{r.upstream.id} ({r.upstream.breakerRatingA} A)</td>
              <td>{r.downstream.id} ({r.downstream.breakerRatingA} A)</td>
              <td>{r.ratio.toFixed(2)}</td>
              <StatusCell status={r.ratioOk ? 'ok' : 'warn'}>{r.ratioOk ? '≥ 1.6' : '< 1.6'}</StatusCell>
              <td>{txt.fault(r.faultKA)}</td>
              <td>{txt.fault(r.limitKA)}</td>
              <StatusCell status={r.shortCircuit === 'total' ? 'ok' : 'warn'}>{r.shortCircuit === 'total' ? tr('Total') : tr`Partial to ${txt.fault(r.limitKA)} kA`}</StatusCell>
              <StatusCell status={r.status} />
            </tr>
          ))}
        </tbody>
      </table>
    </Page>
  );
}
