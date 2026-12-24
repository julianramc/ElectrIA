import { useState } from 'react';
import type { Material, Tuberia } from '../calc/co/conductores';
import { CALIBRES } from '../calc/co/herramientas';
import { CONEXIONES, NOMBRE_TRAMO, regulacionSuelta, type LimiteVerificado, type Regulacion, type TipoTramo } from '../calc/co/regulacion';
import { peoresCasos, regulacionCircuito } from '../calc/co/regulacionProyecto';
import type { Feeder, Project } from '../types';
import { CampoLista, CampoNumero, leerNumero, MedidorLimite, numero, Selector, TarjetaCalculo } from '../ui/design';

/** Caída de tensión por tramos contra el RETIE y la NTC 2050. Solo muestra: el cálculo está en calc/co/regulacion. */

const pct = (x: number) => `${numero(x, 2)} %`;
const Medidor = ({ l }: { l: LimiteVerificado }) => (
  <MedidorLimite etiqueta={`${l.nombre}, ${l.obligatorio ? 'obligatorio' : 'recomendado'}`} valor={l.caida_pct} limite={l.limite_pct} unidad="%" estado={l.estado} />
);

function Tramos({ v }: { v: Regulacion }) {
  return (
    <dl className="ed-datos">
      {v.tramos.map((t, i) => (
        <div key={i}>
          <dt>{NOMBRE_TRAMO[t.tipo]}</dt>
          <dd>{`${t.nombre}: ${pct(t.caida_pct)}${i > 0 ? `, van ${pct(t.acumulada_pct)}` : ''}`}</dd>
        </div>
      ))}
    </dl>
  );
}

/** En la página de caída de tensión: un circuito, tramo por tramo, y el más exigido del proyecto en cada límite. Empieza en el
 * más exigido; `f` es la fila que el usuario escoge en la página. */
export default function RegulacionNormas({ project, f: fila }: { project: Project; f?: Feeder }) {
  const [visto, setVisto] = useState<{ fila?: string; id: string }>();
  const peores = peoresCasos(project), elegido = visto && visto.fila === fila?.id ? project.feeders.find((x) => x.id === visto.id) : undefined;
  const f = elegido ?? fila ?? peores.find((p) => p.id === 'interior')?.f ?? peores[0]?.f;
  if (!f) return null;
  const r = regulacionCircuito(project, f), v = r.valor;
  const nombre = (x: Feeder) => [x.id, x.feedsBoardId ? project.boards.find((b) => b.id === x.feedsBoardId)?.name : x.room || x.name].filter(Boolean).join(' · ');
  return (
    <section className="ed-pareja ed-seccion" lang="es" aria-label="Límites de caída de tensión">
      <TarjetaCalculo titulo="Caída por tramos" resultado={r} estado={v?.estado} principal={{ etiqueta: 'De la red a la carga', valor: v?.total_pct ?? null, unidad: '%' }}>
        <CampoLista etiqueta="Circuito" valor={f.id} opciones={project.feeders.filter((x) => !x.generation).map((x): [string, string] => [x.id, nombre(x)])} onCambio={(id) => setVisto({ fila: fila?.id, id })} />
        {!peores.some((p) => p.id === 'acometida') && <p className="ed-nota">Falta la acometida. Escribe su longitud y su calibre en el primer tablero, o márcala en el cable que llega al tablero general.</p>}
      </TarjetaCalculo>
      <div className="ed-columna">
        {v && <Tramos v={v} />}
        {v && <div className="ed-grafica ed-columna">{v.limites.map((l) => <Medidor key={l.id} l={l} />)}</div>}
        <dl className="ed-datos">
          {peores.map((p) => <div key={p.id}><dt>{p.nombre}</dt><dd>{`El más exigido es ${nombre(p.f)}, con ${pct(p.caida_pct)}`}</dd></div>)}
        </dl>
      </div>
    </section>
  );
}

