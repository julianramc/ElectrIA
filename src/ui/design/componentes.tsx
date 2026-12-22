import { useId, useState, type ReactNode } from 'react';
import type { Estado, Ref, Resultado } from '../../calc/resultado';

/** Número como se escribe en Colombia: 1.234,5. */
export const numero = (n: number, decimales = 2) =>
  n.toLocaleString('es-CO', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

const SELLO: Record<Estado, { texto: string; trazo: string }> = {
  cumple: { texto: 'Cumple', trazo: 'M3 8.5 6.5 12 13 4.5' },
  revisar: { texto: 'Revisar', trazo: 'M8 3v6.5M8 12.5v.5' },
  'no-cumple': { texto: 'No cumple', trazo: 'M4 4l8 8M12 4l-8 8' }
};

/** El veredicto, con palabra e ícono: nunca depende solo del color. */
export function Sello({ estado }: { estado: Estado }) {
  const s = SELLO[estado];
  return (
    <span className="ed-sello" data-estado={estado}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d={s.trazo} /></svg>
      {s.texto}
    </span>
  );
}

/** Cita de una norma. Con onAbrir es un botón que lleva al artículo. */
export function ChipNorma({ referencia, onAbrir }: { referencia: Ref; onAbrir?: (r: Ref) => void }) {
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
  principal: { etiqueta: string; valor: number | null; unidad: string; decimales?: number };
  /** Sin estado no se muestra sello: hay cálculos que no se comparan con una norma. */
  estado?: Estado;
  limite?: Limite;
  resultado: Pick<Resultado<unknown>, 'pasos' | 'advertencias' | 'referencias'>;
  onAbrirNorma?: (r: Ref) => void;
}

/** Entradas a la izquierda, resultado a la derecha y al pie de dónde sale. Solo muestra: el cálculo llega hecho. */
export function TarjetaCalculo({ titulo, children, principal, estado, limite, resultado, onAbrirNorma }: TarjetaCalculoProps) {
  const id = useId();
  const { valor, unidad, decimales } = principal;
  const hay = valor !== null && Number.isFinite(valor);
  // El destello marca un valor que cambió; no sale al abrir la tarjeta.
  const [visto, setVisto] = useState(valor);
  const [cambios, setCambios] = useState(0);
  if (!Object.is(visto, valor)) { setVisto(valor); setCambios(cambios + 1); }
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
              ? <span key={cambios} className={cambios ? 'ed-destello' : undefined}>{numero(valor, decimales)} <small>{unidad}</small></span>
              : <span className="ed-sin-dato">Faltan datos</span>}
          </output>
          {hay && limite && <MedidorLimite {...limite} />}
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

/** Campo numérico con su unidad, para las entradas de una tarjeta. Entrega el texto tal cual se escribe. */
export function CampoNumero({ etiqueta, unidad, valor, onCambio }: { etiqueta: string; unidad: string; valor: string; onCambio: (v: string) => void }) {
  return (
    <label className="ed-campo">
      <span className="ed-etiqueta">{etiqueta}</span>
      <span className="ed-campo-caja">
        <input className="ed-numero" inputMode="decimal" value={valor} onChange={(e) => onCambio(e.target.value)} />
        <span aria-hidden="true">{unidad}</span>
      </span>
    </label>
  );
}
