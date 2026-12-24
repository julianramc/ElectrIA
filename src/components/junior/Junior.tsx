import { useContext, useEffect, useId, useRef, useState } from 'react';
import { ArrowUp, Check, Settings2, Square, SquarePen, X } from 'lucide-react';
import { cita, type Buscador, type Hallazgo } from '../../consulta/buscador';
import { cargarBuscador } from '../../consulta/cargar';
import { herramientaPorNombre } from '../../consulta/herramientas';
import { nombreEje, vecinas, type RespuestaTabla } from '../../consulta/leerTablas';
import type { Pedido } from '../../consulta/leerPedido';
import { AGENTES } from '../../ia/agentes';
import type { Equipo } from '../../ia/equipo';
import type { Muestra, Sesion } from '../../ia/herramienta';
import { preguntar, type Avance, type Turno } from '../../ia/junior';
import type { Project } from '../../types';
import { AbrirNorma, Boton, numero, Sello, TarjetaCalculo } from '../../ui/design';
import type { MainView } from '../../views';
import { Cuenta } from '../Consulta';
import { PaginaOficial, tieneImagen } from '../TextoNorma';
import { ModeloLocal } from './ModeloLocal';
import { useModelo } from './useModelo';
import './junior.css';

/** El ingeniero junior: una conversación que busca en el RETIE, calcula con el motor de la app, trabaja en el proyecto abierto y enseña a usar ElectrIA.
 * El modelo corre en el equipo. Los cambios del proyecto quedan en un borrador hasta que la persona los aplica, y se deshacen con un solo paso. */

type Vista = MainView | 'settings';
interface Props {
  equipo: Equipo;
  /** Se ve; al cerrarlo la conversación sigue ahí. */
  abierto: boolean;
  /** El proyecto abierto, si se está trabajando en uno. */
  proyecto?: Project;
  onAplicar: (p: Project, resumen: string) => void;
  onAbrir: (vista: Vista, guia?: string) => void;
  onCerrar: () => void;
}

const HACIENDO: Record<string, string> = {
  buscar_retie: 'Buscando en el RETIE', tabla_retie: 'Leyendo la tabla del RETIE', definicion_retie: 'Buscando la definición', concepto: 'Buscando la explicación', leer_retie: 'Leyendo el artículo', ayuda_de_la_app: 'Buscando en la app', abrir_pantalla: 'Buscando la pantalla', guia_de_instalacion: 'Buscando la guía', ver_proyecto: 'Mirando el proyecto', ver_tablero: 'Mirando el tablero',
  buscar_circuitos: 'Mirando los circuitos', revisar_proyecto: 'Revisando el proyecto', energia_solar: 'Calculando la energía', paneles_para_consumo: 'Calculando los paneles', cuenta: 'Haciendo la cuenta'
};
const decirAvance = (a: Avance): string => {
  if (a.tipo === 'agente') return a.agente === 'charla' ? 'Pensando' : `Lo atiende ${AGENTES[a.agente].nombre.toLowerCase()}`;
  if (a.tipo === 'escribiendo') return 'Revisando la respuesta';
  return HACIENDO[a.nombre] ?? (AGENTES.proyecto.herramientas.some((h) => h.nombre === a.nombre) ? 'Preparando el cambio' : `Calculando: ${(herramientaPorNombre(a.nombre)?.titulo ?? a.nombre).toLowerCase()}`);
};

const ejemplosDe = (p?: Project): string[] => p
  ? ['¿Qué no cumple en este proyecto?', `Agrega en ${p.boards[p.boards.length - 1]?.id ?? 'el tablero'} una ducha de 5.500 W a 12 metros, a dos fases`, '¿Cuáles circuitos tienen más caída de tensión?', '¿Dónde saco la memoria de cálculo?']
  : ['¿Qué cable y breaker lleva una ducha de 5.500 W a 220 V, a 18 metros?', '¿La ducha eléctrica necesita un circuito para ella sola?', '¿Cuántos paneles necesito en Medellín para 300 kWh al mes?', '¿Dónde diseño una red aérea?'];

