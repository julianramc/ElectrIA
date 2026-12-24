import { useEffect, useState } from 'react';
import type { AnioFv } from '../calc/fv/anio';
import type { DatosSolares } from '../calc/fv/datosSolares';
import { PERDIDAS, perdidasEnUso } from '../calc/fv/perdidas';
import { perdidasTotales_pct, type Montaje } from '../calc/fv/potencia';
import { MONTAJE_INICIAL, NOMBRE_MONTAJE, PLANO_INICIAL } from '../calc/fv/proyecto';
import type { Resultado } from '../calc/resultado';
import type { PvResult, PvSystem } from '../calc/solar';
import { BarrasMes, Boton, CampoNumero, leerNumero, numero, TarjetaCalculo } from '../ui/design';

const RUMBOS = ['Norte', 'Nororiente', 'Oriente', 'Suroriente', 'Sur', 'Suroccidente', 'Occidente', 'Noroccidente'];
const rumbo = (azimut_deg: number) => RUMBOS[Math.round(azimut_deg / 45) % 8];
const VACIO = { valor: null, pasos: [], advertencias: [], referencias: [] };

/** Un campo que solo guarda números que sirven. Mientras se escribe se ve el texto tal cual. */
function Campo({ etiqueta, unidad, valor, min, max, onValor }: { etiqueta: string; unidad: string; valor: number; min: number; max: number; onValor: (v: number) => void }) {
  const [texto, setTexto] = useState(() => String(valor).replace('.', ','));
  useEffect(() => setTexto((t) => (leerNumero(t) === valor ? t : String(valor).replace('.', ','))), [valor]);
  const v = leerNumero(texto), fuera = Number.isFinite(v) && (v < min || v > max);
  return (
    <div>
      <CampoNumero etiqueta={etiqueta} unidad={unidad} valor={texto} onCambio={(t) => { setTexto(t); const x = leerNumero(t); if (x >= min && x <= max && x !== valor) onValor(x); }} />
      {fuera && <span className="ed-campo-error">{`Va de ${numero(min, 0)} a ${numero(max, 0)} ${unidad}`}</span>}
    </div>
  );
}

/** La energía que daría el sistema en el año de datos del sitio. Solo pregunta y muestra: el cálculo está en calc/fv. */
export default function EnergiaAnual({ datos, pv, r, anio, onCambio }: { datos?: DatosSolares; pv: PvSystem; r: PvResult; anio?: Resultado<AnioFv | null>; onCambio: (p: Partial<PvSystem>) => void }) {
  const v = anio?.valor, usadas = perdidasEnUso(pv.perdidas_pct);
  const azimut = pv.azimut_deg ?? PLANO_INICIAL.azimut_deg;
  const cambiadas = PERDIDAS.some((p) => usadas[p.id] !== p.porDefecto_pct);
  return (
    <div className="ed-columna" lang="es">
      <TarjetaCalculo titulo="Energía del año" resultado={anio ?? VACIO} principal={{ etiqueta: 'Energía al año, a la salida del inversor', valor: v?.ac_kWh ?? null, unidad: 'kWh', decimales: 0 }}>
        <Campo etiqueta="Inclinación" unidad="°" valor={pv.inclinacion_deg ?? PLANO_INICIAL.inclinacion_deg} min={0} max={90} onValor={(x) => onCambio({ inclinacion_deg: x })} />
        <Campo etiqueta={`Orientación: ${rumbo(azimut)}`} unidad="°" valor={azimut} min={0} max={360} onValor={(x) => onCambio({ azimut_deg: x })} />
        <p className="ed-nota">0° norte, 90° oriente, 180° sur, 270° occidente.</p>
        <label className="ed-campo">
          <span className="ed-etiqueta">Montaje</span>
          <span className="ed-campo-caja">
            <select value={pv.montaje ?? MONTAJE_INICIAL} onChange={(e) => onCambio({ montaje: e.target.value as Montaje })}>
              {(Object.keys(NOMBRE_MONTAJE) as Montaje[]).map((m) => <option key={m} value={m}>{NOMBRE_MONTAJE[m]}</option>)}
            </select>
          </span>
        </label>
        <p className="ed-nota">El montaje cuenta cuánto aire pasa detrás del panel: con menos aire se calienta más y da menos.</p>
        <details className="ed-grupo">
          <summary>{`Pérdidas del sistema: ${numero(perdidasTotales_pct(Object.values(usadas)), 1)} %`}</summary>
          <div>
            {PERDIDAS.map((p) => (
              <Campo key={p.id} etiqueta={p.nombre} unidad="%" valor={usadas[p.id]} min={0} max={99}
                onValor={(x) => { const { [p.id]: _antes, ...otras } = pv.perdidas_pct ?? {}; onCambio({ perdidas_pct: x === p.porDefecto_pct ? otras : { ...otras, [p.id]: x } }); }} />
            ))}
            <p className="ed-nota">Valores de partida de PVWatts (NREL), generales y no medidos en tu sitio.</p>
            {cambiadas && <Boton onClick={() => onCambio({ perdidas_pct: undefined })}>Volver a los de PVWatts</Boton>}
          </div>
        </details>
      </TarjetaCalculo>
      {!datos && <p className="ed-nota">Elige primero la ciudad en «Radiación del sitio».</p>}
      {datos && v && (
        <>
          <div className="ed-grafica"><BarrasMes titulo="Energía por mes" valores={v.mensual_kWh} unidad="kWh" /></div>
          <dl className="ed-datos">
            <div><dt>Sistema</dt><dd>{`${numero(r.kwp, 2)} kWp en ${r.panels} paneles; ${r.inverters} × ${numero(r.inverterKw, 1)} kW de inversor`}</dd></div>
            <div><dt>Al día</dt><dd>{`${numero(v.diario_kWh, 1)} kWh en promedio`}</dd></div>
            <div><dt>Por kWp</dt><dd>{`${numero(v.especifico_kWhkWp, 0)} kWh al año`}</dd></div>
            <div><dt>Desempeño</dt><dd>{`${numero(v.pr_pct, 1)} % de lo ideal (PR)`}</dd></div>
            <div><dt>En el panel</dt><dd>{`${numero(v.plano_kWhm2, 0)} kWh/m² al año; celda hasta ${numero(v.celdaMax_C, 0)} °C`}</dd></div>
          </dl>
          <p className="ed-nota">
            {datos.tipo === 'tipico'
              ? `Es una estimación con el año típico de ${datos.sitio}. Un año real puede dar más o menos, y las sombras de tu techo no están en los datos.`
              : `Es lo que habría dado en ${datos.conjunto} en ${datos.sitio}. Otro año puede dar más o menos, y las sombras de tu techo no están en los datos.`}
          </p>
        </>
      )}
    </div>
  );
}
