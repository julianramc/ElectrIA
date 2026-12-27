import type ExcelJS from 'exceljs';
import { boardVoltageV } from '../calc/boardVoltage';
import { coloresRed, fasesCircuito, letraFase, letrasFase, nombreCircuito, REF_COLORES } from '../calc/co/tablero';
import { sizeText } from '../calc/cableTable';
import { demandaTablero, nombreMetodo } from '../calc/co/demandaTablero';
import { nombreTamano } from '../calc/co/tuberia';
import { operadorDe } from '../norms/operadores';
import { circuitosTexto, revisarTuberias } from '../calc/co/canalizacionProyecto';
import { grupoDe } from '../calc/co/tuberiaCompartida';
import { notaAislamientos } from '../calc/co/aislamientoCircuito';
import { tuberiaCircuito } from '../calc/co/tuberiaCircuito';
import { cpcOf } from '../calc/earthing';
import { evaluateFeeder } from '../calc/electrical';
import { circuitWatts, pointColumns, wattUnitText } from '../calc/loadSchedule';
import { withNetwork } from '../calc/network';
import { esTrifilar, faseNeutro_V, fasesDe } from '../calc/sistema';
import { boardLocation } from '../model/levels';
import { spareLabel } from '../model/spareWays';
import type { Feeder, Project } from '../types';
import { fmtFixed } from '../util/format';
import { loadScheduleRows, remarksText } from './loadScheduleDoc';
import type { SheetTable } from './sheetTable';

/** Cuadro de cargas de un tablero en el perfil Colombia. Una sola tabla de datos para el PDF, el CSV, el Excel y el plano;
 * todos los números salen del motor de cálculo. */

export interface CuadroCargas {
  titulo: string;
  /** Pares etiqueta y valor del encabezado. */
  datos: [string, string][];
  columnas: { titulo: string; izquierda?: boolean; ancho: number }[];
  filas: (string | number)[][];
  totales: (string | number)[][];
  notas: string[];
}

/** El único aviso del circuito es que no se conoce la corriente de falla de la red. Se dice una vez, en las notas. */
const soloFaltaFalla = (r: ReturnType<typeof evaluateFeeder>) => r.icuStatus === 'warn' && [r.vdStatus, r.ampacityStatus, r.protectionStatus, r.limits?.status ?? 'ok'].every((s) => s === 'ok') && r.loadingPct <= 85;

/** '21 mm (3/4")', o '2 × 53 mm (2")' con las corridas separadas. 'T1' si comparte tubería: la medida va en las notas. Vacío si no
 * va en tubería o no hay una que sirva. */
const tuberiaTexto = (project: Project, f: Feeder): string => {
  const compartida = grupoDe(project, f)?.tuberia.nombre;
  if (compartida) return compartida;
  const t = tuberiaCircuito(project, f), v = t?.resultado.valor;
  return t && v ? `${t.tubos > 1 ? `${t.tubos} × ` : ''}${nombreTamano(v.tamano)}` : '';
};
const entero = (v: number) => Math.round(v);
const decimal = (v: number, d: number) => Number(v.toFixed(d));

export const cuadroCargas = (project: Project, boardId: string): CuadroCargas => withNetwork(project, () => armar(project, boardId));

