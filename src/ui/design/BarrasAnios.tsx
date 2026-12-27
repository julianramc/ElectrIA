import { useId, useState, type PointerEvent } from 'react';
import { escalaDe } from './BarrasMes';

/** Un valor por año, desde el año 0, que puede ser negativo. Arriba se lee el año señalado (con el dedo, el ratón o las flechas); de entrada, el último. */
export function BarrasAnios({ titulo, valores, texto, corto }: { titulo: string; valores: readonly number[]; /** El valor completo, para leerlo. */ texto: (v: number) => string; /** El de la escala, que cabe en poco espacio. */ corto: (v: number) => string }) {
  const id = useId(), ultimo = valores.length - 1;
  const [anio, setAnio] = useState<number | null>(null);
  const visto = Math.min(anio ?? ultimo, ultimo), max = Math.max(...valores, 0), min = Math.min(...valores, 0), alto = max - min || 1;
  const abajo = (v: number) => ((v - min) / alto) * 100;
  const paso = escalaDe(alto)[1] ?? alto;
  const lineas = Array.from({ length: Math.floor(max / paso) - Math.ceil(min / paso) + 1 }, (_, i) => (Math.ceil(min / paso) + i) * paso);
  const senala = (e: PointerEvent<HTMLDivElement>) => {
    const caja = e.currentTarget.getBoundingClientRect();
    setAnio(Math.min(ultimo, Math.max(0, Math.floor(((e.clientX - caja.left) / caja.width) * valores.length))));
  };
  const lectura = `Año ${visto}: ${texto(valores[visto])}`;
  return (
    <figure className="ed-barras ed-barras-anios" aria-labelledby={id}>
      <figcaption>
        <span id={id} className="ed-etiqueta">{titulo}</span>
        <span className="ed-barras-lectura">Año {visto}: <b className="ed-numero">{texto(valores[visto])}</b></span>
      </figcaption>
      <div className="ed-barras-area" role="slider" tabIndex={0} aria-label={titulo} aria-valuemin={0} aria-valuemax={ultimo} aria-valuenow={visto} aria-valuetext={lectura} data-viendo={anio !== null || undefined}
        onPointerDown={senala} onPointerMove={senala} onPointerLeave={() => setAnio(null)} onBlur={() => setAnio(null)}
        onKeyDown={(e) => {
          const a = { ArrowLeft: visto - 1, ArrowRight: visto + 1, Home: 0, End: ultimo }[e.key];
          if (a === undefined) return;
          e.preventDefault();
          setAnio(Math.min(ultimo, Math.max(0, a)));
        }}>
        {lineas.map((l) => <span key={l} className={`ed-barras-linea${Math.abs(l) < paso / 1e6 ? ' ed-barras-cero' : ''}`} style={{ bottom: `${abajo(l)}%` }}><i className="ed-numero">{corto(l)}</i></span>)}
        <div className="ed-barras-columnas">
          {valores.map((v, i) => (
            <span key={i} data-visto={i === visto || undefined}>
              <i data-falta={v < 0 || undefined} style={{ bottom: `${abajo(Math.min(v, 0))}%`, height: `${(Math.abs(v) / alto) * 100}%` }} />
            </span>
          ))}
        </div>
      </div>
      <div className="ed-barras-extremos" aria-hidden="true"><span>Año 0</span><span>{`Año ${ultimo}`}</span></div>
    </figure>
  );
}
