import { useId, useState } from 'react';
import { MESES } from '../../util/meses';
import { numero } from './componentes';

/** Paso redondo (1, 2 o 5 por una potencia de 10) para que la escala tenga dos o tres líneas. */
export function escalaDe(max: number): number[] {
  if (!(max > 0)) return [0];
  const bruto = max / 2, base = 10 ** Math.floor(Math.log10(bruto));
  const paso = Math.max(...[1, 2, 5].map((k) => k * base).filter((k) => k <= bruto));
  return Array.from({ length: Math.floor(max / paso) + 1 }, (_, i) => i * paso);
}

/** Doce valores, uno por mes. El mes señalado (con el dedo, el ratón o el teclado) se lee arriba; de entrada, el mayor. */
export function BarrasMes({ titulo, valores, unidad, decimales = 0 }: { titulo: string; valores: readonly number[]; unidad: string; decimales?: number }) {
  const id = useId();
  const max = Math.max(...valores, 0), mayor = valores.indexOf(max);
  const [mes, setMes] = useState<number | null>(null);
  const visto = mes ?? mayor;
  const lineas = escalaDe(max);
  const pct = (v: number) => (max > 0 ? (v / max) * 100 : 0);
  return (
    <figure className="ed-barras" aria-labelledby={id}>
      <figcaption>
        <span id={id} className="ed-etiqueta">{titulo}</span>
        <span className="ed-barras-lectura" aria-live="polite">{MESES[visto]}: <b className="ed-numero">{numero(valores[visto] ?? 0, decimales)} {unidad}</b></span>
      </figcaption>
      <div className="ed-barras-area" onPointerLeave={() => setMes(null)}>
        {lineas.map((l) => <span key={l} className="ed-barras-linea" style={{ bottom: `${pct(l)}%` }}><i className="ed-numero">{numero(l, 0)}</i></span>)}
        <div className="ed-barras-columnas">
          {valores.map((v, i) => (
            <button key={MESES[i]} type="button" aria-label={`${MESES[i]}: ${numero(v, decimales)} ${unidad}`} data-visto={i === visto || undefined}
              onPointerEnter={() => setMes(i)} onFocus={() => setMes(i)} onBlur={() => setMes(null)} onClick={() => setMes(i)}>
              <span style={{ height: `${pct(v)}%` }} />
            </button>
          ))}
        </div>
      </div>
      <div className="ed-barras-meses" aria-hidden="true">{MESES.map((m) => <span key={m}>{m[0]}</span>)}</div>
    </figure>
  );
}
