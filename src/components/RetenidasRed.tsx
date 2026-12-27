import { useState } from 'react';
import { nombreDesnudo } from '../calc/co/conductoresDesnudos';
import { empotramiento_m, estructura } from '../calc/co/estructuras';
import type { RedAerea } from '../calc/co/redAerea';
import { ANGULOS_RETENIDA, DETALLE_SUELO, piezasRetenida, RETENIDAS_POR_DEFECTO, retenidasDeRed, SUELOS, type Retenida, type Suelo } from '../calc/co/retenidas';
import { cableDesnudo, tablaTendido } from '../calc/co/tendido';
import type { Con } from '../norms/operadores';
import { CampoLista, numero, TarjetaCalculo } from '../ui/design';
import NumeroDato from './NumeroDato';

/** Las retenidas de la red: con cuánta fuerza jalan los cables, qué retenida la aguanta y dónde va el ancla. El cálculo está en
 * calc/co/retenidas y calc/co/tendido. */

type O = Con<'red' | 'estructuras' | 'retenidas'>;
const punto = (r: Retenida) => `${r.tramo} ${r.lugar}`;
const donde = (r: Retenida) => (r.lugar === 'derivacion' ? `Derivación al tramo ${r.tramo}` : r.tipo === 'giro' ? `Giro al final del tramo ${r.tramo}` : `Final del tramo ${r.tramo}`);
const m = (n: number) => `${numero(n, 1)} m`, kgf = (n: number) => `${numero(n, 0)} kgf`;

/** El poste de lado, a escala, con su retenida, y al lado cómo se ve desde arriba. Dibujo propio. */
function Esquema({ r, giro_deg, suelo, operador }: { r: Retenida; giro_deg: number; suelo: string; operador: O }) {
  const S = 12, piso = 160, x = 230, e = estructura(r.estructura, operador)!, hondo = empotramiento_m(e.alto_m, operador), punta = piso - (e.alto_m - hondo) * S, { alto_m, distancia_m, cable_m } = r.geometria, y = piso - alto_m * S, ax = x - distancia_m * S;
  const a = (r.retenida_deg * Math.PI) / 180, largo = (r.varilla?.largo_m ?? 2.5) * S, bx = ax - largo * Math.sin(a), by = piso + largo * Math.cos(a), ai = (operador.retenidas.montaje.alturaAislador_m + 0.5) * S, ix = ax + ai * Math.tan(a), iy = piso - ai, mx = (x + ax) / 2, my = (y + piso) / 2;
  // Desde arriba: la línea entra por la izquierda y sale girada; la retenida va por la mitad de afuera.
  const cx = 52, cy = 54, R = 30, g = (giro_deg * Math.PI) / 180, sale: [number, number] = [cx + R * Math.cos(g), cy + R * Math.sin(g)], fuera: [number, number] = r.tipo === 'giro' ? [cx + R * Math.sin(g / 2), cy - R * Math.cos(g / 2)] : [cx + R, cy];
  return (
    <figure className="ed-grafica ed-esquema ed-unifilar">
      <svg viewBox="0 0 360 200" role="img" aria-label={`${donde(r)}: retenida de ${m(cable_m)} a ${r.retenida_deg}° con el poste. El ancla queda a ${m(distancia_m)} y el amarre a ${m(alto_m)} del piso`}>
        <line x1={4} x2={356} y1={piso} y2={piso} strokeDasharray="4 3" />
        <rect x={x - 3} y={punta} width={6} height={piso - punta + hondo * S} />
        {r.tipo === 'final' ? <line x1={x} x2={304} y1={y} y2={y + 5} /> : <circle cx={x + 8} cy={y} r={4} />}
        <line x1={x + 12} x2={304} y1={y - 12} y2={y - 12} className="ed-trazo-acento" /><polyline points={`297,${y - 16} 304,${y - 12} 297,${y - 8}`} className="ed-trazo-acento" />
        <text x={308} y={y - 8} style={{ textAnchor: 'start' }}>{kgf(r.fuerza_kgf)}</text>
        <line x1={x} x2={ax} y1={y} y2={piso} className="ed-trazo-acento" /><line x1={ax} x2={bx} y1={piso} y2={by} />
        <rect x={bx - 5} y={by - 3} width={10} height={6} /><circle cx={ix} cy={iy} r={3.5} />
        <text x={ix - 8} y={iy + 3} style={{ textAnchor: 'end' }}>aislador</text>
        <text x={mx - 8} y={my - 4} style={{ textAnchor: 'end' }}>{r.cable ? `Cable de ${r.cable}"` : 'Sin cable'}</text><text x={mx - 8} y={my + 9} style={{ textAnchor: 'end' }}>{m(cable_m)}</text>
        <path d={`M ${x} ${y + 26} A 26 26 0 0 1 ${x - 26 * Math.sin(a)} ${y + 26 * Math.cos(a)}`} /><text x={x - 13} y={y + 54}>{`${r.retenida_deg}°`}</text>
        <line x1={ax} x2={x} y1={piso + 12} y2={piso + 12} /><text x={(ax + x) / 2} y={piso + 24}>{m(distancia_m)}</text>
        <line x1={x + 22} x2={x + 22} y1={y} y2={piso} /><text x={x + 27} y={(y + piso) / 2} style={{ textAnchor: 'start' }}>{m(alto_m)}</text>
        <text x={bx - 9} y={by + 3} style={{ textAnchor: 'end' }}>{r.varilla ? `Varilla de ${m(r.varilla.largo_m)}` : 'Ancla por definir'}</text><text x={x + 27} y={piso + 24} style={{ textAnchor: 'start' }}>{`${m(hondo)} bajo tierra`}</text>
        <line x1={cx - R} x2={cx} y1={cy} y2={cy} />{r.tipo === 'giro' && <line x1={cx} x2={sale[0]} y1={cy} y2={sale[1]} />}
        <line x1={cx} x2={fuera[0]} y1={cy} y2={fuera[1]} className="ed-trazo-acento" strokeDasharray="5 2" /><circle cx={cx} cy={cy} r={3.5} />
        <text x={cx} y={14}>Desde arriba</text>
      </svg>
      <figcaption>{`${donde(r)}. La retenida va ${r.tipo === 'giro' ? 'por fuera del giro, en la mitad' : 'al lado contrario de la línea'}. Suelo ${suelo}`}</figcaption>
    </figure>
  );
}

