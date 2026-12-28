import { useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { marcaDe } from '../../model/criterio';
import { estudioDisponible } from '../../model/perfil';
import { buscarHerramienta } from '../../orden/mapa';
import type { Project } from '../../types';
import type { MainView } from '../../views';

/** Lo que no hace falta en un proyecto corriente, por grupos y con buscador. */
export default function MasHerramientas({ project, onIr, onCinta }: { project: Project; onIr: (v: MainView) => void; onCinta: () => void }) {
  const [texto, setTexto] = useState(''), grupos = buscarHerramienta(texto);
  return (
    <div className="or-pagina or-pagina-larga" lang="es">
      <div className="or-inicio-titulo"><h2>Más herramientas</h2><span className="or-hueco" /><label className="or-buscar"><Search size={16} aria-hidden="true" /><input type="search" placeholder="Pararrayos, planta, bandeja…" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Buscar una herramienta" /></label></div>
      {grupos.length === 0 && <p className="or-suave">Ninguna herramienta dice «{texto.trim()}». Prueba con otra palabra.</p>}
      {grupos.map((g) => (
        <section key={g.nombre} className="or-grupo">
          <h3>{g.nombre}</h3>
          <div className="or-papeles">
            {g.herramientas.map((h) => {
              const marca = marcaDe(project, h.vista), no = !estudioDisponible(project, h.vista);
              return <button type="button" key={h.vista} onClick={() => onIr(h.vista)}><span><b>{h.nombre}</b><small>{h.paraQue}</small></span>{(no || marca) && <em title={no ? 'Todavía no está adaptada a una red de 120/240 V' : marca?.nota}>{no ? 'Trifásica' : marca!.corta}</em>}<ChevronRight size={18} aria-hidden="true" /></button>;
            })}
          </div>
        </section>
      ))}
      <p className="or-suave">Lo marcado con IEC, IEEE o BS sigue otra norma y sirve de referencia. ¿Prefieres la cinta de antes, con todo a la vista? <button type="button" className="or-enlace" onClick={onCinta}>Usar la cinta completa</button>. Se cambia cuando quieras en Ajustes.</p>
    </div>
  );
}
