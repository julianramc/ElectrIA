import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleCheck, CircleX, TriangleAlert } from 'lucide-react';
import { contenido, LECCIONES, MODULOS, siguiente, type Bloque, type Ejercicio, type Leccion, type Pregunta } from '../../aprender/curso';
import type { Hecho, Marca } from '../../aprender/progreso';
import { GUIAS } from '../../guias';
import { Boton, CampoLista, ChipNorma, Selector } from '../../ui/design';
import { Figura } from './Figuras';
import './aprender.css';

/** Una lección del curso: se lee, se practica en la app, se responde y se marca cómo quedó. */

export const MARCAS: readonly { id: Marca; texto: string }[] = [{ id: 'la-se', texto: 'La sé' }, { id: 'dudosa', texto: 'Dudosa' }, { id: 'no-la-se', texto: 'No la sé' }];

/** El número y su unidad no se separan al partir el renglón. */
const junto = (t: string) => t.replace(/(\d) (?=(?:V|A|W|VA|kVA|kV|kA|mA|kW|km|m|m²|mm|lx|Ω|%|AWG)(?![\p{L}\d]))/gu, '$1\u00a0');

function Parte({ b }: { b: Bloque }) {
  switch (b.es) {
    case 'texto': return <p>{junto(b.t)}</p>;
    case 'figura': return <Figura id={b.id} pie={b.pie} valores={b.valores} />;
    case 'lista': return <dl className="cu-lista">{b.filas.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{junto(d)}</dd></div>)}</dl>;
    case 'ojo': return <p className="cu-ojo"><TriangleAlert size={20} aria-hidden="true" /><span><b>El error de siempre.</b> {junto(b.t)}</span></p>;
    case 'normas': return <div className="cu-normas">{b.refs.map((r) => <ChipNorma key={`${r.norma}${r.numeral}`} referencia={r} />)}</div>;
    case 'cuenta': return (
      <section className="cu-cuenta">
        <h3>{b.titulo}</h3>
        <dl>{b.filas.map((f) => <div key={f.que}><dt>{f.que}</dt>{f.como && <dd className="cu-como">{f.como}</dd>}<dd className="cu-da">{f.da}</dd></div>)}</dl>
        <p>{junto(b.entonces)}</p>
      </section>
    );
  }
}

const Bien = ({ si, children }: { si: boolean; children: string }) => <p className="cu-respuesta" data-bien={si || undefined} role="status">{si ? <CircleCheck size={20} aria-hidden="true" /> : <CircleX size={20} aria-hidden="true" />}<span>{children}</span></p>;

function Responder({ q, numero }: { q: Pregunta; numero: number }) {
  const [elegida, setElegida] = useState<number>(), n = q.opciones.length, orden = q.opciones.map((_, i) => (i + q.p.length + numero) % n); // para que la buena no caiga siempre en el mismo puesto
  return (
    <fieldset className="cu-pregunta">
      <legend>{numero}. {junto(q.p)}</legend>
      {orden.map((i) => <button key={i} type="button" aria-pressed={elegida === i} data-bien={elegida !== undefined && i === q.buena ? '' : undefined} data-mal={elegida === i && i !== q.buena ? '' : undefined} disabled={elegida !== undefined} onClick={() => setElegida(i)}>{q.opciones[i]}</button>)}
      {elegida !== undefined && <Bien si={elegida === q.buena}>{`${elegida === q.buena ? 'Eso es.' : `Es «${q.opciones[q.buena]}».`} ${junto(q.porque)}`}</Bien>}
      {elegida !== undefined && elegida !== q.buena && <button type="button" className="or-enlace" onClick={() => setElegida(undefined)}>Responder otra vez</button>}
    </fieldset>
  );
}

/** Una mezcla que siempre sale igual, y nunca en el orden correcto. */
export const mezclar = <X,>(xs: readonly X[]): X[] => { const n = xs.length, paso = [3, 2, 5, 7].find((k) => k < n && n % k !== 0) ?? 1; return xs.map((_, i) => xs[(i * paso + n - 1) % n]); };

function Ordenar({ e, onHecho }: { e: Extract<Ejercicio, { es: 'orden' }>; onHecho: () => void }) {
  const [van, setVan] = useState(0), [falla, setFalla] = useState<string>(), [mezcla] = useState(() => mezclar(e.pasos)), listo = van === e.pasos.length;
  const toca = (x: string) => { if (x !== e.pasos[van]) { setFalla(x); return; } setFalla(undefined); setVan(van + 1); if (van + 1 === e.pasos.length) onHecho(); };
  return (
    <div className="cu-ejercicio">
      <h3>{e.titulo}</h3>
      {van > 0 && <ol>{e.pasos.slice(0, van).map((x) => <li key={x}>{x}</li>)}</ol>}
      {!listo && <div className="cu-opciones">{mezcla.filter((x) => e.pasos.indexOf(x) >= van).map((x) => <button key={x} type="button" data-mal={falla === x ? '' : undefined} onClick={() => toca(x)}>{x}</button>)}</div>}
      {falla && <Bien si={false}>Todavía no: antes va otro paso.</Bien>}
      {listo && <Bien si>{e.bien}</Bien>}
    </div>
  );
}
function Parejas({ e, onHecho }: { e: Extract<Ejercicio, { es: 'parejas' }>; onHecho: () => void }) {
  const [puso, setPuso] = useState<Record<string, string>>({}), destinos = mezclar(e.pares.map(([, b]) => b)), llenas = e.pares.every(([a]) => puso[a]), malas = e.pares.filter(([a, b]) => puso[a] && puso[a] !== b).length;
  const pon = (a: string, v: string) => { const x = { ...puso, [a]: v }; setPuso(x); if (e.pares.every(([k, b]) => x[k] === b)) onHecho(); };
  return (
    <div className="cu-ejercicio">
      <h3>{e.titulo}</h3>
      <div className="cu-parejas">{e.pares.map(([a]) => <CampoLista key={a} etiqueta={a} valor={puso[a] ?? ''} opciones={[...(puso[a] ? [] : [['', 'Escoge'] as [string, string]]), ...destinos.map((d): [string, string] => [d, d])]} onCambio={(v) => pon(a, v)} />)}</div>
      {llenas && <Bien si={!malas}>{malas ? `${malas === 1 ? 'Hay uno que no va ahí' : `Hay ${malas} que no van ahí`}. Mira el dibujo y cámbialo.` : e.bien}</Bien>}
    </div>
  );
}