function armar(project: Project, boardId: string): CuadroCargas {
  const { board, incomer, entries, phaseW, connectedW, others, imbalance } = loadScheduleRows(project, boardId);
  const fases = fasesDe(project), puntos = pointColumns(project, board).filter((c) => entries.some((e) => e.type === 'circuit' && e.row.f.points?.[c.value]));
  const tension_V = boardVoltageV(project, boardId), neutro_V = Math.round(faseNeutro_V(project, tension_V));
  const columnas: CuadroCargas['columnas'] = [
    { titulo: 'Circuito', ancho: 6 }, { titulo: 'Descripción', izquierda: true, ancho: 15 }, ...puntos.map((c) => ({ titulo: c.label, ancho: 5 })),
    { titulo: 'Carga (W)', ancho: 6 }, ...fases.map((f) => ({ titulo: `Fase ${letraFase(project, f)} (W)`, ancho: 6 })),
    { titulo: 'Tensión (V)', ancho: 6 }, { titulo: 'Corriente (A)', ancho: 6 }, { titulo: 'Protección (polos × A)', ancho: 7 }, { titulo: 'Diferencial', ancho: 7 },
    { titulo: 'Conductores activos y neutro', ancho: 9 }, { titulo: 'Tierra', ancho: 6 }, { titulo: 'Tubería', ancho: 7 }, { titulo: 'Longitud (m)', ancho: 6 }, { titulo: 'Caída total (%)', ancho: 6 },
    { titulo: 'Observaciones', izquierda: true, ancho: 12 }
  ];
  const filas = entries.map((e): (string | number)[] => {
    if (e.type === 'spare') {
      const nombre = nombreCircuito(project, e.spare.phase, e.spare.way) ?? '', polos = e.spare.phase === 'RYB' ? fases.length : 1;
      return [nombre, spareLabel(e.spare), ...puntos.map(() => ''), '', ...fases.map(() => ''), '', '', e.spare.kind === 'spare' && e.spare.ratingA ? `${polos} × ${e.spare.ratingA}` : '', '', '', '', '', '', '', e.spare.remarks ?? ''];
    }
    const { f, ref, ph } = e.row, r = evaluateFeeder(project, f), n = fasesCircuito(project, f).length;
    const activos = n + (n === 1 || f.cores > n ? 1 : 0), dif = e.rcbo ? f.rcdMa : e.none ? undefined : e.group ? undefined : f.rcdMa;
    return [
      ref, f.room || f.name || '', ...puntos.map((c) => f.points?.[c.value] || ''), entero(circuitWatts(f, board) || 0), ...fases.map((p) => (ph[p] === '' ? '' : Number(ph[p]))),
      n === 1 ? neutro_V : tension_V, decimal(r.ib, 1), `${n || 1} × ${f.breakerRatingA}`, dif ? `${dif} mA` : e.group ? `Grupo ${e.group.index}` : '',
      `${activos} × ${sizeText(f.cableCsaMm2)}`, sizeText(cpcOf(f, project)), tuberiaTexto(project, f), f.lengthM, decimal(r.vdTotalPct, 2),
      [remarksText(f), e.row.status === 'bad' ? 'No cumple: revisar' : e.row.status === 'warn' && (e.row.belowMin || !soloFaltaFalla(r)) ? 'Revisar' : ''].filter(Boolean).join('; ')
    ];
  });
  const cola = (t: string, total: number, por: (f: 'R' | 'Y' | 'B') => number, nota = ''): (string | number)[] =>
    ['', t, ...puntos.map(() => ''), entero(total), ...fases.map((p) => entero(por(p))), '', '', '', '', '', '', '', '', '', nota];
  const suma = (r: Record<'R' | 'Y' | 'B', number>) => fases.reduce((s, p) => s + r[p], 0);
  const red = coloresRed({ ...project, voltageV: tension_V });
  const demanda = demandaTablero(project, board), dv = demanda?.factor !== undefined ? demanda.resultado.valor : null, metodo = board.demanda && nombreMetodo(board.demanda.metodo, operadorDe(project));
  const cable = notaAislamientos(project, entries.flatMap((e) => (e.type === 'circuit' ? [e.row.f] : [])));
  const color = (c: string) => (c === 'cafe' ? 'café' : c);
  return {
    titulo: `Cuadro de cargas, tablero ${board.id}`,
    datos: [
      ['Proyecto', project.name], ['Tablero', board.name && board.name !== board.id ? `${board.id}, ${board.name}` : board.id], ['Ubicación', boardLocation(project, board) || 'Sin definir'],
      ['Alimentado desde', board.upstreamId ?? 'Red del operador'],
      ['Sistema', esTrifilar(project) ? `Monofásico trifilar ${neutro_V}/${tension_V} V, ${project.frequencyHz} Hz` : `Trifásico ${neutro_V}/${tension_V} V, ${project.frequencyHz} Hz`],
      ['Protección principal', incomer ? `${fases.length} × ${incomer.breakerRatingA} A` : board.ratedCurrentA ? `${fases.length} × ${board.ratedCurrentA} A` : 'Sin definir'],
      ['Acometida', incomer ? `${sizeText(incomer.cableCsaMm2)}, tierra ${sizeText(cpcOf(incomer, project))}${tuberiaTexto(project, incomer) && `, tubería ${tuberiaTexto(project, incomer)}`}, ${incomer.lengthM} m` : 'Sin definir'],
      ['Desbalance entre fases', `${fmtFixed(imbalance, 0)} %`]
    ],
    columnas, filas,
    totales: [
      cola('Carga instalada', suma(connectedW), (p) => connectedW[p]),
      cola('Demanda máxima', suma(phaseW) * 1000, (p) => phaseW[p] * 1000, [dv ? metodo : '', others.length ? `Incluye ${others.map((f) => f.feedsBoardId ?? f.id).join(', ')}` : ''].filter(Boolean).join('. '))
    ],
    notas: [
      ...(dv ? [`Demanda con ${metodo}: ${dv.grupos.map((g) => `${g.nombre.toLowerCase()} ${celda(entero(g.contada_VA))} VA${g.factor === 1 ? '' : ` × ${celda(decimal(g.factor, 2))}`} (${g.numeral})`).join('; ')}. Total ${celda(entero(dv.demanda_VA))} VA, ${celda(decimal(demanda!.corriente_A!, 1))} A con las fases parejas.`] : []),
      ...(entries.some((e) => e.type === 'circuit' && evaluateFeeder(project, e.row.f).icuStatus === 'warn') ? ['Capacidad de interrupción sin verificar: falta la corriente de falla que entrega el operador de red.'] : []),
      ...(cable ? [cable] : []),
      ...revisarTuberias(project).filter((t) => t.tablero.id === boardId).map((t) => {
        const c = t.resultado.valor, l = c?.llenado;
        return `${t.tuberia.nombre}: tubería compartida por los circuitos ${circuitosTexto(project, t)}${l ? `, ${t.material.nombre} de ${nombreTamano(l.tamano)}, llena al ${entero(l.llenado_pct)} %` : ''}, ${celda(decimal(t.longitud_m, 1))} m juntos${c ? `. ${c.portadores} conductores con corriente, factor ${celda(decimal(c.factor, 2))}` : ''}.${c?.cumple ? '' : ' No cumple: revisar.'}`;
      }),
      ...(puntos.length ? [`Vatios por punto: ${puntos.map((c) => `${c.label} ${wattUnitText(project, board, c.value)}`).join(', ')}.`] : []),
      ...(red ? [`Colores de conductores (${REF_COLORES.norma}, ${REF_COLORES.numeral}): ${fases.map((p) => `fase ${letraFase(project, p)} ${color(red.fases[p]!)}`).join(', ')}, neutro ${red.neutro}, tierra ${red.tierra} o desnuda.${red.nota ? ` ${red.nota}` : ''}`] : []),
      `Los números de circuito son las posiciones del tablero: impares a la izquierda, pares a la derecha. Fases ${letrasFase(project, 'RYB').split('').join(', ')}.`
    ]
  };
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const celda = (v: string | number) => (typeof v === 'number' ? v.toLocaleString('es-CO') : v);

export function cuadroHtml(project: Project, boardId: string): string {
  const c = cuadroCargas(project, boardId);
  const tr = (v: (string | number)[], total = false) => `<tr${total ? ' class="total"' : ''}>${v.map((x, i) => `<td${c.columnas[i].izquierda ? ' class="l"' : ''}>${esc(celda(x))}</td>`).join('')}</tr>`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(c.titulo)}</title><style>
    @page { size: A4 landscape; margin: 10mm; }
    body { font: 9px/1.35 Arial, "Segoe UI", sans-serif; color: #111; margin: 0; }
    h1 { font-size: 15px; margin: 0 0 6px; }
    dl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px 14px; margin: 0 0 8px; } dt { color: #555; } dd { margin: 0; font-weight: 600; }
    table { border-collapse: collapse; width: 100%; } thead { display: table-header-group; } tr { break-inside: avoid; }
    th, td { border: 1px solid #333; padding: 3px; text-align: center; } th { font-size: 8px; background: #eee; } td.l { text-align: left; } .total td { font-weight: 700; background: #f5f5f5; }
    .notas { margin-top: 6px; } .notas p { margin: 2px 0; }
  </style></head><body><h1>${esc(c.titulo)}</h1>
  <dl>${c.datos.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
  <table><thead><tr>${c.columnas.map((x) => `<th>${esc(x.titulo)}</th>`).join('')}</tr></thead>
  <tbody>${c.filas.map((f) => tr(f)).join('')}${c.totales.map((f) => tr(f, true)).join('')}</tbody></table>
  <div class="notas">${c.notas.map((n) => `<p>${esc(n)}</p>`).join('')}</div></body></html>`;
}

export function cuadroCsv(project: Project, boardId: string): { headers: string[]; rows: (string | number)[][] } {
  const c = cuadroCargas(project, boardId);
  return { headers: c.columnas.map((x) => x.titulo), rows: [...c.filas, ...c.totales] };
}

export function cuadroTabla(project: Project, boardId: string): SheetTable {
  const c = cuadroCargas(project, boardId), texto = (f: (string | number)[]) => f.map((v) => celda(v));
  return {
    title: c.titulo.toUpperCase(), lines: [c.datos.map(([k, v]) => `${k}: ${v}`).join(' · '), ...c.notas], head: c.columnas.map((x) => x.titulo),
    rows: c.filas.map(texto), foot: c.totales.map(texto), widths: c.columnas.map((x) => x.ancho), left: c.columnas.flatMap((x, i) => (x.izquierda ? [i] : []))
  };
}

/** Una hoja de Excel con el cuadro. Los números quedan como números. */
export function hojaCuadro(wb: ExcelJS.Workbook, project: Project, boardId: string, nombre = boardId): ExcelJS.Worksheet {
  const c = cuadroCargas(project, boardId), n = c.columnas.length;
  const ws = wb.addWorksheet(nombre, { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const linea = { style: 'thin' as const, color: { argb: 'FF333333' } }, borde = { top: linea, left: linea, bottom: linea, right: linea };
  c.columnas.forEach((x, i) => (ws.getColumn(i + 1).width = x.ancho * 1.8));
  ws.addRow([c.titulo]).font = { name: 'Arial', size: 14, bold: true };
  for (let i = 0; i < c.datos.length; i += 2) {
    const fila = ws.addRow([]);
    [c.datos[i], c.datos[i + 1]].forEach((d, k) => {
      if (!d) return;
      const col = k ? Math.floor(n / 2) + 1 : 1;
      fila.getCell(col).value = `${d[0]}: ${d[1]}`;
      fila.getCell(col).font = { name: 'Arial', size: 9 };
    });
  }
  ws.addRow([]);
  const tabla = (v: (string | number)[], negrita: boolean, relleno?: string) => {
    const fila = ws.addRow(v.map((x) => (x === '' ? null : x)));
    for (let i = 1; i <= n; i++) {
      const cell = fila.getCell(i);
      cell.style = {
        font: { name: 'Arial', size: 9, bold: negrita }, border: borde, alignment: { horizontal: c.columnas[i - 1].izquierda ? 'left' : 'center', vertical: 'middle', wrapText: true },
        ...(relleno && { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: relleno } } })
      };
    }
    return fila.number;
  };
  const cabeza = tabla(c.columnas.map((x) => x.titulo), true, 'FFEEEEEE');
  c.filas.forEach((f) => tabla(f, false));
  c.totales.forEach((f) => tabla(f, true, 'FFF5F5F5'));
  ws.addRow([]);
  c.notas.forEach((t) => (ws.addRow([t]).font = { name: 'Arial', size: 8 }));
  ws.pageSetup.printTitlesRow = `${cabeza}:${cabeza}`;
  return ws;
}
