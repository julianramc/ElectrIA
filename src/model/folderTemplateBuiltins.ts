/** The built-in folder templates (locked; users duplicate them to change them). The same five as in
 * docs/notes/Future development/folder-templates.json, with the same node ids.
 *
 * Written as outlines, one folder a line, two spaces of indent per level:
 *   Name  [role,role]  @when  >onUse
 * A node's id is its parent's id plus its name without the number, so ids stay the same when a folder is
 * renumbered. Do not rename a built-in folder's words: projects' overrides refer to its id. */

import type { FolderNode, FolderTemplate, FolderWhen, NamingRule } from './folderTemplates';

export function fromOutline(prefix: string, text: string): FolderNode[] {
  const root: FolderNode[] = [];
  const stack: { depth: number; id: string; children: FolderNode[] }[] = [{ depth: -1, id: prefix, children: root }];
  const used = new Set<string>();
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue;
    const depth = (raw.length - raw.trimStart().length) / 2;
    let s = raw.trim();
    const node: Partial<FolderNode> = {};
    const on = s.match(/\s>(\S+)$/);
    if (on) { node.onUse = on[1]; s = s.slice(0, on.index); }
    const w = s.match(/\s@(\S+)$/);
    if (w) { node.when = w[1] as FolderWhen; s = s.slice(0, w.index); }
    const r = s.match(/\s\[([^\]]*)\]$/);
    if (r) {
      const roles = r[1].split(',').map((x) => x.trim()).filter(Boolean);
      if (roles.length === 1) node.role = roles[0]; else node.roles = roles;
      s = s.slice(0, r.index);
    }
    const name = s.trim();
    while (stack[stack.length - 1].depth >= depth) stack.pop();
    const parent = stack[stack.length - 1];
    const slug = name.replace(/^[0-9A-Z]{1,2}[_.-]/, '').replace(/[{}]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'f';
    let id = `${parent.id}.${slug}`;
    while (used.has(id)) id += 'x';
    used.add(id);
    const children: FolderNode[] = [];
    parent.children.push({ id, name, ...node, children });
    stack.push({ depth, id, children });
  }
  const strip = (ns: FolderNode[]) => ns.forEach((n) => { if (!n.children?.length) delete n.children; else strip(n.children); });
  strip(root);
  return root;
}

const OFFICE: NamingRule = { preset: 'office', pattern: '{ProjectNo}-{Discipline}-{Type}-{Seq:3}-{Rev}', separator: '-', discipline: 'E' };
const ROOT = '{ProjectNo}_{ProjectShort}';

const consultant: FolderTemplate = {
  id: 'consultant-full', name: 'Electrical consultant full', version: 1, builtIn: true, layout: 'discipline', root: ROOT, numbering: '01_', naming: OFFICE,
  folders: fromOutline('cf', '\n01_Admin\n  01_Programme [programme]\n  02_Minutes [minutes]\n  03_Timesheets [timesheets]\n02_Received\n  01_Architect [receivedArch]\n  02_Datasheets [datasheets]\n03_Project_File [projectFile]\n  Backups [backups]\n04_CAD\n  01_Working [cadWorking]\n  02_Xrefs [xrefs]\n  03_Title_Blocks [titleBlocks]\n05_Calcs\n  01_Load [calcLoad]\n  02_Volt_Drop [calcVd]\n  03_Fault [calcFault]\n  04_Cable_Sizing [calcCable]\n  05_Earthing [calcEarthing]\n  06_Lighting [calcLighting]\n  07_PV [calcPv] @scope:pv\n  08_Standby [calcStandby] @scope:standby\n  09_Study_Reports [studyReports]\n06_Drawings\n  01_WIP [drawingsWip]\n  02_Issued [drawingsIssued] >{Stage}/Rev-{Rev}\n  03_Superseded [drawingsSuperseded]\n  04_ELV @scope:elv\n07_Schedules\n  01_Load_Schedules [loadSchedules]\n  02_Cable_Schedule [cableSchedule]\n  03_Equipment [equipmentSchedule]\n  04_Luminaires [luminaireSchedule]\n08_Specs [specs]\n09_BOQ_Cost\n  01_BOQ [boq] >Rev-{BoqRev}\n  02_Estimates [costEstimates]\n  03_Quotes [quotes]\n10_Authority\n  01_DEWA [authDewa]\n  02_DM [authDm]\n  03_Civil_Defence [authCd] @scope:fire\n  04_Responses [submissionResponses]\n11_Transmittals [transmittals] >TR-{TrNo}\n12_Review\n  01_Internal [internalReview]\n  02_CRS [crs]\n13_Tender @stage:tender\n  01_Issued [tenderIssued]\n  02_Bids [bids]\n  03_Evaluation [tenderEvaluation]\n14_Construction @service:supervision\n  01_Shop_Drawings [shopDrawings]\n  02_Material_Submittals [materialSubmittals]\n  03_RFIs [rfis]\n  04_Site_Inspections [siteInspections]\n  05_Snags [snags]\n  06_Variations [variations]\n  07_Valuations [valuations]\n  08_Test_Records [testRecords]\n  09_As_Built [asBuilt]\n15_Archive [archive]')
};

