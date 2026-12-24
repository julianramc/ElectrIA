import { useEffect, useState } from 'react';
import { CampoNumero, leerNumero, numero } from './componentes';

const texto = (v: number | undefined) => (v === undefined ? '' : String(v).replace('.', ','));

/** Un campo que entrega solo números dentro de su rango. Mientras se escribe se ve el texto tal cual; fuera del rango dice cuál es. */
export function CampoRango({ etiqueta, unidad, valor, min, max, onValor }: { etiqueta: string; unidad: string; valor: number | undefined; min: number; max: number; onValor: (v: number) => void }) {
  const [escrito, setEscrito] = useState(() => texto(valor));
  useEffect(() => setEscrito((t) => (leerNumero(t) === valor ? t : texto(valor))), [valor]);
  const v = leerNumero(escrito), fuera = Number.isFinite(v) && (v < min || v > max);
  return (
    <div>
      <CampoNumero etiqueta={etiqueta} unidad={unidad} valor={escrito} onCambio={(t) => { setEscrito(t); const x = leerNumero(t); if (x >= min && x <= max && x !== valor) onValor(x); }} />
      {fuera && <span className="ed-campo-error">{`Va de ${numero(min, 0)} a ${numero(max, 0)} ${unidad}`}</span>}
    </div>
  );
}