function Pasajes({ hallazgos, texto }: { hallazgos: Hallazgo[]; texto: string }) {
  const abrir = useContext(AbrirNorma);
  // Primero el que cita la respuesta: es el que la persona va a querer leer.
  const orden = [...hallazgos].sort((a, b) => Number(texto.includes(b.articulo.numeral)) - Number(texto.includes(a.articulo.numeral)));
  return (
    <div className="ed-junior-normas">
      {orden.slice(0, texto.includes(orden[0]?.articulo.numeral ?? '—') ? 1 : 3).map((h) => (
        <details key={h.articulo.numeral} className="ed-grupo">
          <summary><span>{cita(h.articulo)}. {h.articulo.titulo}</span></summary>
          <div>
            {/* Una tabla se lee mejor como se publicó que como texto corrido. */}
            {h.pasaje.startsWith('Tabla') && tieneImagen(h.articulo, h.pagina) ? <PaginaOficial articulo={h.articulo} pagina={h.pagina} /> : <blockquote>{h.pasaje}</blockquote>}
            <p className="ed-nota">Página {h.pagina}. {h.articulo.edicion}</p>
            <Boton onClick={abrir({ norma: `RETIE L${h.articulo.libro}`, numeral: `Artículo ${h.articulo.numeral}`, edicion: h.articulo.edicion })}>Ver el artículo completo</Boton>
          </div>
        </details>
      ))}
    </div>
  );
}

/** El resultado, corto. Al abrirlo salen los pasos, las normas y los datos para cambiarlos: en un celular la tarjeta entera taparía la respuesta. */
function FichaCalculo({ m }: { m: Extract<Muestra, { tipo: 'calculo' }> }) {
  const [abierta, setAbierta] = useState(false), { calculo: c } = m, p = c.principal;
  return (
    <div className="ed-junior-calculo">
      {!abierta && (
        <>
          <div className="ed-junior-titulo"><h4>{c.titulo}</h4>{c.estado && <Sello estado={c.estado} />}</div>
          <dl className="ed-datos">
            <div><dt>{p.etiqueta}</dt><dd><strong>{p.texto ?? (p.valor === null ? 'Sin resultado' : numero(p.valor, p.decimales ?? 2))} {p.unidad}</strong></dd></div>
            {c.datos.map((d) => <div key={d.etiqueta}><dt>{d.etiqueta}</dt><dd>{d.valor}</dd></div>)}
          </dl>
          {m.supuestos.length > 0 && <p className="ed-nota">Supuse {m.supuestos.join(', ')}.</p>}
        </>
      )}
      {abierta && (herramientaPorNombre(m.herramienta) ? <Cuenta pedido={{ herramienta: m.herramienta, datos: m.datos as Pedido['datos'] }} /> : <TarjetaCalculo titulo={c.titulo} estado={c.estado} principal={p} resultado={c.resultado}>{null}</TarjetaCalculo>)}
      <Boton aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>{abierta ? 'Ver menos' : 'Ver los pasos y las normas'}</Boton>
    </div>
  );
}

