import { tr } from '../idioma';
/** Standard notes and abbreviations for the SLD sheets. */

export const ABBREVIATIONS: [string, string][] = [
  ['ACB', tr('Air circuit breaker')],
  ['APFC', tr('Automatic power factor correction')],
  ['ATS', tr('Automatic transfer switch')],
  ['CT', tr('Current transformer')],
  ['DB', tr('Distribution board')],
  ['EDB', tr('Emergency distribution board')],
  ['EFR', tr('Earth fault relay')],
  ['ELR', tr('Earth leakage relay')],
  ['FP', tr('Fire pump / fire pump panel')],
  ['FR', tr('Fire-rated cable')],
  ['G', tr('Generator')],
  ['IL', tr('Interlock')],
  [tr('Icu'), tr('Ultimate breaking capacity')],
  ['Ik', tr('Prospective fault current')],
  ['Ir', tr('Long-time (overload) setting')],
  ['ISO', tr('Isolator')],
  ['kWh', tr('Energy meter')],
  ['MCB', tr('Miniature circuit breaker')],
  ['MCC', tr('Motor control centre')],
  ['EMCC', tr('Emergency motor control centre')],
  ['MCCB', tr('Moulded case circuit breaker')],
  ['MDB', tr('Main distribution board')],
  ['LV-MDB', tr('Low-voltage main distribution board')],
  ['LV-ACB', tr('Low-voltage ACB panel at the substation')],
  ['ESMDB', tr('Emergency sub-main distribution board')],
  ['LV-EMDB', tr('Low-voltage emergency main distribution board')],
  ['MICC', tr('Mineral insulated copper cable')],
  ['N/C', tr('Normally closed')],
  ['N/O', tr('Normally open')],
  ['NTS', tr('Not to scale')],
  ['OVR', tr('Over-voltage relay')],
  ['PF', tr('Power factor')],
  ['PFR', tr('Power factor relay')],
  ['RCD', tr('Residual current device')],
  ['RMU', tr('Ring main unit')],
  ['SMDB', tr('Sub-main distribution board')],
  ['SPD', tr('Surge protection device')],
  ['SWA', tr('Steel wire armoured')],
  ['TOB', tr('Tap-off box')],
  ['UPS', tr('Uninterruptible power supply')],
  ['UVR', tr('Under-voltage relay')],
  ['XLPE', tr('Cross-linked polyethylene')],
  ['ΔV', tr('Voltage drop')]
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** The abbreviations that appear in the drawing's text (SVG markup). A drawing can give one its own meaning with
 * data-abbr="CT=Cable tray": on a containment layout CT is not a current transformer. */
export function abbreviationsIn(svg: string): [string, string][] {
  const text = [...svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ')).join(' ') + tr(' NTS');
  const own = new Map([...svg.matchAll(/data-abbr="([^"=]+)=([^"]+)"/g)].map((m) => [m[1], m[2]]));
  return ABBREVIATIONS.filter(([a]) => new RegExp(`(^|[^A-Za-z])${esc(a)}([^A-Za-z]|$)`).test(text)).map(([a, d]) => [a, own.get(a) ?? d]);
}

/** General notes typical of a DEWA / DM LV submission; edit them to suit. */
export const DEWA_GENERAL_NOTES = [
  tr('All works shall comply with the latest supply authority regulations for electrical installations and IEC 60364.'),
  tr('System: {Voltage}, 3 phase + neutral, 50 Hz, TN-S earthing.'),
  tr('All cables are XLPE/SWA/PVC copper unless noted otherwise; fire-rated cables where marked FR.'),
  tr('Cable sizes are based on the installation method and derating stated in the cable schedule.'),
  tr('Voltage drop is within 4 % from the transformer / utility intake to the final load.'),
  tr('Breaking capacity of all devices is not less than the prospective fault level at their point of installation.'),
  tr('All MCCBs / ACBs shall have adjustable thermal and magnetic settings; settings as shown.'),
  tr('Earth leakage protection as per the supply authority: 30 mA for socket outlets, 100 mA for lighting.'),
  tr('Contractor to verify loads and cable lengths on site before ordering equipment.'),
  tr('Do not scale from this drawing.')
];

/** Las notas generales de un plano en perfil Colombia. */
export const NOTAS_COLOMBIA = [
  'La instalación cumple el RETIE y la NTC 2050, segunda actualización.',
  'Sistema: {Voltage}, 60 Hz.',
  'Los conductores son de cobre y van en tubería, con el aislamiento del cuadro de cargas, salvo que se indique otra cosa.',
  'Los calibres tienen en cuenta la temperatura ambiente, los conductores que comparten tubería y la temperatura de los terminales.',
  'La caída de tensión se revisa hasta el último punto de cada circuito, con los límites de la memoria de cálculo.',
  'La capacidad de interrupción de cada protección no es menor que el cortocircuito calculado en su punto.',
  'La protección contra falla a tierra (GFCI) va en los circuitos marcados en el cuadro de cargas.',
  'Los productos que pide el RETIE llevan su certificado de conformidad.',
  'El contratista verifica las cargas y las longitudes en obra antes de pedir los materiales.',
  'No tomar medidas de este plano.'
];
export const notasGenerales = (p: { perfil?: 'co' }): string[] => (p.perfil === 'co' ? NOTAS_COLOMBIA : DEWA_GENERAL_NOTES);
