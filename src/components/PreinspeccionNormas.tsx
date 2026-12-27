import { useState } from 'react';
import { aceptarPropuestas, marcar, preinspeccion, refDe, type EstadoItem, type ItemRevisado, type PreinspeccionElegida } from '../calc/co/preinspeccion';
import { GRUPOS_INSPECCION, TIPOS_OBRA, type GrupoInspeccion } from '../data/retie/preinspeccion';
import { AVISO_PREINSPECCION, preinspeccionHtml, TEXTO_ITEM } from '../docs/preinspeccion';
import type { Project } from '../types';
import { Boton, CampoVarios, ChipNorma, Selector } from '../ui/design';
import { safeFileName, savePdf } from '../util/files';
import { Page } from './ui';

/** La lista de pre-inspección: se marca en la obra, punto por punto. Solo pregunta y muestra: los puntos están en data/retie y lo que propone el diseño, en calc/co/preinspeccion. */

type Filtro = 'todos' | 'sin-revisar' | 'no-cumple';
const OPCIONES: readonly { id: EstadoItem; texto: string }[] = (['cumple', 'no-cumple', 'no-aplica'] as const).map((id) => ({ id, texto: TEXTO_ITEM[id] }));

function Punto({ i, onMarca }: { i: ItemRevisado; onMarca: (m: { estado?: EstadoItem; nota?: string }) => void }) {
  const [conNota, setConNota] = useState(false), marcado = i.estado === 'sin-revisar' ? undefined : i.estado, propone = i.propuesta?.estado;
  return (
    <li className="ed-punto" data-estado={i.estado}>
      <p>{i.item.texto}</p>
      {i.propuesta && <p className="ed-nota">{i.contradice && <b>El diseño dice que no cumple. </b>}{i.propuesta.razon}</p>}
      <Selector etiqueta={i.item.texto} opciones={OPCIONES} valor={marcado} onCambio={(estado) => onMarca({ estado, nota: i.nota })} />
      <div className="ed-punto-pie">
        <ChipNorma referencia={refDe(i.item)} />
        {!marcado && propone && <Boton onClick={() => onMarca({ estado: propone, nota: i.nota ?? i.propuesta!.razon })}>{`Dejar «${TEXTO_ITEM[propone]}»`}</Boton>}
        {marcado && <Boton onClick={() => onMarca({ nota: i.nota })}>Quitar marca</Boton>}
        {!i.nota && !conNota && <Boton onClick={() => setConNota(true)}>Agregar nota</Boton>}
      </div>
      {(i.nota || conNota) && (
        <label className="ed-campo"><span className="ed-etiqueta">Nota</span><span className="ed-campo-caja"><input key={i.nota ?? ''} autoFocus={conNota && !i.nota} defaultValue={i.nota ?? ''} onBlur={(e) => { setConNota(false); if (e.target.value !== (i.nota ?? '')) onMarca({ estado: marcado, nota: e.target.value }); }} /></span></label>
      )}
    </li>
  );
}

export default function PreinspeccionNormas({ project, onChange, onStatus }: { project: Project; onChange: (p: Project) => void; onStatus: (m: string) => void }) {
  const [filtro, setFiltro] = useState<Filtro>('todos'), [ocupado, setOcupado] = useState(false);
  const e = project.preinspeccion ?? {}, v = preinspeccion(project).valor, revisados = v.items.length - v.sinRevisar;
  const guarda = (x: PreinspeccionElegida) => onChange({ ...project, preinspeccion: x });
  const propuestas = v.items.filter((i) => i.estado === 'sin-revisar' && i.propuesta?.estado).length, vistos = v.items.filter((i) => filtro === 'todos' || i.estado === filtro || (filtro === 'no-cumple' && i.contradice));
  const grupos = [...new Set(vistos.map((i) => i.item.grupo))] as GrupoInspeccion[];
  const exportar = async () => {
    setOcupado(true);
    try { const m = await savePdf(`${safeFileName(`${project.name} pre-inspeccion RETIE`)}.pdf`, preinspeccionHtml(project), { pageSize: 'A4', cssPages: true, selfNumbered: true }, { output: 'calcReport', project }); if (m) onStatus(m); } finally { setOcupado(false); }
  };
  return (
    <Page title="Pre-inspección RETIE" intro="Lo que conviene mirar en la obra antes de llamar al inspector, con el numeral de cada cosa.">
      <section className="ed-seccion ed-columna ed-preinspeccion" lang="es" aria-label="Pre-inspección RETIE">
        <p className="ed-nota">{AVISO_PREINSPECCION}</p>
        <div className="ed-pareja">
          <CampoVarios etiqueta="Tipo de obra" valores={v.tipos} opciones={TIPOS_OBRA} onCambio={(tipos) => guarda({ ...e, tipos })} />
          <div className="ed-columna">
            <label className="ed-campo"><span className="ed-etiqueta">Fecha de la revisión</span><span className="ed-campo-caja"><input type="date" value={e.fecha ?? ''} onChange={(x) => guarda({ ...e, fecha: x.target.value || undefined })} /></span></label>
            <label className="ed-campo"><span className="ed-etiqueta">Quién revisa</span><span className="ed-campo-caja"><input key={e.reviso ?? ''} defaultValue={e.reviso ?? ''} onBlur={(x) => x.target.value !== (e.reviso ?? '') && guarda({ ...e, reviso: x.target.value.trim() || undefined })} /></span></label>
          </div>
        </div>
        <div className="ed-avance">
          <p><b className="ed-numero">{revisados}</b> de <span className="ed-numero">{v.items.length}</span> puntos revisados{v.noCumple > 0 && <>, <b className="ed-numero">{v.noCumple}</b> {v.noCumple === 1 ? 'no cumple' : 'no cumplen'}</>}</p>
          <progress max={v.items.length || 1} value={revisados} aria-label="Puntos revisados" />
        </div>
        <div className="ed-acciones">
          <Boton principal disabled={ocupado || !v.items.length} onClick={() => void exportar()}>{ocupado ? 'Haciendo el PDF…' : 'Guardar en PDF'}</Boton>
          {propuestas > 0 && <Boton onClick={() => { guarda(aceptarPropuestas(project)); onStatus(`Quedaron marcados ${propuestas} puntos con lo que dice el diseño. Confírmalos en la obra.`); }}>{`Marcar ${propuestas === 1 ? 'el punto' : `los ${propuestas} puntos`} que ya calcula el diseño`}</Boton>}
        </div>
        <Selector etiqueta="Puntos que se ven" opciones={[{ id: 'todos', texto: 'Todos' }, { id: 'sin-revisar', texto: `Sin revisar (${v.sinRevisar})` }, { id: 'no-cumple', texto: `No cumplen (${v.noCumple})` }]} valor={filtro} onCambio={setFiltro} />
        {!vistos.length && <p className="ed-nota">{!v.items.length ? 'Escoge qué tipo de obra es para armar la lista.' : filtro === 'sin-revisar' ? 'Ya revisaste todos los puntos.' : 'Ningún punto está marcado como que no cumple.'}</p>}
        {grupos.map((g) => (
          <section key={g} aria-label={GRUPOS_INSPECCION[g]}>
            <h3>{GRUPOS_INSPECCION[g]}</h3>
            <ul className="ed-puntos">{vistos.filter((i) => i.item.grupo === g).map((i) => <Punto key={i.item.id} i={i} onMarca={(m) => guarda(marcar(project, i.item.id, m))} />)}</ul>
          </section>
        ))}
      </section>
    </Page>
  );
}
