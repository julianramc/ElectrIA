import type { CSSProperties } from 'react';

export interface SistemaColores { id: string; fases: string[] | null; neutro: string[]; tierraProteccion: string[]; tierraAislada: string[]; nota?: string }

const NOMBRE: Record<string, string> = { cafe: 'café' };
const nombre = (c: string) => NOMBRE[c] ?? c;
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** 'verde/amarillo' es un solo conductor con dos colores. */
const pintura = (c: string) => {
  const v = c.split('/').map((x) => `var(--ed-conductor-${x})`);
  return v.length === 1 ? v[0] : `repeating-linear-gradient(90deg, ${v[0]} 0 14px, ${v[1]} 14px 22px)`;
};

/** Los conductores de un sistema con los colores del RETIE. Los datos llegan de src/norms/tables/. */
export function Conductores({ sistema }: { sistema: SistemaColores }) {
  const filas: [string, string[]][] = [
    ...(sistema.fases ?? []).map((c): [string, string[]] => ['Fase', [c]]),
    ['Neutro', sistema.neutro], ['Tierra', sistema.tierraProteccion], ['Tierra aislada', sistema.tierraAislada]
  ];
  let orden = 0;
  return (
    <dl className="ed-conductores" key={sistema.id}>
      {!sistema.fases && <div><dt>Fase</dt><dd>{sistema.nota}</dd></div>}
      {filas.map(([rol, colores], i) => (
        <div key={i}>
          <dt>{rol}</dt>
          <dd>
            {colores.map((c) => <span key={c} className="ed-hilo" style={{ '--ed-hilo': pintura(c), '--ed-orden': orden++ } as CSSProperties} />)}
            <span>{colores.length ? mayuscula(colores.map((c) => nombre(c)).join(' o ')) : 'No aplica'}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
