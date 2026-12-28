import { sizeText } from '../calc/cableTable';
import { CLASES, USOS, type ClaseDemanda } from '../calc/co/demanda';
import { curvaDe, demandaTablero, vehiculosDe, type DemandaElegida, type MetodoDemanda } from '../calc/co/demandaTablero';
import { nombreCircuito } from '../calc/co/tablero';
import { evaluateFeeder } from '../calc/electrical';
import { boardTotals } from '../calc/summary';
import { operadorDe } from '../norms/operadores';
import type { Board, Project } from '../types';
import { CampoLista, CampoRango, numero, TarjetaCalculo } from '../ui/design';

const VACIO = { valor: null, pasos: [], advertencias: [], referencias: [] };
const LISTA_USOS = Object.fromEntries(USOS.map((u) => [u.id, u.nombre]));
const va = (x: number) => `${numero(x, 0)} VA`;

/** La demanda máxima de un tablero con el método que elija el usuario, y el factor que se aplicó a cada tipo de carga.
 * Solo pregunta y muestra: el cálculo está en calc/co/demandaTablero. */
export default function DemandaTablero({ project, board, onTablero, onClase }: {
  project: Project; board: Board; onTablero: (p: Partial<Board>) => void; onClase: (circuito: string, clase: ClaseDemanda) => void;
}) {
  const o = operadorDe(project), curvas = o.demanda?.curvas ?? [];
  const metodos = { propios: 'Factor de cada circuito', general: 'NTC 2050, general', opcional: 'NTC 2050, opcional', ...(curvas.length || board.demanda?.metodo === 'epm' ? { epm: `${o.nombre}, varias viviendas` } : {}) };
  const d = board.demanda, r = demandaTablero(project, board), v = r?.resultado.valor, t = boardTotals(project, board.id);
  const v625 = vehiculosDe(project, board.id), gestion = board.gestionVehiculos_A;
  const entrada = project.feeders.find((f) => f.feedsBoardId === board.id && f.boardId === board.upstreamId);
  const cambia = (x: Partial<DemandaElegida>) => d && onTablero({ demanda: { ...d, ...x } });
  const entero = (k: 'viviendas' | 'locales') => (x: number) => cambia({ [k]: Math.round(x) });
  return (
    <section className="ed-pareja ed-seccion" lang="es" aria-label="Demanda del tablero">
      <TarjetaCalculo titulo="Demanda del tablero" resultado={r?.resultado ?? VACIO}
        principal={{ etiqueta: 'Demanda máxima', valor: d ? (v ? v.demanda_VA / 1000 : null) : Math.hypot(t.demandKw, t.demandKvar), unidad: 'kVA', decimales: 2 }}>
        <CampoLista etiqueta="Cómo se calcula" valor={d?.metodo ?? 'propios'} opciones={metodos}
          onCambio={(m) => onTablero({ demanda: m === 'propios' ? undefined : { ...d, metodo: m as MetodoDemanda } })} />
        {!d && <p className="ed-nota">{`Hoy se suma cada circuito con su factor de demanda. Elige la NTC 2050 para una casa o un local${curvas.length ? `, o ${o.nombre} para el tablero que alimenta varias viviendas` : ''}.`}</p>}
        {d?.metodo === 'general' && <CampoLista etiqueta="Uso" valor={d.uso ?? 'vivienda'} opciones={LISTA_USOS} onCambio={(uso) => cambia({ uso })} />}
        {d && d.metodo !== 'epm' && (
          <>
            <CampoRango etiqueta="Área construida" unidad="m²" valor={d.area_m2} min={1} max={1000000} onValor={(area_m2) => cambia({ area_m2 })} />
            <p className="ed-nota">Con las medidas de afuera, sin garajes ni balcones abiertos.</p>
            {r && r.circuitos.length > 0 && (
              <details className="ed-grupo">
                <summary>{`Tipo de cada circuito (${r.circuitos.length})`}</summary>
                <div>
                  <p className="ed-nota">La app lo saca de los puntos. Marca tú las tomas de cocina y de lavandería.</p>
                  {r.circuitos.map(({ feeder: f, clase }) => (
                    <CampoLista key={f.id} etiqueta={[f.boardId !== board.id && f.boardId, nombreCircuito(project, f.phase, f.way), f.room || f.name].filter(Boolean).join(' · ')}
                      valor={clase} opciones={CLASES} onCambio={(c) => onClase(f.id, c as ClaseDemanda)} />
                  ))}
                </div>
              </details>
            )}
          </>
        )}
        {v625.circuitos.length > 0 && (
          <>
            <CampoLista etiqueta="Gestión de carga de los vehículos" valor={gestion ? 'si' : 'no'} opciones={{ no: 'No hay', si: 'Automática, con un límite' }}
              onCambio={(x) => onTablero({ gestionVehiculos_A: x === 'si' ? Math.max(1, Math.round(v625.corriente_A)) : undefined })} />
            {gestion && <CampoRango etiqueta="Límite para todos los cargadores" unidad="A" valor={gestion} min={1} max={6000} onValor={(gestionVehiculos_A) => onTablero({ gestionVehiculos_A })} />}
            <p className="ed-nota">{`${v625.circuitos.length === 1 ? 'El cargador pide' : `Los ${v625.circuitos.length} cargadores al tiempo piden`} ${numero(v625.corriente_A, 1)} A. Cuentan completos, porque es carga continua, o por el límite que tenga fijo el sistema automático (NTC 2050, 625.42).`}</p>
          </>
        )}
        {d?.metodo === 'epm' && curvas.length > 0 && (
          <>
            <CampoLista etiqueta="Estrato" valor={curvaDe(d, o)} opciones={curvas.map((c): [string, string] => [c.id, c.nombre])} onCambio={(curva) => cambia({ curva })} />
            <CampoRango etiqueta="Viviendas" unidad="viviendas" valor={d.viviendas} min={0} max={10000} onValor={entero('viviendas')} />
            <CampoRango etiqueta="Locales u oficinas" unidad="locales" valor={d.locales} min={0} max={10000} onValor={entero('locales')} />
            {(d.locales ?? 0) > 0 && <CampoRango etiqueta="Demanda de los locales, sumada" unidad="kVA" valor={d.locales_kVA} min={0} max={100000} onValor={(locales_kVA) => cambia({ locales_kVA })} />}
            <CampoRango etiqueta="Demanda de las zonas comunes" unidad="kVA" valor={d.comunes_kVA} min={0} max={100000} onValor={(comunes_kVA) => cambia({ comunes_kVA })} />
          </>
        )}
      </TarjetaCalculo>
      {v && r && (
        <div className="ed-columna">
          <dl className="ed-datos">
            {v.grupos.map((g) => (
              <div key={g.nombre}>
                <dt>{g.nombre}</dt>
                <dd>{g.conectada_VA === 0 && g.factor === 1 ? va(g.demanda_VA) : Math.abs(g.factor - 1) < 1e-9 ? `${va(g.demanda_VA)}, al 100 %` : `${va(g.contada_VA)} × ${numero(g.factor)} = ${va(g.demanda_VA)}`}<br /><span className="ed-nota">{g.numeral}</span></dd>
              </div>
            ))}
          </dl>
          <dl className="ed-datos">
            {d?.metodo !== 'epm' && <div><dt>Carga instalada</dt><dd>{va(v.conectada_VA)}</dd></div>}
            {v.conectada_VA > 0 && <div><dt>Factor del tablero</dt><dd>{`${numero(v.demanda_VA / v.conectada_VA)}, la demanda sobre ${d?.metodo === 'epm' ? 'la suma de las demandas' : 'la carga instalada'}`}</dd></div>}
            {r.corriente_A !== undefined && <div><dt>Corriente</dt><dd>{`${numero(r.corriente_A, 1)} A con las fases parejas`}</dd></div>}
            {entrada && r.factor !== undefined && <div><dt>Acometida</dt><dd>{`${numero(evaluateFeeder(project, entrada).ib, 1)} A en la fase más cargada. Tiene ${sizeText(entrada.cableCsaMm2)} y ${entrada.breakerRatingA} A`}</dd></div>}
          </dl>
          <p className="ed-nota">{r.factor !== undefined ? 'Esta demanda ya cuenta en la acometida, el unifilar y el cuadro de cargas. Cambiarla no cambia el cable ni el interruptor que elegiste.' : 'Esta demanda todavía no cambia la acometida. Arriba dice por qué.'}</p>
        </div>
      )}
    </section>
  );
}
