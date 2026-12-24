import { useState } from 'react';
import { cables, sizesWith, sizeText } from '../calc/cableTable';
import { CALIBRES } from '../calc/co/herramientas';
import type { Material, Tuberia } from '../calc/co/conductores';
import { cortoSuelto } from '../calc/co/cortocircuito';
import { capacidades, cortoTablero } from '../calc/co/cortocircuitoProyecto';
import { esTrifilar } from '../calc/sistema';
import { setIncomerValue, setSupplyValue } from '../model/supplyEdit';
import type { Board, Feeder, Project } from '../types';
import { CampoLista, CampoNumero, leerNumero, numero, Selector, Sello, TarjetaCalculo } from '../ui/design';

/** Cortocircuito por tablero y capacidad de los interruptores. Solo pregunta y muestra: el cálculo está en calc/co/cortocircuito. */

const kA = (x: number) => `${numero(x, 2)} kA`;
const nombre = (f: Feeder) => [f.id, f.room || f.name].filter(Boolean).join(' · ');
type Dato = 'trafoKva' | 'trafoZPct' | 'faultKa' | 'faultKaFn';

/** Los datos de la red que alimenta el primer tablero. */
function DatosRed({ project, b, onBoard }: { project: Project; b: Board; onBoard: (b: Board) => void }) {
  const s = b.supply ?? {}, partido = esTrifilar(project);
  const [modo, setModo] = useState<'trafo' | 'nivel'>(s.faultKa ? 'nivel' : 'trafo');
  const [textos, setTextos] = useState<Record<string, string>>({});
  const campo = (k: string, valor: number | undefined, guardar: (n: number | undefined) => void) => ({
    valor: textos[k] ?? (valor ? String(valor).replace('.', ',') : ''),
    onCambio: (t: string) => { setTextos((x) => ({ ...x, [k]: t })); const n = leerNumero(t); guardar(t.trim() && n > 0 ? n : undefined); }
  });
  const dato = (k: Dato) => campo(`${b.id}:${k}`, s[k], (n) => onBoard(setSupplyValue(b, k, n)));
  const cambiaModo = (m: 'trafo' | 'nivel') => {
    setModo(m); setTextos({});
    // El nivel de cortocircuito manda sobre el transformador: si se queda, el cálculo no lo suelta.
    if (m === 'trafo' && b.supply?.faultKa) onBoard(setSupplyValue(setSupplyValue(b, 'faultKa', undefined), 'faultKaFn', undefined));
  };
  if (b.sourceKva) return <p className="ed-nota">{`${b.id} tiene su propio transformador, de ${numero(b.sourceKva, 1)} kVA. Se cambia en el tablero.`}</p>;
  const calibres = sizesWith(s.incomer?.cableCsaMm2);
  return (
    <>
      <CampoLista etiqueta="Qué sabes de la red" valor={modo} onCambio={(m) => cambiaModo(m as 'trafo' | 'nivel')} opciones={{ trafo: 'El transformador que alimenta', nivel: 'El cortocircuito en la entrega' }} />
      {modo === 'trafo' ? (
        <>
          <CampoNumero etiqueta="Potencia del transformador" unidad="kVA" {...dato('trafoKva')} />
          <CampoNumero etiqueta="Impedancia de placa" unidad="%" {...dato('trafoZPct')} />
        </>
      ) : (
        <>
          <CampoNumero etiqueta={partido ? 'Entre fases, en la entrega' : 'Trifásico, en la entrega'} unidad="kA" {...dato('faultKa')} />
          {partido && <CampoNumero etiqueta="Fase a neutro, en la entrega" unidad="kA" {...dato('faultKaFn')} />}
        </>
      )}
      <CampoLista etiqueta="Cable hasta el primer tablero" valor={String(s.incomer?.cableCsaMm2 || '')} onCambio={(x) => onBoard(setIncomerValue(b, 'cableCsaMm2', x ? +x : undefined))}
        opciones={[['', 'Ninguno'], ...(calibres.length ? calibres : cables().map((c) => c.csaMm2)).map((c): [string, string] => [String(c), sizeText(c)])]} />
      {!!s.incomer?.cableCsaMm2 && <CampoNumero etiqueta="Longitud de ese cable" unidad="m" {...campo(`${b.id}:lengthM`, s.incomer.lengthM, (n) => onBoard(setIncomerValue(b, 'lengthM', n)))} />}
    </>
  );
}

