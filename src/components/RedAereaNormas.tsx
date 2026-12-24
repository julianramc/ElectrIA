import { useState } from 'react';
import { tr } from '../idioma';
import { desnudo, NOMBRE_TIPO, nombreDesnudo, type TipoDesnudo } from '../calc/co/conductoresDesnudos';
import { calibreMinimo, CALIBRES_MT, CARGA_MAXIMA_PCT, CLIMAS, DISPOSICIONES, OPERADORES, redAerea, SISTEMAS, type ClimaId, type DisposicionId, type Operador, type RedAerea, type RedCalculada, type SistemaRed, type TramoCalculado, type TramoRed } from '../calc/co/redAerea';
import { agregarTramo, origenesPosibles, pedidoRed, quitarTramo, RAMAL_EJEMPLO, type RedElegida } from '../calc/co/redAereaProyecto';
import type { Project } from '../types';
import { Boton, CampoLista, CampoNumero, leerNumero, MedidorLimite, numero, Sello, TarjetaCalculo } from '../ui/design';
import { Page } from './ui';

/** Red aérea de 13,2 kV: tramos, caída, carga del conductor y pérdidas. Solo pregunta y muestra: el cálculo está en
 * calc/co/redAerea. */

const metros = (m: number) => (m >= 1000 ? `${numero(m / 1000, 2)} km` : `${numero(m, 0)} m`);
const kVA = (n: number) => `${numero(n, n % 1 ? 1 : 0)} kVA`;
const nombres = (o: Record<string, { nombre: string }>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.nombre]));

/** Un número con unidad que guarda lo que la persona va escribiendo. */
function Numero({ etiqueta, unidad, valor, cero, onCambio }: { etiqueta: string; unidad: string; valor: number | undefined; cero?: boolean; onCambio: (n: number | undefined) => void }) {
  const [texto, setTexto] = useState<string>();
  return <CampoNumero etiqueta={etiqueta} unidad={unidad} valor={texto ?? (valor || (cero && valor === 0) ? String(valor).replace('.', ',') : '')} onCambio={(x) => { setTexto(x); const n = leerNumero(x); onCambio(x.trim() && (n > 0 || (cero && n === 0)) ? n : undefined); }} />;
}
const calibres = (tipo: TipoDesnudo) => CALIBRES_MT.filter((d) => d.tipo === tipo).map((d): [string, string] => [d.codigo, `${d.calibre} ${d.codigo}`]);

/** El árbol de la red: una columna por tramo del recorrido y un renglón por ramal. Es un dibujo propio, sin escala. */
function Esquema({ red, v }: { red: RedAerea; v: RedCalculada }) {
  const hijos = (id?: string) => red.tramos.filter((t) => (t.desde || undefined) === id), lugar = new Map<string, { x: number; y: number }>();
  let filas = 0;
  const poner = (t: TramoRed, nivel: number, fila: number) => { lugar.set(t.id, { x: nivel, y: fila }); hijos(t.id).forEach((h, i) => { if (i) filas += 1; poner(h, nivel + 1, i ? filas : fila); }); };
  hijos().forEach((t, i) => { if (i) filas += 1; poner(t, 1, i ? filas : 0); });
  const niveles = Math.max(...[...lugar.values()].map((p) => p.x)), X = (n: number) => 22 + (n * 300) / niveles, Y = (f: number) => 34 + f * 58, de = (t: TramoRed) => (t.desde ? lugar.get(t.desde)! : { x: 0, y: 0 });
  const calculado = (id: string) => v.tramos.find((t) => t.id === id)!;
  return (
    <figure className="ed-grafica ed-esquema ed-unifilar">
      <svg viewBox={`0 0 360 ${64 + filas * 58}`} role="img" aria-label={`Red de ${red.tramos.length} ${red.tramos.length === 1 ? 'tramo' : 'tramos'} y ${kVA(v.carga_kVA)}. La mayor caída, ${numero(v.peor.caida_pct, 2)} %, está al final del tramo ${v.peor.id}`}>
        <line x1={X(0)} x2={X(0)} y1={20} y2={48} />
        {red.tramos.map((t) => {
          const a = de(t), b = lugar.get(t.id)!, baja = hijos(t.id).length > 1, x1 = X(a.x), x2 = X(b.x), y = Y(b.y);
          return (
            <g key={t.id}>
              {a.y !== b.y && <line x1={x1} x2={x1} y1={Y(a.y)} y2={y} />}
              <line x1={x1} x2={x2} y1={y} y2={y} /><text x={(x1 + x2) / 2} y={y - 6}>{`${t.id}: ${metros(t.longitud_m)}`}</text>
              {t.carga_kVA > 0 ? <><circle cx={x2 - 4} cy={y} r={6} /><circle cx={x2 + 4} cy={y} r={6} /></> : <circle cx={x2} cy={y} r={2.5} />}
              <text x={baja ? x2 + 6 : Math.min(x2, 326)} y={y + 18} style={baja ? { textAnchor: 'start' } : undefined}>{`${t.carga_kVA > 0 ? `${kVA(t.carga_kVA)}, ` : ''}${numero(calculado(t.id).acumulada_pct, 2)} %`}</text>
            </g>
          );
        })}
      </svg>
      <figcaption>Tramos, transformadores y caída hasta cada punto, sin escala</figcaption>
    </figure>
  );
}

