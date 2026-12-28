import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, BookText, Calculator, Check, ChevronDown, CircleHelp, Ellipsis, Folder, GraduationCap, LayoutGrid, MessageCircleQuestion, Redo2, Save, Search, Settings2, TriangleAlert, Undo2, Wrench, Zap, type LucideIcon } from 'lucide-react';
import { LUGARES, PASOS, type LugarId, type Paso, type PasoId } from '../../orden/mapa';
import type { EstadoPaso } from '../../orden/pendientes';
import type { MainView } from '../../views';
import { Boton, PanelLateral } from '../../ui/design';
import './orden.css';

/** El marco de la app con los cinco pasos: la barra de lugares, la cabecera del proyecto, el camino y las pestañas del paso. */

const ICONO: Record<LugarId, LucideIcon> = { proyectos: Folder, instalar: Wrench, calcular: Calculator, retie: BookText, aprender: GraduationCap };

/** Los cinco lugares. A la izquierda en el PC; abajo, al alcance del pulgar, en el celular. */
export function BarraLugares({ activo, onIr, onAjustes }: { activo: LugarId; onIr: (v: MainView) => void; onAjustes: () => void }) {
  return (
    <nav className="or-barra" aria-label="Lugares de la app" lang="es">
      <span className="or-logo" aria-hidden="true"><Zap size={24} /></span>
      {LUGARES.map(({ id, nombre, vista }) => {
        const I = ICONO[id];
        return <button key={id} type="button" className="or-lugar" aria-current={id === activo ? 'page' : undefined} onClick={() => onIr(vista)}><I size={22} strokeWidth={1.8} aria-hidden="true" />{nombre}</button>;
      })}
      <span className="or-hueco" />
      <button type="button" className="or-lugar or-ajustes" onClick={onAjustes}><Settings2 size={22} strokeWidth={1.8} aria-hidden="true" />Ajustes</button>
    </nav>
  );
}

export type Pasos = Record<PasoId, { estado: EstadoPaso; texto: string }>;

