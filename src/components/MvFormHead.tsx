import { tr } from '../idioma';
import type { Project } from '../types';
import type { MvForm } from '../docs/mvSubstationSheet';
import { revisionStamp } from '../model/revisions';

/** The project header above the MV form grids (Substations, Transformers): the load schedule's `.md-head` block. */
export default function MvFormHead({ project, form: f }: { project: Project; form: MvForm }) {
  const blank = (v: string) => v || <span className="md-blank" title={tr('Set in Project settings')}>—</span>;
  return (
    <div className="md-head">
      <div><span>{tr('PROJECT:')}</span> <b>{f.project}</b></div>
      <div className="md-title">{f.title}</div>
      <div><span>{tr('AREA:')}</span> {blank(f.area)} <span className="md-rev">{revisionStamp(project)}</span></div>
      <div><span>{tr('PLANNED COMPLETION DATE:')}</span> {blank(f.completion)}</div>
      <div><span>{tr('OWNER:')}</span> {blank(f.owner)}</div>
      <div><span>{tr('PLOT NO:')}</span> {blank(f.plotNo)}</div>
      <div><b>{f.supplyLine}</b></div>
      <div><span>{tr('CONSULTANT:')}</span> {blank(f.consultant)}</div>
      <div><span>{tr('LOCATION:')}</span> {blank(f.location)}</div>
    </div>
  );
}
