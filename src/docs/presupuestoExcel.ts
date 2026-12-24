import ExcelJS from 'exceljs';
import { IVA_PCT, totalPresupuesto, type Aiu } from '../calc/co/presupuesto';
import { etiquetaOrigen, type PrecioUnitario } from '../calc/co/preciosReferencia';
import type { PricedBom, PriceList } from '../model/priceList';
import type { Project } from '../types';
import { fmtDate } from '../util/format';
import { nombreIva, notasPresupuesto, sinCobro, unidadTexto } from './presupuesto';

/** El presupuesto en Excel, con fórmulas: si alguien cambia una cantidad, un precio o el AIU, el total se recalcula. Si lleva
 * precios de referencia, una columna dice cuáles son estimados y otra hoja dice de dónde sale cada uno. */

const PESOS = '"$" #,##0', fino = { style: 'thin' as const, color: { argb: 'FFB0B0B0' } }, caja = { top: fino, left: fino, bottom: fino, right: fino }, letra = { name: 'Calibri', size: 11 };
const relleno = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

export function presupuestoExcel(p: Project, bom: PricedBom, aiu: Aiu, list?: PriceList): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook(), t = totalPresupuesto(bom.subtotal, aiu).valor;
  wb.creator = 'ElectrIA';
  const ws = wb.addWorksheet('Presupuesto', { views: [{ state: 'frozen', ySplit: 4 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4' } });
  const conReferencia = bom.items.some((x) => x.referencia), columnas = conReferencia ? 9 : 8;
  ws.columns = [7, 62, 9, 11, 15, 15, 15, 18, ...(conReferencia ? [42] : [])].map((width) => ({ width }));
  ws.getCell('A1').value = `Presupuesto: ${p.name}`;
  ws.getCell('A1').font = { ...letra, bold: true, size: 14 };
  ws.getCell('A2').value = `${fmtDate(new Date())}. Valores en ${(list?.currency ?? 'COP') === 'COP' ? 'pesos colombianos' : list!.currency}. Prediseño.`;
  const enc = ws.getRow(4);
  enc.values = ['Ítem', 'Descripción', 'Unidad', 'Cantidad', 'Suministro', 'Instalación', 'Valor unitario', 'Valor total', ...(conReferencia ? ['Origen del precio'] : [])];
  enc.font = { ...letra, bold: true, color: { argb: 'FFFFFFFF' } };
  enc.eachCell((c) => { c.fill = relleno('FF1D4F8F'); c.border = caja; });
  let r = 5;
  const capitulos: number[] = [];
  for (const s of bom.sections) {
    const cab = ws.getRow(r), desde = r + 1, hasta = r + s.items.length;
    cab.values = [s.section, s.title, null, null, null, null, null, s.items.length ? { formula: `SUM(H${desde}:H${hasta})`, result: s.amount } : 0];
    cab.font = { ...letra, bold: true };
    for (let c = 1; c <= columnas; c++) { cab.getCell(c).fill = relleno('FFE4ECF7'); cab.getCell(c).border = caja; }
    capitulos.push(r++);
    s.items.forEach((it, i) => {
      const f = ws.getRow(r), nota = sinCobro(it), suministra = it.supplyCharge && !nota, instala = it.installCharge && !nota;
      f.values = [it.no ?? `${s.section}.${i + 1}`, it.description, unidadTexto(it.unit), it.qty, suministra ? it.rate ?? null : null, instala ? it.labour || null : null, nota ? null : { formula: `E${r}+F${r}`, result: (suministra ? it.rate ?? 0 : 0) + (instala ? it.labour : 0) }, nota ?? { formula: `D${r}*G${r}`, result: it.amount }, ...(conReferencia ? [it.referencia ? etiquetaOrigen(it.referencia) : ''] : [])];
      f.font = letra;
      for (let c = 1; c <= columnas; c++) { f.getCell(c).border = caja; f.getCell(c).alignment = { vertical: 'top', wrapText: c === 2, ...(typeof f.getCell(c).value === 'string' && c > 4 && c < 9 ? { horizontal: 'right' } : {}) }; }
      // En cursiva, lo estimado.
      if (it.referencia?.suministro?.origen === 'estimado') f.getCell(5).font = { ...letra, italic: true };
      if (it.referencia?.instalacion?.origen === 'estimado') f.getCell(6).font = { ...letra, italic: true };
      if (it.missingRate) for (const c of [it.supplyRateMissing ? 5 : 0, it.installRateMissing ? 6 : 0]) if (c) f.getCell(c).fill = relleno('FFFFF2CC');
      r++;
    });
  }
  r++;
  const fila = (nombre: string, formula: string, result: number, pct?: number, fuerte = false): number => {
    const f = ws.getRow(r);
    f.getCell(2).value = nombre;
    if (pct !== undefined) { f.getCell(7).value = pct / 100; f.getCell(7).numFmt = '0.0#%'; }
    f.getCell(8).value = { formula, result };
    f.font = { ...letra, bold: fuerte };
    for (const c of [2, 7, 8]) f.getCell(c).border = caja;
    return r++;
  };
  const directo = fila('Costo directo', capitulos.length ? capitulos.map((c) => `H${c}`).join('+') : '0', t.directo, undefined, true), parte = (nombre: string, pct: number | undefined, valor: number) => fila(nombre, `H${directo}*G${r}`, valor, valor > 0 ? pct : 0);
  parte('Administración', aiu.administracion_pct, t.administracion);
  parte('Imprevistos', aiu.imprevistos_pct, t.imprevistos);
  const utilidad = parte('Utilidad', aiu.utilidad_pct, t.utilidad), base = aiu.iva === 'total' ? `SUM(H${directo}:H${utilidad})` : `H${utilidad}`;
  const iva = fila(nombreIva(aiu), `${base}*G${r}`, t.iva, (aiu.iva ?? 'no') === 'no' ? 0 : IVA_PCT);
  fila('Total', `SUM(H${directo}:H${iva})`, t.total, undefined, true);
  ws.getColumn(4).numFmt = '#,##0.##';
  for (const c of [5, 6, 8]) ws.getColumn(c).numFmt = PESOS;
  for (let i = 5; i < directo; i++) ws.getCell(i, 7).numFmt = PESOS;
  r++;
  for (const n of notasPresupuesto(p, bom, list)) {
    ws.mergeCells(r, 2, r, 8);
    ws.getCell(r, 2).value = n;
    ws.getCell(r, 2).alignment = { wrapText: true, vertical: 'top' };
    ws.getRow(r++).height = 15 * Math.ceil(n.length / 140);
  }
  if (conReferencia) hojaReferencia(wb, bom);
  return wb;
}

/** Una fila por cada precio de referencia usado: cuánto, si es publicado o estimado, cómo se llegó, tienda, fecha, IVA y enlace. */
function hojaReferencia(wb: ExcelJS.Workbook, bom: PricedBom): void {
  const ws = wb.addWorksheet('Precios de referencia', { views: [{ state: 'frozen', ySplit: 1 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' } });
  ws.columns = [7, 50, 8, 13, 14, 12, 70, 42, 14, 12, 60].map((width) => ({ width }));
  const enc = ws.getRow(1);
  enc.values = ['Ítem', 'Descripción', 'Unidad', 'Parte', 'Precio', 'Origen', 'Cómo sale', 'Fuente', 'Fecha', 'IVA', 'Enlace'];
  enc.font = { ...letra, bold: true, color: { argb: 'FFFFFFFF' } };
  enc.eachCell((c) => { c.fill = relleno('FF1D4F8F'); c.border = caja; });
  let r = 2;
  for (const s of bom.sections) s.items.forEach((it, i) => {
    const pon = (parte: string, u: PrecioUnitario | undefined) => {
      if (!u) return;
      const f = ws.getRow(r++), una = (x: (y: PrecioUnitario['fuentes'][number]) => string) => [...new Set(u.fuentes.map(x))].join('; ');
      f.values = [it.no ?? `${s.section}.${i + 1}`, it.description, unidadTexto(it.unit), parte, u.valor, u.origen, u.detalle, una((x) => x.nombre), una((x) => fmtDate(x.fecha)), u.iva, una((x) => x.url)];
      for (let c = 1; c <= 11; c++) { f.getCell(c).border = caja; f.getCell(c).font = u.origen === 'estimado' && c === 6 ? { ...letra, bold: true } : letra; f.getCell(c).alignment = { vertical: 'top', wrapText: [2, 7, 8, 11].includes(c) }; }
    };
    pon('Suministro', it.referencia?.suministro);
    pon('Instalación', it.referencia?.instalacion);
  });
  ws.getColumn(5).numFmt = PESOS;
}
