/** Elegir varias de una lista, con casillas. */
export function CampoVarios<T extends string>({ etiqueta, valores, opciones, onCambio }: { etiqueta: string; valores: readonly T[]; opciones: readonly { id: T; texto: string }[]; onCambio: (v: T[]) => void }) {
  return (
    <fieldset className="ed-varios">
      <legend className="ed-etiqueta">{etiqueta}</legend>
      {opciones.map((o) => (
        <label key={o.id}>
          <input type="checkbox" checked={valores.includes(o.id)} onChange={(e) => onCambio(opciones.map((x) => x.id).filter((id) => (id === o.id ? e.target.checked : valores.includes(id))))} />
          <span>{o.texto}</span>
        </label>
      ))}
    </fieldset>
  );
}
