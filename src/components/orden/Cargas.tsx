import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookText, ChevronRight, CircleCheck, CircleHelp, CircleX, Copy, Plus, Trash2, TriangleAlert, Wrench } from 'lucide-react';
import { INTERRUPTORES_A } from '../../calc/co/ampacidad';
import { cables, sizeText } from '../../calc/cableTable';
import type { Estado } from '../../calc/resultado';
import { balancePhases, deleteCircuit, duplicateCircuit } from '../../model/schedule';
import { agregarCircuito, editarCircuito, filasDe, plantilla, porQueEsteCable, tablerosDe, tipoDe, TIPOS, totalDe, type Fila, type TipoCircuito } from '../../orden/circuitos';
import { agregarConjunto, agregarTablero, ajustarAlimentadores } from '../../orden/crear';
import type { Project } from '../../types';
import { Boton, CampoLista, CampoNumero, ChipNorma, leerNumero, MedidorLimite, numero, PanelLateral, Sello } from '../../ui/design';
import { PieAcciones, Vacio } from './Marco';

/** Paso 2: los circuitos de cada tablero, una fila por circuito. Se escribe qué es, cuántas salidas, los vatios y el largo; la app pone el resto. */

const ICONO = { cumple: CircleCheck, revisar: TriangleAlert, 'no-cumple': CircleX } as const, TEXTO: Record<Estado, string> = { cumple: 'Cumple', revisar: 'Revisar', 'no-cumple': 'No cumple' };
export const Veredicto = ({ estado, corto }: { estado: Estado; corto?: boolean }) => { const I = ICONO[estado]; return <span className="or-veredicto" data-estado={estado}><I size={corto ? 18 : 16} aria-hidden="true" /><span className={corto ? 'or-oculto' : undefined}>{TEXTO[estado]}</span></span>; };

/** Un número que se escribe con calma: se aplica al salir del campo o con Enter, no con cada tecla. */
function Dato({ etiqueta, unidad, valor, minimo = 0, onCambio }: { etiqueta: string; unidad: string; valor: number; minimo?: number; onCambio: (v: number) => void }) {
  const [texto, setTexto] = useState<string>();
  const poner = () => { const v = leerNumero(texto ?? ''); if (texto !== undefined && Number.isFinite(v) && v >= minimo && v !== valor) onCambio(v); setTexto(undefined); };
  return <div onBlur={poner} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); poner(); } }}><CampoNumero etiqueta={etiqueta} unidad={unidad} valor={texto ?? numero(valor, 2).replace(/\./g, '')} onCambio={setTexto} /></div>;
}

function Nombre({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  const [texto, setTexto] = useState<string>();
  const poner = () => { if (texto !== undefined && texto.trim() && texto.trim() !== valor) onCambio(texto.trim()); setTexto(undefined); };
  return <label className="ed-campo"><span className="ed-etiqueta">Para qué es</span><span className="ed-campo-caja"><input value={texto ?? valor} maxLength={80} onChange={(e) => setTexto(e.target.value)} onBlur={poner} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); poner(); } }} /></span></label>;
}

