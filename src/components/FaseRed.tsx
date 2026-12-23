import type { ReactNode } from 'react';
import { conductoresCircuito, coloresRed, letrasFase } from '../calc/co/tablero';
import { feederVoltageV } from '../calc/boardVoltage';
import { fasesDe, type Fase } from '../calc/sistema';
import type { Feeder, Project } from '../types';

const COLOR: Record<string, string> = {
  amarillo: '#F7D117', azul: '#1F6FEB', rojo: '#D92D20', negro: '#111111', naranja: '#F27A1A', cafe: '#7B4A2B', violeta: '#7D3FC4', blanco: '#FFFFFF', gris: '#8C939C', verde: '#1E9E4A'
};

/** Una fase escrita con su letra. En Colombia lleva el color de su conductor (RETIE, Tabla 3.5.a) en una muestra aparte,
 * porque el negro y el amarillo no se leen como texto en los dos modos; en los demás perfiles, el color va en la letra. */
export function EtiquetaFase({ project, fase, children }: { project: Project; fase: Fase | 'RYB' | '' | undefined; children?: ReactNode }) {
  const red = coloresRed(project), texto = children ?? letrasFase(project, fase);
  if (project.perfil !== 'co') return <b className={fase ? `ph-${fase.toLowerCase()}` : 'warn'}>{texto}</b>;
  const fases = fase === 'RYB' ? fasesDe(project) : fase ? [fase] : [];
  return (
    <b className={fase ? 'ed-fase' : 'ed-fase warn'}>
      {red && fases.length > 0 && <span className="ed-fase-hilos" aria-hidden>{fases.map((f) => <i key={f} style={{ background: `var(--ed-conductor-${red.fases[f]})` }} />)}</span>}
      {texto}
    </b>
  );
}

const PASO = 5;

/** Los conductores de un circuito como rayas cortas que cruzan su cable: fases, neutro y tierra, de arriba abajo. El color
 * va escrito en cada raya para que el PDF lo conserve. */
export function MarcasConductores({ project, f, x, y }: { project: Project; f: Feeder; x: number; y: number }) {
  const hilos = conductoresCircuito({ ...project, voltageV: feederVoltageV(project, f) }, f);
  if (!hilos.length) return null;
  return (
    <g className="marcas-hilos">
      <title>{hilos.map((h) => `${h.rol === 'fase' ? 'Fase' : h.rol === 'neutro' ? 'Neutro' : 'Tierra'}: ${h.color === 'cafe' ? 'café' : h.color}`).join(' · ')}</title>
      {hilos.map((h, i) => {
        const cy = y + i * PASO;
        return (
          <g key={i}>
            <line x1={x - 5} y1={cy + 2} x2={x + 5} y2={cy - 2} className="marca-borde" />
            <line x1={x - 4.4} y1={cy + 1.76} x2={x + 4.4} y2={cy - 1.76} strokeWidth="2.2" style={{ stroke: COLOR[h.color] }} />
          </g>
        );
      })}
    </g>
  );
}

/** Texto de la leyenda: qué color es cada conductor. */
export function textoColores(project: Project): string | undefined {
  const red = coloresRed(project);
  if (!red) return undefined;
  const nombre = (c: string) => (c === 'cafe' ? 'café' : c);
  return `${fasesDe(project).map((f) => `${letrasFase(project, f)} ${nombre(red.fases[f]!)}`).join(', ')}, neutro ${red.neutro}, tierra ${red.tierra}`;
}