function Tramo({ t, red, c, onCambio, onQuitar, abierto }: { t: TramoRed; red: RedAerea; c?: TramoCalculado; onCambio: (t: TramoRed) => void; onQuitar: () => void; abierto: boolean }) {
  const con = <K extends keyof TramoRed>(k: K, v: TramoRed[K] | undefined) => { const { [k]: _viejo, ...resto } = t; onCambio((v === undefined ? resto : { ...resto, [k]: v }) as TramoRed); };
  const propio = desnudo(t.conductor ?? '');
  return (
    <li>
      <details className="ed-grupo" open={abierto}>
        <summary><span>{`Tramo ${t.id}`}<small>{`${t.longitud_m ? metros(t.longitud_m) : 'Sin longitud'}${c ? `, ${numero(c.corriente_A, 1)} A, ${numero(c.carga_pct, 0)} % del conductor` : ''}`}</small></span>{c && <Sello estado={c.estado} />}</summary>
        <div>
          <CampoLista etiqueta="Sale de" valor={t.desde ?? ''} opciones={[['', 'El arranque'], ...origenesPosibles(red.tramos, t.id).map((x): [string, string] => [x, `El tramo ${x}`])]} onCambio={(x) => con('desde', x || undefined)} />
          <Numero etiqueta="Longitud" unidad="m" valor={t.longitud_m} onCambio={(n) => onCambio({ ...t, longitud_m: n ?? 0 })} />
          <Numero etiqueta="Carga al final" unidad="kVA" cero valor={t.carga_kVA} onCambio={(n) => onCambio({ ...t, carga_kVA: n ?? 0 })} />
          <CampoLista etiqueta="Fases" valor={t.sistema ?? ''} opciones={[['', 'Como la red'], ...Object.entries(nombres(SISTEMAS))]} onCambio={(x) => con('sistema', (x || undefined) as SistemaRed | undefined)} />
          <CampoLista etiqueta="Conductor" valor={t.conductor ?? ''} opciones={[['', 'El de la red'], ...CALIBRES_MT.map((d): [string, string] => [d.codigo, `${NOMBRE_TIPO[d.tipo]} ${d.calibre}`])]} onCambio={(x) => con('conductor', x || undefined)} />
          {c && (
            <dl className="ed-datos">
              <div><dt>Pasan</dt><dd>{`${kVA(c.potencia_kVA)}, ${numero(c.corriente_A, 1)} A`}</dd></div>
              <div><dt>Aguanta</dt><dd>{`${numero(c.admisible_A, 0)} A${propio ? `, ${nombreDesnudo(c.conductor)}` : ''}`}</dd></div>
              <div><dt>Caída</dt><dd>{`${numero(c.caida_pct, 2)} %, y ${numero(c.acumulada_pct, 2)} % desde el arranque`}</dd></div>
              <div><dt>Pérdidas</dt><dd>{`${numero(c.perdidas_W, 0)} W con la demanda máxima`}</dd></div>
            </dl>
          )}
          <Boton onClick={onQuitar}>Quitar el tramo</Boton>
        </div>
      </details>
    </li>
  );
}

