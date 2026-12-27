import type { LiquidacionAnio } from '../calc/co/creg174';
import { AVISO_LEY, DEDUCCION_ANIOS, DEPRECIACION_MAXIMA_PCT, INCENTIVOS, IVA_HOY, NOMBRE_CONTRIBUYENTE, VIDA_MAXIMA, type Contribuyente, type Finanzas, type SupuestosFinancieros } from '../calc/fv/financiero';
import { supuestosDe } from '../calc/fv/proyecto';
import type { Resultado } from '../calc/resultado';
import type { PvSystem } from '../calc/solar';
import { BarrasAnios, Boton, CampoLista, CampoRango, CampoVarios, numero, TarjetaCalculo } from '../ui/design';

const MAX = 1e12;
const VACIO = { valor: null, pasos: [], advertencias: [], referencias: [] };
const pesos = (x: number) => `${x < 0 ? '−' : ''}$ ${numero(Math.abs(Math.round(x)), 0)}`;
/** 12.500.000 → $ 12,5 M: para la escala de la gráfica. */
const corto = (x: number) => { const a = Math.abs(x), [n, letra] = a >= 1e6 ? [a / 1e6, ' M'] : a >= 1e3 ? [a / 1e3, ' mil'] : [a, '']; return `${x < 0 ? '−' : ''}$ ${numero(n, 1).replace(/,0$/, '')}${letra}`; };
type Numerico = { [K in keyof SupuestosFinancieros]-?: SupuestosFinancieros[K] extends number | undefined ? K : never }[keyof SupuestosFinancieros];

