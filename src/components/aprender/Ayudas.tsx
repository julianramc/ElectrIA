import { ArrowRight } from 'lucide-react';
import { type Ayuda, AYUDAS, CAMPOS_CARGAS } from '../../aprender/comoSeHace';
import type { PasoId } from '../../orden/mapa';
import type { MainView } from '../../views';
import { Boton } from '../../ui/design';
import './aprender.css';

/** «Cómo se hace»: una lista de preguntas que se abren, cada una con sus pasos y el botón que lleva allá. */
export function ListaAyudas({ ayudas, onIr, vista }: { ayudas: readonly Ayuda[]; onIr: (v: MainView) => void; /** La pantalla que ya se está viendo: su botón sobra. */ vista?: MainView }) {
  return (
    <div className="ap-ayudas">
      {ayudas.map((a) => (
        <details key={a.id} className="ed-grupo">
          <summary>{a.titulo}</summary>
          <ol>{a.pasos.map((x) => <li key={x}>{x}</li>)}</ol>
          {a.vista !== vista && <Boton onClick={() => onIr(a.vista)}>Llévame<ArrowRight size={16} aria-hidden="true" /></Boton>}
        </details>
      ))}
    </div>
  );
}

/** La ayuda del paso en que se está. */
export function AyudaPaso({ paso, vista, onIr }: { paso: PasoId; vista: MainView; onIr: (v: MainView) => void }) {
  return (
    <div className="ap-paso" lang="es">
      {vista === 'cargas' && <dl className="or-ayuda">{CAMPOS_CARGAS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>}
      <ListaAyudas ayudas={AYUDAS.filter((a) => a.grupo === paso)} vista={vista} onIr={onIr} />
    </div>
  );
}
