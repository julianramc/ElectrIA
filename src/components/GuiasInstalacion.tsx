import { Fragment, lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { InstalacionFv, NumeroInstalacion } from '../calc/fv/instalacion';
import { EMERGENCIA, GUIAS, porDefecto, QUIEN, type ContenidoGuia, type Elegido, type Guia, type NumeroGuia, type OpcionGuia, type PasoGuia } from '../guias';
import { Boton, CampoNumero, ChipNorma, Esquema, Selector, TarjetaCalculo, type DatosEsquema } from '../ui/design';

/** three.js solo se carga al abrir una guía. */
const Visor3D = lazy(() => import('./Visor3D'));

/** Guías de instalación: una lista y, al elegir una, el esquema y los pasos para chulear en el sitio.
 * No pertenecen a ningún proyecto. Lo escrito está en src/guias; aquí solo se muestra. */

interface Avance { elegido: Elegido; hechos: string[] }
const llave = (id: string) => `electria.guia.${id}`;

/** Todos los números que una guía puede pedir, con cualquier respuesta. */
const todosLosNumeros = (g: Guia): NumeroGuia[] =>
  g.numeros ? g.opciones.reduce<Elegido[]>((todas, o) => todas.flatMap((e) => o.valores.map((x) => ({ ...e, [o.id]: x.id }))), [{}]).flatMap(g.numeros) : [];

/** Lo que se dejó marcado en este equipo. Si algo guardado ya no existe en la guía, se ignora. */
function leerAvance(g: Guia): Avance {
  const nuevo = porDefecto(g);
  try {
    const v = JSON.parse(localStorage.getItem(llave(g.id)) ?? 'null') as Partial<Avance> | null;
    const elegido = Object.fromEntries(g.opciones.map((o) => [o.id, o.valores.some((x) => x.id === v?.elegido?.[o.id]) ? v!.elegido![o.id] : nuevo[o.id]]));
    // Los números se guardan como se escribieron; cuáles se piden depende de lo elegido.
    for (const n of todosLosNumeros(g)) if (typeof v?.elegido?.[n.id] === 'string') elegido[n.id] = v.elegido[n.id].slice(0, 12);
    return { elegido, hechos: Array.isArray(v?.hechos) ? v.hechos.filter((x) => typeof x === 'string') : [] };
  } catch {
    return { elegido: nuevo, hechos: [] };
  }
}

function Paso({ paso, numero, hecho, onHecho, esquema, onVer3D }: { paso: PasoGuia; numero: number; hecho: boolean; onHecho: (si: boolean) => void; esquema: DatosEsquema; onVer3D?: () => void }) {
  return (
    <li className="ed-paso" data-hecho={hecho || undefined}>
      <label className="ed-paso-titulo">
        <input type="checkbox" checked={hecho} onChange={(e) => onHecho(e.target.checked)} />
        <span>{numero}. {paso.titulo}</span>
      </label>
      <p>{paso.detalle}</p>
      {paso.cuidado && <p className="ed-cuidado">{paso.cuidado}</p>}
      {paso.resalta && <Esquema datos={esquema} resalta={paso.resalta} />}
      {paso.resalta && onVer3D && <Boton onClick={onVer3D}>Ver este paso en 3D</Boton>}
    </li>
  );
}

function Pregunta({ opcion, valor, onCambio }: { opcion: OpcionGuia; valor: string; onCambio: (v: string) => void }) {
  return (
    <div className="ed-guia-pregunta">
      <span className="ed-etiqueta">{opcion.pregunta}</span>
      <Selector etiqueta={opcion.pregunta} valor={valor} opciones={opcion.valores} onCambio={onCambio} />
      <p className="ed-nota">{opcion.valores.find((v) => v.id === valor)?.ayuda}</p>
    </div>
  );
}

const pasosDeConexion = (c: ContenidoGuia) => c.etapas.flatMap((e) => e.pasos).flatMap((p) => (p.resalta ? [{ id: p.id, titulo: p.titulo, resalta: p.resalta }] : []));

function VerGuia({ guia, numeros }: { guia: Guia; numeros?: NumeroInstalacion[] }) {
  const [avance, setAvance] = useState(() => leerAvance(guia));
  const { elegido, hechos } = avance;
  const c = useMemo(() => guia.armar(elegido), [guia, elegido]);
  const pasos = c.etapas.flatMap((e) => e.pasos);
  const listos = pasos.filter((p) => hechos.includes(p.id)).length;
  const cambiar = (a: Avance) => { setAvance(a); try { localStorage.setItem(llave(guia.id), JSON.stringify(a)); } catch { /* no se guarda */ } };
  const [vista, setVista] = useState<'3d' | 'plano'>('3d');
  const [sin3D, setSin3D] = useState(false);
  const [enVisor, setEnVisor] = useState<string | null>(null);
  const dibujo = useRef<HTMLElement>(null);
  const conexiones = useMemo(() => pasosDeConexion(c), [c]);
  // El 3D se vuelve a armar solo si cambió lo que se ve, no con cada tecla.
  const enTresD = JSON.stringify(c.montaje), montaje = useMemo(() => c.montaje, [enTresD]); // eslint-disable-line react-hooks/exhaustive-deps
  let numero = 0;
  const elegir = (id: string, v: string) => cambiar({ ...avance, elegido: { ...elegido, [id]: v } }), { calculo } = c;
  const referencias = [...c.referencias, ...(calculo?.referencias ?? [])].filter((r, i, todas) => todas.findIndex((x) => x.norma === r.norma && x.numeral === r.numeral) === i);
  return (
    <>
      <section className="ed-guia-bloque ed-guia-alto">
        <h3>Antes de empezar</h3>
        {c.aviso && <p><strong>{c.aviso}</strong></p>}
        <p>{QUIEN}</p>
        <h4>Para y llama a un electricista si:</h4>
        <ul>{c.parar.map((x) => <li key={x}>{x}</li>)}</ul>
        <p><strong>{EMERGENCIA}</strong></p>
      </section>

      {numeros && (
        <section className="ed-guia-bloque">
          <h3>Los números de tu proyecto</h3>
          <dl className="ed-guia-fallas">{numeros.map((x) => <div key={x.nombre}><dt>{x.nombre}</dt><dd>{x.valor}</dd></div>)}</dl>
          <p className="ed-nota">Salen de la página Solar. Donde la guía dé un ejemplo, usa estos.</p>
        </section>
      )}

      <section className="ed-guia-bloque">
        <h3>Lo que tienes</h3>
        {guia.opciones.filter((o) => !o.conNumeros).map((o) => <Pregunta key={o.id} opcion={o} valor={elegido[o.id]} onCambio={(v) => elegir(o.id, v)} />)}
        {c.atajo && <div className="ed-guia-atajo"><h4>{c.atajo.titulo}</h4><p>{c.atajo.texto}</p></div>}
      </section>

      {calculo && (
        <TarjetaCalculo titulo="Calcula tu circuito" principal={calculo.principal} estado={calculo.fuera ? undefined : calculo.limite?.estado} limite={calculo.limite} datos={calculo.partes} resultado={{ ...calculo, referencias: [] }}>
          {guia.opciones.filter((o) => o.conNumeros).map((o) => <Pregunta key={o.id} opcion={o} valor={elegido[o.id]} onCambio={(v) => elegir(o.id, v)} />)}
          {guia.numeros!(elegido).map((n) => (
            <div key={n.id} className="ed-guia-pregunta">
              <CampoNumero etiqueta={n.opcional ? `${n.pregunta} (si la tienes)` : n.pregunta} unidad={n.unidad} valor={elegido[n.id] ?? n.porDefecto ?? ''} onCambio={(t) => elegir(n.id, t)} />
              {n.ayuda && <p className="ed-nota">{n.ayuda}</p>}
            </div>
          ))}
        </TarjetaCalculo>
      )}

      {calculo?.fuera ? (
        <section className="ed-guia-bloque ed-guia-alto" role="status">
          <h3>Esto ya no cabe en esta guía</h3>
          <p>{calculo.fuera}</p>
          <p><strong>Llama a un electricista para hacerlo.</strong> El esquema y los pasos no se muestran, porque son para un circuito más pequeño.</p>
        </section>
      ) : (
        <>
          <section className="ed-guia-bloque ed-guia-dibujo" ref={dibujo}>
            <h3>Esquema</h3>
            {sin3D ? <p className="ed-nota">Este equipo no puede mostrar el 3D. El esquema plano dice lo mismo.</p>
              : <Selector etiqueta="Tipo de esquema" valor={vista} opciones={[{ id: '3d', texto: 'En 3D' }, { id: 'plano', texto: 'Plano' }]} onCambio={setVista} />}
            {!sin3D && vista === '3d' ? (
              <Suspense fallback={<p className="ed-nota">Cargando el 3D…</p>}>
                <Visor3D montaje={montaje} titulo={c.esquema.titulo} pasos={conexiones} paso={enVisor} onPaso={setEnVisor} onFalla={() => setSin3D(true)} />
              </Suspense>
            ) : <Esquema datos={c.esquema} />}
            <p className="ed-nota">
              {c.notaEsquema}
              {!sin3D && vista === '3d' && ' Arrastra hacia los lados para girar y junta o separa dos dedos para acercar. Los cables se dibujan más gruesos de lo que son.'}
            </p>
          </section>

          {c.previo && (
            <section className="ed-guia-bloque">
              <h3>Antes de comprar</h3>
              {c.previo.map((x) => <Fragment key={x.titulo}><h4>{x.titulo}</h4><ul>{x.puntos.map((p) => <li key={p}>{p}</li>)}</ul></Fragment>)}
            </section>
          )}

          <div className="ed-guia-listas">
            <section className="ed-guia-bloque"><h3>Materiales</h3><ul>{c.materiales.map((x) => <li key={x}>{x}</li>)}</ul></section>
            <section className="ed-guia-bloque"><h3>Herramientas</h3><ul>{c.herramientas.map((x) => <li key={x}>{x}</li>)}</ul></section>
          </div>

          <section className="ed-guia-bloque ed-guia-abierto">
            <div className="ed-guia-avance">
              <h3>Paso a paso</h3>
              <span className="ed-nota" role="status">{listos} de {pasos.length} hechos</span>
              {listos > 0 && <Boton onClick={() => cambiar({ elegido, hechos: [] })}>Empezar de nuevo</Boton>}
            </div>
            {c.etapas.map((e) => (
              <div key={e.titulo}>
                <h4>{e.titulo}</h4>
                <ol className="ed-guia-pasos">
                  {e.pasos.map((p) => (
                    <Paso key={p.id} paso={p} numero={++numero} esquema={c.esquema}
                      onVer3D={sin3D ? undefined : () => { setVista('3d'); setEnVisor(p.id); dibujo.current?.scrollIntoView?.({ behavior: 'smooth' }); }} hecho={hechos.includes(p.id)}
                      onHecho={(si) => cambiar({ elegido, hechos: si ? [...hechos, p.id] : hechos.filter((x) => x !== p.id) })} />
                  ))}
                </ol>
              </div>
            ))}
          </section>

          <section className="ed-guia-bloque">
            <h3>Si algo sale mal</h3>
            <p>Baja el breaker y mide otra vez antes de abrir cualquier cosa.</p>
            <dl className="ed-guia-fallas">{c.fallas.map((f) => <div key={f.sintoma}><dt>{f.sintoma}</dt><dd>{f.revisar}</dd></div>)}</dl>
          </section>
        </>
      )}

      <section className="ed-guia-bloque">
        <h3>De dónde sale</h3>
        <div className="ed-guia-normas">{referencias.map((r) => <ChipNorma key={`${r.norma} ${r.numeral}`} referencia={r} />)}</div>
        <p className="ed-nota">Instructivos consultados: {c.fuentes.join('; ')}. El instructivo que trae tu equipo manda sobre esta guía.</p>
        {c.salvedad && <p className="ed-nota">{c.salvedad}</p>}
      </section>
    </>
  );
}

/** `inicial`: la guía con que se abre; sin ella, la lista. `delProyecto`: la que se abre de una vez, con los números del sistema solar del proyecto. */
export default function GuiasInstalacion({ onVolver, inicial, delProyecto }: { onVolver?: () => void; inicial?: string; delProyecto?: InstalacionFv }) {
  const [abierta, setAbierta] = useState<string | null>(delProyecto?.guia ?? inicial ?? null);
  const guia = GUIAS.find((g) => g.id === abierta);
  const titulo = useRef<HTMLHeadingElement>(null);
  const id = useId();
  // Al abrir una guía o volver a la lista se empieza desde arriba, también con el lector de pantalla.
  useEffect(() => { titulo.current?.focus({ preventScroll: true }); titulo.current?.scrollIntoView?.({ block: 'end' }); }, [abierta]);
  return (
    <article className="ed-guias" lang="es" aria-labelledby={id}>
      {(guia || onVolver) && <Boton className="ed-guias-volver" onClick={() => (guia && !delProyecto ? setAbierta(null) : onVolver?.())}><ArrowLeft size={18} aria-hidden />{delProyecto ? 'Volver al proyecto' : guia ? 'Todas las guías' : 'Volver'}</Boton>}
      <h2 id={id} ref={titulo} tabIndex={-1}>{guia ? guia.titulo : 'Guías de instalación'}</h2>
      <p>{guia ? guia.resumen : 'Qué comprar, cómo se conecta y en qué orden, para quien lo va a hacer por primera vez. Funcionan sin internet.'}</p>
      {guia ? <VerGuia key={guia.id} guia={guia} numeros={delProyecto?.numeros} /> : (
        <ul className="ed-guias-lista">
          {GUIAS.map((g) => (
            <li key={g.id}><button type="button" onClick={() => setAbierta(g.id)}><strong>{g.titulo}</strong><span>{g.resumen}</span><ChevronRight size={20} aria-hidden /></button></li>
          ))}
        </ul>
      )}
    </article>
  );
}
