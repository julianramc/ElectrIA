import { ArrowRight, ChevronRight } from 'lucide-react';
import type { Pendiente, Revision } from '../../orden/pendientes';
import { nombreDe, pasoDe } from '../../orden/mapa';
import type { Project } from '../../types';
import type { MainView } from '../../views';
import { Boton, Sello } from '../../ui/design';
import { PieAcciones, Vacio } from './Marco';

/** Paso 4: lo que no cumple y lo que falta, con el botón que lo arregla o que lleva a donde se arregla. */

const sitio = (v: MainView) => { const p = pasoDe(v), n = nombreDe(v); return p && p.nombre !== n ? `${p.nombre}, ${n.toLowerCase()}` : n; };

export default function Revisar({ project: p, revision: r, onIr, onArreglar, onPaso, onEntregar }: {
  project: Project; revision: Revision; onIr: (ir: NonNullable<Pendiente['ir']>) => void; onArreglar: (q: Project, mensaje: string) => void; onPaso: (v: MainView) => void; onEntregar: () => void;
}) {
  const { pendientes, notas } = r, malos = pendientes.filter((x) => x.estado === 'no-cumple').length, faltan = pendientes.length - malos;
  const cuenta = [malos && (malos === 1 ? 'Una cosa no cumple' : `${malos} cosas no cumplen`), faltan && (malos ? `${faltan} por completar` : faltan === 1 ? 'Una cosa por completar' : `${faltan} cosas por completar`)].filter(Boolean).join(' y ');
  return (
    <div className="or-pagina or-pagina-larga" lang="es">
      {!r.circuitos ? (
        <Vacio titulo="Todavía no hay circuitos que revisar"><p>Escribe los circuitos y aquí sale lo que no cumple el RETIE o la NTC 2050, con el arreglo.</p><Boton principal onClick={() => onPaso('cargas')}>Escribir los circuitos</Boton></Vacio>
      ) : pendientes.length === 0 ? (
        <Vacio titulo="Todo cumple"><p>{r.circuitos === 1 ? 'El circuito cumple' : `Los ${r.circuitos} circuitos cumplen`} por corriente, protección, caída de tensión, cortocircuito y falla a tierra. Falta que lo revise un ingeniero con matrícula.</p><div className="ed-acciones"><Boton principal onClick={onEntregar}>Seguir con la entrega<ArrowRight size={18} aria-hidden="true" /></Boton><Boton onClick={() => onPaso('preinspeccion')}>Hacer la pre-inspección RETIE</Boton></div></Vacio>
      ) : (
        <section aria-label="Por revisar">
          <h2>{cuenta}</h2>
          <ul className="or-pendientes">
            {pendientes.map((x) => (
              <li key={x.id}>
                <Sello estado={x.estado} />
                <div><b>{x.donde}</b><p>{x.texto}</p></div>
                <div className="or-botones">
                  {x.arreglo && <Boton principal onClick={() => onArreglar(x.arreglo!.aplicar(p), `${x.donde}: ${x.arreglo!.nombre.toLowerCase()}.`)}>{x.arreglo.nombre}</Boton>}
                  {x.ir && <Boton onClick={() => onIr(x.ir!)}>Abrir en {sitio(x.ir.view)}<ChevronRight size={16} aria-hidden="true" /></Boton>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {notas.length > 0 && r.circuitos > 0 && (
        <details className="ed-grupo or-notas">
          <summary>{notas.length === 1 ? 'Una nota del cálculo' : `${notas.length} notas del cálculo`}, que no obligan a cambiar nada</summary>
          <ul>{notas.map((x) => <li key={`${x.donde}${x.texto}`}><b>{x.donde}</b><p>{x.texto}</p></li>)}</ul>
        </details>
      )}
      {pendientes.length > 0 && <PieAcciones><span className="or-hueco" /><Boton onClick={onEntregar}>Seguir con la entrega<ArrowRight size={18} aria-hidden="true" /></Boton></PieAcciones>}
    </div>
  );
}
