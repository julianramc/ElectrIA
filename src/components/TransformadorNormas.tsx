import { useState } from 'react';
import { tr } from '../idioma';
import { factorK, placas, type FasesTransformador } from '../calc/co/transformador';
import { datosDelProyecto, pedidoTransformador, ponerTransformador, primariosDe, transformador, transformadorDelProyecto, type PedidoTransformador, type Transformador, type TransformadorElegido } from '../calc/co/transformadorProyecto';
import type { Estado } from '../calc/resultado';
import { EPM, operadorDe, type Con } from '../norms/operadores';
import type { Project } from '../types';
import { Boton, CampoLista, CampoNumero, leerNumero, MedidorLimite, numero, TarjetaCalculo } from '../ui/design';
import { ConOperador, SelectorOperador } from './OperadorRed';
import { Page } from './ui';

/** Transformador de distribución: potencia, protección en los dos lados, pérdidas y caída. Solo pregunta y muestra: el cálculo
 * está en calc/co/transformador. */

type Numerico = 'demanda_kVA' | 'secundario_V' | 'tasa_pct' | 'anios' | 'reserva_pct' | 'factorPotencia' | 'factorCarga' | 'thd_pct';
const kVA = (n: number) => `${numero(n, n % 1 ? 1 : 0)} kVA`;
const PEOR: readonly Estado[] = ['cumple', 'revisar', 'no-cumple'];
const peor = (...e: (Estado | undefined)[]): Estado => PEOR[Math.max(...e.map((x) => PEOR.indexOf(x ?? 'cumple')))];

/** De la red de media tensión al tablero. Es un dibujo propio, sin escala. */
function Esquema({ p, t }: { p: PedidoTransformador; t: Transformador }) {
  const s = t.capacidad.valor!.placa.potencia_kVA, x = t.proteccion?.valor, fusible = x?.fusibleMaximo_A ? `${x.fusibleMaximo_A} A máx.` : 'Fusible', bt = x?.interruptorBt_A ? `${numero(x.interruptorBt_A, 0)} A` : 'Varios';
  return (
    <figure className="ed-grafica ed-esquema ed-unifilar">
      <svg viewBox="0 0 360 80" role="img" aria-label={`De la red de ${numero(p.primario_kV, 2)} kV al tablero: descargador, fusible de ${fusible}, transformador de ${kVA(s)}, interruptor de ${bt} y tablero`}>
        <line x1={14} x2={14} y1={14} y2={46} /><line x1={14} x2={84} y1={30} y2={30} />
        <line x1={50} x2={50} y1={30} y2={44} /><rect x={45} y={44} width={10} height={16} /><line x1={50} x2={50} y1={60} y2={68} /><line x1={42} x2={58} y1={68} y2={68} /><line x1={46} x2={54} y1={72} y2={72} />
        <circle cx={84} cy={30} r={2.5} /><line x1={86} x2={108} y1={29} y2={18} /><circle cx={110} cy={30} r={2.5} /><line x1={112} x2={146} y1={30} y2={30} />
        <circle cx={160} cy={30} r={14} /><circle cx={178} cy={30} r={14} />
        <line x1={192} x2={236} y1={30} y2={30} /><circle cx={238} cy={30} r={2.5} /><line x1={240} x2={262} y1={29} y2={18} /><circle cx={264} cy={30} r={2.5} />
        <line x1={266} x2={312} y1={30} y2={30} /><rect x={312} y={12} width={26} height={38} />
        <text x={34} y={10}>{`${numero(p.primario_kV, 2)} kV`}</text><text x={98} y={64}>{fusible}</text><text x={169} y={64}>{kVA(s)}</text><text x={251} y={64}>{bt}</text><text x={325} y={64}>Tablero</text>
      </svg>
      <figcaption>De la red de media tensión al tablero, sin escala</figcaption>
    </figure>
  );
}

