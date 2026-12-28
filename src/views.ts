import { tr } from './idioma';
/** Main screens of the app, shared by the left menu and the ribbon. */
export type MainView =
  | 'projects' | 'guias' | 'consulta' | 'help' | 'parameters' | 'titleblock' | 'dashboard' | 'building' | 'load-assessment' | 'design' | 'cad' | 'space-planning' | 'substation-area' | 'enclosure' | 'earth-schematic' | 'panels' | 'mv-side' | 'load-schedule'
  | 'calculators' | 'acometida' | 'transformador' | 'red-aerea' | 'preinspeccion' | 'voltage-drop' | 'earthing' | 'selection' | 'coordination' | 'sizing' | 'pfc' | 'busbar' | 'ups' | 'solar' | 'lightning' | 'sheets' | 'specification' | 'engines'
  | 'datos' | 'cargas' | 'revisar' | 'entregar' | 'mas'
  | 'drawings' | 'drawing-register' | 'cable-schedule' | 'cable-tray' | 'equipment' | 'study-reports' | 'boq' | 'report' | 'export-centre' | 'revisions' | 'modifications' | 'review' | 'received-docs' | 'submissions' | 'database' | 'design-references' | 'elv' | 'inbox';

export const STUDIES: [MainView, string][] = [
  ['voltage-drop', tr('Voltage drop')],
  ['engines', tr('Load flow (engines)')],
  ['earthing', tr('Earthing')],
  ['coordination', tr('Protection coordination')],
  ['selection', tr('Breaker & cable selection')],
  ['sizing', tr('Transformer & generator')],
  ['pfc', tr('Power factor correction')],
  ['ups', tr('UPS & battery')],
  ['solar', tr('Solar PV')]
];

export const DOCUMENTS: [MainView, string][] = [
  ['cable-schedule', tr('Cable schedule')],
  ['cable-tray', tr('Cable tray schedule')],
  ['equipment', tr('Equipment schedule')],
  ['boq', tr('Bill of quantities (BOQ)')],
  ['study-reports', tr('Study reports (submission)')],
  ['report', tr('Calculation report (PDF)')],
  ['export-centre', tr('Export centre (all PDFs)')],
  ['drawings', tr('Drawings (SLD sheets & register)')],
  ['revisions', tr('Revisions')],
  ['submissions', tr('Submissions')]
];
