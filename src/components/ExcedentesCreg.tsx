import { LIMITE_CV_kW, type LiquidacionAnio } from '../calc/co/creg174';
import type { AnioConConsumo } from '../calc/fv/flujos';
import type { Resultado } from '../calc/resultado';
import type { TarifaProyecto } from '../calc/solar';
import { BarrasMes, CampoRango, numero, TarjetaCalculo } from '../ui/design';

const MAX = 100000;
const pesos = (x: number) => `$ ${numero(Math.round(x), 0)}`;

/** Lo que pasa con la energía que sobra: crédito, venta y ahorro según la CREG 174. Solo pregunta y muestra: el cálculo está en calc/co/creg174. */
export default function ExcedentesCreg({ tarifa, capacidadAC_kW, flujos, liquidacion, onCambio }: {
  tarifa: TarifaProyecto; capacidadAC_kW: number; flujos: AnioConConsumo; liquidacion: Resultado<LiquidacionAnio | null>; onCambio: (t: TarifaProyecto) => void;
}) {
  const v = liquidacion.valor, sinEmpezar = Object.values(tarifa).every((x) => x === undefined);
  const campo = (etiqueta: string, k: Exclude<keyof TarifaProyecto, 'mes'>) => <CampoRango etiqueta={etiqueta} unidad="$/kWh" valor={tarifa[k]} min={0} max={MAX} onValor={(x) => onCambio({ ...tarifa, [k]: x })} />;
  return (
    <div className="ed-pareja" lang="es">
      <TarjetaCalculo titulo="Excedentes y ahorro (CREG 174)" resultado={sinEmpezar ? { ...liquidacion, advertencias: [] } : liquidacion}
        principal={{ etiqueta: 'Ahorro al año, en pesos', valor: v?.ahorro_COP ?? null, unidad: 'COP', decimales: 0 }}>
        {campo('Costo del kWh (CUv)', 'cuv_COPkWh')}
        {campo('Comercialización (Cv)', 'cv_COPkWh')}
        {capacidadAC_kW > LIMITE_CV_kW && <>{campo('Transmisión (T)', 't_COPkWh')}{campo('Distribución (D)', 'd_COPkWh')}{campo('Pérdidas (PR)', 'pr_COPkWh')}{campo('Restricciones (R)', 'r_COPkWh')}</>}
        {campo('Precio de bolsa, promedio', 'bolsa_COPkWh')}
        <label className="ed-campo">
          <span className="ed-etiqueta">Mes y comercializador de la tarifa</span>
          <span className="ed-campo-caja"><input value={tarifa.mes ?? ''} placeholder="EPM, diciembre de 2026" onChange={(e) => onCambio({ ...tarifa, mes: e.target.value || undefined })} /></span>
        </label>
        <p className="ed-nota">CUv y Cv salen en la tarifa que tu comercializador publica cada mes. El precio de bolsa lo publica XM. La app no trae ninguno porque cambian.</p>
      </TarjetaCalculo>
      <div className="ed-columna">
        {flujos.sobra_kWh >= 1
          ? <div className="ed-grafica"><BarrasMes titulo="Lo que entregas a la red, por mes" valores={flujos.mensualSobra_kWh} unidad="kWh" /></div>
          : <p className="ed-nota">Con este consumo no sobra energía: todo se usa en el sitio.</p>}
        {v && (
          <dl className="ed-datos">
            <div><dt>Sin paneles</dt><dd>{`Pagarías ${pesos(v.sinSolar_COP)} al año`}</dd></div>
            <div><dt>Con paneles</dt><dd>{v.conSolar_COP >= 0 ? `Pagas ${pesos(v.conSolar_COP)} al año` : `Te quedan ${pesos(-v.conSolar_COP)} a favor al año`}</dd></div>
            <div><dt>Crédito de energía</dt><dd>{`${numero(v.credito_kWh, 0)} kWh que se cambian por los que compras. Usarlos cuesta ${pesos(v.meses.reduce((a, m) => a + m.costoCredito_COP, 0))}`}</dd></div>
            <div><dt>Venta</dt><dd>{v.venta_kWh >= 1 ? `${numero(v.venta_kWh, 0)} kWh que pasan del crédito, por ${pesos(v.meses.reduce((a, m) => a + m.venta_COP, 0))}` : 'Nada: todo lo entregado queda en el crédito'}</dd></div>
          </dl>
        )}
        <p className="ed-nota">
          Es una estimación con la misma tarifa los doce meses. No incluye subsidio, contribución, alumbrado público ni impuestos, y supone que el precio de bolsa es igual a toda hora.
        </p>
        <p className="ed-nota">
          Lo que pasa del crédito se paga hoy al precio de bolsa; la CREG lo cambiará por el costo promedio de los contratos (MCm) cuando expida la regla que falta.
        </p>
        <p className="ed-nota">
          Antes de pedir la conexión, revisa que el transformador tenga cupo: los sistemas del mismo circuito pueden sumar hasta el 50 % de su capacidad (artículo 6).
        </p>
      </div>
    </div>
  );
}