function Resultados({ p, t, o, project }: { p: PedidoTransformador; t: Transformador; o: Con<'transformador'>; project?: Project }) {
  const c = t.capacidad.valor!, x = t.proteccion?.valor, q = t.perdidas?.valor, k = p.thd_pct === undefined ? undefined : factorK(p.thd_pct, o), hay = project && transformadorDelProyecto(project);
  return (
    <>
      <div className="ed-grafica ed-columna">
        <MedidorLimite etiqueta={p.futuro === 'crece' ? `Carga en ${p.anios} ${p.anios === 1 ? 'año' : 'años'}` : 'Carga con la reserva'} valor={c.cargaFutura_pct} limite={100} unidad="%" estado={c.estado} />
        {q && <MedidorLimite etiqueta="Pérdidas de energía" valor={q.perdidas_pct} limite={o.transformador.maximaPerdida_pct.valor} unidad="%" estado={q.estado} />}
      </div>
      <dl className="ed-datos">
        <div><dt>Carga hoy</dt><dd>{`${numero(c.carga_pct, 0)} % de ${kVA(c.real_kVA ?? c.placa.potencia_kVA)}`}</dd></div>
        {x && <div><dt>Media tensión</dt><dd>{`${numero(x.primaria_A, 2)} A. Fusible de expulsión de ${x.fusibleMaximo_A ?? '—'} A como máximo${x.limitador_A ? `. En celda, limitador de ${x.limitador_A} A` : ''}`}</dd></div>}
        {x && <div><dt>Baja tensión</dt><dd>{`${numero(x.secundaria_A, 0)} A. ${x.interruptorBt_A ? `Interruptor hasta de ${numero(x.interruptorBt_A, 0)} A` : 'Reparte la salida en varios interruptores'}`}</dd></div>}
        {x && <div><dt>Cortocircuito</dt><dd>{`${numero(x.corto_kA, 1)} kA en los bornes, si la red no lo limita`}</dd></div>}
        {t.regulacion?.valor && <div><dt>Caída</dt><dd>{`${numero(t.regulacion.valor.caida_pct, 2)} % en el transformador`}</dd></div>}
        {q && <div><dt>Pérdidas</dt><dd>{`${numero(q.total_W, 0)} W, ${numero(q.energia_kWh, 0)} kWh al año`}</dd></div>}
        <div><dt>Placa</dt><dd>{`Impedancia de ${numero(c.placa.impedancia_pct, 1)} %. Hasta ${numero(c.placa.nucleo_W, 0)} W en el núcleo y ${numero(c.placa.devanados_W, 0)} W en los devanados`}</dd></div>
        {k !== undefined && <div><dt>Armónicos</dt><dd>{k === 1 ? 'No pide factor K' : `Pídelo con factor K de ${k}`}</dd></div>}
        {hay && <div><dt>En tu proyecto</dt><dd>{`${kVA(hay.potencia_kVA)}${hay.impedancia_pct ? `, ${numero(hay.impedancia_pct, 1)} % de impedancia` : ''}${hay.propio ? '' : ', de la red'}`}</dd></div>}
      </dl>
    </>
  );
}

function useTransformador(v: TransformadorElegido, datos: TransformadorElegido, onCambio: (v: TransformadorElegido) => void, o: Con<'transformador'>) {
  const [textos, setTextos] = useState<Partial<Record<Numerico, string>>>({}), p = pedidoTransformador(v, datos, o), t = transformador(p, o), c = t.capacidad.valor;
  const pon = (x: TransformadorElegido) => onCambio({ ...v, ...x });
  const campo = (k: Numerico, etiqueta: string, unidad: string, cero = false) => (
    <CampoNumero etiqueta={etiqueta} unidad={unidad} valor={textos[k] ?? (p[k] || (cero && p[k] === 0) ? String(p[k]).replace('.', ',') : '')}
      onCambio={(x) => { setTextos((a) => ({ ...a, [k]: x })); const n = leerNumero(x); pon({ [k]: x.trim() && (n > 0 || (cero && n === 0)) ? n : undefined }); }} />
  );
  const partes = [t.capacidad, t.proteccion, t.perdidas, t.regulacion].filter((x) => x !== undefined), deEjemplo = [p.futuro === 'crece' && v.tasa_pct === undefined && `el crecimiento (${numero(o.transformador.ejemplo.tasa_pct, 1)} %)`, v.factorCarga === undefined && `el factor de carga (${numero(o.transformador.ejemplo.factorCarga, 3)})`].filter(Boolean);
  const todo = {
    valor: c, pasos: partes.flatMap((x) => x.pasos), referencias: partes.flatMap((x) => x.referencias).filter((r, i, a) => a.findIndex((y) => y.norma === r.norma && y.numeral === r.numeral) === i),
    advertencias: [...partes.flatMap((x) => x.advertencias), ...(c && deEjemplo.length ? [`${deEjemplo.join(' y ').replace(/^e/, 'E')} ${deEjemplo.length > 1 ? 'son los' : 'es el'} de los ejemplos de ${o.nombre}. Cámbialo${deEjemplo.length > 1 ? 's' : ''} si conoces ${deEjemplo.length > 1 ? 'los tuyos' : 'el tuyo'}.`] : [])]
  };
  const calculada = transformador({ ...p, potencia_kVA: undefined }, o).capacidad.valor?.placa.potencia_kVA;
  const tarjeta = (
    <TarjetaCalculo titulo="Transformador" resultado={todo} estado={c ? peor(c.estado, t.perdidas?.valor?.estado) : undefined} principal={{ etiqueta: 'Potencia', valor: c?.placa.potencia_kVA ?? null, unidad: 'kVA', decimales: c && c.placa.potencia_kVA % 1 ? 1 : 0 }}>
      {campo('demanda_kVA', 'Demanda', 'kVA')}
      <CampoLista etiqueta="Tipo" valor={String(p.fases)} opciones={{ 1: 'Monofásico', 3: 'Trifásico' }} onCambio={(x) => { const { primario_kV: _p, secundario_V: _s, potencia_kVA: _k, ...resto } = v; onCambio({ ...resto, fases: Number(x) as FasesTransformador }); setTextos({}); }} />
      <CampoLista etiqueta="Media tensión" valor={String(p.primario_kV)} opciones={primariosDe(o, p.fases).map((x): [string, string] => [String(x), `${numero(x, 2)} kV`])} onCambio={(x) => pon({ primario_kV: Number(x) })} />
      {campo('secundario_V', 'Baja tensión', 'V')}
      <CampoLista etiqueta="Carga a futuro" valor={p.futuro} opciones={{ crece: 'Crece cada año', reserva: 'Reserva fija' }} onCambio={(x) => pon({ futuro: x as 'crece' | 'reserva' })} />
      {p.futuro === 'crece' ? <>{campo('tasa_pct', 'Crecimiento al año', '%', true)}{campo('anios', 'Años', '')}</> : campo('reserva_pct', 'Reserva', '%', true)}
      <CampoLista etiqueta="Potencia" valor={p.potencia_kVA ? String(p.potencia_kVA) : ''} opciones={[['', calculada ? `La que alcanza, ${kVA(calculada)}` : 'La que alcanza'], ...placas(p.fases, p.primario_kV, o).map((x): [string, string] => [String(x.potencia_kVA), kVA(x.potencia_kVA)])]} onCambio={(x) => pon({ potencia_kVA: x ? Number(x) : undefined })} />
      <details className="ed-grupo">
        <summary>Más datos</summary>
        <div>
          <CampoLista etiqueta="Clase" valor={p.bajasPerdidas ? 'si' : 'no'} opciones={{ no: 'Corriente', si: `Bajas pérdidas de ${o.nombre}` }} onCambio={(x) => pon({ bajasPerdidas: x === 'si' })} />
          <CampoLista etiqueta="Lugar" valor={p.supervisado ? 'si' : 'no'} opciones={{ no: 'Cualquiera', si: 'Con supervisión' }} onCambio={(x) => pon({ supervisado: x === 'si' })} />
          {campo('factorPotencia', 'Factor de potencia', '')}
          {campo('factorCarga', 'Factor de carga', '')}
          {campo('thd_pct', 'Distorsión de corriente', '%', true)}
        </div>
      </details>
    </TarjetaCalculo>
  );
  return { p, t, tarjeta };
}