/** Si el sistema se paga: flujo de caja, valor presente, tasa interna y retorno. Solo pregunta y muestra: el cálculo está en calc/fv/financiero. */
export default function FinanzasSolar({ pv, finanzas, liquidacion, presupuesto, onCambio }: {
  pv: PvSystem; /** Lo que cuestan los equipos solares en el presupuesto del proyecto. */ presupuesto?: { inversion_COP: number; iva_COP?: number; faltan: number } | null; finanzas?: Resultado<Finanzas | null>; liquidacion?: Resultado<LiquidacionAnio | null>; onCambio: (f: Partial<SupuestosFinancieros>) => void;
}) {
  const s = supuestosDe(pv, liquidacion), v = finanzas?.valor, deLaFactura = liquidacion?.valor?.ahorro_COP, propio = pv.finanzas?.ahorro_COP;
  const cambia = (x: Partial<SupuestosFinancieros>) => onCambio({ ...pv.finanzas, ...x });
  const campo = (etiqueta: string, unidad: string, k: Numerico, min = 0, max = MAX) => {
    const x = k === 'inversion_COP' ? s[k] || undefined : k === 'ahorro_COP' && s[k] !== undefined ? Math.round(s[k]) : s[k];
    return (
      <div>
        <CampoRango etiqueta={etiqueta} unidad={unidad} valor={x} min={min} max={max} onValor={(y) => cambia({ [k]: y })} />
        {/* En el campo no caben los puntos de miles: aquí se leen. */}
        {unidad === '$' && x !== undefined && x >= 10000 && <span className="ed-nota ed-numero">{pesos(x)}</span>}
      </div>
    );
  };
  const anios = (x: number | null) => (x === null ? 'No se recupera' : `${numero(x, 1)} años`), declara = s.contribuyente !== 'no-declara', con = (i: string) => !!s.incentivos?.some((x) => x === i);
  return (
    <div className="ed-pareja" lang="es">
      <TarjetaCalculo titulo="¿Se paga?" resultado={finanzas ?? VACIO}
        principal={{ etiqueta: 'La inversión se recupera en', valor: v ? v.retorno_anios ?? s.vida_anios : null, unidad: v?.retorno_anios === null ? '' : 'años', decimales: 1, texto: v?.retorno_anios === null ? `Más de ${s.vida_anios} años` : undefined }}
        datos={v ? [
          { nombre: 'Valor presente neto', valor: v.vpn_COP === null ? 'Falta la tasa' : pesos(v.vpn_COP) },
          { nombre: 'Tasa interna', valor: v.tir_pct === null ? 'No hay una sola' : `${numero(v.tir_pct, 1)} % al año` },
          ...(v.vpn_COP === null ? [] : [{ nombre: 'Con descuento', valor: anios(v.retornoDescontado_anios) }]),
          { nombre: `Queda a los ${s.vida_anios} años`, valor: pesos(v.acumulado_COP[v.acumulado_COP.length - 1]) }
        ] : []}>
        {campo('Costo del sistema, sin IVA', '$', 'inversion_COP', 1)}
        {presupuesto && presupuesto.inversion_COP !== s.inversion_COP && (
          <>
            <Boton onClick={() => cambia({ inversion_COP: presupuesto.inversion_COP, ...(presupuesto.iva_COP === undefined ? {} : { iva_COP: presupuesto.iva_COP }) })}>{`Traer del presupuesto: ${pesos(presupuesto.inversion_COP)}`}</Boton>
            {presupuesto.faltan > 0 && <p className="ed-nota">{`Al presupuesto le ${presupuesto.faltan === 1 ? 'falta 1 precio solar' : `faltan ${presupuesto.faltan} precios solares`}.`}</p>}
          </>
        )}
        {campo('IVA que te cobran', '$', 'iva_COP')}
        <p className="ed-nota">{IVA_HOY} Usa el de tu cotización.</p>
        {campo('Ahorro del primer año', '$', 'ahorro_COP')}
        {propio !== undefined && deLaFactura !== undefined && Math.round(propio) !== Math.round(deLaFactura)
          ? <Boton onClick={() => cambia({ ahorro_COP: undefined })}>{`Usar el de la factura: ${pesos(deLaFactura)}`}</Boton>
          : <p className="ed-nota">{deLaFactura === undefined ? 'Sale de «Excedentes y ahorro» cuando escribas la tarifa.' : 'Es el de «Excedentes y ahorro».'}</p>}
        {campo('Tasa de descuento', '%', 'descuento_pct', 0, 100)}
        <p className="ed-nota">Lo que le pides a tu plata en un año. Si dejas las alzas en cero, escríbela sin la inflación.</p>
        <details className="ed-grupo">
          <summary>Costos y cambios con los años</summary>
          <div>
            {campo('Vida del sistema', 'años', 'vida_anios', 1, VIDA_MAXIMA)}
            {campo('Mantenimiento en un año', '$', 'mantenimiento_COP')}
            {campo('Cambio del inversor', '$', 'inversor_COP')}
            {campo('Cada cuánto se cambia', 'años', 'inversor_anios', 1, VIDA_MAXIMA)}
            {pv.almacenamiento?.bateria && <>{campo('Cambio de la batería', '$', 'bateria_COP')}{campo('Cada cuánto se cambia', 'años', 'bateria_anios', 1, VIDA_MAXIMA)}</>}
            {campo('Alza de la tarifa en un año', '%', 'alzaTarifa_pct', 0, 50)}
            {campo('Alza de los costos en un año', '%', 'alzaCostos_pct', 0, 50)}
            {campo('Lo que pierden los paneles en un año', '%', 'degradacion_pct', 0, 10)}
          </div>
        </details>
        <details className="ed-grupo">
          <summary>Renta e incentivos (Ley 1715)</summary>
          <div>
            <CampoLista etiqueta="Quién lo compra" valor={s.contribuyente ?? 'no-declara'} opciones={NOMBRE_CONTRIBUYENTE} onCambio={(x) => cambia({ contribuyente: x as Contribuyente })} />
            {declara && campo('Tarifa del impuesto de renta', '%', 'renta_pct', 0, 100)}
            <CampoVarios etiqueta="Incentivos" valores={s.incentivos ?? []} opciones={INCENTIVOS} onCambio={(incentivos) => cambia({ incentivos })} />
            {declara && con('deduccion') && <>{campo('Tu renta líquida de un año', '$', 'rentaLiquida_COP')}{campo('Años para repartir la deducción', 'años', 'deduccion_anios', 1, DEDUCCION_ANIOS)}</>}
            {s.contribuyente === 'negocio' && con('depreciacion') && campo('Depreciación en un año', '%', 'depreciacion_pct', 1, DEPRECIACION_MAXIMA_PCT)}
            <p className="ed-nota">Todos piden el certificado de la UPME antes de usarlos. {AVISO_LEY}</p>
          </div>
        </details>
      </TarjetaCalculo>
      <div className="ed-columna">
        {!v && <p className="ed-nota">Escribe cuánto cuesta el sistema para ver en cuántos años se paga con lo que ahorra.</p>}
        {v && (
          <>
            <div className="ed-grafica"><BarrasAnios titulo="Plata acumulada, por año" valores={v.acumulado_COP} texto={pesos} corto={corto} /></div>
            <details className="ed-grupo">
              <summary>Flujo de caja, año por año</summary>
              <div>
                <div className="ed-tabla" tabIndex={0} role="region" aria-label="Flujo de caja, año por año">
                  <table>
                    <thead><tr><th scope="col">Año</th><th scope="col">Acumulado</th><th scope="col">Flujo del año</th>{v.renglones.map((r) => <th key={r.id} scope="col">{r.nombre}</th>)}</tr></thead>
                    <tbody>{v.flujo_COP.map((f, k) => <tr key={k}><th scope="row">{k}</th><td>{pesos(v.acumulado_COP[k])}</td><td>{pesos(f)}</td>{v.renglones.map((r) => <td key={r.id}>{r.valores_COP[k] ? pesos(r.valores_COP[k]) : '0'}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              </div>
            </details>
            <p className="ed-nota">El ahorro cambia cada año en la misma proporción que la tarifa y que la energía de los paneles. No incluye crédito del banco ni lo que valga el sistema al final.</p>
            {declara && <p className="ed-nota">El beneficio de renta se cuenta en el mismo año en que se resta, aunque se recibe al declarar.{s.contribuyente === 'negocio' ? ' Lo que dejas de gastar en energía ya no baja tu renta, y por eso paga impuesto. Los cambios de equipo se restan completos en su año.' : ''} Si vendes el sistema antes de tiempo, hay que devolver parte. Revísalo con tu contador.</p>}
          </>
        )}
      </div>
    </div>
  );
}