/** En la página de protecciones: el cortocircuito de cada tablero, con sus pasos, y los interruptores que no lo aguantan. */
export default function CortocircuitoNormas({ project, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const [visto, setVisto] = useState<string>(), b = project.boards.find((x) => x.id === visto) ?? project.boards.find((x) => !x.upstreamId) ?? project.boards[0];
  if (!b) return null;
  let raiz = b;
  for (const v = new Set<string>(); raiz.upstreamId && !v.has(raiz.id);) { v.add(raiz.id); raiz = project.boards.find((x) => x.id === raiz.upstreamId) ?? raiz; }
  const partido = esTrifilar(project), r = cortoTablero(project, b.id), v = r.valor;
  const todos = capacidades(project), malos = todos.filter((c) => c.estado !== 'cumple').sort((a, c) => a.capacidad_kA - c.capacidad_kA || c.corto_kA - a.corto_kA);
  const estado = !v ? undefined : malos.some((c) => c.estado === 'no-cumple') ? 'no-cumple' as const : malos.length ? 'revisar' as const : 'cumple' as const;
  const guardar = (nuevo: Board) => onChange({ ...project, boards: project.boards.map((x) => (x.id === nuevo.id ? nuevo : x)) });
  return (
    <section className="ed-pareja ed-seccion" lang="es" aria-label="Cortocircuito">
      <TarjetaCalculo titulo="Cortocircuito" resultado={r} estado={estado} principal={{ etiqueta: `La mayor falla en ${b.id}`, valor: v?.mayor_kA ?? null, unidad: 'kA' }}>
        {project.boards.length > 1 && <CampoLista etiqueta="Tablero" valor={b.id} opciones={project.boards.map((x): [string, string] => [x.id, `${x.id} · ${x.name}`])} onCambio={setVisto} />}
        <DatosRed key={raiz.id} project={project} b={raiz} onBoard={guardar} />
      </TarjetaCalculo>
      <div className="ed-columna">
        {v && (
          <dl className="ed-datos">
            <div><dt>{partido ? 'Entre fases' : 'Trifásica'}</dt><dd>{kA(v.maxima_kA)}</dd></div>
            {v.faseNeutro_kA !== undefined && <div><dt>De fase a neutro</dt><dd>{kA(v.faseNeutro_kA)}</dd></div>}
            {v.minima_kA !== undefined && <div><dt>La menor</dt><dd>{`${kA(v.minima_kA)}. Con ella se revisa que el interruptor dispare.`}</dd></div>}
          </dl>
        )}
        <p className="ed-nota">{!v ? 'Con los datos de la red se revisa si cada interruptor aguanta la falla del tablero del que sale.'
          : malos.length === 0 ? `Los ${todos.length} interruptores aguantan la mayor falla de su tablero.`
            : `${malos.length} de ${todos.length} interruptores no aguantan la mayor falla de su tablero. Cámbialos por unos de más capacidad de interrupción.`}</p>
        {malos.length > 0 && (
          <ul className="ed-estados">
            {malos.slice(0, 12).map((c) => <li key={c.f.id}><span>{nombre(c.f)}<small>{c.capacidad_kA > 0 ? `Aguanta ${kA(c.capacidad_kA)} y la falla en ${c.f.boardId} es de ${kA(c.corto_kA)}` : `Falta su capacidad. La falla en ${c.f.boardId} es de ${kA(c.corto_kA)}`}</small></span><Sello estado={c.estado} /></li>)}
          </ul>
        )}
      </div>
    </section>
  );
}

const REDES = { '1f3h': ['120/240 V, monofásica', 240], '208': ['120/208 V, trifásica', 208], '220': ['127/220 V, trifásica', 220], '480': ['277/480 V, trifásica', 480] } as const;
const LISTA_CALIBRES = CALIBRES.map((c): [string, string] => [c.calibre, c.texto]);

/** Herramienta de bolsillo: el cortocircuito al final de un cable que sale de un transformador. */
export function TarjetaCortocircuito() {
  const [red, setRed] = useState<keyof typeof REDES>('1f3h');
  const [kva, setKva] = useState('25');
  const [z, setZ] = useState('3');
  const [largo, setLargo] = useState('20');
  const [calibre, setCalibre] = useState('2');
  const [material, setMaterial] = useState<Material>('cobre');
  const [tuberia, setTuberia] = useState<Tuberia>('pvc');
  const partido = red === '1f3h';
  const r = cortoSuelto({ sistema: partido ? '1f3h' : '3f', tension_V: REDES[red][1], potencia_kVA: leerNumero(kva), impedancia_pct: leerNumero(z), calibre, material, tuberia, longitud_m: largo.trim() ? leerNumero(largo) : 0 }), v = r.valor;
  return (
    <TarjetaCalculo titulo="Cortocircuito" resultado={r} principal={{ etiqueta: 'La mayor falla', valor: v ? v.mayor_A / 1000 : null, unidad: 'kA' }}>
      <CampoLista etiqueta="Red" valor={red} opciones={Object.entries(REDES).map(([id, [t]]): [string, string] => [id, t])} onCambio={(x) => setRed(x as keyof typeof REDES)} />
      <CampoNumero etiqueta="Potencia del transformador" unidad="kVA" valor={kva} onCambio={setKva} />
      <CampoNumero etiqueta="Impedancia de placa" unidad="%" valor={z} onCambio={setZ} />
      <CampoNumero etiqueta="Longitud del cable" unidad="m" valor={largo} onCambio={setLargo} />
      <CampoLista etiqueta="Calibre" valor={calibre} opciones={LISTA_CALIBRES} onCambio={setCalibre} />
      <span className="ed-etiqueta">Material</span>
      <Selector etiqueta="Material" valor={material} onCambio={setMaterial} opciones={[{ id: 'cobre', texto: 'Cobre' }, { id: 'aluminio', texto: 'Aluminio' }]} />
      <span className="ed-etiqueta">Tubería</span>
      <Selector etiqueta="Tubería" valor={tuberia} onCambio={setTuberia} opciones={[{ id: 'pvc', texto: 'PVC' }, { id: 'aluminio', texto: 'Aluminio' }, { id: 'acero', texto: 'Acero' }]} />
      {v && (
        <dl className="ed-datos">
          <div><dt>{partido ? 'Entre fases' : 'Trifásica'}</dt><dd>{kA(v.entreFases_A / 1000)}</dd></div>
          {v.faseNeutro_A !== undefined && <div><dt>De fase a neutro</dt><dd>{kA(v.faseNeutro_A / 1000)}</dd></div>}
        </dl>
      )}
    </TarjetaCalculo>
  );
}
