import { ocultaEn } from '../model/criterio';
import { tr } from '../idioma';
import type { Project } from '../types';
import { staleStudies } from '../calc/runs';
import type { CalcRun, StudyKey } from '../calc/runs';
import { isScheduleCircuit } from '../calc/loadSchedule';
import type { MainView } from '../views';

/** The in-app guide: the project workflow step by step, quick paths for one
 * job only, and a "start here" checklist that ticks itself from the project. */

export interface GuideStep { n: number; phase: 'Setup' | 'Design' | 'Check' | 'Deliver'; title: string; where: string; what: string; go: MainView | 'settings' }

/** The stage each phase stands for (the numbered sub-tabs of Stages on the ribbon). */
export const PHASE_LABEL: Record<GuideStep['phase'], string> = { Setup: tr('1 Concept'), Design: tr('2 Schematic'), Check: tr('3 Detailed design'), Deliver: tr('4 Tender and IFC') };

export const WORKFLOW: GuideStep[] = [
  { n: 1, phase: 'Setup', title: tr('New project and building'), where: tr('Project → New; Stages → 1 Concept → Building'), what: tr('A new project starts at the Concept stage. Choose the country, authority and rule set (DEWA, ADDC, EtihadWE or your own) in the first step; then owner, plot, voltage; buildings, levels, rooms, GFA.'), go: 'building' },
  { n: 2, phase: 'Setup', title: tr('Load assessment and supply'), where: tr('Stages → 1 Concept → Load assessment, Tx & Gen sizing, Substation area'), what: tr('Total load from area and building type → transformers, generator, room sizes → Issue concept.'), go: 'load-assessment' },
  { n: 3, phase: 'Design', title: tr('Main boards and risers'), where: tr('Stages → 2 Schematic → Build hierarchy, SLD, Busbar riser'), what: tr('MDB / SMDB with their ratings, risers, main cables from rough lengths.'), go: 'panels' },
  { n: 4, phase: 'Design', title: tr('Main systems'), where: tr('Stages → 2 Schematic → Power factor, UPS, Solar PV, Earth pits'), what: tr('Capacitor banks, back-up and earthing concept → Issue schematic.'), go: 'pfc' },
  { n: 5, phase: 'Check', title: tr('DBs and circuits'), where: tr('SLD → Boards, Schedule'), what: tr('Every DB’s circuits from the MEP layouts, spare ways, R / Y / B balance.'), go: 'design' },
  { n: 6, phase: 'Check', title: tr('Calculate and fix'), where: tr('Run (F5) → Overview to-do; Stages → 3 Detailed design → Selection, Voltage drop, Earthing, Protection'), what: tr('Click each item, fix it, run again until nothing fails → Issue detailed design.'), go: 'dashboard' },
  { n: 7, phase: 'Deliver', title: tr('Documents'), where: tr('Documents → schedules, Drawings, Study reports'), what: tr('Load schedules, drawing set (status follows the stage), study and calculation reports.'), go: 'drawings' },
  { n: 8, phase: 'Deliver', title: tr('Tender and IFC'), where: tr('Stages → 4 Tender and IFC → Issue for tender / Issue IFC, Submissions'), what: tr('Close comments and tender queries, re-run, freeze and issue the IFC package.'), go: 'revisions' }
];

