import type { ReactNode } from 'react';
import { EPM, operadorDe, OPERADORES_RED, sinDatos, tiene, type Con, type Operador, type TemaOperador } from '../norms/operadores';
import type { Project } from '../types';
import { CampoLista } from '../ui/design';

/** De quién es la red a la que se conecta el proyecto. Cambia las normas de acometidas, demanda, redes aéreas y transformadores. */
export function SelectorOperador({ project, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const o = operadorDe(project), lista = OPERADORES_RED.some((x) => x.id === o.id) ? OPERADORES_RED : [...OPERADORES_RED, o];
  const cambia = (id: string) => { const { operadorRed: _antes, ...resto } = project; onChange(id === EPM.id ? resto : { ...resto, operadorRed: id }); };
  return <CampoLista etiqueta="Operador de red" valor={o.id} opciones={lista.map((x): [string, string] => [x.id, x.zona ? `${x.nombre}, ${x.zona}` : x.nombre])} onCambio={cambia} />;
}

/** Lo que va dentro solo sale si el operador tiene esos temas. Si no, sale el aviso, nunca los datos de otro. */
export function ConOperador<T extends TemaOperador>({ o, temas, children }: { o: Operador; temas: readonly T[]; children: (o: Con<T>) => ReactNode }) {
  if (tiene(o, ...temas)) return <>{children(o)}</>;
  return <p className="ed-sin-datos" lang="es" role="status">{sinDatos(o, temas.find((t) => !o[t])!)}</p>;
}