/** Una tabla del RETIE: las filas de la respuesta, marcadas entre sus vecinas, y la página como se publicó para comprobarla. */
function FichaTabla({ r }: { r: RespuestaTabla }) {
  const abrir = useContext(AbrirNorma), [libro, setLibro] = useState<Buscador>(), { tabla: t } = r;
  useEffect(() => { let sigue = true; void cargarBuscador().then((b) => { if (sigue) setLibro(b); }); return () => { sigue = false; }; }, []);
  const a = libro?.articulo(t.numeral, t.libro), filas = vecinas(r);
  return (
    <div className="ed-junior-tabla">
      <h4>Tabla {t.id}. {t.titulo}</h4>
      <div className="ed-junior-tabla-ancho" role="region" aria-label={`Tabla ${t.id}`} tabIndex={0}>
        <table>
          <thead><tr>{filas.ejes.map((e) => <th key={e.clave} scope="col">{e.nombre}{e.unidad && ` (${e.unidad})`}</th>)}{r.columnas.map((c) => <th key={c.clave} scope="col">{c.nombre}{c.unidad && ` (${c.unidad})`}</th>)}</tr></thead>
          <tbody>{filas.filas.map((f, i) => <tr key={i} data-responde={r.filas.includes(f) || undefined}>{filas.ejes.map((e) => <td key={e.clave}>{conMayuscula(nombreEje(t, f, e.clave))}</td>)}{r.columnas.map((c) => <td key={c.clave}>{f.valores[c.clave] || 'Sin valor'}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {t.notas?.map((n) => <p key={n} className="ed-nota">{n}</p>)}
      {a && (
        <details className="ed-grupo">
          <summary><span>Ver la página oficial</span></summary>
          <div>
            {t.paginas.map((p) => tieneImagen(a, p) && <PaginaOficial key={p} articulo={a} pagina={p} />)}
            <Boton onClick={abrir({ norma: `RETIE L${a.libro}`, numeral: `Artículo ${a.numeral}`, edicion: a.edicion })}>Ver el artículo completo</Boton>
          </div>
        </details>
      )}
    </div>
  );
}

function Ficha({ m, texto, onAbrir }: { m: Muestra; texto: string; onAbrir: Props['onAbrir'] }) {
  const abrir = useContext(AbrirNorma);
  switch (m.tipo) {
    case 'calculo': return <FichaCalculo m={m} />;
    case 'norma': return m.hallazgos.length ? <Pasajes hallazgos={m.hallazgos} texto={texto} /> : null;
    case 'articulo': return <div><Boton onClick={abrir({ norma: `RETIE L${m.articulo.libro}`, numeral: `Artículo ${m.articulo.numeral}`, edicion: m.articulo.edicion })}>Ver {cita(m.articulo)}</Boton></div>;
    case 'tabla': return <>{m.respuestas.map((r) => <FichaTabla key={r.tabla.id} r={r} />)}</>;
    case 'datos': return (
      <details className="ed-grupo ed-junior-datos" open={m.filas.length < 8}>
        <summary>{m.titulo}</summary>
        <div><dl className="ed-datos">{m.filas.map((f, i) => <div key={i}><dt>{f.etiqueta}</dt><dd>{f.valor}</dd></div>)}</dl>{m.nota && <p className="ed-nota">{m.nota}</p>}</div>
      </details>
    );
    case 'cambio': return null; // van juntos, abajo, con el botón que los aplica
    case 'abrir': return <div><Boton principal onClick={() => onAbrir(m.vista, m.guia)}>Abrir {m.nombre}</Boton></div>;
  }
}

/** Los renglones que empiezan con guion van juntos en una lista. */
function parrafos(texto: string): (string | string[])[] {
  const salida: (string | string[])[] = [];
  for (const l of texto.split('\n').filter(Boolean)) {
    const de = salida[salida.length - 1];
    if (!l.startsWith('- ')) salida.push(l); else if (Array.isArray(de)) de.push(l.slice(2)); else salida.push([l.slice(2)]);
  }
  return salida;
}
const conMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function Respuesta({ t, onAbrir }: { t: Turno; onAbrir: Props['onAbrir'] }) {
  return (
    <>
      <p className="ed-junior-pregunta">{t.pregunta}</p>
      <div className="ed-junior-respuesta">
        {parrafos(t.texto).map((p, i) => (typeof p === 'string' ? <p key={i}>{p}</p> : <ul key={i}>{p.map((x) => <li key={x}>{conMayuscula(x)}</li>)}</ul>))}
        {t.sinRespaldo && t.texto && <p className="ed-nota">Esto lo dice el modelo de memoria: no viene de la norma ni de un cálculo.</p>}
        {t.pasos.some((p) => p.herramienta === 'concepto') && <p className="ed-nota">Explicación de la app: no viene del RETIE.</p>}
        {t.muestras.map((m, i) => <Ficha key={i} m={m} texto={t.texto} onAbrir={onAbrir} />)}
      </div>
    </>
  );
}

export default function Junior({ equipo, abierto, proyecto, onAplicar, onAbrir, onCerrar }: Props) {
  const id = useId(), uso = useModelo(equipo);
  const [turnos, setTurnos] = useState<Turno[]>([]), [texto, setTexto] = useState(''), [preguntando, setPreguntando] = useState<string>(), [avance, setAvance] = useState<string>();
  const [cambios, setCambios] = useState<string[]>([]), [aviso, setAviso] = useState<string>(), [viendoModelo, setViendoModelo] = useState(false);
  const sesion = useRef<Sesion>({ cambios: [], buscador: cargarBuscador }), parar = useRef<AbortController>(), final = useRef<HTMLDivElement>(null), ultima = useRef<HTMLDivElement>(null), campo = useRef<HTMLTextAreaElement>(null);
  const hayModelo = !!uso.elegido, { prender } = uso;

  // El borrador parte del proyecto como estaba. Si la persona lo cambia por su lado, aplicarlo borraría ese trabajo: se descarta y se dice.
  useEffect(() => {
    const s = sesion.current;
    if (s.proyecto === proyecto) return;
    if (s.borrador) setAviso('El proyecto cambió, así que descarté lo que tenía sin aplicar. Pídemelo otra vez.');
    sesion.current = { ...s, proyecto, borrador: undefined, cambios: [] };
    setCambios([]);
  }, [proyecto]);

  // El modelo tarda unos segundos en cargar: se enciende al abrir, para que la primera pregunta no espere.
  useEffect(() => { if (abierto && hayModelo) void prender(); }, [abierto, hayModelo, prender]);
  useEffect(() => { if (abierto && hayModelo && !viendoModelo && window.matchMedia?.('(pointer: fine)').matches) campo.current?.focus(); }, [abierto, hayModelo, viendoModelo]);
  // Al preguntar se baja al final; al llegar la respuesta queda arriba la pregunta, para leerla desde el principio.
  useEffect(() => { if (preguntando) final.current?.scrollIntoView?.({ block: 'end' }); }, [preguntando]);
  useEffect(() => { ultima.current?.scrollIntoView?.({ block: 'start' }); }, [turnos.length]);
  useEffect(() => () => parar.current?.abort(), []);

  const enviar = async (q: string) => {
    const limpio = q.trim();
    if (!limpio || preguntando) return;
    setTexto(''); setPreguntando(limpio); setAviso(undefined); setAvance(uso.motor ? 'Leyendo la pregunta' : 'Encendiendo el modelo');
    const control = (parar.current = new AbortController());
    try {
      const motor = await prender();
      if (!motor) { setTexto(limpio); return; }
      setAvance('Leyendo la pregunta');
      const t = await preguntar(limpio, sesion.current, turnos, motor, { senal: control.signal, alAvanzar: (a) => setAvance(decirAvance(a)) });
      setTurnos((ts) => [...ts, t]);
      setCambios([...sesion.current.cambios]);
    } catch (e) {
      setTexto(limpio);
      if (!control.signal.aborted) setAviso(`No pude responder. ${e instanceof Error ? e.message : ''}`.trim());
    } finally { setPreguntando(undefined); setAvance(undefined); }
  };
  const soltar = () => { sesion.current = { ...sesion.current, borrador: undefined, cambios: [] }; setCambios([]); };
  const aplicar = () => {
    const b = sesion.current.borrador;
    if (!b) return;
    const n = cambios.length;
    // El proyecto que llegue después de aplicar es este mismo: no es un cambio por fuera.
    sesion.current = { ...sesion.current, proyecto: b, borrador: undefined, cambios: [] };
    setCambios([]);
    onAplicar(b, `${n} ${n === 1 ? 'cambio aplicado' : 'cambios aplicados'} por el ingeniero junior`);
    setAviso(`${n === 1 ? 'Cambio aplicado' : 'Cambios aplicados'}. Si no era eso, deshazlo con la flecha de arriba.`);
  };
  const empezar = () => { parar.current?.abort(); soltar(); setTurnos([]); setAviso(undefined); setTexto(''); };

  const enModelo = viendoModelo || (!!uso.estado && !hayModelo);
  return (
    <aside className="ed-junior" aria-labelledby={id} hidden={!abierto} onKeyDown={(e) => { if (e.key === 'Escape') onCerrar(); }}>
      <header>
        <h2 id={id}>Ingeniero junior</h2>
        {hayModelo && turnos.length > 0 && !enModelo && <button type="button" onClick={empezar} aria-label="Empezar otra conversación" title="Empezar otra conversación"><SquarePen size={20} aria-hidden="true" /></button>}
        {hayModelo && <button type="button" aria-pressed={viendoModelo} onClick={() => setViendoModelo((v) => !v)} aria-label="Modelo de IA" title="Modelo de IA"><Settings2 size={20} aria-hidden="true" /></button>}
        <button type="button" onClick={onCerrar} aria-label="Cerrar" title="Cerrar"><X size={20} aria-hidden="true" /></button>
      </header>
      <div className="ed-junior-cuerpo">
        {enModelo || !uso.estado ? <ModeloLocal equipo={equipo} uso={uso} /> : (
          <>
            {!turnos.length && !preguntando && (
              <div className="ed-junior-inicio">
                <p>Busco en el RETIE, hago las cuentas con los cálculos de la app{proyecto ? ', trabajo en tu proyecto' : ''} y te digo dónde queda cada función.</p>
                <ul>{ejemplosDe(proyecto).map((q) => <li key={q}><Boton onClick={() => void enviar(q)}>{q}</Boton></li>)}</ul>
                <p className="ed-nota">Puede equivocarse: revisa la norma y los pasos de la tarjeta antes de usarlo en obra.</p>
              </div>
            )}
            <div className="ed-junior-turnos" role="log" aria-label="Conversación">
              {turnos.map((t, i) => <div key={i} ref={i === turnos.length - 1 ? ultima : undefined} className="ed-junior-turno"><Respuesta t={t} onAbrir={onAbrir} /></div>)}
            </div>
            {preguntando && <><p className="ed-junior-pregunta">{preguntando}</p><p className="ed-junior-avance" role="status">{avance}…</p></>}
            {cambios.length > 0 && !preguntando && (
              <section className="ed-junior-borrador" aria-label="Cambios sin aplicar">
                <h3>{cambios.length === 1 ? 'Un cambio sin aplicar' : `${cambios.length} cambios sin aplicar`}</h3>
                <ul>{cambios.map((c, i) => <li key={i}>{c[0].toUpperCase() + c.slice(1)}.</li>)}</ul>
                <div className="ed-ia-botones"><Boton principal onClick={aplicar}><Check size={18} aria-hidden="true" /> Aplicar al proyecto</Boton><Boton onClick={soltar}>Descartar</Boton></div>
              </section>
            )}
            {aviso && <p className="ed-aviso" role="status">{aviso}</p>}
            {uso.error && <p className="ed-aviso" role="alert">{uso.error}</p>}
            <div ref={final} />
          </>
        )}
      </div>
      {!enModelo && uso.estado && (
        <form onSubmit={(e) => { e.preventDefault(); void enviar(texto); }}>
          <textarea ref={campo} rows={1} aria-label="Tu pregunta" placeholder={uso.encendiendo ? 'Encendiendo el modelo…' : 'Pregunta o pide algo'} value={texto} enterKeyHint="send" onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void enviar(texto); } }} />
          {preguntando ? <button type="button" onClick={() => parar.current?.abort()} aria-label="Parar"><Square size={18} aria-hidden="true" /></button> : <button type="submit" disabled={!texto.trim()} aria-label="Enviar"><ArrowUp size={20} aria-hidden="true" /></button>}
        </form>
      )}
    </aside>
  );
}