const FORMULARIOS = tr('DEWA forms (MD, TCL summary, bus riser)');
export interface QuickPath { task: string; where: string; steps: string; go: MainView }
export const QUICK_PATHS: QuickPath[] = [
  { task: tr('A quick number (amps, kW ↔ kVA, cable, voltage drop, lux)'), where: tr('SLD → More → Quick calcs'), steps: tr('Type values — instant; nothing changes in the project.'), go: 'calculators' },
  { task: tr('How to wire something on site'), where: tr('Projects → Installation guides'), steps: tr('Choose the job → what you have → diagram, materials and steps to tick.'), go: 'guias' },
  { task: tr('What the RETIE says about something'), where: tr('Projects → Ask the RETIE'), steps: tr('Ask in your own words → the article that answers it, with its page, or the calculation.'), go: 'consulta' },
  { task: tr('One DB load schedule'), where: tr('Documents → Load schedule'), steps: tr('Click the DB in the tree → enter circuits → Load schedule → Check → Export → PDF: this form or Excel: this form.'), go: 'load-schedule' },
  { task: FORMULARIOS, where: tr('Documents → Load schedule → tabs'), steps: tr('Check the details → Load schedule → Export → Submission pack (Excel).'), go: 'load-schedule' },
  { task: tr('Short circuit (or any study) for chosen MDBs'), where: tr('Documents → Study reports'), steps: tr('Tick boards → tick studies → Export PDF.'), go: 'study-reports' },
  { task: tr('Transformer / generator size'), where: tr('Stages → 1 Concept → Tx & Gen sizing'), steps: tr('Tick MDBs and the generator boards → Apply to SLD.'), go: 'sizing' },
  { task: tr('Power factor correction'), where: tr('Stages → 2 Schematic → Power factor'), steps: tr('Central / Group / Individual → Add to SLD → PDF sheet.'), go: 'pfc' },
  { task: tr('Busbar riser (high-rise)'), where: tr('Stages → 2 Schematic → Busbar riser'), steps: tr('Floors or “Take floors from …” → Cu / Al → PDF.'), go: 'busbar' },
  { task: tr('Cable tray size'), where: tr('Documents → Cable trays'), steps: tr('Route path per cable (A-B-C) → tray size and BOQ.'), go: 'cable-tray' },
  { task: tr('UPS or solar PV'), where: tr('Stages → 2 Schematic → UPS & battery / Solar PV'), steps: tr('Loads or roof → size → PDF.'), go: 'ups' },
  { task: tr('Substation room size (DM)'), where: tr('Stages → 1 Concept → Substation area'), steps: tr('Number and size of transformers → minimum room area.'), go: 'substation-area' },
  { task: tr('Voltage drop / earthing check'), where: tr('Stages → 3 Detailed design → the study'), steps: tr('Run (F5) → click a board in the tree to filter.'), go: 'earthing' },
  { task: tr('Project at a glance / client summary'), where: tr('Project → Overview'), steps: tr('Numbers, charts, to-do → 1-page PDF.'), go: 'dashboard' }
];

/** Los pasos y las tareas rápidas de este proyecto: en Colombia, sin los formularios de Dubái y con sus propias normas. */
export const workflowOf = (p: Pick<Project, 'perfil'>): GuideStep[] => (p.perfil !== 'co' ? WORKFLOW : WORKFLOW.map((s) =>
  s.n === 1 ? { ...s, what: 'Un proyecto nuevo empieza en la etapa de concepto. Escoge el perfil Colombia y la tensión en el primer paso; después el propietario, el lote, los edificios, los niveles, los cuartos y el área construida.' }
    : s.n === 2 ? { ...s, where: 'Etapas → 1 Concepto → Evaluación de carga; Media tensión → Transformador', what: 'La carga total según el área y el tipo de edificio, y luego el transformador con las guías de EPM.' } : s));
export const quickPathsOf = (p: Pick<Project, 'perfil'>): QuickPath[] => (p.perfil !== 'co' ? QUICK_PATHS : QUICK_PATHS.filter((q) => !ocultaEn(p, q.go)).map((q) =>
  q.task === FORMULARIOS ? { ...q, task: 'Cuadros de cargas de todos los tableros', steps: 'Cuadro de cargas → Exportar → Paquete de entrega (Excel).' } : q));

export interface ChecklistItem { id: string; label: string; done: boolean; go: MainView | 'settings' }

/** Start-here checklist, ticked from what the project already has. */
export function startChecklist(p: Project, run?: CalcRun, stale: StudyKey[] = [], saved = false): ChecklistItem[] {
  stale = [...new Set([...stale, ...staleStudies(run, p)])];
  const i = p.info ?? {};
  const failing = !run || stale.length > 0 || run.results.some(r => r.status === 'bad') || run.earthing.some(r => r.status === 'bad') || run.selectivity.some(r => r.status === 'bad');
  return [
    { id: 'details', label: tr('Project details: owner, plot, consultant'), done: !!(i.owner && i.plotNo && i.consultant), go: 'settings' },
    { id: 'building', label: tr('Building: levels and area (GFA)'), done: !!p.building?.buildings.length || !!i.builtUpAreaM2, go: 'building' },
    { id: 'tx', label: tr('Transformer set on the main board'), done: p.boards.some((b) => !b.upstreamId && b.sourceKva), go: 'design' },
    { id: 'boards', label: tr('Boards on the SLD (SMDBs / DBs)'), done: p.boards.length > 1, go: 'design' },
    { id: 'loads', label: tr('Loads or DB load schedules entered'), done: p.feeders.some((f) => isScheduleCircuit(f)) || p.feeders.filter((f) => !f.feedsBoardId).length >= 3, go: 'load-schedule' },
    { id: 'run', label: tr('Calculations run and up to date'), done: !!run && !stale.length, go: 'dashboard' },
    { id: 'pass', label: tr('No failing circuits'), done: !!run && !failing, go: 'selection' },
    { id: 'saved', label: tr('Saved (Ctrl+S)'), done: saved, go: 'projects' },
    { id: 'rev', label: tr('Revision issued (Rev A)'), done: !!p.revisions?.length, go: 'revisions' }
  ];
}
