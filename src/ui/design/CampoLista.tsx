/** Un campo para elegir uno de una lista corta. `opciones`: identificador y texto. */
export function CampoLista({ etiqueta, valor, opciones, onCambio }: { etiqueta: string; valor: string; opciones: Record<string, string>; onCambio: (v: string) => void }) {
  return (
    <label className="ed-campo">
      <span className="ed-etiqueta">{etiqueta}</span>
      <span className="ed-campo-caja">
        <select value={valor} onChange={(e) => onCambio(e.target.value)}>{Object.entries(opciones).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      </span>
    </label>
  );
}