type Textos = { conexion: string; corriente: string; longitud: string; calibre: string };
const INICIAL: Record<TipoTramo, Textos> = {
  acometida: { conexion: 'ff-240', corriente: '60', longitud: '15', calibre: '4' },
  alimentador: { conexion: 'ff-240', corriente: '40', longitud: '', calibre: '8' },
  ramal: { conexion: 'fn-120', corriente: '12', longitud: '20', calibre: '12' }
};
const TIPOS: readonly TipoTramo[] = ['acometida', 'alimentador', 'ramal'];
const LISTA_CONEXIONES = CONEXIONES.map((c): [string, string] => [c.id, c.nombre]), LISTA_CALIBRES = CALIBRES.map((c): [string, string] => [c.calibre, c.texto]);

/** Herramienta de bolsillo: la misma cuenta sin proyecto. */
export function TarjetaRegulacion() {
  const [material, setMaterial] = useState<Material>('cobre');
  const [tuberia, setTuberia] = useState<Tuberia>('pvc');
  const [fp, setFp] = useState('0,9');
  const [t, setT] = useState(INICIAL);
  const r = regulacionSuelta({
    material, tuberia, factorPotencia: leerNumero(fp),
    tramos: TIPOS.map((tipo) => ({ tipo, conexion: t[tipo].conexion, corriente_A: leerNumero(t[tipo].corriente), longitud_m: leerNumero(t[tipo].longitud), calibre: t[tipo].calibre }))
  }), v = r.valor;
  const cambia = (tipo: TipoTramo, x: Partial<Textos>) => setT((a) => ({ ...a, [tipo]: { ...a[tipo], ...x } }));
  return (
    <TarjetaCalculo titulo="Regulación de tensión" resultado={r} estado={v?.estado} principal={{ etiqueta: 'De la red a la carga', valor: v?.total_pct ?? null, unidad: '%' }}>
      {TIPOS.map((tipo) => (
        <details key={tipo} className="ed-grupo" open={tipo === 'ramal'}>
          <summary>{`${NOMBRE_TRAMO[tipo]}: ${t[tipo].longitud ? `${t[tipo].longitud} m en ${CALIBRES.find((c) => c.calibre === t[tipo].calibre)!.texto}` : 'no se cuenta'}`}</summary>
          <div>
            <CampoLista etiqueta="Conexión" valor={t[tipo].conexion} opciones={LISTA_CONEXIONES} onCambio={(conexion) => cambia(tipo, { conexion })} />
            <CampoNumero etiqueta="Corriente" unidad="A" valor={t[tipo].corriente} onCambio={(corriente) => cambia(tipo, { corriente })} />
            <CampoNumero etiqueta="Longitud, de ida" unidad="m" valor={t[tipo].longitud} onCambio={(longitud) => cambia(tipo, { longitud })} />
            <CampoLista etiqueta="Calibre" valor={t[tipo].calibre} opciones={LISTA_CALIBRES} onCambio={(calibre) => cambia(tipo, { calibre })} />
          </div>
        </details>
      ))}
      <CampoNumero etiqueta="Factor de potencia" unidad="" valor={fp} onCambio={setFp} />
      <span className="ed-etiqueta">Material</span>
      <Selector etiqueta="Material" valor={material} onCambio={setMaterial} opciones={[{ id: 'cobre', texto: 'Cobre' }, { id: 'aluminio', texto: 'Aluminio' }]} />
      <span className="ed-etiqueta">Tubería</span>
      <Selector etiqueta="Tubería" valor={tuberia} onCambio={setTuberia} opciones={[{ id: 'pvc', texto: 'PVC' }, { id: 'aluminio', texto: 'Aluminio' }, { id: 'acero', texto: 'Acero' }]} />
      {v && <div className="ed-columna">{v.limites.map((l) => <Medidor key={l.id} l={l} />)}</div>}
    </TarjetaCalculo>
  );
}