const villa: FolderTemplate = {
  id: 'villa-small', name: 'Villa / small building', version: 1, builtIn: true, layout: 'flat', root: ROOT, numbering: '01_',
  naming: { preset: 'simple', pattern: '{ProjectShort}_{Type}_{Rev}', separator: '_' },
  folders: fromOutline('vs', '\n01_Admin [programme,minutes,timesheets]\n02_Received [receivedArch,datasheets]\n03_Calcs [calcLoad,calcVd,calcFault,calcCable,calcEarthing,calcLighting,calcPv,calcStandby,studyReports]\n04_Drawings [drawingsWip,cadWorking,xrefs,titleBlocks]\n  Issued [drawingsIssued] >Rev-{Rev}\n  Superseded [drawingsSuperseded]\n05_Schedules [loadSchedules,cableSchedule,equipmentSchedule,luminaireSchedule]\n06_BOQ [boq,costEstimates,quotes,specs]\n07_DEWA [authDewa,authDm,authCd,submissionResponses]\n08_Transmittals [transmittals] >TR-{TrNo}\n09_Project_File [projectFile,backups]')
};

const contractor: FolderTemplate = {
  id: 'contractor-shop', name: 'Contractor shop drawings', version: 1, builtIn: true, layout: 'discipline', root: ROOT, numbering: '01_', naming: OFFICE,
  folders: fromOutline('cs', '\n01_Contract_Docs [receivedArch,specs,boq]\n02_Shop_Drawings [shopDrawings,drawingsWip,cadWorking]\n  Issued [drawingsIssued] >{YYYYMMDD}_Rev{Rev}\n  Superseded [drawingsSuperseded]\n03_Calcs [calcLoad,calcVd,calcFault,calcCable,calcEarthing,calcLighting,studyReports]\n04_Material_Submittals [materialSubmittals,datasheets]\n05_RFIs [rfis]\n06_Transmittals [transmittals] >TR-{TrNo}\n07_Inspections [siteInspections,snags,testRecords]\n08_As_Built [asBuilt]\n09_Variations [variations,valuations]\n10_Admin [programme,minutes,timesheets,projectFile,backups]')
};

const iso: FolderTemplate = {
  id: 'iso19650', name: 'ISO 19650', version: 1, builtIn: true, layout: 'iso19650', root: ROOT, numbering: 'none',
  naming: { preset: 'iso19650', pattern: '{Project}-{Originator}-{Volume}-{Level}-{Type}-{Role}-{Number}', separator: '-', discipline: 'E' },
  folders: fromOutline('iso', '\n00_WIP\n  E-Electrical [cadWorking,drawingsWip,calcLoad,calcVd,calcFault,calcCable,calcEarthing,calcLighting,calcPv,calcStandby,loadSchedules,cableSchedule,projectFile]\n  A-Architectural\n  M-Mechanical\n  S-Structural\n01_SHARED\n  E-Electrical [internalReview,crs]\n  A-Architectural [receivedArch]\n  M-Mechanical\n  S-Structural\n02_PUBLISHED\n  E-Electrical [drawingsIssued,studyReports,transmittals] >{Stage}/Rev-{Rev}\n  A-Architectural\n  M-Mechanical\n  S-Structural\n03_ARCHIVE\n  E-Electrical [drawingsSuperseded,archive]\n  A-Architectural\n  M-Mechanical\n  S-Structural')
};

const multi: FolderTemplate = {
  id: 'multi-building', name: 'Multi-building', version: 1, builtIn: true, layout: 'building', root: ROOT, numbering: 'none',
  repeat: { source: 'buildings', name: '{BuildingCode}_{BuildingName}', shared: ['mb.common'] }, naming: OFFICE,
  folders: fromOutline('mb', '\n00_Common\n  Admin [programme,minutes,timesheets,projectFile,backups]\n  DEWA [authDewa,authDm,authCd,submissionResponses]\n  Transmittals [transmittals] >TR-{TrNo}\n{BuildingCode}_{BuildingName} @building:each\n  Calcs [calcLoad,calcVd,calcFault,calcCable,calcEarthing,calcLighting]\n  Drawings [cadWorking,drawingsWip,drawingsIssued]\n  Schedules [loadSchedules,cableSchedule,equipmentSchedule,luminaireSchedule]\n  BOQ [boq]')
};

const deepFreeze = <T>(o: T): T => { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };

export const BUILT_IN_TEMPLATES: readonly FolderTemplate[] = deepFreeze([consultant, villa, contractor, iso, multi]);
export const DEFAULT_TEMPLATE_ID = 'consultant-full';
export const builtInTemplate = (id: string): FolderTemplate | undefined => BUILT_IN_TEMPLATES.find((t) => t.id === id);
