import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import type { Montaje } from '../equipos3d/tipos';
import { crearVisor, type Visor } from '../equipos3d/visor';
import { Boton, Selector } from '../ui/design';

export interface PasoVisor { id: string; titulo: string; resalta: string[] }

/** El esquema en 3D con sus controles: recorrer los empalmes uno por uno, o ver por dónde pasa la corriente.
 * `paso`: el que está a la vista, null para todo. `onFalla`: el equipo no puede con el 3D. */
export default function Visor3D({ montaje, titulo, pasos, paso, onPaso, onFalla }: { montaje: Montaje; titulo: string; pasos: PasoVisor[]; paso: string | null; onPaso: (id: string | null) => void; onFalla: () => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const visor = useRef<Visor | null>(null);
  const [modo, setModo] = useState<'armar' | 'funciona'>('armar');
  const [grande, setGrande] = useState(false);
  const f = montaje.funciona;
  const [elegido, setElegido] = useState<Record<string, string>>({});
  const valores = Object.fromEntries((f?.controles ?? []).map((c) => [c.id, c.valores.some((v) => v.id === elegido[c.id]) ? elegido[c.id] : c.valores[0].id]));
  const llave = JSON.stringify(valores);
  const funcionando = modo === 'funciona' && f ? f.ver(valores) : null;
  const i = pasos.findIndex((p) => p.id === paso);

  useEffect(() => {
    try {
      visor.current = crearVisor(lienzo.current!, montaje, onFalla);
    } catch {
      onFalla();
    }
    return () => { visor.current?.cerrar(); visor.current = null; };
  }, [montaje]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { visor.current?.resaltar(modo === 'armar' ? pasos[i]?.resalta : undefined); }, [montaje, modo, paso]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { visor.current?.funcionar(funcionando); }, [montaje, modo, llave]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (paso) setModo('armar'); }, [paso]);
  useEffect(() => {
    visor.current?.libre(grande);
    if (!grande) return;
    const salir = (e: KeyboardEvent) => { if (e.key === 'Escape') setGrande(false); };
    window.addEventListener('keydown', salir);
    return () => window.removeEventListener('keydown', salir);
  }, [grande, montaje]);

  return (
    <div className="ed-visor" data-grande={grande || undefined}>
      <div className="ed-visor-lienzo">
        <canvas ref={lienzo} role="img" aria-label={`${titulo}, en 3D. El esquema plano trae la descripción completa.`} />
        <div className="ed-visor-botones">
          <button type="button" onClick={() => visor.current?.reencuadrar()} aria-label="Volver a la vista inicial" title="Volver a la vista inicial"><RotateCcw size={18} aria-hidden /></button>
          <button type="button" onClick={() => setGrande(!grande)} aria-label={grande ? 'Reducir' : 'Ver en grande'} title={grande ? 'Reducir' : 'Ver en grande'}>{grande ? <Minimize2 size={18} aria-hidden /> : <Maximize2 size={18} aria-hidden />}</button>
        </div>
      </div>
      <div className="ed-visor-controles">
        {f && <Selector etiqueta="Qué ver" valor={modo} onCambio={(v) => { setModo(v); if (v === 'funciona') onPaso(null); }} opciones={[{ id: 'armar', texto: 'Cómo se conecta' }, { id: 'funciona', texto: 'Cómo funciona' }]} />}
        {modo === 'armar' ? (
          <div className="ed-visor-pasos">
            <Boton aria-label="Empalme anterior" disabled={i < 0} onClick={() => onPaso(i > 0 ? pasos[i - 1].id : null)}><ChevronLeft size={20} aria-hidden /></Boton>
            <span aria-live="polite">{i < 0 ? 'Todo conectado' : pasos[i].titulo}</span>
            <Boton aria-label="Empalme siguiente" disabled={i === pasos.length - 1} onClick={() => onPaso(pasos[i + 1].id)}><ChevronRight size={20} aria-hidden /></Boton>
          </div>
        ) : (
          <>
            {f!.controles.map((c) => <Selector key={c.id} etiqueta={c.pregunta} valor={valores[c.id]} opciones={c.valores} onCambio={(v) => setElegido({ ...valores, [c.id]: v })} />)}
            <p aria-live="polite">{funcionando!.texto}</p>
          </>
        )}
      </div>
    </div>
  );
}
