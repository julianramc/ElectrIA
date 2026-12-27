/** Un campo para elegir uno de una lista. `opciones`: identificador y texto. En pares cuando el orden importa, porque un objeto
 * pone primero las claves que parecen números. Una lista larga va en `grupos`, cada uno con su título. */
type Pares = readonly (readonly [string, string])[];
export interface GrupoOpciones { nombre: string; opciones: Pares }
const Opciones = ({ de }: { de: Pares }) => <>{de.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</>;

export function CampoLista({ etiqueta, valor, opciones = [], grupos = [], onCambio }: { etiqueta: string; valor: string; opciones?: Record<string, string> | Pares; grupos?: readonly GrupoOpciones[]; onCambio: (v: string) => void }) {
  return (
    <label className="ed-campo">
      <span className="ed-etiqueta">{etiqueta}</span>
      <span className="ed-campo-caja">
        <select value={valor} onChange={(e) => onCambio(e.target.value)}>
          <Opciones de={Array.isArray(opciones) ? opciones as Pares : Object.entries(opciones)} />
          {grupos.map((g) => <optgroup key={g.nombre} label={g.nombre}><Opciones de={g.opciones} /></optgroup>)}
        </select>
      </span>
    </label>
  );
}