/** Los cinco pasos en fila, con lo que falta en cada uno. */
export function Camino({ pasos, activo, onIr }: { pasos: Pasos; activo?: PasoId; onIr: (p: Paso) => void }) {
  return (
    <ol className="or-camino" lang="es">
      {PASOS.map((p) => {
        const { estado, texto } = pasos[p.id], aqui = p.id === activo;
        return (
          <li key={p.id} data-estado={aqui ? 'aqui' : estado}>
            <button type="button" aria-current={aqui ? 'step' : undefined} onClick={() => onIr(p)}>
              <i aria-hidden="true">{!aqui && estado === 'listo' ? <Check size={15} strokeWidth={3} /> : !aqui && estado === 'falta' ? <TriangleAlert size={14} strokeWidth={2.4} /> : p.numero}</i>
              <span><b>{p.nombre}</b><small>{texto}</small></span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** El camino en una línea de cinco tramos, para el celular. */
export function CaminoCorto({ pasos, activo }: { pasos: Pasos; activo?: PasoId }) {
  return <span className="or-corto" aria-hidden="true">{PASOS.map((p) => <i key={p.id} data-estado={p.id === activo ? 'aqui' : pasos[p.id].estado} />)}</span>;
}

export type Guardado = 'guardado' | 'sin-guardar' | 'guardando' | 'fallo';
const GUARDADO: Record<Guardado, string> = { guardado: 'Guardado', 'sin-guardar': 'Sin guardar', guardando: 'Guardando…', fallo: 'No se guardó' };
export interface AccionMenu { nombre: string; onClick: () => void; inactiva?: boolean }

export function CabeceraProyecto({ nombre, guardado, pasos, activo, titulo, onVolver, onPaso, onGuardar, onBuscar, onPreguntar, onMas, onDeshacer, onRehacer, menu }: {
  nombre: string; guardado: Guardado; pasos: Pasos; activo?: PasoId; /** Lo que se está viendo, si no es de ningún paso. */ titulo?: string;
  onVolver: () => void; onPaso: (p: Paso) => void; onGuardar: () => void; onBuscar: () => void; onPreguntar: () => void; onMas: () => void;
  /** Ausente: no hay nada que deshacer. */ onDeshacer?: () => void; onRehacer?: () => void; menu: readonly AccionMenu[];
}) {
  const [abierto, setAbierto] = useState<'menu' | 'pasos'>(), cerrar = () => setAbierto(undefined), p = PASOS.find((x) => x.id === activo);
  const ir = (f: () => void) => () => { cerrar(); f(); };
  return (
    <header className="or-cabecera" lang="es">
      <button type="button" className="or-icono" onClick={onVolver} aria-label="Volver a mis proyectos"><ArrowLeft size={20} aria-hidden="true" /></button>
      <div className="or-titulo">
        <b>{nombre}</b>
        <button type="button" className="or-donde" onClick={() => setAbierto('pasos')}>{p ? `Paso ${p.numero}: ${p.nombre}` : titulo ?? 'Ver los pasos'}<ChevronDown size={14} aria-hidden="true" /></button>
      </div>
      <button type="button" className="or-guardar" data-guardado={guardado} disabled={guardado === 'guardado' || guardado === 'guardando'} onClick={onGuardar} title={guardado === 'guardado' ? undefined : 'Guardar el proyecto (Ctrl+S)'}>
        {guardado === 'guardado' ? <Check size={16} aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}<span>{guardado === 'sin-guardar' ? 'Guardar' : GUARDADO[guardado]}</span>
      </button>
      <span className="or-hueco" />
      <button type="button" className="or-icono or-pc" disabled={!onDeshacer} onClick={onDeshacer} aria-label="Deshacer" title="Deshacer (Ctrl+Z)"><Undo2 size={18} aria-hidden="true" /></button>
      <button type="button" className="or-icono or-pc" disabled={!onRehacer} onClick={onRehacer} aria-label="Rehacer" title="Rehacer (Ctrl+Y)"><Redo2 size={18} aria-hidden="true" /></button>
      <button type="button" className="or-accion or-pc" onClick={onBuscar} title="Buscar una pantalla, un tablero o una orden (Ctrl+K)"><Search size={18} aria-hidden="true" />Buscar</button>
      <button type="button" className="or-accion" onClick={onPreguntar} aria-label="Preguntar"><MessageCircleQuestion size={20} aria-hidden="true" /><span>Preguntar</span></button>
      <button type="button" className="or-accion or-pc" onClick={onMas} aria-current={titulo ? 'page' : undefined}><LayoutGrid size={18} aria-hidden="true" />Más herramientas</button>
      <button type="button" className="or-icono" onClick={() => setAbierto('menu')} aria-label="Menú del proyecto"><Ellipsis size={20} aria-hidden="true" /></button>
      <PanelLateral titulo={nombre} abierto={abierto === 'menu'} onCerrar={cerrar}>
        <ul className="or-lista">
          <li className="or-cel"><button type="button" onClick={ir(onMas)}>Más herramientas</button></li>
          <li className="or-cel"><button type="button" onClick={ir(onBuscar)}>Buscar en la app</button></li>
          <li className="or-cel"><button type="button" disabled={!onDeshacer} onClick={onDeshacer}>Deshacer</button></li>
          <li className="or-cel"><button type="button" disabled={!onRehacer} onClick={onRehacer}>Rehacer</button></li>
          {menu.map((a) => <li key={a.nombre}><button type="button" disabled={a.inactiva} onClick={ir(a.onClick)}>{a.nombre}</button></li>)}
        </ul>
      </PanelLateral>
      <PanelLateral titulo="Los pasos del proyecto" abierto={abierto === 'pasos'} onCerrar={cerrar}>
        <Camino pasos={pasos} activo={activo} onIr={(x) => ir(() => onPaso(x))()} />
      </PanelLateral>
    </header>
  );
}

/** Las pantallas del paso. Con una sola no hace falta escoger. */
export function Pestanas({ paso, vista, onIr, ayuda, derecha }: { paso: Paso; vista: MainView; onIr: (v: MainView) => void; /** Cómo se usa este paso. */ ayuda: ReactNode; derecha?: ReactNode }) {
  const [abierta, setAbierta] = useState(false);
  if (paso.pestanas.length < 2) return null;
  return (
    <div className="or-pestanas" lang="es">
      <nav aria-label={`Pantallas de ${paso.nombre}`}>
        {paso.pestanas.map((t) => <button key={t.vista} type="button" aria-current={t.vista === vista ? 'page' : undefined} onClick={() => onIr(t.vista)}>{t.nombre}</button>)}
      </nav>
      <span className="or-hueco" />
      <button type="button" className="or-accion or-ayudar" onClick={() => setAbierta(true)} aria-label={`Ayuda de ${paso.nombre}`}><CircleHelp size={18} aria-hidden="true" /><span>Ayuda</span></button>
      {derecha}
      <PanelLateral titulo={`Ayuda de ${paso.nombre}`} abierto={abierta} onCerrar={() => setAbierta(false)}>{abierta && ayuda}</PanelLateral>
    </div>
  );
}

/** Lo que acaba de pasar, unos segundos. */
export function Aviso({ texto }: { texto: string }) {
  const [visto, setVisto] = useState('');
  useEffect(() => {
    if (!texto) return;
    const t = setTimeout(() => setVisto(texto), Math.min(9000, 3500 + texto.length * 45));
    return () => clearTimeout(t);
  }, [texto]);
  return <div className="or-aviso" role="status" lang="es">{texto && texto !== visto && <span>{texto}<button type="button" onClick={() => setVisto(texto)} aria-label="Cerrar el aviso">×</button></span>}</div>;
}

/** Los botones de abajo de una pantalla: qué sigue. En el celular quedan fijos sobre el borde. */
export const PieAcciones = ({ children }: { children: ReactNode }) => <div className="or-pie" lang="es">{children}</div>;
export const Vacio = ({ titulo, children }: { titulo: string; children: ReactNode }) => <section className="or-vacio"><h2>{titulo}</h2>{children}</section>;
export { Boton };