export default function LeccionCurso({ leccion: l, hecho, enCurso, onPracticar, onEjercicio, onMarca, onAbrir, onLista, onGuia }: {
  leccion: Leccion; hecho?: Hecho; /** En qué tarea va su práctica, si está empezada. */ enCurso?: number;
  onPracticar: () => void; onEjercicio: () => void; onMarca: (m: Marca) => void; onAbrir: (id: string) => void; onLista: () => void; onGuia: (id: string) => void;
}) {
  const c = contenido(l), i = LECCIONES.indexOf(l), sigue = siguiente(l.id), p = c.practica, [resueltos, setResueltos] = useState<number[]>([]), total = c.ejercicios?.length ?? 0;
  const arriba = useRef<HTMLElement>(null);
  useEffect(() => { arriba.current?.scrollIntoView?.({ block: 'start' }); }, []); // se abre desde el final de otra
  const resolvi = (k: number) => { const x = resueltos.includes(k) ? resueltos : [...resueltos, k]; setResueltos(x); if (x.length === total && !p) onEjercicio(); };
  return (
    <article ref={arriba} className="or-inicio ap-pagina cu-leccion" lang="es">
      <button type="button" className="or-accion cu-atras" onClick={onLista}><ArrowLeft size={18} aria-hidden="true" />Todas las lecciones</button>
      <p className="or-suave">{MODULOS.find((m) => m.id === l.modulo)!.nombre}, lección {i + 1} de {LECCIONES.length}</p>
      <h1>{l.titulo}</h1>
      <p className="cu-aprendes">{l.aprendes}</p>
      <div className="cu-cuerpo">{c.bloques.map((b, k) => <Parte key={k} b={b} />)}</div>
      {c.ejercicios && <section aria-label="Ejercicio"><h2>Ahora tú</h2>{c.ejercicios.map((e, k) => (e.es === 'orden' ? <Ordenar key={e.titulo} e={e} onHecho={() => resolvi(k)} /> : <Parejas key={e.titulo} e={e} onHecho={() => resolvi(k)} />))}</section>}
      {p && (
        <section className="ap-primera" aria-label="Práctica">
          <div>
            <h2>Practica en la app</h2>
            <p>{p.tareas.length === 1 ? 'Una tarea' : `${p.tareas.length} tareas`} en un proyecto de práctica. Los tuyos no se tocan.</p>
            {hecho?.practica && enCurso === undefined && <p className="ap-hecha"><Check size={18} strokeWidth={2.6} aria-hidden="true" />Ya la hiciste</p>}
          </div>
          <Boton principal={!hecho?.practica || enCurso !== undefined} onClick={onPracticar}>{enCurso !== undefined ? `Seguir en la ${enCurso + 1} de ${p.tareas.length}` : hecho?.practica ? 'Hacerla otra vez' : 'Practicar'}<ArrowRight size={18} aria-hidden="true" /></Boton>
        </section>
      )}
      <section aria-label="Preguntas"><h2>Dos preguntas</h2>{c.preguntas.map((q, k) => <Responder key={q.p} q={q} numero={k + 1} />)}</section>
      {c.guias && <section aria-label="Guías"><h2>Para la obra</h2><ul className="or-lista cu-guias">{c.guias.map((id) => <li key={id}><button type="button" onClick={() => onGuia(id)}>{GUIAS.find((g) => g.id === id)?.titulo}</button></li>)}</ul></section>}
      <section className="cu-final" aria-label="Cómo te quedó">
        <div><h2>¿Cómo te quedó?</h2><p className="or-suave">Las dudosas y las que no sabes quedan en «Para repasar».</p></div>
        <Selector etiqueta="¿Cómo te quedó?" opciones={MARCAS} valor={hecho?.marca} onCambio={onMarca} />
        <Boton principal={!!hecho?.marca || !!hecho?.practica} onClick={() => (sigue ? onAbrir(sigue.id) : onLista())}>{sigue ? `Sigue: ${sigue.titulo}` : 'Volver al curso'}<ArrowRight size={18} aria-hidden="true" /></Boton>
      </section>
    </article>
  );
}
