import { BATERIA_INICIAL } from '../calc/fv/bateria';
import { CURVA_PAREJA, CURVA_RESIDENCIAL_W } from '../calc/fv/consumo';
import { AUTONOMIA_INICIAL_DIAS, type AlmacenamientoFv, type AnioConConsumo } from '../calc/fv/flujos';
import type { Resultado } from '../calc/resultado';
import type { PvSystem } from '../calc/solar';
import { BarrasMes, CampoRango, numero, TarjetaCalculo } from '../ui/design';

type Forma = 'casa' | 'pareja' | 'propia';
const FORMAS: Record<Forma, string> = { casa: 'Casa', pareja: 'Igual todo el día', propia: 'Hora por hora' };
const VACIO = { valor: null, pasos: [], advertencias: [], referencias: [] };
const formaDe = (curva?: number[]): Forma => (!curva ? 'casa' : curva.every((x) => x === curva[0]) ? 'pareja' : 'propia');
const CURVAS: Record<Forma, number[] | undefined> = { casa: undefined, pareja: [...CURVA_PAREJA], propia: CURVA_RESIDENCIAL_W.map((x) => Math.round(x)) };

function Lista({ etiqueta, valor, opciones, onCambio }: { etiqueta: string; valor: string; opciones: Record<string, string>; onCambio: (v: string) => void }) {
  return (
    <label className="ed-campo">
      <span className="ed-etiqueta">{etiqueta}</span>
      <span className="ed-campo-caja">
        <select value={valor} onChange={(e) => onCambio(e.target.value)}>{Object.entries(opciones).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      </span>
    </label>
  );
}

/** Cuánto del consumo cubren los paneles, con batería o sin ella. Solo pregunta y muestra: el cálculo está en calc/fv/flujos. */
export default function ConsumoBateria({ pv, flujos, onCambio }: { pv: PvSystem; flujos?: Resultado<AnioConConsumo | null>; onCambio: (a: AlmacenamientoFv) => void }) {
  const a: AlmacenamientoFv = pv.almacenamiento ?? { consumo: { mensual_kWh: 0 } }, v = flujos?.valor, b = a.bateria;
  const forma = formaDe(a.consumo.curva), curva = a.consumo.curva;
  const cambia = (x: Partial<AlmacenamientoFv>) => onCambio({ ...a, ...x });
  const consumo = (x: Partial<AlmacenamientoFv['consumo']>) => cambia({ consumo: { ...a.consumo, ...x } });
  const kWh = (x: number) => `${numero(x, 0)} kWh al año`;
  return (
    <div className="ed-pareja" lang="es">
      <TarjetaCalculo titulo="Consumo y batería" resultado={a.consumo.mensual_kWh > 0 && flujos ? flujos : VACIO} principal={{ etiqueta: 'Consumo que cubre el sol', valor: v?.cubierto_pct ?? null, unidad: '%', decimales: 0 }}>
        <CampoRango etiqueta="Consumo de un mes" unidad="kWh" valor={a.consumo.mensual_kWh || undefined} min={1} max={1000000} onValor={(x) => consumo({ mensual_kWh: x })} />
        <p className="ed-nota">El promedio que sale en la factura de energía.</p>
        <Lista etiqueta="Cómo se reparte en el día" valor={forma} opciones={FORMAS} onCambio={(f) => consumo({ curva: CURVAS[f as Forma] })} />
        {forma === 'propia' && curva && (
          <details className="ed-grupo">
            <summary>Consumo de cada hora</summary>
            <div>
              <p className="ed-nota">Escribe los vatios de cada hora. Solo cuenta la proporción: el total sale del consumo del mes.</p>
              <div className="ed-horas">
                {curva.map((x, h) => <CampoRango key={h} etiqueta={`${h}:00`} unidad="W" valor={x} min={0} max={1000000} onValor={(y) => consumo({ curva: curva.map((z, i) => (i === h ? y : z)) })} />)}
              </div>
            </div>
          </details>
        )}
        <Lista etiqueta="Sistema" valor={a.aislado ? 'aislado' : 'red'} opciones={{ red: 'Conectado a la red', aislado: 'Aislado, sin red' }}
          onCambio={(t) => cambia(t === 'aislado' ? { aislado: true, bateria: b ?? BATERIA_INICIAL } : { aislado: undefined })} />
        {a.aislado && <CampoRango etiqueta="Días sin sol que debe aguantar" unidad="días" valor={a.autonomia_dias ?? AUTONOMIA_INICIAL_DIAS} min={0.5} max={30} onValor={(x) => cambia({ autonomia_dias: x })} />}
        <Lista etiqueta="Batería" valor={b ? 'si' : 'no'} opciones={{ no: 'Sin batería', si: 'Con batería' }} onCambio={(t) => cambia({ bateria: t === 'si' ? BATERIA_INICIAL : undefined })} />
        {b && (
          <>
            <CampoRango etiqueta="Capacidad" unidad="kWh" valor={b.capacidad_kWh} min={0} max={100000} onValor={(x) => cambia({ bateria: { ...b, capacidad_kWh: x } })} />
            <CampoRango etiqueta="Potencia" unidad="kW" valor={b.potencia_kW} min={0} max={100000} onValor={(x) => cambia({ bateria: { ...b, potencia_kW: x } })} />
            <CampoRango etiqueta="Profundidad de descarga" unidad="%" valor={b.descarga_pct} min={0} max={100} onValor={(x) => cambia({ bateria: { ...b, descarga_pct: x } })} />
            <CampoRango etiqueta="Rendimiento de ida y vuelta" unidad="%" valor={b.rendimiento_pct} min={1} max={100} onValor={(x) => cambia({ bateria: { ...b, rendimiento_pct: x } })} />
            <p className="ed-nota">Los valores de partida son de una batería residencial de referencia (NREL). Usa los de la ficha técnica.</p>
          </>
        )}
      </TarjetaCalculo>
      <div className="ed-columna">
        {!v && <p className="ed-nota">Escribe el consumo del mes para ver cuánto cubren los paneles, cuánto sobra y cuánto falta.</p>}
        {v && (
          <>
            {v.falta_kWh >= 1
              ? <div className="ed-grafica"><BarrasMes titulo={a.aislado ? 'Sin servicio, por mes' : 'Compra a la red, por mes'} valores={v.mensualFalta_kWh} unidad="kWh" /></div>
              : <p className="ed-nota">Con este año de datos no falta energía en ningún mes.</p>}
            <dl className="ed-datos">
              <div><dt>Consumo</dt><dd>{kWh(v.consumo_kWh)}</dd></div>
              <div><dt>Del sol, en el momento</dt><dd>{kWh(v.directo_kWh)}</dd></div>
              {b && <div><dt>De la batería</dt><dd>{`${kWh(v.descargado_kWh)}; pierde ${numero(v.perdido_kWh, 0)}`}</dd></div>}
              <div><dt>{a.aislado ? 'Sin servicio' : 'De la red'}</dt><dd>{a.aislado ? `${kWh(v.falta_kWh)}, en ${numero(v.horasConFalta, 0)} horas` : kWh(v.falta_kWh)}</dd></div>
              <div><dt>{a.aislado ? 'Sobra y se pierde' : 'Sobra y va a la red'}</dt><dd>{kWh(v.sobra_kWh)}</dd></div>
              <div><dt>Autoconsumo</dt><dd>{`${numero(v.autoconsumo_pct, 0)} % de lo que dan los paneles se usa en el sitio`}</dd></div>
              {v.bateriaNecesaria_kWh !== undefined && <div><dt>Batería necesaria</dt><dd>{`${numero(v.bateriaNecesaria_kWh, 1)} kWh para ${numero(a.autonomia_dias ?? AUTONOMIA_INICIAL_DIAS, 1)} días sin sol`}</dd></div>}
              {v.panelesNecesarios_kWp !== undefined && <div><dt>Paneles necesarios</dt><dd>{`${numero(v.panelesNecesarios_kWp, 1)} kWp para cubrir el mes de menos sol`}</dd></div>}
            </dl>
            <p className="ed-nota">
              Supone que todos los días se consume igual y promedia cada hora. Con aparatos que prenden y apagan, lo que se usa en el momento es algo menos y lo que pasa por la red o la batería, algo más.
              {forma === 'casa' && ' La forma del día es la medida en 19 casas de estrato 4 de Bogotá entre semana.'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
