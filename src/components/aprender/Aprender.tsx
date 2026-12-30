import { useState } from 'react';
import { ArrowRight, Check, Search } from 'lucide-react';
import { AYUDAS, buscarAyuda, NOMBRE_GRUPO, type GrupoAyuda } from '../../aprender/comoSeHace';
import { LECCIONES, type Leccion } from '../../aprender/curso';
import { PRIMERA_CASA } from '../../aprender/primeraCasa';
import type { Hecho } from '../../aprender/progreso';
import { PASOS } from '../../orden/mapa';
import type { MainView } from '../../views';
import { Boton } from '../../ui/design';
import { ListaAyudas } from './Ayudas';
import Curso from './Curso';
import './aprender.css';

/** Aprender: la guía para usar la app, el curso y las ayudas. */

const GRUPOS = Object.keys(NOMBRE_GRUPO) as GrupoAyuda[];

export default function Aprender({ progreso, enCurso, onLeccion, onEmpezar, onIr, onNovedades, onAyudaCompleta }: {
  progreso: Record<string, Hecho>; /** En qué tarea va la primera casa, si está empezada. */ enCurso?: number;
  onLeccion: (id: string) => void; onEmpezar: () => void; onIr: (v: MainView) => void; onNovedades: () => void; /** La ayuda de la cinta: el recorrido por etapas y los atajos. */ onAyudaCompleta: () => void;
}) {
  const [texto, setTexto] = useState(''), hallados = texto.trim() ? buscarAyuda(texto) : undefined, hecha = !!progreso[PRIMERA_CASA.id]?.practica, n = PRIMERA_CASA.tareas.length;
  return (
    <div className="or-inicio ap-pagina" lang="es">
      <h1>Aprender</h1>
      <section className="ap-primera" aria-labelledby="ap-primera">
        <div>
          <h2 id="ap-primera">Haz tu primera casa</h2>
          <p>Un proyecto completo en {n} tareas cortas, de crearlo a sacar el presupuesto. La app te dice qué tocar y revisa que quede bien.</p>
          {hecha && enCurso === undefined && <p className="ap-hecha"><Check size={18} strokeWidth={2.6} aria-hidden="true" />Ya la hiciste</p>}
        </div>
        <Boton principal={!hecha || enCurso !== undefined} onClick={onEmpezar}>{enCurso !== undefined ? `Seguir en la ${enCurso + 1} de ${n}` : hecha ? 'Hacerla otra vez' : 'Empezar'}<ArrowRight size={18} aria-hidden="true" /></Boton>
        <ol className="ap-ruta" aria-label="Los cinco pasos">{PASOS.map((p) => <li key={p.id}><i aria-hidden="true">{p.numero}</i><b>{p.nombre}</b><span>{p.paraQue}</span></li>)}</ol>
      </section>
      <Curso progreso={progreso} onAbrir={onLeccion} />
      <section>
        <div className="or-inicio-titulo">
          <h2>Cómo se hace</h2><span className="or-hueco" />
          <label className="or-buscar"><Search size={16} aria-hidden="true" /><input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Medidor, tubería, precios…" aria-label="Buscar cómo se hace algo" /></label>
        </div>
        {hallados ? (hallados.length ? <ListaAyudas ayudas={hallados} onIr={onIr} /> : <p className="or-suave">No hay una ayuda con esas palabras. Prueba con otra, o busca la herramienta en «Más herramientas».</p>)
          : <div className="ap-grupos">{GRUPOS.map((g) => <section key={g}><h3>{NOMBRE_GRUPO[g]}</h3><ListaAyudas ayudas={AYUDAS.filter((a) => a.grupo === g)} onIr={onIr} /></section>)}</div>}
      </section>
      <p className="ap-pie"><button type="button" className="or-enlace" onClick={onNovedades}>Novedades</button><button type="button" className="or-enlace" onClick={onAyudaCompleta}>Ayuda de la cinta y atajos del teclado</button></p>
    </div>
  );
}

/** En el inicio: primero la guía, y después la lección que sigue. Con todo hecho, no sale. */
export function TarjetaAprender({ primera, sigue, onEmpezar, onLeccion }: { primera: boolean; sigue?: Leccion; onEmpezar: () => void; onLeccion: (id: string) => void }) {
  if (primera) return (
    <>
      <h2>Aprende a usarla</h2>
      <div className="or-seguir"><div className="or-seguir-fila"><div><b>Haz tu primera casa</b><p>La app te dice qué tocar, paso a paso, y revisa que quede bien.</p></div><Boton onClick={onEmpezar}>Empezar</Boton></div></div>
    </>
  );
  if (!sigue) return null;
  return (
    <>
      <h2>Sigue el curso</h2>
      <div className="or-seguir"><div className="or-seguir-fila"><div><b>{sigue.titulo}</b><p>Lección {LECCIONES.indexOf(sigue) + 1} de {LECCIONES.length}. {sigue.aprendes}</p></div><Boton onClick={() => onLeccion(sigue.id)}>Abrir</Boton></div></div>
    </>
  );
}