export default function RetenidasRed({ red, operador, onCambio }: { red: RedAerea; operador: O; onCambio: (x: Partial<RedAerea>) => void }) {
  const r = retenidasDeRed(red, operador), v = r.valor, [visto, setVisto] = useState<string>(), o = { ...RETENIDAS_POR_DEFECTO, ...red.retenidas }, poner = (x: RedAerea['retenidas']) => onCambio({ retenidas: Object.fromEntries(Object.entries({ ...red.retenidas, ...x }).filter(([, y]) => y !== undefined)) });
  const peor = v && [...v.retenidas].sort((a, b) => b.tension_kgf - a.tension_kgf)[0], ver = v?.retenidas.find((x) => punto(x) === visto) ?? peor, total = v?.retenidas.length ? v.retenidas : undefined;
  const tendidos = v ? v.tensiones.filter((t, i) => v.tensiones.findIndex((x) => x.conductor === t.conductor && Math.abs(x.vano_m - t.vano_m) < 0.05) === i) : [];
  return (
    <section className="ed-pareja ed-seccion" lang="es" aria-label="Retenidas">
      <TarjetaCalculo titulo="Retenidas" resultado={r} estado={total && v!.estado} principal={{ etiqueta: 'La retenida que más jala', valor: peor?.tension_kgf ?? null, unidad: 'kgf', decimales: 0 }}>
        <CampoLista etiqueta="Suelo" valor={o.suelo} opciones={SUELOS} onCambio={(x) => poner({ suelo: x as Suelo })} />
        <CampoLista etiqueta="Ángulo con el poste" valor={String(o.retenida_deg)} opciones={ANGULOS_RETENIDA.map((a): [string, string] => [String(a), `${a}°${a === 30 ? ', la más corta' : a === 45 ? ', la que menos jala' : ''}`])} onCambio={(x) => poner({ retenida_deg: Number(x) })} />
        <details className="ed-grupo">
          <summary>Clima y amarre</summary>
          <div>
            <NumeroDato etiqueta="Temperatura de todos los días" unidad="°C" valor={o.diaria_C} onCambio={(diaria_C) => poner({ diaria_C })} />
            <NumeroDato etiqueta="Temperatura con el viento" unidad="°C" valor={o.viento_C} onCambio={(viento_C) => poner({ viento_C })} />
            <NumeroDato etiqueta="De la punta al amarre" unidad="m" valor={o.desdePunta_m} onCambio={(desdePunta_m) => poner({ desdePunta_m })} />
          </div>
        </details>
        <p className="ed-nota">{`Suelo ${o.suelo}: ${DETALLE_SUELO[o.suelo]}. Con viento de ${numero(operador.retenidas.viento.velocidad_kmh, 0)} km/h.`}</p>
        <p className="ed-nota">Las dos temperaturas son un punto de partida: cámbialas por las del sitio.</p>
      </TarjetaCalculo>
      <div className="ed-columna">
        {v && ver && (
          <>
            {v.retenidas.length > 1 && <CampoLista etiqueta="Ver" valor={punto(ver)} opciones={v.retenidas.map((x): [string, string] => [punto(x), donde(x)])} onCambio={setVisto} />}
            <Esquema r={ver} giro_deg={red.tramos.find((t) => t.id === ver.tramo)?.angulo_deg ?? 0} suelo={o.suelo} operador={operador} />
            <dl className="ed-datos">
              <div><dt>Los cables jalan</dt><dd>{`${kgf(ver.fuerza_kgf)}${ver.cantidad > 1 ? `, entre ${ver.cantidad} retenidas` : ''}${ver.aparte ? '. El neutro o el de guarda lleva la suya' : ''}`}</dd></div>
              <div><dt>Cada retenida</dt><dd>{`${kgf(ver.tension_kgf)}, por ir inclinada ${ver.retenida_deg}°${ver.uso_pct ? `. Es el ${numero(ver.uso_pct, 0)} % de lo que rompe el cable` : ''}`}</dd></div>
              <div><dt>Cable</dt><dd>{ver.cable ? `${ver.cable}" extra alta resistencia, ${m(ver.geometria.cable_m)}` : 'Ninguno de la tabla alcanza'}</dd></div>
              <div><dt>Ancla</dt><dd>{`${ver.varilla ? `Varilla de ${m(ver.varilla.largo_m)}, aguanta ${kgf(ver.varilla.maxima_kgf)}` : 'Ninguna varilla de la tabla alcanza'}. A ${m(ver.geometria.distancia_m)} del poste`}</dd></div>
            </dl>
          </>
        )}
        {v && (
          <>
            {total && (
              <details className="ed-grupo">
                <summary>Materiales por retenida</summary>
                <dl className="ed-datos">{piezasRetenida(operador).map(([pieza, n]) => <div key={pieza}><dt>{pieza}</dt><dd>{numero(n, 0)}</dd></div>)}<div><dt>Cable, toda la red</dt><dd>{m(v.cable_m)}</dd></div></dl>
              </details>
            )}
            <details className="ed-grupo">
              <summary>Tabla de tendido</summary>
              <div>
                <p className="ed-nota">Con cuánta fuerza se templa el conductor y cuánto cuelga en la mitad, según la temperatura al instalarlo y sin viento.</p>
                {tendidos.map((t) => (
                  <dl className="ed-datos" key={t.id} aria-label={`Tendido del ${nombreDesnudo(t.conductor)} con ${numero(t.vano_m, 0)} m`}>
                    <div><dt>{`Vano de ${numero(t.vano_m, 0)} m`}</dt><dd>{nombreDesnudo(t.conductor)}</dd></div>
                    {tablaTendido(cableDesnudo(t.conductor, operador), t.vano_m, t.diaria_kgf, o.diaria_C).map((x) => <div key={x.temperatura_C}><dt>{`${x.temperatura_C} °C`}</dt><dd>{`${kgf(x.tension_kgf)}, cuelga ${numero(x.flecha_m, 2)} m`}</dd></div>)}
                    <div><dt>Con viento</dt><dd>{`${kgf(t.viento_kgf)}, el ${numero(t.viento_pct, 0)} % de su rotura. ${operador.nombre} acepta hasta el ${numero(operador.retenidas.tensado.viento_pct, 0)} %`}</dd></div>
                  </dl>
                ))}
              </div>
            </details>
          </>
        )}
      </div>
    </section>
  );
}
