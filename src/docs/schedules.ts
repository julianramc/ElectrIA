import { tr } from '../idioma';
import { cableTypeOf } from '../model/cableTypes';
import { STATUS_TEXT } from '../calc/statusText';
import { boardLocation } from '../model/levels';
import { cableRefOf } from '../model/cableRefs';
import { cableLengthM, evaluateFeeder, faultWithUnits, impedanceToBoard, cableSizeText } from '../calc/electrical';
import { txKv } from '../calc/hvSupply';

import { cpcOf } from '../calc/earthing';
import { boardSummary, boardsInSupplyOrder } from '../calc/summary';
import { BOARD_KINDS, type Project } from '../types';
import { feedersOn } from '../calc/network';
import { fig, Figure } from './report';

export interface Schedule {
  headers: string[];
  rows: (string | number | Figure)[][];
  /** Rows that are sub-totals / section headers, for styling. */
  totalRows?: number[];
}

/** The rows for a CSV: plain numbers, so a spreadsheet reads them as numbers. */
export const csvRows = (s: Schedule) => s.rows.map((r) => r.map((c) => (c instanceof Figure ? c.value : c)));

/** Cable schedule: every cable in the installation. */
export function cableSchedule(project: Project): Schedule {
  const headers = [
    tr('Cable tag'), tr('From'), tr('To'), tr('Ref'), tr('Type'), tr('Cores × size'), tr('CPC (mm²)'), tr('Length (m)'), tr('Tray route'), tr('Ib (A)'), tr('Breaker In (A)'),
    tr('Iz (A)'), tr('Vd cable (%)'), tr('Vd total (%)'), tr('Status')
  ];
  const rows = boardsInSupplyOrder(project).flatMap((b) =>
    feedersOn(project, b.id)
      .filter((f) => !f.busduct) // a busduct is not a cable
      .map((f) => {
        const r = evaluateFeeder(project, f);
        return [
          `C-${f.id}`, f.boardId, f.feedsBoardId ?? f.name, (() => { const c = cableRefOf(project, f); return `${c.ref}${c.fireRated ? ' *' : ''}`; })(), cableTypeOf(project, f).label, cableSizeText(f),
          cpcOf(f, project), fig.plain(cableLengthM(f.lengthM), 2), f.trayRoute ?? '', fig.current(r.breakerIb ?? r.ib), f.breakerRatingA, fig.current(r.ampacity), fig.pct(r.vdPct), fig.pct(r.vdTotalPct),
          STATUS_TEXT[r.status]
        ];
      })
  );
  return { headers, rows };
}

/** Equipment schedule: transformers and boards. */
export function equipmentSchedule(project: Project): Schedule {
  const headers = [tr('Tag'), tr('Description'), tr('Type'), tr('Rating'), tr('Fault level (kA)'), tr('Busbar'), 'IP', tr('Location'), tr('Manufacturer'), tr('Model'), tr('Fed from'), tr('Surge protection')];
  const rows: Schedule['rows'] = [];
  for (const b of boardsInSupplyOrder(project)) {
    if (!b.upstreamId && b.sourceKva) {
      rows.push([
        `TX-${b.id}`, tr`Transformer for ${b.id}`, tr('Distribution transformer'), `${b.sourceKva} kVA, ${b.sourceImpedancePct ?? '—'}% Z`,
        fig.fault(faultWithUnits(project, b.id, impedanceToBoard(project, b.id)).ikKa), '', '', boardLocation(project, b), '', '', tr`Utility ${txKv(project, b)} kV`, ''
      ]);
    }
    const s = boardSummary(project, b);
    rows.push([
      b.id, b.name, BOARD_KINDS.find((k) => k.value === (b.kind ?? (b.upstreamId ? 'DB' : 'MDB')))?.label ?? '',
      b.ratedCurrentA ? `${b.ratedCurrentA} A` : '', fig.fault(s.faultKA), b.busbarMaterial ?? '', b.ipRating ?? '',
      boardLocation(project, b), b.manufacturer ?? '', b.model ?? '', b.upstreamId ?? (b.sourceKva ? `TX-${b.id}` : ''), b.spd ? `SPD ${b.spd}` : ''
    ]);
  }
  return { headers, rows };
}
