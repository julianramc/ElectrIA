import { useState } from 'react';
import { CampoNumero, leerNumero, numero } from '../../ui/design';

/** Como se escribe: sin puntos de miles ni ceros que sobran. */
const escrito = (v: number) => numero(v, 2).replace(/\./g, '').replace(/,(\d*?)0+$/, (_, d: string) => (d ? `,${d}` : ''));

/** Un número que se escribe con calma: se aplica al salir del campo o con Enter, no con cada tecla. */
export function Dato({ etiqueta, unidad, valor, minimo = 0, maximo = Infinity, onCambio }: { etiqueta: string; unidad: string; valor: number | undefined; minimo?: number; maximo?: number; onCambio: (v: number) => void }) {
  const [texto, setTexto] = useState<string>();
  const poner = () => { const v = leerNumero(texto ?? ''); if (texto !== undefined && Number.isFinite(v) && v >= minimo && v <= maximo && v !== valor) onCambio(v); setTexto(undefined); };
  return <div onBlur={poner} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); poner(); } }}><CampoNumero etiqueta={etiqueta} unidad={unidad} valor={texto ?? (valor === undefined ? '' : escrito(valor))} onCambio={setTexto} /></div>;
}