export default function RedAereaNormas({ project, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const elegida: RedElegida = project.redAerea ?? { tramos: [] }, red = pedidoRed(elegida), r = redAerea(red), v = r.valor, base = desnudo(red.conductor)!, [nuevo, setNuevo] = useState<string>();
  const poner = (x: Partial<RedElegida>) => onChange({ ...project, redAerea: { ...elegida, ...x } });
  const agregar = () => { const con = agregarTramo(elegida, project); setNuevo(con.tramos[con.tramos.length - 1].id); onChange({ ...project, redAerea: con }); };
  const minimo = v ? calibreMinimo(red) : undefined, mismo = red.tramos.every((t) => !t.conductor) && minimo?.codigo === red.conductor;
  const cambiarTipo = (tipo: TipoDesnudo) => poner({ conductor: (CALIBRES_MT.find((d) => d.tipo === tipo && Math.abs(d.diametro_mm - base.diametro_mm) < 1) ?? CALIBRES_MT.find((d) => d.tipo === tipo)!).codigo });
  return (
    <Page title={tr('Red aérea')} intro={tr('La caída de tensión, la carga del conductor y las pérdidas de una red de 13,2 kV, tramo por tramo.')}>
      {!red.tramos.length ? (
        <section className="ed-seccion ed-columna" lang="es">
          <p className="ed-nota">Una red se arma por tramos: cada uno va de un poste donde algo cambia al siguiente, como una derivación o un transformador.</p>
          <div className="ed-acciones"><Boton principal onClick={agregar}>Agregar el primer tramo</Boton><Boton onClick={() => onChange({ ...project, redAerea: RAMAL_EJEMPLO })}>Ver un ramal de ejemplo</Boton></div>
        </section>
      ) : (
        <>
          <section className="ed-pareja ed-seccion" lang="es" aria-label="Red aérea">
            <TarjetaCalculo titulo="Red" resultado={r} estado={v?.estado} principal={{ etiqueta: 'Mayor caída', valor: v?.peor.caida_pct ?? null, unidad: '%' }}>
              <CampoLista etiqueta="Fases" valor={red.sistema} opciones={nombres(SISTEMAS)} onCambio={(x) => poner({ sistema: x as SistemaRed })} />
              <CampoLista etiqueta="Conductor" valor={base.tipo} opciones={{ acsr: 'ACSR, con acero', aaac: 'AAAC, de aleación' }} onCambio={(x) => cambiarTipo(x as TipoDesnudo)} />
              <CampoLista etiqueta="Calibre" valor={red.conductor} opciones={calibres(base.tipo)} onCambio={(x) => poner({ conductor: x })} />
              <CampoLista etiqueta="Disposición" valor={red.disposicion} opciones={DISPOSICIONES.map((d): [string, string] => [d.id, d.nombre])} onCambio={(x) => poner({ disposicion: x as DisposicionId })} />
              <CampoLista etiqueta="Clima" valor={red.clima} opciones={CLIMAS.map((c): [string, string] => [c.id, c.nombre])} onCambio={(x) => poner({ clima: x as ClimaId })} />
              <details className="ed-grupo">
                <summary>Más datos</summary>
                <div>
                  <Numero etiqueta="Factor de potencia" unidad="" valor={red.factorPotencia} onCambio={(factorPotencia) => poner({ factorPotencia })} />
                  <Numero etiqueta="Factor de carga" unidad="" valor={red.factorCarga} onCambio={(factorCarga) => poner({ factorCarga })} />
                  <Numero etiqueta="Caída máxima" unidad="%" valor={red.caidaMaxima_pct} onCambio={(caidaMaxima_pct) => poner({ caidaMaxima_pct })} />
                  <CampoLista etiqueta="Resistencia a" valor={String(red.conductor_C)} opciones={{ 75: '75 °C, lo más exigente', 50: '50 °C', 20: '20 °C, como la guía GM-01' }} onCambio={(x) => poner({ conductor_C: Number(x) })} />
                  <CampoLista etiqueta="Operador" valor={red.operador} opciones={OPERADORES.map((o): [string, string] => [o, o])} onCambio={(x) => poner({ operador: x as Operador })} />
                  <Numero etiqueta="Cortocircuito al comienzo" unidad="kA" valor={red.corto_kA} onCambio={(corto_kA) => poner({ corto_kA })} />
                  {red.corto_kA && <Numero etiqueta="Lo que tarda en despejarse" unidad="s" valor={red.despeje_s ?? 0.2} onCambio={(despeje_s) => poner({ despeje_s })} />}
                </div>
              </details>
            </TarjetaCalculo>
            <div className="ed-columna">
              {v ? (
                <>
                  <Esquema red={red} v={v} />
                  <div className="ed-grafica ed-columna">
                    <MedidorLimite etiqueta="Mayor caída" valor={v.peor.caida_pct} limite={red.caidaMaxima_pct} unidad="%" estado={v.peor.caida_pct <= red.caidaMaxima_pct ? 'cumple' : 'no-cumple'} />
                    <MedidorLimite etiqueta="Tramo más cargado" valor={Math.max(...v.tramos.map((t) => t.carga_pct))} limite={CARGA_MAXIMA_PCT} unidad="%" estado={v.tramos.every((t) => t.carga_pct <= CARGA_MAXIMA_PCT) ? 'cumple' : v.tramos.every((t) => t.carga_pct <= 100) ? 'revisar' : 'no-cumple'} />
                    <MedidorLimite etiqueta="Pérdidas de energía" valor={v.perdidas_pct} limite={v.perdidasMaximas_pct} unidad="%" estado={v.perdidas_pct <= v.perdidasMaximas_pct ? 'cumple' : 'revisar'} />
                  </div>
                  <dl className="ed-datos">
                    <div><dt>Carga</dt><dd>{kVA(v.carga_kVA)}</dd></div><div><dt>Red</dt><dd>{metros(v.longitud_m)}</dd></div>
                    <div><dt>Pérdidas</dt><dd>{`${numero(v.perdidas_kW, 2)} kW con la demanda máxima, ${numero(v.energia_kWh, 0)} kWh al año`}</dd></div>
                    <div><dt>Calibre mínimo</dt><dd>{minimo ? `${nombreDesnudo(minimo)}${mismo ? ', el que tienes' : ''}` : 'Ninguno de la tabla alcanza'}</dd></div>
                  </dl>
                  {minimo && !mismo && <div className="ed-acciones"><Boton onClick={() => poner({ conductor: minimo.codigo, tramos: red.tramos.map((t) => { const { conductor: _c, ...resto } = t; return resto; }) })}>{`Usar ${minimo.calibre} en toda la red`}</Boton></div>}
                </>
              ) : <p className="ed-nota">Escribe la longitud y la carga de los tramos para ver la caída y las pérdidas.</p>}
            </div>
          </section>
          <section className="ed-seccion ed-columna" lang="es">
            <h3 className="ed-etiqueta">Tramos</h3>
            <ul className="ed-tramos">
              {red.tramos.map((t) => <Tramo key={t.id} t={t} red={red} c={v?.tramos.find((x) => x.id === t.id)} abierto={t.id === nuevo} onCambio={(x) => poner({ tramos: elegida.tramos.map((y) => (y.id === t.id ? x : y)) })} onQuitar={() => onChange({ ...project, redAerea: quitarTramo(elegida, t.id) })} />)}
            </ul>
            <div className="ed-acciones"><Boton principal onClick={agregar}>Agregar un tramo</Boton></div>
          </section>
        </>
      )}
    </Page>
  );
}
