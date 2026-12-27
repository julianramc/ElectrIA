import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { cita, type Articulo, type Buscador, type Hallazgo } from '../consulta/buscador';
import { camposDe, correrConTextos, nombrarSupuesto, textosIniciales, type Campo, type Textos } from '../consulta/campos';
import { cargarBuscador } from '../consulta/cargar';
import { herramientaPorNombre } from '../consulta/herramientas';
import { leerPedido, type Pedido } from '../consulta/leerPedido';
import { Boton, CampoLista, CampoNumero, PanelLateral, TarjetaCalculo } from '../ui/design';
import { Marcado, PaginaOficial, TextoArticulo, tieneImagen } from './TextoNorma';

/** Preguntar como en la obra. Si la pregunta es una cuenta, la hace el motor; si es de la norma, sale el párrafo del RETIE con su cita.
 * No hay un modelo redactando: lo que se lee es el texto de la norma y lo que se calcula sale de src/calc/co. */

const EJEMPLOS = [
  '¿Cuánta caída de tensión se permite en la acometida?', 'Caída de tensión con 20 A a 30 m en 12 AWG a 120 V', '¿La ducha eléctrica necesita un circuito para ella sola?', '¿Qué protección lleva un motor de 5 hp a 220 V?',
  '¿Cada cuánto hay que revisar la puesta a tierra?'
];
const FUERA = 'La NTC 2050 y las normas de EPM no se pueden incluir en la app, así que aquí no se buscan.';

const enLista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

function Entrada({ campo, valor, onCambio }: { campo: Campo; valor: string; onCambio: (v: string) => void }) {
  if (campo.opciones) return <CampoLista etiqueta={campo.etiqueta} valor={valor} opciones={valor ? campo.opciones : [['', 'Escoge'], ...campo.opciones]} onCambio={onCambio} />;
  return <CampoNumero etiqueta={campo.etiqueta} unidad={campo.unidad} valor={valor} onCambio={onCambio} />;
}

/** Una cuenta con sus datos a la vista, que se pueden cambiar. También la usa el ingeniero junior. */
export function Cuenta({ pedido }: { pedido: Pedido }) {
  const h = herramientaPorNombre(pedido.herramienta)!;
  const campos = useMemo(() => camposDe(h), [h]);
  const [textos, setTextos] = useState<Textos>(() => textosIniciales(campos, pedido.datos));
  const { calculo, faltan } = correrConTextos(h, campos, textos);
  // Lo que la persona dijo o falta va a la vista; lo que se supuso, junto y con nombre.
  const dichos = campos.filter((c) => c.clave in pedido.datos || c.supuesto === undefined), supuestos = campos.filter((c) => !dichos.includes(c));
  const texto = (c: Campo) => c.opciones?.find(([v]) => v === textos[c.clave])?.[1] ?? `${textos[c.clave]} ${c.unidad}`.trim();
  const supuesto = (c: Campo) => nombrarSupuesto(c, textos[c.clave], texto(c));
  const poner = (c: Campo) => <Entrada key={c.clave} campo={c} valor={textos[c.clave]} onCambio={(v) => setTextos((t) => ({ ...t, [c.clave]: v }))} />;
  return (
    <>
    <TarjetaCalculo titulo={h.titulo} estado={calculo?.estado} principal={calculo?.principal ?? { etiqueta: 'Resultado', valor: null, unidad: '' }}
      resultado={calculo?.resultado ?? { pasos: [], referencias: [], advertencias: [`Para calcularlo falta: ${faltan!.join(', ').toLowerCase()}.`] }}>
      {dichos.map(poner)}
      {supuestos.length > 0 && (
        <>
          <p className="ed-nota">Supuse {enLista(supuestos.map(supuesto))}.</p>
          <details className="ed-grupo"><summary>Cambiar lo que supuse</summary><div>{supuestos.map(poner)}</div></details>
        </>
      )}
    </TarjetaCalculo>
    {calculo && calculo.principal.valor !== null && calculo.datos.length > 0 && <dl className="ed-datos">{calculo.datos.map((d) => <div key={d.etiqueta}><dt>{d.etiqueta}</dt><dd>{d.valor}</dd></div>)}</dl>}
    </>
  );
}

/** Un párrafo de la norma. Una tabla se lee en la página publicada; su texto corrido queda plegado, para copiarlo o para un lector de pantalla. */
function Pasaje({ articulo, pasaje, pagina, pregunta, buscador, otraPagina = true, primera }: { articulo: Articulo; pasaje: string; pagina: number; pregunta: string; buscador: Buscador; /** false: la misma página del párrafo de arriba. */ otraPagina?: boolean; primera?: boolean }) {
  const marcado = <Marcado texto={pasaje} pregunta={pregunta} buscador={buscador} />;
  const dibujo = /^(?:Tabla|Figura) \d/m.test(pasaje) && tieneImagen(articulo, pagina), tabla = dibujo && pasaje.startsWith('Tabla');
  return (
    <>
      <blockquote>
        {!primera && otraPagina && <span className="ed-nota">Página {pagina}</span>}
        {tabla ? <Marcado texto={pasaje.split('\n')[0]} pregunta={pregunta} buscador={buscador} /> : marcado}
      </blockquote>
      {dibujo && otraPagina && <PaginaOficial articulo={articulo} pagina={pagina} />}
      {tabla && <details className="ed-grupo"><summary>Ver la tabla como texto</summary><blockquote>{marcado}</blockquote></details>}
    </>
  );
}

