import { tr } from '../idioma';
import { AISLAMIENTOS, nombreTamano, tuberia, TUBERIAS, type Aislamiento, type TipoTuberia } from '../calc/co/tuberia';
import { tuberiaCircuito, type TuberiaElegida } from '../calc/co/tuberiaCircuito';
import type { Feeder, Project } from '../types';
import { fmtUpTo } from '../util/format';

/** Tubería de un circuito en el formulario heredado: tipo, tamaño, aislamiento y corridas separadas. */
export default function CamposTuberia({ project, f, onCambio }: { project: Project; f: Feeder; onCambio: (t: TuberiaElegida | undefined) => void }) {
  const t = tuberiaCircuito(project, f);
  if (!t) return null;
  const cambiar = (parte: TuberiaElegida) => {
    const nueva = Object.fromEntries(Object.entries({ ...f.tuberia, ...parte }).filter(([, v]) => v !== undefined && v !== false));
    onCambio(Object.keys(nueva).length ? nueva : undefined);
  };
  const v = t.resultado.valor, minima = t.elegida ? tuberiaCircuito(project, { ...f, tuberia: { ...f.tuberia, designacion_mm: undefined } })!.resultado.valor : v;
  return (
    <>
      <label>{tr('Tubería')}
        <select value={t.tipo} onChange={(e) => cambiar({ tipo: e.target.value as TipoTuberia, designacion_mm: undefined })}>
          {TUBERIAS.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
        </select>
      </label>
      <label>{tr('Tamaño de la tubería')}
        <select value={f.tuberia?.designacion_mm ?? ''} onChange={(e) => cambiar({ designacion_mm: e.target.value ? +e.target.value : undefined })}>
          <option value="">{minima ? tr`Mínimo: ${nombreTamano(minima.tamano)}` : tr('Ninguno alcanza')}</option>
          {tuberia(t.tipo)!.tamanos.map((x) => <option key={x.designacion_mm} value={x.designacion_mm}>{nombreTamano(x)}</option>)}
        </select>
        {v ? <small className={v.cumple ? undefined : 'warn'}>{tr`Llenado ${fmtUpTo(v.llenado_pct, 1)} % de ${v.limite_pct} %, con ${v.conductores} conductores`}</small> : <small className="warn">{t.resultado.advertencias[0]}</small>}
      </label>
      <label>{tr('Aislamiento')}
        <select value={t.aislamiento} onChange={(e) => cambiar({ aislamiento: e.target.value as Aislamiento })}>
          {AISLAMIENTOS.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
        </select>
      </label>
      {(f.parallel ?? 1) > 1 && (
        <label className="row"><input type="checkbox" checked={!!f.tuberia?.separadas} onChange={(e) => cambiar({ separadas: e.target.checked, designacion_mm: undefined })} /> {tr('Cada corrida en su propia tubería')}</label>
      )}
    </>
  );
}
