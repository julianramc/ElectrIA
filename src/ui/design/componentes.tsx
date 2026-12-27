import { createContext, useContext, useEffect, useId, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { leerNumero, numeroEs } from '../../calc/numeroEs';
import type { Estado, Ref, Resultado } from '../../calc/resultado';
import { useCambios } from './movimiento';

/** Número como se escribe en Colombia: 1.234,5. */
export const numero = (n: number, decimales = 2) => numeroEs(n, decimales, true);

export { leerNumero };

function Cifra({ c }: { c: string }) {
  const cambios = useCambios(c);
  return <span key={cambios} className={cambios ? 'ed-destello' : undefined}>{c}</span>;
}

/** Un número en el que solo se mueven las cifras que cambiaron: suben si creció y bajan si disminuyó.
 * Nunca muestra valores intermedios. */
function Cifras({ valor, decimales }: { valor: number; decimales?: number }) {
  const antes = useRef(valor);
  const sentido = useRef(1);
  if (antes.current !== valor) { sentido.current = valor > antes.current ? 1 : -1; antes.current = valor; }
  const texto = [...numero(valor, decimales)];
  // La clave cuenta desde la derecha: 9,50 → 10,50 conserva los decimales quietos.
  return <span style={{ '--ed-sentido': sentido.current } as CSSProperties}>{texto.map((c, i) => <Cifra key={texto.length - i} c={c} />)}</span>;
}

const SELLO: Record<Estado, { texto: string; trazo: string }> = {
  cumple: { texto: 'Cumple', trazo: 'M3 8.5 6.5 12 13 4.5' },
  revisar: { texto: 'Revisar', trazo: 'M8 3v6.5M8 12.5v.5' },
  'no-cumple': { texto: 'No cumple', trazo: 'M4 4l8 8M12 4l-8 8' }
};

/** El veredicto, con palabra e ícono: nunca depende solo del color. */
export function Sello({ estado }: { estado: Estado }) {
  const s = SELLO[estado];
  const cambios = useCambios(estado);
  return (
    <span key={cambios} className={cambios ? 'ed-sello ed-sello-cae' : 'ed-sello'} data-estado={estado}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d={s.trazo} pathLength={1} /></svg>
      {s.texto}
    </span>
  );
}

/** Dice que lo que sigue usa otra norma que la del proyecto, y para qué sirve aquí. */
export function EtiquetaCriterio({ etiqueta, nota }: { etiqueta: string; nota: string }) {
  return (
    <div className="ed-criterio" role="note" lang="es">
      <span className="ed-criterio-marca">{etiqueta}</span>
      <p>{nota}</p>
    </div>
  );
}

/** Lo pone la app: dada una cita, devuelve cómo abrir su texto, o undefined si la app no lo trae. */
export const AbrirNorma = createContext<(r: Ref) => (() => void) | undefined>(() => undefined);

/** Cita de una norma. Es un botón que lleva al artículo cuando la app trae su texto, o cuando recibe onAbrir. */
export function ChipNorma({ referencia, onAbrir: propio }: { referencia: Ref; onAbrir?: (r: Ref) => void }) {
  const deLaApp = useContext(AbrirNorma)(referencia), onAbrir = propio ?? deLaApp;
  const texto = `${referencia.norma} · ${referencia.numeral}`;
  if (!onAbrir) return <span className="ed-chip" title={referencia.edicion}>{texto}</span>;
  return (
    <button type="button" className="ed-chip" title={referencia.edicion} aria-label={`Abrir ${texto}`} onClick={() => onAbrir(referencia)}>
      {texto}
    </button>
  );
}

export interface Limite {
  etiqueta: string;
  valor: number;
  limite: number;
  unidad: string;
  estado: Estado;
  /** 'maximo' (por defecto): no pasar del límite, como la caída de tensión. 'minimo': no bajar de él, como el factor de potencia. */
  tipo?: 'maximo' | 'minimo';
  decimales?: number;
}

/** El valor contra la línea del límite de la norma. */
export function MedidorLimite({ etiqueta, valor, limite, unidad, estado, tipo = 'maximo', decimales = 2 }: Limite) {
  const id = useId();
  const valido = Number.isFinite(valor) && Number.isFinite(limite);
  // La escala deja ver la línea del límite y lo que se pase de ella.
  const escala = Math.max(limite * 1.25, valor * 1.05);
  const pct = (n: number) => (valido && escala > 0 ? Math.min(100, Math.max(0, (n / escala) * 100)) : 0);
  const conUnidad = (n: number) => `${numero(n, decimales)} ${unidad}`;
  const textoLimite = Number.isFinite(limite) ? `${tipo === 'maximo' ? 'Máximo' : 'Mínimo'} ${conUnidad(limite)}` : 'Sin límite cargado';
  const textoValor = Number.isFinite(valor) ? conUnidad(valor) : 'Sin dato';
  return (
    <div className="ed-medidor" data-estado={valido ? estado : undefined}>
      <div className="ed-medidor-textos">
        <span id={id}>{etiqueta}</span>
        <span className="ed-numero">{textoValor}</span>
      </div>
      <div className="ed-medidor-barra" role="img" aria-labelledby={id} aria-description={`${textoValor}. ${textoLimite}. ${valido ? SELLO[estado].texto : 'Sin verificar'}`}>
        <span className="ed-medidor-valor" style={{ width: `${pct(valor)}%` }} />
        {valido && <span className="ed-medidor-limite" style={{ left: `${pct(limite)}%` }} />}
      </div>
      <span className="ed-medidor-pie ed-numero">{textoLimite}</span>
    </div>
  );
}

export interface TarjetaCalculoProps {
  titulo: string;
  /** Los campos de entrada (CampoNumero o lo que pida el cálculo). */
  children: ReactNode;
  /** El número que se busca. null: faltan datos. */
  principal: { etiqueta: string; valor: number | null; unidad: string; decimales?: number; /** En vez del número, cuando el resultado es un nombre: un calibre, una tubería. */ texto?: string };
  /** Sin estado no se muestra sello: hay cálculos que no se comparan con una norma. */
  estado?: Estado;
  limite?: Limite | readonly Limite[];
  /** Lo demás que salió del cálculo, bajo el principal. */
  datos?: readonly { nombre: string; valor: string }[];
  resultado: Pick<Resultado<unknown>, 'pasos' | 'advertencias' | 'referencias'>;
  onAbrirNorma?: (r: Ref) => void;
}

/** Entradas a la izquierda, resultado a la derecha y al pie de dónde sale. Solo muestra: el cálculo llega hecho. */
export function TarjetaCalculo({ titulo, children, principal, estado, limite, datos = [], resultado, onAbrirNorma }: TarjetaCalculoProps) {
  const id = useId();
  const { valor, unidad, decimales, texto } = principal;
  const hay = valor !== null && Number.isFinite(valor);
  return (
    <section className="ed-tarjeta" aria-labelledby={id}>
      <header className="ed-tarjeta-titulo">
        <h3 id={id}>{titulo}</h3>
        {hay && estado && <Sello estado={estado} />}
      </header>
      <div className="ed-tarjeta-cuerpo">
        <div className="ed-tarjeta-entradas">{children}</div>
        <div className="ed-tarjeta-resultado">
          <span className="ed-etiqueta">{principal.etiqueta}</span>
          <output className="ed-principal">
            {hay
              ? <>{texto ?? <Cifras valor={valor} decimales={decimales} />} <small>{unidad}</small></>
              : <span className="ed-sin-dato">Faltan datos</span>}
          </output>
          {hay && limite && (Array.isArray(limite) ? limite as readonly Limite[] : [limite as Limite]).map((x) => <MedidorLimite key={x.etiqueta} {...x} />)}
          {hay && datos.length > 0 && <dl className="ed-datos">{datos.map((x) => <div key={x.nombre}><dt>{x.nombre}</dt><dd>{x.valor}</dd></div>)}</dl>}
        </div>
      </div>
      {resultado.advertencias.length > 0 && (
        <ul className="ed-advertencias">{resultado.advertencias.map((a) => <li key={a}>{a}</li>)}</ul>
      )}
      {resultado.pasos.length > 0 && (
        <details className="ed-pasos">
          <summary>Ver los pasos</summary>
          <ol>
            {resultado.pasos.map((p, i) => (
              <li key={i}>
                <span>{p.nombre}</span>
                <code>{p.formula}</code>
                {p.sustitucion && <code>{p.sustitucion}</code>}
                <code className="ed-paso-valor">= {numero(p.valor)} {p.unidad}</code>
              </li>
            ))}
          </ol>
        </details>
      )}
      {resultado.referencias.length > 0 && (
        <footer className="ed-tarjeta-normas">
          {resultado.referencias.map((r) => <ChipNorma key={`${r.norma} ${r.numeral}`} referencia={r} onAbrir={onAbrirNorma} />)}
        </footer>
      )}
    </section>
  );
}

/** Campo numérico con su unidad, para las entradas de una tarjeta. Entrega el texto tal cual se escribe (leerNumero lo convierte). */
export function CampoNumero({ etiqueta, unidad, valor, onCambio }: { etiqueta: string; unidad: string; valor: string; onCambio: (v: string) => void }) {
  const id = useId();
  const mal = valor.trim() !== '' && Number.isNaN(leerNumero(valor));
  return (
    <label className="ed-campo">
      <span className="ed-etiqueta">{etiqueta}</span>
      <span className="ed-campo-caja">
        <input className="ed-numero" inputMode="decimal" value={valor} aria-invalid={mal || undefined} aria-describedby={mal ? id : undefined} onChange={(e) => onCambio(e.target.value)} />
        <span aria-hidden="true">{unidad}</span>
      </span>
      {mal && <span id={id} className="ed-campo-error">Usa coma para los decimales y no pongas puntos de miles: 1234,5</span>}
    </label>
  );
}

export function Boton({ principal, className, ...resto }: ButtonHTMLAttributes<HTMLButtonElement> & { principal?: boolean }) {
  return <button type="button" className={`ed-boton${principal ? ' ed-boton-principal' : ''}${className ? ` ${className}` : ''}`} {...resto} />;
}

/** Elegir una entre pocas opciones. onCambio trae el punto de la pantalla donde está la opción elegida. */
export function Selector<T extends string>({ etiqueta, opciones, valor, onCambio }: { etiqueta: string; opciones: readonly { id: T; texto: string }[]; /** Vacío mientras nadie ha escogido. */ valor: T | undefined; onCambio: (v: T, x: number, y: number) => void }) {
  const nombre = useId();
  const i = opciones.findIndex((o) => o.id === valor);
  return (
    <div className="ed-selector" role="radiogroup" aria-label={etiqueta} style={{ '--ed-n': opciones.length, '--ed-i': i } as CSSProperties}>
      {i >= 0 && <span className="ed-selector-marca" aria-hidden="true" />}
      {opciones.map((o) => (
        <label key={o.id}>
          <input type="radio" name={nombre} checked={o.id === valor} onChange={(e) => {
            const c = e.target.parentElement!.getBoundingClientRect();
            onCambio(o.id, c.left + c.width / 2, c.top + c.height / 2);
          }} />
          <span>{o.texto}</span>
        </label>
      ))}
    </div>
  );
}

/** Panel que se abre encima sin salir del cálculo: a la derecha en PC, desde abajo en el celular.
 * Se cierra con Escape, con el botón o tocando afuera, y devuelve el foco a donde estaba. */
export function PanelLateral({ titulo, abierto, onCerrar, children }: { titulo: string; abierto: boolean; onCerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  return (
    <dialog ref={ref} className="ed-panel" aria-labelledby={id} onClose={onCerrar} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="ed-panel-contenido">
        <header><h2 id={id}>{titulo}</h2><Boton onClick={() => ref.current!.close()}>Cerrar</Boton></header>
        {children}
      </div>
    </dialog>
  );
}