export function Respuesta({ hallazgo, pregunta, buscador, onVer }: { hallazgo: Hallazgo; pregunta: string; buscador: Buscador; onVer: () => void }) {
  const { articulo, pagina, pasaje, ademas } = hallazgo, id = useId(), comun = { articulo, pregunta, buscador };
  return (
    <article className="ed-respuesta" aria-labelledby={id}>
      <h3 id={id}>{articulo.titulo}</h3>
      <p className="ed-nota">{cita(articulo)}, página {pagina}. {articulo.edicion}</p>
      <Pasaje {...comun} pasaje={pasaje} pagina={pagina} primera />
      {ademas && <Pasaje {...comun} {...ademas} otraPagina={ademas.pagina !== pagina} />}
      <Boton onClick={onVer}>Ver el artículo completo</Boton>
    </article>
  );
}

export default function Consulta({ onVolver }: { onVolver?: () => void }) {
  const id = useId();
  const [texto, setTexto] = useState('');
  const [pregunta, setPregunta] = useState('');
  const [buscador, setBuscador] = useState<Buscador>();
  const [error, setError] = useState(false);
  const [viendo, setViendo] = useState<Hallazgo>();
  const [abierto, setAbierto] = useState(false);
  const respuesta = useRef<HTMLElement>(null), formulario = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let vivo = true;
    // Se carga al entrar para que la primera respuesta salga de una vez.
    cargarBuscador().then((b) => vivo && setBuscador(b)).catch(() => vivo && setError(true));
    return () => { vivo = false; };
  }, []);
  const pedido = useMemo(() => leerPedido(pregunta), [pregunta]);
  const hallazgos = useMemo(() => (buscador && pregunta ? buscador.buscar(pregunta, 3) : []), [buscador, pregunta]);
  const preguntar = (q: string) => {
    const limpio = q.trim();
    setTexto(limpio); setPregunta(limpio);
    // La pregunta queda arriba y la respuesta debajo, a la vista las dos.
    if (limpio) requestAnimationFrame(() => { respuesta.current?.focus({ preventScroll: true }); formulario.current?.scrollIntoView?.({ block: 'start' }); });
  };
  const ver = (h: Hallazgo) => { setViendo(h); setAbierto(true); };
  const [primero, ...otros] = hallazgos;
  // Sin nada que alcance, no se da una respuesta, pero sí los artículos más cercanos: a veces el que sirve está ahí.
  const cercanos = useMemo(() => (buscador && pregunta && !pedido && !hallazgos.length ? buscador.buscar(pregunta, 3, true) : []), [buscador, pregunta, pedido, hallazgos]);
  const lista = (hs: Hallazgo[]) => (
    <ul className="ed-consulta-otros">
      {hs.map((h) => <li key={cita(h.articulo)}><button type="button" onClick={() => ver(h)}><strong>{h.articulo.titulo}</strong><span>{cita(h.articulo)}, página {h.pagina}</span></button></li>)}
    </ul>
  );
  // En una cuenta, la norma acompaña solo si de verdad habla de eso.
  const conNorma = primero && (!pedido || primero.seguro);

  return (
    <div className="ed-consulta">
      {onVolver && <Boton className="ed-consulta-volver" onClick={onVolver}><ArrowLeft size={18} aria-hidden="true" /> Volver</Boton>}
      <h2>Pregunta como en la obra</h2>
      <p>Busca en el RETIE y hace cuentas, sin internet. Cada respuesta trae su norma.</p>
      <form ref={formulario} className="ed-consulta-pregunta" onSubmit={(e) => { e.preventDefault(); preguntar(texto); }}>
        <label htmlFor={id} className="ed-etiqueta">Tu pregunta</label>
        <textarea id={id} rows={2} enterKeyHint="search" value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); preguntar(texto); } }} />
        <Boton principal type="submit">Preguntar</Boton>
      </form>
      {error && <p role="alert">No se pudo abrir el texto del RETIE en este equipo. Las cuentas sí funcionan.</p>}
      {!pregunta && (
        <section aria-labelledby={`${id}-ej`}>
          <h3 id={`${id}-ej`}>Por ejemplo</h3>
          <ul className="ed-consulta-ejemplos">{EJEMPLOS.map((q) => <li key={q}><Boton onClick={() => preguntar(q)}>{q}</Boton></li>)}</ul>
        </section>
      )}
      {pregunta && (
        <section ref={respuesta} tabIndex={-1} className="ed-consulta-respuesta" aria-label="Respuesta">
          {pedido && <Cuenta key={pregunta} pedido={pedido} />}
          {!buscador && !error && !pedido && <p role="status">Buscando en el RETIE…</p>}
          {conNorma && buscador && (
            <>
              {pedido && <h3>En el RETIE</h3>}
              {!primero.seguro && <p className="ed-aviso">Puede que el RETIE no hable de esto. Es lo más parecido que encontré.</p>}
              <Respuesta hallazgo={primero} pregunta={pregunta} buscador={buscador} onVer={() => ver(primero)} />
              {!pedido && otros.length > 0 && (
                <>
                  <h3>También puede ser</h3>
                  {lista(otros)}
                </>
              )}
            </>
          )}
          {buscador && !primero && !pedido && <p className="ed-aviso">No encontré eso en el RETIE. Prueba con otras palabras. {FUERA}</p>}
          {cercanos.length > 0 && <><h3>Lo más cercano</h3><p>Puede que ninguno hable de lo que preguntas.</p>{lista(cercanos)}</>}
          {buscador && primero && !primero.seguro && !pedido && <p className="ed-nota">{FUERA}</p>}
        </section>
      )}
      <PanelLateral titulo={viendo ? cita(viendo.articulo) : ''} abierto={abierto} onCerrar={() => setAbierto(false)}>
        {viendo && <TextoArticulo articulo={viendo.articulo} pregunta={pregunta} pasaje={viendo.pasaje} buscador={buscador} />}
      </PanelLateral>
    </div>
  );
}
