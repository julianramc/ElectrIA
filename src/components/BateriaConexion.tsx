import { CONEXION_INICIAL, QUIMICAS, type Acople, type ConexionBateria, type Quimica } from '../calc/fv/proteccionBateria';
import { conductor } from '../calc/co/conductores';
import type { PvSystem } from '../calc/solar';
import { bateriaDe } from '../model/bateriaProyecto';
import type { Project } from '../types';
import { CampoLista, CampoRango, numero, TarjetaCalculo } from '../ui/design';

const ACOPLES: Record<Acople, string> = { hibrido: 'Al inversor híbrido', propio: 'A su propio inversor', integrado: 'Trae su inversor' };
const NOMBRES = Object.fromEntries(Object.entries(QUIMICAS).map(([id, q]) => [id, q.nombre]));
const FASES = { 1: 'Monofásico', 3: 'Trifásico' };
const cable = (calibre: string) => `${calibre} ${conductor(calibre)!.unidad}`;

/** El circuito entre la batería y su inversor, su desconexión y lo que piden las normas. Solo pregunta y muestra: el cálculo está en
 * calc/fv/proteccionBateria. `onUnifilar` pone el circuito de una batería que no comparte inversor con los paneles. */
export default function BateriaConexion({ project, pv, onCambio, tablero, onUnifilar }: {
  project: Project;
  pv: PvSystem;
  onCambio: (c: ConexionBateria) => void;
  /** El tablero al que se conecta. */
  tablero: string;
  onUnifilar: () => void;
}) {
  const c = pv.almacenamiento?.conexion ?? CONEXION_INICIAL, conCC = c.acople !== 'integrado';
  const b = bateriaDe({ ...project, pv: { ...pv, almacenamiento: { ...pv.almacenamiento!, conexion: c } } });
  if (!b) return null;
  const hay = (id: string) => (project.feeders.some((f) => f.id === id) ? id : undefined), solar = hay(`PV-${tablero}`), propio = hay(`BAT-${tablero}`);
  const v = b.resultado.valor, cc = v?.cc, cambia = (x: Partial<ConexionBateria>) => onCambio({ ...c, ...x });
  return (
    <section lang="es" aria-label="Conexión de la batería">
      <h3 className="section-title">Conexión de la batería</h3>
      <div className="ed-pareja ed-seccion">
        <TarjetaCalculo titulo={conCC ? 'De la batería al inversor' : 'Batería con inversor integrado'} resultado={b.resultado}
          principal={conCC ? { etiqueta: 'Protección en corriente continua', valor: cc?.proteccion_A ?? null, unidad: 'A', decimales: 0 } : { etiqueta: 'Potencia', valor: b.bateria.potencia_kW, unidad: 'kW', decimales: 1 }}
          datos={cc ? [
            { nombre: 'Corriente máxima', valor: `${numero(cc.corriente_A, 1)} A` },
            { nombre: 'Conductor', valor: `2 × ${cable(cc.calibre)} en cobre` },
            { nombre: 'Tierra', valor: cc.tierra ? cable(cc.tierra) : 'Sin dato' },
            { nombre: 'Caída de tensión', valor: `${numero(cc.caida_V, 2)} V, el ${numero(cc.caida_pct, 2)} %` },
            { nombre: 'Desconexiones', valor: v!.desconexiones === 2 ? 'Dos: junto a la batería y junto al inversor' : 'Una, a la vista de la batería' }
          ] : []}>
          <CampoLista etiqueta="Cómo se conecta" valor={c.acople} opciones={ACOPLES} onCambio={(x) => cambia({ acople: x as Acople })} />
          <CampoLista etiqueta="Química" valor={c.quimica} opciones={NOMBRES} onCambio={(x) => cambia({ quimica: x as Quimica })} />
          {conCC && (
            <>
              <CampoRango etiqueta="Tensión nominal" unidad="V" valor={c.tension_V} min={1} max={1500} onValor={(tension_V) => cambia({ tension_V })} />
              <CampoRango etiqueta="Tensión mínima de trabajo" unidad="V" valor={c.tensionMinima_V} min={1} max={1500} onValor={(tensionMinima_V) => cambia({ tensionMinima_V })} />
              <CampoRango etiqueta="Corriente máxima, si la da la placa" unidad="A" valor={c.corriente_A} min={0} max={10000} onValor={(x) => cambia({ corriente_A: x || undefined })} />
            </>
          )}
          <CampoRango etiqueta="Cortocircuito, del fabricante" unidad="kA" valor={c.corto_kA} min={0} max={1000} onValor={(x) => cambia({ corto_kA: x || undefined })} />
          <p className="ed-nota">Estos datos salen de la ficha técnica de la batería. La app no los supone.</p>
          {conCC && (
            <>
              <CampoRango etiqueta="Longitud del cable" unidad="m" valor={c.distancia_m} min={0.1} max={500} onValor={(distancia_m) => cambia({ distancia_m })} />
              <CampoLista etiqueta="¿El cable atraviesa una pared o un piso?" valor={c.pared ? 'si' : 'no'} opciones={{ no: 'No', si: 'Sí' }} onCambio={(x) => cambia({ pared: x === 'si' || undefined })} />
            </>
          )}
          {c.acople !== 'hibrido' && <CampoLista etiqueta="Inversor de la batería" valor={String(c.fases ?? pv.inverter.phases)} opciones={FASES} onCambio={(x) => cambia({ fases: x === '3' ? 3 : 1 })} />}
        </TarjetaCalculo>
        <div className="ed-columna">
          {v && (
            <>
              <details className="ed-grupo" open>
                <summary>Qué más pide la norma</summary>
                <div><ul>{v.requisitos.map((x) => <li key={x.texto}>{x.texto} <span className="ed-nota">{`${x.ref.norma}, ${x.ref.numeral}.`}</span></li>)}</ul></div>
              </details>
              <details className="ed-grupo">
                <summary>Rótulo de la desconexión</summary>
                <div><dl className="ed-datos">{v.rotulo.map((x) => <div key={x.nombre}><dt>{x.nombre}</dt><dd>{x.valor ?? 'Falta'}</dd></div>)}</dl></div>
              </details>
              {v.notas.map((x) => <p key={x} className="ed-nota">{x}</p>)}
            </>
          )}
          {c.acople !== 'hibrido' ? <p><button className="chip primary" onClick={onUnifilar}>{propio ? `Actualizar ${propio} en el unifilar` : 'Poner la batería en el unifilar'}</button></p>
            : <p className="ed-nota">{`${solar ? `En el unifilar sale debajo de ${solar}.` : 'Sale en el unifilar cuando agregues el inversor de los paneles.'}${propio ? ` El circuito ${propio} sigue en el unifilar: bórralo si la batería ya no tiene inversor propio.` : ''}`}</p>}
        </div>
      </div>
    </section>
  );
}
