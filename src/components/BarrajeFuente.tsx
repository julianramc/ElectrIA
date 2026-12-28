import { useMemo } from 'react';
import { LUGARES_FUENTE, type LugarFuente } from '../calc/co/barrajeSolar';
import { barrajesConFuente, cambiarBarraje, type BarrajeDeTablero } from '../model/barrajeSolar';
import type { Project } from '../types';
import { CampoLista, CampoRango, numero, TarjetaCalculo } from '../ui/design';

const MAX_A = 6300;
const SIN_DECIR = { '': 'Todavía no lo sé', ...LUGARES_FUENTE };
const amperios = (x: number) => `${numero(x, 1)} A`;

/** Si el barraje de cada tablero por donde pasa la energía solar aguanta las dos fuentes. Solo pregunta y muestra: los datos los junta
 * model/barrajeSolar y la cuenta está en calc/co/barrajeSolar. */
export default function BarrajeFuente({ project, onChange }: { project: Project; onChange: (p: Project, step?: boolean) => void }) {
  const lista = useMemo(() => barrajesConFuente(project), [project]), paso = lista.filter((x) => x.soloPaso), tableros = lista.filter((x) => !x.soloPaso);
  if (!tableros.length) return null;
  return (
    <section lang="es" aria-label="Barraje con la energía solar">
      <h3 className="section-title">¿El barraje aguanta las dos fuentes?</h3>
      <p className="ed-nota">Con sol, al barraje le llega corriente del interruptor principal y del inversor. Se revisa cada tablero desde donde entra el inversor hasta el primero.</p>
      <div className="ed-pareja ed-seccion">{tableros.map((t) => <Tablero key={t.board.id} t={t} project={project} onChange={onChange} />)}</div>
      {paso.length > 0 && <p className="ed-nota">{`No se revisa ${paso.map((x) => x.board.id).join(' ni ')}, porque de ahí sale un solo circuito. Si es un tablero con más puestos, escribe su barraje en los datos del tablero.`}</p>}
    </section>
  );
}

const Lista = ({ titulo, puntos, abierta }: { titulo: string; puntos: string[]; abierta?: boolean }) => (
  <details className="ed-grupo" open={abierta}>
    <summary>{titulo}</summary>
    <div><ul>{puntos.map((x) => <li key={x}>{x}</li>)}</ul></div>
  </details>
);

function Tablero({ t, project, onChange }: { t: BarrajeDeTablero; project: Project; onChange: (p: Project, step?: boolean) => void }) {
  const { board: b, resultado, alimentador } = t, v = resultado.valor, id = b.id;
  const visto = v && (v.camino ?? v.caminos.find((c) => c.literal !== 'a')!);
  return (
    <div className="ed-columna">
      <TarjetaCalculo titulo={`Barraje de ${id}`} resultado={resultado} estado={v?.estado}
        principal={{ etiqueta: visto?.literal === 'c' ? 'Suman los interruptores, sin el principal' : 'Suman la fuente y el principal', valor: visto ? visto.suma_A : null, unidad: 'A', decimales: 1 }}
        limite={visto ? { etiqueta: visto.nombre, valor: visto.suma_A, limite: visto.limite_A, unidad: 'A', estado: visto.estado, decimales: 1 } : undefined}
        datos={v ? [
          { nombre: 'La fuente, al 125 %', valor: amperios(v.fuente_A) },
          { nombre: 'Lo más que puede entregar el inversor aquí', valor: `${amperios(v.salidaMaxima_A)}, en la punta opuesta` }
        ] : []}>
        <CampoRango etiqueta="Corriente nominal del barraje" unidad="A" valor={b.barraje?.corriente_A} min={1} max={MAX_A} onValor={(corriente_A) => onChange(cambiarBarraje(project, id, { corriente_A }), true)} />
        {!b.barraje?.corriente_A && <p className="ed-nota">Está en la placa del tablero.</p>}
        {alimentador
          ? <p className="ed-nota">{`Lo protege el interruptor de ${numero(alimentador.breakerRatingA, 0)} A que lo alimenta desde ${alimentador.boardId}.`}</p>
          : <CampoRango etiqueta="Interruptor principal" unidad="A" valor={t.principal_A} min={1} max={MAX_A} onValor={(ratedCurrentA) => onChange({ ...project, boards: project.boards.map((x) => (x.id === id ? { ...x, ratedCurrentA } : x)) }, true)} />}
        <CampoLista etiqueta="Por dónde entra la fuente" valor={b.barraje?.lugarFuente ?? ''} opciones={SIN_DECIR} onCambio={(x) => onChange(cambiarBarraje(project, id, { lugarFuente: (x || undefined) as LugarFuente | undefined }), true)} />
        <p className="ed-nota">{`Entra por ${t.entradas.join(', ')}. Ese interruptor debe ser solo para la fuente y apto para que la corriente le entre por la salida: si está marcado «línea» y «carga», no sirve.`}</p>
      </TarjetaCalculo>
      {v && v.cambios.length > 0 && <Lista titulo="Para que cumpla basta con uno de estos cambios" puntos={v.cambios} abierta />}
      {v && <Lista titulo="Avisos permanentes en el tablero" puntos={v.rotulos} />}
    </div>
  );
}
