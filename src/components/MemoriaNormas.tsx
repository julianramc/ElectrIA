import { useMemo, useState, type ReactNode } from 'react';
import { tr } from '../idioma';
import { capitulosCon, memoria, TITULO_CAPITULO, type CapituloId } from '../docs/memoria';
import { memoriaHtml } from '../docs/memoriaHtml';
import type { Project } from '../types';
import { Boton, CampoLista, CampoVarios } from '../ui/design';
import { safeFileName, saveBinary, savePdf } from '../util/files';
import { PaperPreview } from './PaperPreview';
import { Page } from './ui';

/** Memoria de cálculo del proyecto en PDF y Word. Solo escoge y muestra: el contenido lo arma docs/memoria. */

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export default function MemoriaNormas({ project, docNo, onDocNo, onStatus, informe }: {
  project: Project;
  docNo?: string;
  onDocNo: (v: string) => void;
  onStatus: (m: string) => void;
  /** El informe largo de la app, que se arma solo si lo abren. */
  informe?: ReactNode;
}) {
  const hay = capitulosCon(project), [quitados, setQuitados] = useState<CapituloId[]>([]), [todos, setTodos] = useState(false), [ocupado, setOcupado] = useState<'pdf' | 'word'>(), [largo, setLargo] = useState(false);
  const elegidos = hay.filter((id) => !quitados.includes(id));
  const m = useMemo(() => memoria(project, { capitulos: elegidos, todos }), [project, elegidos.join(), todos]); // eslint-disable-line react-hooks/exhaustive-deps
  const html = useMemo(() => memoriaHtml(project, m, docNo), [project, m, docNo]);
  const nombre = safeFileName(`${project.name} memoria de calculo`), notas = m.pendientes.length;
  const exportar = async (tipo: 'pdf' | 'word') => {
    setOcupado(tipo);
    try {
      const { memoriaDocx } = tipo === 'word' ? await import('../docs/memoriaWord') : { memoriaDocx: undefined };
      const listo = memoriaDocx
        ? await saveBinary(`${nombre}.docx`, await (await import('../docs/studyWord')).docxBytes(memoriaDocx(project, m, docNo)), 'Word', 'docx', WORD, { output: 'calcReport', project })
        : await savePdf(`${nombre}.pdf`, html, { pageSize: 'A4', cssPages: true, selfNumbered: true }, { output: 'calcReport', project });
      if (listo) onStatus(listo);
    } finally { setOcupado(undefined); }
  };
  return (
    <Page title={tr('Calculation report')} intro={tr('Los cálculos del proyecto con sus pasos y sus normas, listos para entregar. Es un prediseño: lo revisa y lo firma un ingeniero con matrícula.')}>
      <section className="ed-seccion ed-columna" lang="es" aria-label="Memoria de cálculo">
        <CampoVarios etiqueta="Capítulos" valores={elegidos} opciones={hay.map((id) => ({ id, texto: TITULO_CAPITULO[id] }))} onCambio={(v) => setQuitados(hay.filter((id) => !v.includes(id)))} />
        <div className="ed-pareja">
          <CampoLista etiqueta="Pasos de los circuitos" valor={todos ? 'todos' : 'peores'} opciones={{ peores: 'Solo los más exigidos', todos: 'Todos los circuitos' }} onCambio={(x) => setTodos(x === 'todos')} />
          <label className="ed-campo"><span className="ed-etiqueta">Número de documento</span><span className="ed-campo-caja"><input value={docNo ?? ''} onChange={(e) => onDocNo(e.target.value)} /></span></label>
        </div>
        <p className="ed-nota">{notas === 0 ? 'Ningún cálculo dejó advertencias.' : `${notas === 1 ? 'Una nota del cálculo queda escrita' : `${notas} notas del cálculo quedan escritas`} al final de la memoria, en «Por revisar».`}</p>
        <div className="ed-acciones">
          <Boton principal disabled={!!ocupado} onClick={() => void exportar('pdf')}>{ocupado === 'pdf' ? 'Haciendo el PDF…' : 'Guardar en PDF'}</Boton>
          <Boton disabled={!!ocupado} onClick={() => void exportar('word')}>{ocupado === 'word' ? 'Haciendo el Word…' : 'Guardar en Word'}</Boton>
        </div>
      </section>
      <PaperPreview title="Vista previa de la memoria" html={html} />
      {informe && (
        <details className="ed-grupo ed-seccion" lang="es" onToggle={(e) => setLargo(e.currentTarget.open)}>
          <summary>Informe largo, con las tablas de todos los estudios</summary>
          {largo && <div>{informe}</div>}
        </details>
      )}
    </Page>
  );
}
