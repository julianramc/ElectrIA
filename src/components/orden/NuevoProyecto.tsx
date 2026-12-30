import { useState } from 'react';
import { ArrowLeft, Building2, Check, FilePlus2, House, UtilityPole, type LucideIcon } from 'lucide-react';
import { SISTEMAS_BT, type SistemaBtId } from '../../calc/co/perfil';
import { EPM, OPERADORES_RED } from '../../norms/operadores';
import { clase, CLASES_PROYECTO, type ClaseProyecto } from '../../orden/crear';
import { Boton, CampoLista, Selector } from '../../ui/design';

/** Un proyecto nuevo en una pantalla: cómo se llama, qué es, su tensión y su operador. Lo demás se escribe cuando haga falta. */

const ICONO: Record<ClaseProyecto, LucideIcon> = { casa: House, local: Building2, mt: UtilityPole, blanco: FilePlus2 };
const TENSION: Record<SistemaBtId, string> = { '1f3h-120-240': '120/240 V', '3f4h-120-208': '120/208 V', '3f4h-277-480': '277/480 V' };
/** En el celular el teclado taparía la pantalla apenas abre. */
const conTeclado = () => typeof matchMedia !== 'function' || matchMedia('(hover: hover)').matches;
export interface PedidoNuevo { nombre: string; que: ClaseProyecto; sistema: SistemaBtId; operador: string }

export default function NuevoProyecto({ usados, onCrear, onVolver, onCompleto }: { /** Los nombres que ya existen. */ usados: readonly string[]; onCrear: (p: PedidoNuevo) => void; onVolver: () => void; /** El asistente largo, con partes, entregables, carpetas y normas IEC. */ onCompleto: () => void }) {
  const [nombre, setNombre] = useState(''), [que, setQue] = useState<ClaseProyecto>('casa'), [sistema, setSistema] = useState<SistemaBtId>('1f3h-120-240'), [operador, setOperador] = useState<string>(EPM.id);
  const c = clase(que), s = SISTEMAS_BT.find((x) => x.id === sistema)!;
  const escoger = (id: ClaseProyecto) => { setQue(id); const x = clase(id).sistemas; if (id !== que) setSistema(x[0]); };
  const libre = (n: string) => { let x = n, i = 2; while (usados.some((u) => u.toLowerCase() === x.toLowerCase())) x = `${n} ${i++}`; return x; };
  const final = libre(nombre.trim() || c.corto);
  return (
    <form className="or-nuevo" lang="es" onSubmit={(e) => { e.preventDefault(); onCrear({ nombre: final, que, sistema, operador }); }}>
      <div className="or-inicio-titulo"><button type="button" className="or-icono" onClick={onVolver} aria-label="Volver al inicio"><ArrowLeft size={20} aria-hidden="true" /></button><h1>Proyecto nuevo</h1></div>
      <label className="ed-campo"><span className="ed-etiqueta">Nombre</span><span className="ed-campo-caja"><input autoFocus={conTeclado()} value={nombre} maxLength={120} placeholder={libre(c.corto)} onChange={(e) => setNombre(e.target.value)} /></span></label>
      <fieldset className="or-opciones">
        <legend className="ed-etiqueta">¿Qué es?</legend>
        {CLASES_PROYECTO.map((x) => {
          const I = ICONO[x.id];
          return (
            <label key={x.id} data-elegida={x.id === que || undefined}>
              <input type="radio" name="que" checked={x.id === que} onChange={() => escoger(x.id)} />
              <I size={24} strokeWidth={1.7} aria-hidden="true" /><span><b>{x.nombre}</b><small>{x.detalle}</small></span>{x.id === que && <Check size={20} aria-hidden="true" />}
            </label>
          );
        })}
      </fieldset>
      <div className="ed-campo"><span className="ed-etiqueta">Tensión</span><Selector etiqueta="Tensión" valor={sistema} onCambio={setSistema} opciones={c.sistemas.map((id) => ({ id, texto: TENSION[id] }))} /><p className="ed-nota">{s.nombre}</p></div>
      <CampoLista etiqueta="Operador de red" valor={operador} opciones={OPERADORES_RED.map((x): [string, string] => [x.id, x.zona ? `${x.nombre}, ${x.zona}` : x.nombre])} onCambio={setOperador} />
      <p className="or-suave">Propietario, dirección, rótulo y carpetas se escriben al entregar, si los necesitas.</p>
      <div className="or-pie"><Boton type="submit" principal>{c.boton}</Boton></div>
      <p className="or-suave"><button type="button" className="or-enlace" onClick={onCompleto}>Usar el asistente completo</button>, con partes, entregables, carpetas y normas IEC.</p>
    </form>
  );
}