function Tarjeta({ project, onChange, o }: { project: Project; onChange: (p: Project) => void; o: Con<'transformador'> }) {
  const datos = datosDelProyecto(project), { p, t, tarjeta } = useTransformador(project.transformadorCo ?? {}, datos, (transformadorCo) => onChange({ ...project, transformadorCo }), o);
  const placa = t.capacidad.valor?.placa, hay = transformadorDelProyecto(project), igual = !!placa && hay?.potencia_kVA === placa.potencia_kVA && hay.impedancia_pct === placa.impedancia_pct;
  return (
    <section className="ed-pareja ed-seccion" lang="es" aria-label="Transformador">
      {tarjeta}
      <div className="ed-columna">
        {placa ? (
          <>
            <Esquema p={p} t={t} /><Resultados p={p} t={t} o={o} project={project} />
            {igual ? <p className="ed-nota">Tu proyecto ya trabaja con este transformador.</p> : (
              <div className="ed-acciones"><Boton principal onClick={() => onChange(ponerTransformador(project, placa, p.primario_kV))}>{`Usar ${kVA(placa.potencia_kVA)} en el proyecto`}</Boton></div>
            )}
          </>
        ) : <p className="ed-nota">Escribe la demanda para ver la potencia, las protecciones y las pérdidas.</p>}
      </div>
    </section>
  );
}

export default function TransformadorNormas({ project, onChange }: { project: Project; onChange: (p: Project) => void }) {
  return (
    <Page title={tr('Transformador')} intro={tr('La potencia que pide tu proyecto, el fusible y el interruptor, y cuánta energía pierde el transformador.')}>
      <div className="ed-operador ed-seccion" lang="es"><SelectorOperador project={project} onChange={onChange} /></div>
      <ConOperador o={operadorDe(project)} temas={['transformador']}>{(o) => <Tarjeta key={o.id} project={project} onChange={onChange} o={o} />}</ConOperador>
    </Page>
  );
}

/** Herramienta de bolsillo: la misma tarjeta sin proyecto, con las normas de EPM. */
export function TarjetaTransformador() {
  const [v, setV] = useState<TransformadorElegido>({ demanda_kVA: 40, fases: 3 }), { p, t, tarjeta } = useTransformador(v, {}, setV, EPM);
  return <div className="ed-columna">{tarjeta}{t.capacidad.valor && <Resultados p={p} t={t} o={EPM} />}</div>;
}
