import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { SISTEMAS_BT, type SistemaBtId } from '../../calc/co/perfil';
import { cambiarSistema, sistemaDe } from '../../model/perfil';
import { ajustarAlimentadores, transformadoresDeRed } from '../../orden/crear';
import { refreshBoard } from '../../model/schedule';
import type { Project, ProjectInfo } from '../../types';
import { Boton, CampoLista, CampoNumero, leerNumero, numero, Selector } from '../../ui/design';
import { SelectorOperador } from '../OperadorRed';
import { PieAcciones } from './Marco';

/** Paso 1: lo que hay que saber antes de calcular. Lo de la portada está aparte, porque no cambia ningún número. */

function Texto({ etiqueta, valor, ejemplo, onCambio }: { etiqueta: string; valor: string; ejemplo?: string; onCambio: (v: string) => void }) {
  return <label className="ed-campo"><span className="ed-etiqueta">{etiqueta}</span><span className="ed-campo-caja"><input value={valor} placeholder={ejemplo} maxLength={160} onChange={(e) => onCambio(e.target.value)} /></span></label>;
}
function Numero({ etiqueta, unidad, valor, minimo, maximo, onCambio }: { etiqueta: string; unidad: string; valor: number | undefined; minimo: number; maximo: number; onCambio: (v: number) => void }) {
  const [t, setT] = useState<string>(), poner = () => { const v = leerNumero(t ?? ''); if (t !== undefined && v >= minimo && v <= maximo && v !== valor) onCambio(v); setT(undefined); };
  return <div onBlur={poner} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); poner(); } }}><CampoNumero etiqueta={etiqueta} unidad={unidad} valor={t ?? (valor === undefined ? '' : numero(valor, 2).replace(/\./g, ''))} onCambio={setT} /></div>;
}

export default function Datos({ project: p, onChange, onAjustes, onSeguir }: { project: Project; onChange: (p: Project, paso?: boolean) => void; onAjustes: () => void; onSeguir: () => void }) {
  const sistema = sistemaDe(p), info = p.info ?? {}, raiz = p.boards.find((b) => !b.upstreamId), s = raiz?.supply, lista = transformadoresDeRed(p);
  // Otra tensión, otra temperatura u otro límite cambian los cables: los que nadie fijó a mano se vuelven a escoger.
  const otraVez = (q: Project) => onChange(ajustarAlimentadores(q.boards.reduce((x, b) => refreshBoard(x, b.id), q)), true);
  const setInfo = (k: keyof ProjectInfo, v: string) => onChange({ ...p, info: { ...info, [k]: v || undefined } });
  const trafo = (kva: number) => { const t = lista.find((x) => x.potencia_kVA === kva); if (raiz && t) otraVez({ ...p, boards: p.boards.map((b) => (b.id === raiz.id ? { ...b, supply: { ...b.supply, trafoKva: t.potencia_kVA, trafoZPct: t.impedancia_pct } } : b)) }); };
  const propio = !!raiz?.sourceKva && !s?.trafoKva;
  return (
    <div className="or-pagina" lang="es">
      <section className="or-formulario">
        <h2>Lo que entra en los cálculos</h2>
        <Texto etiqueta="Nombre del proyecto" valor={p.name} onCambio={(name) => onChange({ ...p, name })} />
        <div className="ed-campo"><span className="ed-etiqueta">Tensión</span>
          <Selector<SistemaBtId> etiqueta="Tensión" valor={sistema} opciones={SISTEMAS_BT.map((x) => ({ id: x.id, texto: `${x.tensionFaseNeutro_V}/${x.tensionFaseFase_V} V` }))} onCambio={(id) => otraVez(cambiarSistema(p, id))} />
          <p className="ed-nota">{SISTEMAS_BT.find((x) => x.id === sistema)?.nombre ?? `El proyecto está a ${p.voltageV} V, que no es una tensión de la lista.`}</p></div>
        <SelectorOperador project={p} onChange={(q) => onChange(q, true)} />
        {!propio && raiz && <div><CampoLista etiqueta="Transformador que te alimenta" valor={s?.trafoKva ? String(s.trafoKva) : ''} opciones={[...(s?.trafoKva && lista.some((x) => x.potencia_kVA === s.trafoKva) ? [] : [[s?.trafoKva ? String(s.trafoKva) : '', s?.trafoKva ? `${numero(s.trafoKva, 1)} kVA` : 'No lo sé'] as [string, string]]), ...lista.map((x): [string, string] => [String(x.potencia_kVA), `${numero(x.potencia_kVA, 1).replace(/,0$/, '')} kVA`])]} onCambio={(v) => { if (v) trafo(+v); }} />
          <p className="ed-nota">De él sale el cortocircuito. Está en la placa del transformador del poste, o lo dice el operador de red. Si no lo sabes, deja este y confírmalo antes de entregar.</p></div>}
        <div className="or-par">
          <Numero etiqueta="Temperatura ambiente" unidad="°C" valor={p.ambientC} minimo={0} maximo={60} onCambio={(ambientC) => otraVez({ ...p, ambientC })} />
          <Numero etiqueta="Caída máxima" unidad="%" valor={p.vdLimitPct} minimo={0.5} maximo={10} onCambio={(vdLimitPct) => otraVez({ ...p, vdLimitPct })} />
        </div>
      </section>
      <section className="or-formulario">
        <h2>Para la portada y el rótulo</h2>
        <p className="or-suave">No cambia los cálculos. Se puede dejar para el final.</p>
        <Texto etiqueta="Propietario" valor={info.owner ?? ''} onCambio={(v) => setInfo('owner', v)} />
        <Texto etiqueta="Dirección o lote" valor={info.plotNo ?? ''} onCambio={(v) => setInfo('plotNo', v)} />
        <Texto etiqueta="Quién diseña" valor={p.drawing?.drawnBy ?? ''} onCambio={(v) => onChange({ ...p, drawing: { ...p.drawing, drawnBy: v || undefined } })} />
        <Numero etiqueta="Área construida" unidad="m²" valor={info.builtUpAreaM2} minimo={1} maximo={1e6} onCambio={(v) => onChange({ ...p, info: { ...info, builtUpAreaM2: v } }, true)} />
        <p><button type="button" className="or-enlace" onClick={onAjustes}>Ver todos los ajustes del proyecto</button></p>
      </section>
      <PieAcciones><span className="or-hueco" /><Boton principal onClick={onSeguir}>Seguir con las cargas<ArrowRight size={18} aria-hidden="true" /></Boton></PieAcciones>
    </div>
  );
}
