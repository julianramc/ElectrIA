import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import type { Ref } from '../calc/resultado';
import type { Articulo } from '../consulta/buscador';
import { articuloDeReferencia, cargarBuscador, tieneTexto } from '../consulta/cargar';
import { AbrirNorma, PanelLateral } from '../ui/design';

const TextoArticulo = lazy(() => import('./TextoNorma').then((m) => ({ default: m.TextoArticulo })));

type Abierto = { ref: Ref; articulo?: Articulo; error?: string };

/** Hace que cada cita del RETIE que se ve en la app abra su artículo, sin salir de donde uno está. */
export function ProveedorNorma({ children }: { children: ReactNode }) {
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  // El panel se queda con lo último mientras se cierra, para que no se vacíe a la vista.
  const [ultimo, setUltimo] = useState<Abierto | null>(null);
  const abrir = useCallback((ref: Ref) => (tieneTexto(ref) ? () => {
    const poner = (a: Abierto) => { setAbierto((antes) => (antes && antes.ref === ref ? a : antes)); setUltimo(a); };
    setAbierto({ ref }); setUltimo({ ref });
    cargarBuscador().then((b) => { const articulo = articuloDeReferencia(ref, b); poner(articulo ? { ref, articulo } : { ref, error: 'No encontré ese numeral en el texto del RETIE que trae la app.' }); })
      .catch(() => poner({ ref, error: 'No se pudo abrir el texto del RETIE. Cierra y vuelve a intentar.' }));
  } : undefined), []);
  return (
    <AbrirNorma.Provider value={abrir}>
      {children}
      {ultimo && (
        <PanelLateral titulo={`${ultimo.ref.norma} · ${ultimo.ref.numeral}`} abierto={!!abierto} onCerrar={() => setAbierto(null)}>
          {ultimo.articulo ? <Suspense><TextoArticulo articulo={ultimo.articulo} /></Suspense> : <p role="status">{ultimo.error ?? 'Abriendo el RETIE…'}</p>}
        </PanelLateral>
      )}
    </AbrirNorma.Provider>
  );
}
