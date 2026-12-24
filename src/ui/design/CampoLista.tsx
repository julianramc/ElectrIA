/** Un campo para elegir uno de una lista. `opciones`: identificador y texto. En pares cuando el orden importa, porque un objeto
 * pone primero las claves que parecen números. */
export function CampoLista({ etiqueta, valor, opciones, onCambio }: { etiqueta: string; valor: string; opciones: Record<string, string> | [string, string][]; onCambio: (v: string) => void }) {
  return (
    <label className="ed-campo">
      <span className="ed-etiqueta">{etiqueta}</span>
      <span className="ed-campo-caja">
        <select value={valor} onChange={(e) => onCambio(e.target.value)}>{(Array.isArray(opciones) ? opciones : Object.entries(opciones)).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      </span>
    </label>
  );
}
