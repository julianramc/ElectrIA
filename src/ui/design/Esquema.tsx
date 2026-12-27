import { useId } from 'react';

/** Un esquema de conexión dibujado desde datos: aparatos, hilos con el color del conductor y empalmes numerados.
 * Pensado para 360 unidades de ancho, que es un celular: ahí un texto de 13 se lee como 13 px. */

export type ColorHilo = 'negro' | 'blanco' | 'rojo' | 'azul' | 'verde' | 'cafe' | 'amarillo' | 'naranja';

export interface RotuloEsquema { x: number; y: number; texto: string; ancla?: 'start' | 'middle' | 'end'; fuerte?: boolean }
export interface HiloEsquema { id: string; color: ColorHilo; puntos: [number, number][] }
export interface AparatoEsquema { id: string; x: number; y: number; ancho: number; alto: number }
/** Un punto donde se unen cables. El número es el orden en que se conectan. */
export interface EmpalmeEsquema { id: string; numero: number; x: number; y: number }

export interface DatosEsquema {
  titulo: string;
  /** El dibujo contado con palabras, para quien usa lector de pantalla. */
  descripcion: string;
  ancho: number;
  alto: number;
  aparatos: AparatoEsquema[];
  hilos: HiloEsquema[];
  empalmes: EmpalmeEsquema[];
  rotulos: RotuloEsquema[];
}

const trazo = (p: [number, number][]) => `M${p.map(([x, y]) => `${x} ${y}`).join('L')}`;

/** Con `resalta`, lo que no está en la lista queda atenuado. */
export function Esquema({ datos, resalta }: { datos: DatosEsquema; resalta?: readonly string[] }) {
  const id = useId();
  const apagado = (x: string) => (resalta && !resalta.includes(x) ? true : undefined);
  // Lo resaltado se dibuja de último, para que un hilo atenuado no le pase por encima.
  const hilos = [...datos.hilos].sort((a, b) => Number(!apagado(a.id)) - Number(!apagado(b.id)));
  return (
    <svg className="ed-cableado" viewBox={`0 0 ${datos.ancho} ${datos.alto}`} role="img" aria-labelledby={`${id}t ${id}d`}>
      <title id={`${id}t`}>{datos.titulo}</title>
      <desc id={`${id}d`}>{datos.descripcion}</desc>
      {hilos.map((h) => (
        <g key={h.id} data-hilo={h.id} data-apagado={apagado(h.id)}>
          <path className="ed-cableado-contorno" d={trazo(h.puntos)} />
          <path className="ed-cableado-hilo" d={trazo(h.puntos)} style={{ stroke: `var(--ed-conductor-${h.color})` }} />
        </g>
      ))}
      {datos.aparatos.map((a) => <rect key={a.id} className="ed-cableado-aparato" x={a.x} y={a.y} width={a.ancho} height={a.alto} rx={6} />)}
      {datos.rotulos.map((r) => <text key={`${r.x} ${r.y}`} className={r.fuerte ? 'ed-cableado-nombre' : undefined} x={r.x} y={r.y} textAnchor={r.ancla ?? 'middle'}>{r.texto}</text>)}
      {datos.empalmes.map((e) => (
        <g key={e.id} data-empalme={e.id} data-apagado={apagado(e.id)}>
          <circle className="ed-cableado-empalme" cx={e.x} cy={e.y} r={11} />
          <text className="ed-cableado-numero" x={e.x} y={e.y + 4.5} textAnchor="middle">{e.numero}</text>
        </g>
      ))}
    </svg>
  );
}
