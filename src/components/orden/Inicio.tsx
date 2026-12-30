import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, BookText, Calculator, ChevronRight, Copy, DatabaseBackup, FolderOpen, HardHat, PencilRuler, Search, Settings2, Wrench, Zap, type LucideIcon } from 'lucide-react';
import { whenText, type ProjectMeta } from '../../model/projectStore';
import { nombreDe, pasoDe, type Paso } from '../../orden/mapa';
import { leerRecuerdo } from '../../orden/recuerdo';
import type { MainView } from '../../views';
import { Boton } from '../../ui/design';
import { Camino, CaminoCorto, type Pasos } from './Marco';

/** El inicio: qué se va a hacer, por dónde iba y los proyectos. */

const cuando = (t: number) => { const s = whenText(t); return s ? `Guardado ${s.charAt(0).toLowerCase()}${s.slice(1)}` : ''; };

export interface Abierto { nombre: string; vista: MainView; /** Ausente en un proyecto IEC, que no va por pasos. */ pasos?: Pasos; guardado: boolean }

export default function Inicio({ compilacion = __COMPILACION__, lista, recientes, abierto, onNuevo, onIr, onSeguir, onAbrir, onAbrirArchivo, onEjemplo, onRespaldo, onAjustes, onJunior, lateral, administrar }: {
  /** Cuándo y de qué commit se armó esta copia. Solo la trae el APK. */ compilacion?: string;
  lista: ProjectMeta[]; recientes: string[]; /** El proyecto que está abierto ahora. */ abierto?: Abierto;
  onNuevo: () => void; onIr: (v: MainView) => void; /** Vuelve al proyecto abierto, a la pantalla que se pide. */ onSeguir: (v: MainView) => void;
  onAbrir: (archivo: string) => void; onAbrirArchivo: () => void; onEjemplo: () => void; /** Guardar o traer todos los proyectos: con la app recién instalada es lo primero que se busca. */ onRespaldo: () => void; onAjustes: () => void; onJunior?: () => void;
  /** Lo que va junto a «Sigue donde ibas»: la guía de uso o el curso. */ lateral?: ReactNode;
  /** La lista completa, con filtros, estados, archivados y papelera. */ administrar: ReactNode;
}) {
  const [todo, setTodo] = useState(false), [buscar, setBuscar] = useState(''), [completa, setCompleta] = useState(false);
  if (todo) return (
    <div className="or-inicio" lang="es">
      <div className="or-inicio-titulo"><button type="button" className="or-icono" onClick={() => setTodo(false)} aria-label="Volver al inicio"><ArrowLeft size={20} aria-hidden="true" /></button><h1>Administrar proyectos</h1></div>
      {administrar}
    </div>
  );
  const activos = lista.filter((m) => !m.archivedAt), orden = [...recientes.map((f) => activos.find((m) => m.file === f)).filter((m): m is ProjectMeta => !!m), ...[...activos].sort((a, b) => b.updatedAt - a.updatedAt)].filter((m, i, a) => a.indexOf(m) === i);
  const texto = buscar.trim().toLowerCase(), visibles = (texto ? orden.filter((m) => [m.name, m.owner, m.plotNo, ...(m.tags ?? [])].some((x) => x?.toLowerCase().includes(texto))) : orden).slice(0, texto ? 40 : completa ? undefined : 8);
  const ultimo = abierto ? undefined : orden[0], deUltimo = leerRecuerdo(ultimo?.id);
  const QUE: [LucideIcon, string, string, () => void][] = [
    [PencilRuler, 'Diseñar una instalación', 'Casa, local, transformador o solar, hasta la memoria y el presupuesto', onNuevo],
    [Wrench, 'Instalar algo', 'Toma, suiche, ducha, motor o paneles, paso a paso y en 3D', () => onIr('guias')],
    [Calculator, 'Sacar una cuenta', 'Calibre, breaker, tubería, caída o iluminación, sin abrir un proyecto', () => onIr('calculators')],
    [BookText, 'Buscar en el RETIE', 'Pregunta con tus palabras y abre el artículo', () => onIr('consulta')]
  ];
  const seguir = (nombre: string, detalle: string, pasos: Pasos | undefined, vista: MainView, ir: (v: MainView) => void) => {
    const p = pasoDe(vista), aPaso = (x: Paso) => ir(x.pestanas[0].vista);
    return (
      <div className="or-seguir">
        <div className="or-seguir-fila"><div><b>{nombre}</b><p>{detalle}</p></div><Boton principal onClick={() => ir(vista)}>{p ? `Seguir en ${p.nombre}` : 'Seguir'}<ArrowRight size={18} aria-hidden="true" /></Boton></div>
        {pasos && <><Camino pasos={pasos} activo={p?.id} onIr={aPaso} /><CaminoCorto pasos={pasos} activo={p?.id} /></>}
      </div>
    );
  };
  return (
    <div className="or-inicio" lang="es">
      <div className="or-marca"><Zap size={22} aria-hidden="true" /><b>ElectrIA</b><span className="or-hueco" /><button type="button" className="or-icono" onClick={onAjustes} aria-label="Ajustes"><Settings2 size={22} aria-hidden="true" /></button></div>
      <div className="or-inicio-titulo">
        <h1>¿Qué vas a hacer?</h1><span className="or-hueco" />
        {onJunior && <button type="button" className="or-accion" onClick={onJunior}><HardHat size={18} aria-hidden="true" />Ingeniero junior</button>}
        <button type="button" className="or-accion" onClick={onAbrirArchivo}><FolderOpen size={18} aria-hidden="true" />Abrir archivo</button>
      </div>
      <div className="or-que">
        {QUE.map(([I, t, s, f]) => <button type="button" key={t} onClick={f}><I size={28} strokeWidth={1.6} aria-hidden="true" /><span><b>{t}</b><small>{s}</small></span><ChevronRight size={20} aria-hidden="true" /></button>)}
      </div>
      <div className="or-dos">
        <section>
          <h2>{abierto || ultimo ? 'Sigue donde ibas' : 'Para empezar'}</h2>
          {abierto ? seguir(abierto.nombre, abierto.guardado ? 'Está abierto y guardado' : 'Está abierto, con cambios sin guardar', abierto.pasos, abierto.vista, onSeguir)
            : ultimo ? seguir(ultimo.name, cuando(ultimo.updatedAt), deUltimo?.pasos, deUltimo?.vista ?? 'cargas', () => onAbrir(ultimo.file))
              : <div className="or-seguir"><div className="or-seguir-fila"><div><b>Mira una casa ya hecha</b><p>Ocho circuitos a 120/240 V, con su acometida, su memoria y su presupuesto.</p></div><Boton principal onClick={onEjemplo}>Abrir la casa de ejemplo</Boton></div></div>}
        </section>
        {lateral && <section>{lateral}</section>}
      </div>
      <section className="or-proyectos" id="mis-proyectos">
        <div className="or-inicio-titulo">
          <h2>Mis proyectos</h2><span className="or-hueco" />
          {activos.length > 8 && <label className="or-buscar"><Search size={16} aria-hidden="true" /><input type="search" placeholder="Buscar por nombre o propietario" value={buscar} onChange={(e) => setBuscar(e.target.value)} aria-label="Buscar un proyecto" /></label>}
          {(abierto || ultimo) && <button type="button" className="or-accion" onClick={onEjemplo}><Copy size={16} aria-hidden="true" />Casa de ejemplo</button>}
          <button type="button" className="or-accion" onClick={onRespaldo}><DatabaseBackup size={16} aria-hidden="true" />Respaldo de todo</button>
          <button type="button" className="or-accion" onClick={() => setTodo(true)}>Administrar</button>
        </div>
        {visibles.length === 0 ? <p className="or-suave">{texto ? 'Ningún proyecto tiene ese nombre.' : 'Todavía no has guardado ninguno. El que hagas queda aquí al guardarlo. Si cambiaste de equipo o reinstalaste la app, tráelos con «Respaldo de todo».'}</p> : (
          <ul>
            {visibles.map((m) => {
              const r = leerRecuerdo(m.id);
              return <li key={m.file}><button type="button" onClick={() => onAbrir(m.file)}><b>{m.name}</b><span>{m.owner ?? ''}</span><span>{r ? `Va en ${pasoDe(r.vista)?.nombre ?? nombreDe(r.vista)}` : ''}</span><span>{whenText(m.updatedAt)}</span><ChevronRight size={18} aria-hidden="true" /></button></li>;
            })}
          </ul>
        )}
        {!texto && visibles.length < orden.length && <button type="button" className="or-accion or-ver-todos" onClick={() => setCompleta(true)}>Ver los {orden.length} proyectos</button>}
      </section>
      {compilacion && <p className="or-suave or-version">Versión {__APP_VERSION__}, armada el {compilacion}</p>}
    </div>
  );
}