/** Todo lo de un circuito: lo que se escribe, lo que salió y por qué. */
function Detalle({ p, fila, cambiar, onGuia, onRetie, onTablaCompleta, onAbrirTablero, onQuitar, onDuplicar }: {
  p: Project; fila: Fila; cambiar: (q: Project, mensaje?: string) => void; onGuia: (id: string) => void; onRetie: () => void; onTablaCompleta: () => void; onAbrirTablero: (id: string) => void; onQuitar: () => void; onDuplicar: () => void;
}) {
  const [porque, setPorque] = useState(false), f = fila.feeder, id = fila.id, tipo = tipoDe(p, f), guia = fila.alimenta ? undefined : plantilla(tipo).guia;
  const items = f.loadItems ?? [], una = items.length === 1 ? items[0] : undefined, circuito = !!f.way;
  const edita = (c: Parameters<typeof editarCircuito>[2]) => cambiar(editarCircuito(p, id, c));
  const directo = (patch: Partial<typeof f>) => cambiar({ ...p, feeders: p.feeders.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const e = porque ? porQueEsteCable(p, f) : undefined;
  return (
    <div className="or-detalle" lang="es">
      {fila.problemas.length > 0 && (
        <ul className="or-problemas">
          {fila.problemas.map((x) => <li key={x.texto} data-estado={x.estado}><span>{x.texto}</span>{x.arreglo && <Boton onClick={() => cambiar(x.arreglo!.aplicar(p), `${fila.nombre}: ${x.arreglo!.nombre.toLowerCase()}.`)}>{x.arreglo.nombre}</Boton>}</li>)}
        </ul>
      )}
      {circuito && <Nombre valor={fila.nombre} onCambio={(nombre) => edita({ nombre })} />}
      {una && <div className="or-par"><Dato etiqueta="Salidas" unidad="" valor={una.quantity} minimo={1} onCambio={(x) => edita({ cantidad: Math.round(x) })} /><Dato etiqueta="Cada una" unidad="W" valor={una.unitWatts} onCambio={(vatios) => edita({ vatios })} /></div>}
      {circuito && !una && <p className="ed-nota">{items.length > 1 ? `Tiene ${items.length} cargas distintas: ${items.map((i) => `${i.quantity} × ${i.name || 'carga'} de ${numero(i.unitWatts, 0)} W`).join(', ')}.` : 'Sus salidas se escriben por tipo.'} <button type="button" className="or-enlace" onClick={onTablaCompleta}>Cambiarlas en la tabla completa</button></p>}
      <div className="or-par">
        <Dato etiqueta="Largo del cable" unidad="m" valor={fila.largo_m} onCambio={(largo_m) => (circuito ? edita({ largo_m }) : directo({ lengthM: largo_m }))} />
        <Dato etiqueta="Factor de potencia" unidad="" valor={f.powerFactor} minimo={0.1} onCambio={(fp) => { if (fp <= 1) { if (circuito) edita({ fp }); else directo({ powerFactor: fp }); } }} />
      </div>
      <dl className="or-datos">
        <div><dt>Corriente</dt><dd>{numero(fila.corriente_A, 1)} A</dd></div>
        <div><dt>Breaker</dt><dd>{numero(fila.breaker_A, 0)} A, {fila.polos} {fila.polos === 1 ? 'polo' : 'polos'}</dd></div>
        <div><dt>Cable</dt><dd>{fila.conductores}</dd></div>
        <div><dt>Aguanta</dt><dd>{numero(fila.aguanta_A, 1)} A</dd></div>
        <div><dt>Tierra</dt><dd>{fila.tierra}</dd></div>
        <div><dt>Fase</dt><dd>{fila.fase}</dd></div>
        <div><dt>En el unifilar</dt><dd>{id}</dd></div>
      </dl>
      <MedidorLimite etiqueta="Caída de tensión" valor={fila.caida_pct} limite={fila.limite_pct} unidad="%" estado={fila.caida_pct > fila.limite_pct ? 'no-cumple' : 'cumple'} />
      {circuito && (
        <details className="ed-grupo">
          <summary>{f.manualSize ? 'Breaker y cable fijados a mano' : 'Escoger breaker y cable a mano'}</summary>
          <div className="or-manual">
            <div className="or-par">
              <CampoLista etiqueta="Breaker" valor={String(f.breakerRatingA)} opciones={[...new Set([...INTERRUPTORES_A.filter((a) => a <= 400), f.breakerRatingA])].sort((a, b) => a - b).map((a): [string, string] => [String(a), `${a} A`])} onCambio={(v) => edita({ breaker_A: +v })} />
              <CampoLista etiqueta="Cable" valor={String(f.cableCsaMm2)} opciones={cables().map((c): [string, string] => [String(c.csaMm2), sizeText(c.csaMm2)])} onCambio={(v) => edita({ cable_mm2: +v })} />
            </div>
            {f.manualSize && <Boton onClick={() => edita({ automatico: true })}>Que los escoja la app</Boton>}
          </div>
        </details>
      )}
      <div className="or-ligas">
        <button type="button" aria-expanded={porque} onClick={() => setPorque(!porque)}><CircleHelp size={20} aria-hidden="true" />Por qué este cable<ChevronRight size={18} aria-hidden="true" /></button>
        {e && <div className="or-porque"><ol>{e.pasos.map((x) => <li key={x}>{x}</li>)}</ol><div className="ed-tarjeta-normas">{e.referencias.map((r) => <ChipNorma key={`${r.norma} ${r.numeral}`} referencia={r} />)}</div></div>}
        {guia && <button type="button" onClick={() => onGuia(guia)}><Wrench size={20} aria-hidden="true" />Cómo se instala<ChevronRight size={18} aria-hidden="true" /></button>}
        <button type="button" onClick={onRetie}><BookText size={20} aria-hidden="true" />Qué dice el RETIE<ChevronRight size={18} aria-hidden="true" /></button>
        {fila.alimenta && <button type="button" onClick={() => onAbrirTablero(fila.alimenta!)}><ChevronRight size={20} aria-hidden="true" />Ver los circuitos de {fila.alimenta}<ChevronRight size={18} aria-hidden="true" /></button>}
        {circuito && <button type="button" onClick={onDuplicar}><Copy size={20} aria-hidden="true" />Duplicar<ChevronRight size={18} aria-hidden="true" /></button>}
        {circuito && <button type="button" onClick={onQuitar}><Trash2 size={20} aria-hidden="true" />Quitar este circuito<ChevronRight size={18} aria-hidden="true" /></button>}
      </div>
    </div>
  );
}

function Agregar({ p, tablero, onAgregar }: { p: Project; tablero: string; onAgregar: (q: Project, id: string, otro: boolean) => void }) {
  const [tipo, setTipo] = useState<TipoCircuito>('tomas'), t = plantilla(tipo), [nombre, setNombre] = useState(''), [n, setN] = useState(String(t.cantidad)), [w, setW] = useState(String(t.vatios)), [l, setL] = useState(String(t.largo_m));
  const escoger = (id: string) => { const x = plantilla(id as TipoCircuito); setTipo(x.id); setNombre(''); setN(String(x.cantidad)); setW(String(x.vatios)); setL(String(x.largo_m)); };
  const v = { cantidad: leerNumero(n), vatios: leerNumero(w), largo_m: leerNumero(l) }, mal = !(v.cantidad >= 1) || !Number.isInteger(v.cantidad) || !(v.vatios > 0) || !(v.largo_m > 0);
  const poner = (otro: boolean) => { if (mal) return; const r = agregarCircuito(p, tablero, { tipo, nombre, ...v }); setNombre(''); onAgregar(ajustarAlimentadores(r.project), r.id, otro); };
  return (
    <form className="or-detalle" lang="es" onSubmit={(e) => { e.preventDefault(); poner(false); }}>
      <CampoLista etiqueta="Qué alimenta" valor={tipo} opciones={TIPOS.map((x): [string, string] => [x.id, x.nombre])} onCambio={escoger} />
      <label className="ed-campo"><span className="ed-etiqueta">Nombre, si quieres otro</span><span className="ed-campo-caja"><input value={nombre} maxLength={80} placeholder={t.nombre} onChange={(e) => setNombre(e.target.value)} /></span></label>
      <div className="or-par"><CampoNumero etiqueta="Salidas" unidad="" valor={n} onCambio={setN} /><CampoNumero etiqueta="Cada una" unidad="W" valor={w} onCambio={setW} /></div>
      <CampoNumero etiqueta="Largo del cable" unidad="m" valor={l} onCambio={setL} />
      <p className="ed-nota">Los números son de ejemplo: cámbialos por los de la obra y por los de la placa del equipo. El largo va desde el tablero hasta la última salida.</p>
      <div className="or-pie"><Boton disabled={mal} onClick={() => poner(true)}>Agregar y seguir</Boton><Boton type="submit" principal disabled={mal}>Agregar</Boton></div>
    </form>
  );
}

const AYUDA: readonly [string, string][] = [
  ['Un circuito por fila', 'Es lo que protege un solo breaker: las luces de una zona, unas tomas o un equipo grande.'], ['Salidas y vatios', 'Cuántas luces, tomas o equipos tiene y cuántos vatios gasta cada uno. Los de un equipo están en su placa.'],
  ['El largo', 'Los metros de cable desde el tablero hasta la última salida, por donde va el tubo y no en línea recta.'], ['Lo que pone la app', 'El breaker, el cable, la tierra y la caída. Si cambias un vatio o un metro, los vuelve a escoger.'],
  ['El estado', 'Cumple: no hay nada que hacer. Revisar: falta un dato. No cumple: abre la fila, dice qué pasa y casi siempre trae el arreglo.'], ['Balancear', 'Reparte los circuitos entre las fases para que queden parejas. Cambia su puesto en el tablero.']
];

export default function Cargas({ project: p, tablero, circuito, onTablero, onChange, onStatus, onGuia, onRetie, onTablaCompleta, onSeguir, pedir }: {
  project: Project; /** El tablero que se está viendo. */ tablero?: string; /** Se abre en este circuito. */ circuito?: string; onTablero: (id: string) => void; onChange: (p: Project) => void; onStatus: (m: string) => void;
  onGuia: (id: string) => void; onRetie: () => void; onTablaCompleta: () => void; onSeguir: () => void; /** Pregunta antes de quitar. */ pedir: (titulo: string, boton: string) => Promise<boolean>;
}) {
  const tableros = useMemo(() => tablerosDe(p), [p]), id = tableros.find((t) => t.id === tablero)?.id ?? tableros[0]?.id, aqui = tableros.find((t) => t.id === id);
  const filas = useMemo(() => (id ? filasDe(p, id) : []), [p, id]), total = useMemo(() => (id ? totalDe(p, id) : undefined), [p, id]);
  const [elegida, setElegida] = useState<string | undefined>(circuito), [panel, setPanel] = useState<'agregar' | 'ayuda'>(), [celular, setCelular] = useState(false), fila = filas.find((f) => f.id === elegida);
  useEffect(() => { if (circuito) { setElegida(circuito); setCelular(true); } }, [circuito]);
  const cambiar = (q: Project, mensaje?: string) => { onChange(ajustarAlimentadores(q)); if (mensaje) onStatus(mensaje); };
  const vacio = !!aqui?.deCircuitos && filas.length === 0, conCircuitos = tableros.some((t) => t.deCircuitos);
  const agregarOtroTablero = () => { const r = agregarTablero(p); onChange(r.project); onTablero(r.id); onStatus(`Se agregó el tablero ${r.id}, con su alimentador.`); };
  const quitar = async () => { if (!fila || !(await pedir(`¿Quitar «${fila.nombre}»?`, 'Quitar'))) return; cambiar(deleteCircuit(p, fila.id), `Se quitó «${fila.nombre}». Se puede deshacer.`); setElegida(undefined); };
  const duplicar = () => { if (!fila) return; const r = duplicateCircuit(p, fila.id); cambiar(r.project, `Se duplicó «${fila.nombre}».`); setElegida(r.id); };
  const abrir = (x: string) => { setElegida(x); setCelular(true); };
  const detalle = fila && <Detalle key={fila.id} p={p} fila={fila} cambiar={cambiar} onGuia={onGuia} onRetie={onRetie} onTablaCompleta={onTablaCompleta} onAbrirTablero={(t) => { onTablero(t); setElegida(undefined); setCelular(false); }} onQuitar={() => void quitar()} onDuplicar={duplicar} />;
  const desbalance = total && total.fases.length > 1 && total.conectada_kW > 0 ? total.desbalance_pct : undefined;
  return (
    <div className="or-cargas" lang="es">
      <div className="or-trabajo">
        <section className="or-izq" aria-label="Circuitos">
          <div className="or-tableros">
            <nav aria-label="Tableros">{tableros.map((t) => <button key={t.id} type="button" aria-current={t.id === id ? 'page' : undefined} onClick={() => { onTablero(t.id); setElegida(undefined); }} title={t.nombre}>{t.deCircuitos ? `Tablero ${t.id}` : t.id === 'MEDIDOR' ? 'Medidor' : t.id}</button>)}
              <button type="button" className="or-mas" onClick={agregarOtroTablero} title="Otro tablero de circuitos, con su alimentador"><Plus size={16} aria-hidden="true" />Tablero</button></nav>
            <span className="or-hueco" />
            <button type="button" className="or-accion" onClick={() => setPanel('ayuda')}><CircleHelp size={18} aria-hidden="true" />Cómo se llena</button>
            {aqui?.deCircuitos && <Boton className="or-pc" onClick={() => setPanel('agregar')}><Plus size={18} aria-hidden="true" />Agregar circuito</Boton>}
          </div>
          {!conCircuitos ? (
            <Vacio titulo="Falta un tablero de circuitos"><p>Este proyecto tiene tablero general, pero ninguno con circuitos de luces, tomas o equipos.</p><Boton principal onClick={agregarOtroTablero}>Agregar el tablero TD-1</Boton></Vacio>
          ) : vacio ? (
            <Vacio titulo="¿Qué va a alimentar este tablero?">
              <p>Escribe un circuito por cada breaker: qué alimenta, cuántas salidas, sus vatios y el largo. La app escoge el breaker y el cable, y revisa la caída.</p>
              <div className="ed-acciones"><Boton principal onClick={() => setPanel('agregar')}><Plus size={18} aria-hidden="true" />Agregar el primer circuito</Boton>
                <Boton onClick={() => { onChange(agregarConjunto(p, id!, 'casa')); onStatus('Seis circuitos de ejemplo de una casa. Cambia los números por los de la obra.'); }}>Empezar con los de una casa</Boton>
                <Boton onClick={() => { onChange(agregarConjunto(p, id!, 'local')); onStatus('Cinco circuitos de ejemplo de un local. Cambia los números por los de la obra.'); }}>Con los de un local</Boton></div>
            </Vacio>
          ) : filas.length === 0 ? <p className="or-suave">De este tablero no sale nada todavía.</p> : (
            <table className="or-tabla">
              <thead><tr><th>N.º</th><th>{aqui?.deCircuitos ? 'Circuito' : 'Sale a'}</th><th>Salidas</th><th className="or-num">Carga, W</th><th className="or-num">Breaker, A</th><th>Cable</th><th className="or-num">Largo, m</th><th className="or-num">Caída, %</th><th>Estado</th></tr></thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.id} data-elegida={f.id === elegida || undefined} onClick={() => abrir(f.id)}>
                    <td className="or-c-n">{f.numero}</td><td className="or-c-nombre"><button type="button" onClick={(e) => { e.stopPropagation(); abrir(f.id); }}>{f.nombre}</button></td><td className="or-c-salidas">{f.salidas}</td>
                    <td className="or-num or-c-carga" data-unidad=" W">{numero(f.carga_W, 0)}</td><td className="or-num or-c-breaker" data-unidad=" A">{numero(f.breaker_A, 0)}</td><td className="or-c-cable">{f.cable}</td><td className="or-num or-c-largo">{numero(f.largo_m, 1).replace(/,0$/, '')}</td>
                    <td className="or-num or-c-caida">{Number.isFinite(f.caida_pct) ? numero(f.caida_pct, 2) : '—'}</td><td className="or-c-estado"><Veredicto estado={f.estado} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        {fila && <aside className="or-der" aria-label={`Detalle de ${fila.nombre}`}><p className="or-suave">{fila.alimenta ? 'Alimentador' : `Circuito ${fila.numero}`}</p><div className="or-der-titulo"><h2>{fila.nombre}</h2><Sello estado={fila.estado} /></div>{detalle}</aside>}
      </div>
      <PieAcciones>
        {total && filas.length > 0 && (
          <dl className="or-totales">
            <div><dt>Carga conectada</dt><dd>{numero(total.conectada_kW, 2)} kW</dd></div><div className="or-pc"><dt>Demanda</dt><dd>{numero(total.demanda_kVA, 2)} kVA</dd></div>
            {total.fases.length > 1 && total.fases.map((x) => <div key={x.nombre} className="or-pc"><dt>{x.nombre}</dt><dd>{numero(x.carga_W, 0)} W</dd></div>)}
            {desbalance !== undefined && <div><dt>Desbalance</dt><dd data-alto={desbalance > 10 || undefined}>{numero(desbalance, 1)} %</dd></div>}
          </dl>
        )}
        {desbalance !== undefined && aqui?.deCircuitos && filas.length > 1 && <button type="button" className="or-accion" onClick={() => { cambiar(balancePhases(p, id!), 'Circuitos repartidos entre las fases.'); setElegida(undefined); }}>Balancear</button>}
        <span className="or-hueco" />
        {aqui?.deCircuitos && <Boton className="or-cel" onClick={() => setPanel('agregar')}><Plus size={18} aria-hidden="true" />Circuito</Boton>}
        <Boton principal={!vacio} onClick={onSeguir}><span className="or-pc">Seguir con el unifilar</span><span className="or-cel">Unifilar</span><ArrowRight size={18} aria-hidden="true" /></Boton>
      </PieAcciones>
      <div className="or-solo-cel"><PanelLateral titulo={fila?.nombre ?? ''} abierto={celular && !!fila && estrecha()} onCerrar={() => setCelular(false)}>{detalle}</PanelLateral></div>
      <PanelLateral titulo="Circuito nuevo" abierto={panel === 'agregar' && !!id} onCerrar={() => setPanel(undefined)}>
        {panel === 'agregar' && id && <Agregar p={p} tablero={id} onAgregar={(q, nuevo, otro) => { onChange(q); setElegida(nuevo); onStatus(`Se agregó «${q.feeders.find((f) => f.id === nuevo)?.room}».`); if (!otro) setPanel(undefined); }} />}
      </PanelLateral>
      <PanelLateral titulo="Cómo se llena" abierto={panel === 'ayuda'} onCerrar={() => setPanel(undefined)}><dl className="or-ayuda">{AYUDA.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></PanelLateral>
    </div>
  );
}
/** Donde el detalle no cabe al lado de la tabla, se abre encima. */
const estrecha = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 1100px)').matches;
