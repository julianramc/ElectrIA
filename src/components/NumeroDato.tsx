import { useState } from 'react';
import { CampoNumero, leerNumero } from '../ui/design';

/** Un número con unidad que guarda lo que la persona va escribiendo. Vacío o sin sentido, entrega undefined. */
export default function NumeroDato({ etiqueta, unidad, valor, cero, onCambio }: { etiqueta: string; unidad: string; valor: number | undefined; cero?: boolean; onCambio: (n: number | undefined) => void }) {
  const [texto, setTexto] = useState<string>();
  return <CampoNumero etiqueta={etiqueta} unidad={unidad} valor={texto ?? (valor || (cero && valor === 0) ? String(valor).replace('.', ',') : '')} onCambio={(x) => { setTexto(x); const n = leerNumero(x); onCambio(x.trim() && (n > 0 || (cero && n === 0)) ? n : undefined); }} />;
}
