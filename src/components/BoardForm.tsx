import { esTrifilar } from '../calc/sistema';
import { tr } from '../idioma';
import { useState } from 'react';
import { BOARD_KINDS, type Board, type BoardKind, type Feeder, type Project } from '../types';
import { cables, sizesWith, sizeText } from '../calc/cableTable';
import { Modal } from './ui';

export default function BoardForm({
  project,
  parentBoardId,
  onSave,
  onClose,
  preset
}: {
  /** Start as this board type and rating (Add board ▾). */
  preset?: { kind: BoardKind; ratingA: number };
  project: Project;
  parentBoardId: string;
  onSave: (board: Board, incomer: Feeder) => void;
  onClose: () => void;
}) {
  const co = project.perfil === 'co', trifilar = esTrifilar(project);
  const [boardId, setBoardId] = useState('');
  const [boardName, setBoardName] = useState('');
  const [upstreamId, setUpstreamId] = useState(parentBoardId);
  const [kind, setKind] = useState<BoardKind>(preset?.kind ?? 'DB');
  const [ratedCurrentA, setRatedCurrentA] = useState(preset?.ratingA ?? (co ? 125 : 250));
  const [incomerId, setIncomerId] = useState('');
  const [lengthM, setLengthM] = useState(30);
  const [cableCsaMm2, setCableCsaMm2] = useState(co ? cables().map((c) => c.csaMm2).reduce((a, b) => (Math.abs(b - 53.49) < Math.abs(a - 53.49) ? b : a)) : 95);
  const [cores, setCores] = useState<2 | 3 | 4>(trifilar ? 3 : 4);
  const [breakerRatingA, setBreakerRatingA] = useState(preset?.ratingA ?? (co ? 125 : 250));
  const [breakerIcuKa, setBreakerIcuKa] = useState(co ? 10 : 36);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!boardId.trim() || !boardName.trim() || !incomerId.trim()) return;
    const board: Board = { id: boardId, name: boardName, upstreamId, kind, ratedCurrentA };
    const incomer: Feeder = {
      id: incomerId, boardId: upstreamId, name: tr`Incomer to ${boardName}`,
      loadKw: 0, demandFactor: 1, powerFactor: 0.85, lengthM, cableCsaMm2, cores,
      breakerRatingA, breakerIcuKa, feedsBoardId: boardId
    };
    onSave(board, incomer);
  }

  return (
    <Modal onClose={onClose} onSubmit={submit}>
      <h3>{tr('Add downstream board')}</h3>
      <p className="m">{tr('A new downstream distribution or package panel, fed from an existing board through an incomer feeder. Its demand and fault level flow through automatically.')}</p>
      <div className="grid2">
        <label>{tr('Board ID')}<input value={boardId} required onChange={(e) => setBoardId(e.target.value)} placeholder={tr('e.g. SMDB-2')} /></label>
        <label>{tr('Board name')}<input value={boardName} required onChange={(e) => setBoardName(e.target.value)} placeholder={tr('e.g. Second floor SMDB')} /></label>
        <label>{tr('Board type')}
          <select value={kind} onChange={(e) => setKind(e.target.value as BoardKind)}>
            {BOARD_KINDS.filter((k) => k.value !== 'MDB' && k.value !== 'LV-MDB' && k.value !== 'LV-ACB' && k.value !== 'MC').map((k) => (
              <option key={k.value} value={k.value}>{k.label}</option>
            ))}
          </select>
        </label>
        <label>{tr('Rated current (A)')}<input type="number" value={ratedCurrentA} onChange={(e) => setRatedCurrentA(+e.target.value)} /></label>
        <label>{tr('Fed from')}
          <select value={upstreamId} onChange={(e) => setUpstreamId(e.target.value)}>
            {project.boards.map((b) => (
              <option key={b.id} value={b.id}>{b.id} — {b.name}</option>
            ))}
          </select>
        </label>
        <label>{tr('Incomer circuit ID')}<input value={incomerId} required onChange={(e) => setIncomerId(e.target.value)} placeholder={tr('e.g. RISER-2')} /></label>
        <label>{tr('Cable length (m)')}<input type="number" value={lengthM} onChange={(e) => setLengthM(+e.target.value)} /></label>
        <label>{tr('Cores')}
          <select value={cores} onChange={(e) => setCores(+e.target.value as 2 | 3 | 4)}>
            {!trifilar && <option value={4}>{tr('4 (3-phase)')}</option>}
            <option value={3}>{trifilar ? tr('3 (dos fases y neutro)') : '3'}</option>
            <option value={2}>{tr('2 (single-phase)')}</option>
          </select>
        </label>
        <label>{tr('Cable size')}
          <select value={cableCsaMm2} onChange={(e) => setCableCsaMm2(+e.target.value)}>
            {sizesWith(cableCsaMm2).map((c) => <option key={c} value={c}>{sizeText(c)}</option>)}
          </select>
        </label>
        <label>{tr('Breaker rating (A)')}<input type="number" value={breakerRatingA} onChange={(e) => setBreakerRatingA(+e.target.value)} /></label>
        <label>{tr('Breaker Icu (kA)')}<input type="number" step="0.5" value={breakerIcuKa} onChange={(e) => setBreakerIcuKa(+e.target.value)} /></label>
      </div>
      <div className="modal-actions">
        <span className="sp" />
        <button type="button" className="chip" onClick={onClose}>{tr('Cancel')}</button>
        <button type="submit" className="chip primary">{tr('Add board')}</button>
      </div>
    </Modal>
  );
}
