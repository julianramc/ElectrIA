import { Cable, ChevronRight, FileDown, FileText, PencilRuler, Receipt, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { Revision } from '../../orden/pendientes';
import type { MainView } from '../../views';
import { Boton } from '../../ui/design';

/** Paso 5: qué se puede entregar, y lo que conviene cerrar antes. */

const PAPELES: readonly [MainView, LucideIcon, string, string][] = [
  ['report', FileText, 'Memoria de cálculo', 'Los cálculos con sus pasos y sus normas, en PDF o Word'],
  ['boq', Receipt, 'Presupuesto', 'Materiales, precios, AIU e IVA, en Excel o PDF'],
  ['drawings', PencilRuler, 'Planos', 'El unifilar en planchas con rótulo, en PDF o DXF'],
  ['cable-schedule', Cable, 'Lista de cables', 'Cada cable con su calibre y su largo'],
  ['export-centre', FileDown, 'Todos los PDF', 'Escoge cuáles y guárdalos de una vez']
];

export default function Entregar({ revision: r, onIr }: { revision: Revision; onIr: (v: MainView) => void }) {
  const n = r.pendientes.length;
  return (
    <div className="or-pagina or-pagina-larga" lang="es">
      {(n > 0 || !r.circuitos || r.enBlanco.length > 0) && (
        <section className="or-antes" aria-label="Antes de entregar">
          <h2><TriangleAlert size={18} aria-hidden="true" />Antes de entregar</h2>
          <ul>
            {!r.circuitos && <li><span>El proyecto no tiene circuitos todavía.</span><Boton onClick={() => onIr('cargas')}>Escribir los circuitos</Boton></li>}
            {n > 0 && <li><span>{n === 1 ? 'Queda una cosa por revisar.' : `Quedan ${n} cosas por revisar.`} La memoria las deja escritas.</span><Boton onClick={() => onIr('revisar')}>Ver qué falta</Boton></li>}
            {r.enBlanco.length > 0 && <li><span>En la portada está en blanco: {r.enBlanco.join(', ').toLowerCase()}.</span><Boton onClick={() => onIr('datos')}>Llenar los datos</Boton></li>}
          </ul>
        </section>
      )}
      <section aria-label="Documentos">
        <h2>Documentos</h2>
        <div className="or-papeles">{PAPELES.map(([v, I, t, s]) => <button type="button" key={v} onClick={() => onIr(v)}><I size={24} strokeWidth={1.7} aria-hidden="true" /><span><b>{t}</b><small>{s}</small></span><ChevronRight size={18} aria-hidden="true" /></button>)}</div>
      </section>
      <p className="or-suave">Es un prediseño: lo revisa y lo firma un ingeniero electricista con matrícula profesional.</p>
    </div>
  );
}
