import { tr } from '../../idioma';
import { FURNITURE_TEXT_MM, MIN_TEXT_MM, REV_ROWS, type SheetFurniture } from '../../model/drawingSet';

/** The sheet furniture choices (what prints around the drawing): for the set, where a blank value is today's output,
 * and for one sheet, where a blank value follows the set (base = the set's values, named in the blank option). */
export const ZONE_LABEL: Record<NonNullable<SheetFurniture['zones']>, string> = { off: tr('Off'), large: tr('A2 and A1'), all: tr('Every paper') };
export const NOTES_LABEL: Record<NonNullable<SheetFurniture['notesPlace']>, string> = { block: tr('Above the title block'), column: tr('In the legend column') };
export const LEGEND_PLACE_LABEL: Record<NonNullable<SheetFurniture['legendPlace']>, string> = { column: tr('Right column'), strip: tr('Strip along the foot') };
const minTextLabel = (v: number) => (v === MIN_TEXT_MM[0] ? tr`${v} mm (as before)` : tr`${v} mm`);

export function FurnitureFields({ value, base, onChange }: { value: SheetFurniture; base?: SheetFurniture; onChange: (f: SheetFurniture) => void }) {
  const set = <K extends keyof SheetFurniture>(k: K, v: SheetFurniture[K] | undefined) => {
    const next = { ...value };
    if (v === undefined) delete next[k]; else next[k] = v;
    onChange(next);
  };
  // The blank option: for a sheet, the set's value; for the set, today's output.
  const blank = (label: string) => <option value="">{base ? tr`As the set (${label})` : label}</option>;
  const num = (v: string) => (v === '' ? undefined : Number(v));
  return (
    <>
      <label>{tr('Zone references')}<select value={value.zones ?? ''} onChange={(e) => set('zones', (e.target.value || undefined) as SheetFurniture['zones'])}>
        {blank(ZONE_LABEL[base?.zones ?? 'off'])}{(Object.keys(ZONE_LABEL) as (keyof typeof ZONE_LABEL)[]).map((z) => <option key={z} value={z}>{ZONE_LABEL[z]}</option>)}
      </select></label>
      <label>{tr('Centring marks')}<select value={value.centring === undefined ? '' : value.centring ? 'on' : 'off'} onChange={(e) => set('centring', e.target.value === '' ? undefined : e.target.value === 'on')}>
        {blank(base?.centring ? tr('Print') : tr('Off'))}<option value="off">{tr('Off')}</option><option value="on">{tr('Print')}</option>
      </select></label>
      <label>{tr('Legend and column text')}<select value={value.textMm ?? ''} onChange={(e) => set('textMm', num(e.target.value) as SheetFurniture['textMm'])}>
        {blank(`${base?.textMm ?? FURNITURE_TEXT_MM[0]} mm`)}{FURNITURE_TEXT_MM.map((v) => <option key={v} value={v}>{tr`${v} mm`}</option>)}
      </select></label>
      <label>{tr('Legend')}<select value={value.legendPlace ?? ''} onChange={(e) => set('legendPlace', (e.target.value || undefined) as SheetFurniture['legendPlace'])}>
        {blank(LEGEND_PLACE_LABEL[base?.legendPlace ?? 'column'])}{(Object.keys(LEGEND_PLACE_LABEL) as (keyof typeof LEGEND_PLACE_LABEL)[]).map((z) => <option key={z} value={z}>{LEGEND_PLACE_LABEL[z]}</option>)}
      </select></label>
      <label>{tr('Legend columns')}<select value={value.legendCols ?? ''} onChange={(e) => set('legendCols', num(e.target.value) as SheetFurniture['legendCols'])}>
        {blank(base?.legendCols ? String(base.legendCols) : tr('Auto (two on A2 and A1 when long)'))}<option value={1}>1</option><option value={2}>2</option>
      </select></label>
      <label>{tr('Notes')}<select value={value.notesPlace ?? ''} onChange={(e) => set('notesPlace', (e.target.value || undefined) as SheetFurniture['notesPlace'])}>
        {blank(NOTES_LABEL[base?.notesPlace ?? 'block'])}{(Object.keys(NOTES_LABEL) as (keyof typeof NOTES_LABEL)[]).map((z) => <option key={z} value={z}>{NOTES_LABEL[z]}</option>)}
      </select></label>
      <label>{tr('Notes box width (mm)')}<input className="bi-text" inputMode="decimal" defaultValue={value.notesWidthMm ?? ''} key={`nw${value.notesWidthMm ?? ''}`} placeholder={base?.notesWidthMm ? tr`As the set (${base.notesWidthMm})` : tr('As the title block')}
        onBlur={(e) => { const v = num(e.target.value.trim()); if (v !== value.notesWidthMm && (v === undefined || (Number.isFinite(v) && v > 0))) set('notesWidthMm', v); }} /></label>
      <label>{tr('Revision rows')}<select value={value.revRows ?? ''} onChange={(e) => set('revRows', num(e.target.value) as SheetFurniture['revRows'])}>
        {blank(base?.revRows ? `${base.revRows} lines` : tr('The issues, up to 4'))}{REV_ROWS.map((v) => <option key={v} value={v}>{tr`${v} lines`}</option>)}
      </select></label>
      <label>{tr('Risers and earthing')}<select value={value.riserFurniture ?? ''} onChange={(e) => set('riserFurniture', (e.target.value || undefined) as SheetFurniture['riserFurniture'])}>
        {blank(base?.riserFurniture === 'column' ? tr('Legend and notes in the column') : tr('Legend and notes in the drawing'))}<option value="drawing">{tr('Legend and notes in the drawing')}</option><option value="column">{tr('Legend and notes in the column')}</option>
      </select></label>
      <label>{tr('Smallest drawing text')}<select value={value.minTextMm ?? ''} onChange={(e) => set('minTextMm', num(e.target.value))}>
        {blank(minTextLabel(base?.minTextMm ?? MIN_TEXT_MM[0]))}{MIN_TEXT_MM.map((v) => <option key={v} value={v}>{minTextLabel(v)}</option>)}
      </select></label>
    </>
  );
}
