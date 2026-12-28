import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { LECCIONES, MODULOS, porRepasar, queSigue, vaHecha, type Leccion } from '../../aprender/curso';
import type { Hecho } from '../../aprender/progreso';
import { Boton } from '../../ui/design';
import { MARCAS } from './Leccion';
import './aprender.css';

/** La lista de lecciones, por módulos, con lo que ya va hecho. */

function Fila({ l, h, onAbrir }: { l: Leccion; h?: Hecho; onAbrir: (id: string) => void }) {
  const hecha = vaHecha(h), marca = porRepasar(h) ? MARCAS.find((m) => m.id === h!.marca)!.texto : undefined;
  return (
    <li><button type="button" onClick={() => onAbrir(l.id)}>
      <i data-hecha={hecha || undefined} aria-hidden="true">{hecha ? <Check size={16} strokeWidth={2.8} /> : LECCIONES.indexOf(l) + 1}</i>
      <span><b>{l.titulo}</b><small>{l.aprendes}</small></span>
      {hecha && <span className="or-oculto">Hecha</span>}{marca && <em>{marca}</em>}
    </button></li>
  );
}

export default function Curso({ progreso, onAbrir }: { progreso: Record<string, Hecho>; onAbrir: (id: string) => void }) {
  const [solo, setSolo] = useState(false), repasar = LECCIONES.filter((l) => porRepasar(progreso[l.id])), hechas = LECCIONES.filter((l) => vaHecha(progreso[l.id])).length, sigue = queSigue(progreso), ver = solo && repasar.length > 0;
  return (
    <section aria-labelledby="cu-curso">
      <div className="or-inicio-titulo">
        <h2 id="cu-curso">Curso de instalaciones</h2><span className="or-hueco" />
        {repasar.length > 0 && <button type="button" className="or-accion" aria-pressed={ver} onClick={() => setSolo(!ver)}>{ver ? 'Ver todas' : `Para repasar (${repasar.length})`}</button>}
        {sigue && <Boton onClick={() => onAbrir(sigue.id)}>{hechas ? `Seguir en la ${LECCIONES.indexOf(sigue) + 1}` : 'Empezar el curso'}<ArrowRight size={18} aria-hidden="true" /></Boton>}
      </div>
      <p className="or-suave">{hechas ? `${hechas} de ${LECCIONES.length} lecciones hechas.` : `${LECCIONES.length} lecciones cortas. Cada una explica algo de una instalación y lo practicas en la app o en un ejercicio.`}</p>
      {ver ? <ol className="cu-lecciones cu-repasar">{repasar.map((l) => <Fila key={l.id} l={l} h={progreso[l.id]} onAbrir={onAbrir} />)}</ol>
        : <div className="cu-modulos">{MODULOS.map((m) => <section key={m.id}><h3>{m.nombre}</h3><ol className="cu-lecciones">{LECCIONES.filter((l) => l.modulo === m.id).map((l) => <Fila key={l.id} l={l} h={progreso[l.id]} onAbrir={onAbrir} />)}</ol></section>)}</div>}
    </section>
  );
}
