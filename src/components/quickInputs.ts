import { tr } from '../idioma';
/** Numeric input rules for the Quick Calculator cards. Empty values stay
 * empty: they must never become a default or zero during calculation. */
export type QuickValues = Record<string, string>;
export type QuickErrors = Record<string, string>;

export function quickNumber(value: string | undefined): number | undefined {
  const text = (value ?? '').trim();
  if (!text) return undefined;
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(text)) return NaN;
  return Number(text.replace(',', '.'));
}

type Rule = { label: string; min?: number; max?: number; exclusiveMin?: boolean; integer?: boolean; choices?: string[] };
const positive = (label: string): Rule => ({ label, min: 0, exclusiveMin: true });
const magnitude = (label: string): Rule => ({ label, min: 0 });
const factor = (label: string, allowZero = false): Rule => ({ ...magnitude(label), max: 1, exclusiveMin: !allowZero });
const supply: Rule = { label: tr('Supply'), choices: ['1', '3'] };
const runs: Rule = { ...positive(tr('Runs in parallel')), integer: true };
const limit: Rule = { ...positive(tr('Voltage-drop limit')), max: 100 };

/** Only fields used by the selected mode are required. */
export function quickInputErrors(card: string, values: QuickValues, cableSizes: number[] = []): QuickErrors {
  const cable: Rule = { label: tr('Cable size'), choices: cableSizes.map(String) };
  let rules: Record<string, Rule>;
  switch (card) {
    case 'amps':
      rules = { p: magnitude(tr('Power')), v: positive(tr('Voltage')), ph: supply, unit: { label: tr('Unit'), choices: ['kW', 'kVA', 'HP', 'W'] } };
      if (values.unit !== 'kVA') Object.assign(rules, { pf: factor(tr('Power factor')), eff: factor(tr('Efficiency')) });
      break;
    case 'power': rules = { i: magnitude(tr('Current')), v: positive(tr('Voltage')), ph: supply, pf: factor(tr('Power factor'), true) }; break;
    case 'triangle': {
      const pairs: Record<string, [string, string]> = { 'kw-pf': ['kW', 'PF'], 'kva-pf': ['kVA', 'PF'], 'kw-kva': ['kW', 'kVA'], 'kw-kvar': ['kW', 'kVAr'], 'kva-kvar': ['kVA', 'kVAr'] };
      const pair = pairs[values.known] ?? pairs['kw-pf'];
      rules = { known: { label: tr('Known values'), choices: Object.keys(pairs) }, x: magnitude(pair[0]), y: pair[1] === 'PF' ? factor(tr('Power factor'), true) : magnitude(pair[1]) };
      break;
    }
    case 'cable': rules = { i: positive(tr('Design current')), v: positive(tr('Voltage')), ph: supply, l: magnitude(tr('Length')), pf: factor(tr('Power factor'), true), amb: { label: tr('Ambient temperature'), min: 25, max: 70 }, g: factor(tr('Grouping factor')), vd: limit }; break;
    case 'vd': rules = { i: magnitude(tr('Current')), v: positive(tr('Voltage')), ph: supply, l: magnitude(tr('Length')), pf: factor(tr('Power factor'), true), runs, csa: cable, lim: limit }; break;
    case 'tx': rules = { kva: positive(tr('Transformer rating')), v: positive(tr('Voltage')), z: positive(tr('Impedance')) }; break;
    case 'motor': rules = { p: magnitude(tr('Output power')), v: positive(tr('Voltage')), ph: supply, pf: factor(tr('Power factor')), eff: factor(tr('Efficiency')), unit: { label: tr('Unit'), choices: ['kW', 'HP'] }, st: { label: tr('Starter'), choices: ['DOL', 'SD', 'SS', 'VFD'] },
      src: { label: tr('Source'), choices: ['tx', 'gen'] }, skva: positive(tr('Source rating')), sz: { ...positive(values.src === 'gen' ? tr('Generator X″d') : tr('Transformer impedance')), max: 100 }, dl: { ...positive(tr('Dip limit')), max: 100 } }; break;
    case 'pfc': rules = { kw: positive(tr('Active power')), now: factor(tr('Present power factor')), target: factor(tr('Target power factor')) }; break;
    case 'fault':
      rules = { src: { label: tr('Source'), choices: ['tx', 'ka'] }, v: positive(tr('Voltage')), l: magnitude(tr('Length')), runs, csa: cable };
      Object.assign(rules, values.src === 'tx' ? { kva: positive(tr('Transformer rating')), z: positive(tr('Impedance')) } : { ka: positive(tr('Fault at start')) });
      break;
    case 'ohm': {
      const pairs: Record<string, [string, string]> = { 'v-i': [tr('Voltage'), tr('Current')], 'v-r': [tr('Voltage'), tr('Resistance')], 'v-p': [tr('Voltage'), tr('Power')], 'i-r': [tr('Current'), tr('Resistance')], 'i-p': [tr('Current'), tr('Power')], 'r-p': [tr('Resistance'), tr('Power')] };
      const pair = pairs[values.known] ?? pairs['v-i'];
      rules = { known: { label: tr('Known values'), choices: Object.keys(pairs) }, x: magnitude(pair[0]), y: magnitude(pair[1]) };
      // Denominators must be nonzero; zero load remains valid where defined.
      if (['v-i', 'v-p', 'i-p'].includes(values.known)) rules.x = positive(pair[0]);
      if (['v-i', 'v-r', 'v-p', 'i-r', 'i-p'].includes(values.known)) rules.y = positive(pair[1]);
      if (values.known === 'r-p') rules.x = positive(pair[0]);
      break;
    }
    case 'energy': rules = { kw: magnitude(tr('Load')), h: { label: tr('Hours per day'), min: 0, max: 24 }, days: magnitude(tr('Days')), rate: magnitude(tr('Tariff')) }; break;
    case 'lux':
      rules = {
        l: positive(tr('Room length')), w: positive(tr('Room width')), h: positive(tr('Ceiling height')), wp: magnitude(tr('Working plane height')), sus: magnitude(tr('Suspension')),
        e: positive(tr('Target illuminance')), lm: positive(tr('Luminaire output')), wt: magnitude(tr('Luminaire wattage')), mf: factor(tr('Maintenance factor')),
        ufMode: { label: tr('UF source'), choices: ['est', 'man'] }
      };
      if (values.ufMode === 'man') rules.uf = factor(tr('Utilisation factor'));
      else rules.refl = { label: tr('Reflectances'), choices: ['753', '733', '533', '512', '311', '000'] };
      break;
    case 'units': rules = { hp: magnitude('HP'), kw: magnitude('kW'), awg: { label: 'AWG', min: -3, integer: true }, mm2: positive(tr('Cable area')), kcmil: magnitude('kcmil') }; break;
    default: return {};
  }
  const errors: QuickErrors = {};
  for (const [key, rule] of Object.entries(rules)) {
    if (rule.choices) {
      if (!rule.choices.includes(values[key])) errors[key] = tr`Choose a supported ${rule.label.toLowerCase()}.`;
      continue;
    }
    const value = quickNumber(values[key]);
    if (value === undefined) errors[key] = tr`Enter ${rule.label.toLowerCase()}.`;
    else if (!Number.isFinite(value)) errors[key] = tr`${rule.label} must be a finite number.`;
    else if (rule.integer && !Number.isInteger(value)) errors[key] = tr`${rule.label} must be a whole number.`;
    else if (rule.min !== undefined && (rule.exclusiveMin ? value <= rule.min : value < rule.min)) errors[key] = tr`${rule.label} must be ${rule.exclusiveMin ? tr('above') : tr('at least')} ${rule.min}.`;
    else if (rule.max !== undefined && value > rule.max) errors[key] = tr`${rule.label} must be at most ${rule.max}.`;
  }
  return errors;
}
