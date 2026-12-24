import { Pencil } from 'lucide-react';
import { useRef, useState } from 'react';
import { avisoVigencia, etiquetaOrigen, textoOrigen, type PrecioReferencia, type PrecioUnitario } from '../calc/co/preciosReferencia';
import { totalPresupuesto, type Aiu, type BaseIva } from '../calc/co/presupuesto';
import { filasTotal, leerPesos, NO_INCLUYE, NOMBRE_IVA, pesos, sinCobro, unidadTexto } from '../docs/presupuesto';
import { textoReferencia, type PricedBom, type PricedItem, type PriceList } from '../model/priceList';
import { Boton, CampoLista, CampoNumero, leerNumero, numero, TarjetaCalculo } from '../ui/design';

/** El presupuesto en pesos, en perfil Colombia: cantidades del diseño, precios que escribe la persona, AIU e IVA. Las
 * cantidades salen de calc/bom y el total, de calc/co/presupuesto. */

type Porcentaje = 'administracion_pct' | 'imprevistos_pct' | 'utilidad_pct';
type Precio = 'rate' | 'labour';
const plano = (n: number) => String(n).replace('.', ',');
const enPesos = (n: number | undefined) => (n === undefined ? '' : n.toLocaleString('es-CO', { maximumFractionDigits: 2 }));

/** Un precio unitario. Se guarda al salir del campo. Con `referencia`, muestra ese precio hasta que la persona escriba el suyo. */
function CampoPrecio({ etiqueta, item, valor: propio, referencia, falta, onCambio, onError }: { etiqueta: string; item: string; valor: number | undefined; referencia?: PrecioUnitario; falta: boolean; onCambio: (v: number | undefined) => void; onError: (m: string) => void }) {
  const valor = propio ?? referencia?.valor, origen = propio === undefined ? referencia?.origen : undefined;
  return (
    <label className="ed-precio" data-falta={falta || undefined} data-origen={origen}>
      <span>{etiqueta}</span>
      <input key={`${enPesos(valor)}${origen ?? ''}`} inputMode="decimal" aria-label={`${etiqueta}: ${item}${origen ? `, precio ${origen}` : ''}`} defaultValue={enPesos(valor)} placeholder="$"
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        onBlur={(e) => {
          const t = e.target.value.trim();
          if (t === enPesos(valor)) return;
          if (!t && origen) { e.target.value = enPesos(valor); return; } // borrar el de referencia lo deja como estaba
          const n = t === '' ? undefined : leerPesos(t);
          if (Number.isNaN(n)) { e.target.value = enPesos(valor); onError(`No se entiende "${t}". Escribe el precio así: 12.500`); return; }
          onCambio(n);
        }} />
    </label>
  );
}

/** De dónde sale el precio de referencia de un ítem: tienda, fecha, IVA y, si es estimado, cómo. */
function Origen({ r }: { r: PrecioReferencia }) {
  const urls = [...new Map((r.suministro?.fuentes ?? []).map((f) => [f.url, f])).values()];
  return (
    <details className="ed-origen">
      <summary>{etiquetaOrigen(r)}</summary>
      {textoOrigen(r).map((t) => <p key={t}>{t}</p>)}
      {urls.map((f) => <p key={f.url}><a href={f.url} target="_blank" rel="noreferrer">Ver en {f.nombre}</a></p>)}
    </details>
  );
}

export interface PresupuestoNormasProps {
  bom: PricedBom;
  aiu: Aiu;
  onAiu: (a: Aiu) => void;
  /** El precio que ya escribió la persona, sin los de muestra. */
  precioDe: (it: PricedItem, campo: Precio) => number | undefined;
  onPrecio: (it: PricedItem, campo: Precio, v: number | undefined) => void;
  onAbrir: (it: PricedItem) => void;
  onEstado: (m: string) => void;
  onExcel: () => void;
  onPdf: () => void;
  onAgregar: () => void;
  onAdicionales: () => void;
  lista?: PriceList;
  guardadas: PriceList[];
  onLista: (cambio: Partial<PriceList>) => void;
  onUsar: (id: string) => void;
  onGuardarLista: () => void;
  onHoja: () => void;
  onImportar: (f: File) => void;
  /** Si donde la persona no puso precio se usa el de referencia. */
  referencia: boolean;
  onReferencia: (usar: boolean) => void;
}

export default function PresupuestoNormas(o: PresupuestoNormasProps) {
  const { bom, aiu, lista } = o, [textos, setTextos] = useState<Partial<Record<Porcentaje, string>>>({}), archivo = useRef<HTMLInputElement>(null);
  const r = totalPresupuesto(bom.subtotal, aiu), n = bom.items.length, sinPrecio = bom.missing > 0 && bom.subtotal === 0;
  const porcentaje = (k: Porcentaje, etiqueta: string) => (
    <CampoNumero etiqueta={etiqueta} unidad="%" valor={textos[k] ?? (aiu[k] ? plano(aiu[k]) : '')}
      onCambio={(x) => { setTextos((t) => ({ ...t, [k]: x })); const v = leerNumero(x); o.onAiu({ ...aiu, [k]: x.trim() && v >= 0 ? v : undefined }); }} />
  );
  const faltan = bom.missing > 0 ? [`${bom.missing === n ? 'Aún no hay precios' : bom.missing === 1 ? 'Falta el precio de 1 ítem' : `Faltan los precios de ${bom.missing} de ${n} ítems`}. ${bom.missing === n ? 'Escríbelos abajo, importa una lista o usa los de referencia.' : 'El total está incompleto.'}`] : [];
  const vencidos = o.referencia ? avisoVigencia(new Date()) : undefined, deReferencia = textoReferencia(bom);
  // Un precio propio de suministro con la instalación de referencia: puede que ya la traiga adentro.
  const mezcla = bom.items.some((x) => x.source === 'list' && x.supplyCharge && x.referencia?.instalacion && !x.referencia.suministro);
  return (
    <div className="ed-seccion ed-margen" lang="es">
      <section className="ed-pareja" aria-label="Total del presupuesto">
        <TarjetaCalculo titulo="Presupuesto" resultado={{ ...r, pasos: sinPrecio ? [] : r.pasos, advertencias: [...faltan, ...(vencidos ? [vencidos] : []), ...(sinPrecio ? [] : r.advertencias)] }}
          principal={{ etiqueta: 'Total, en pesos', valor: sinPrecio || n === 0 ? null : r.valor.total, unidad: 'COP', decimales: 0 }}>
          {porcentaje('administracion_pct', 'Administración')}
          {porcentaje('imprevistos_pct', 'Imprevistos')}
          {porcentaje('utilidad_pct', 'Utilidad')}
          <CampoLista etiqueta="IVA" valor={aiu.iva ?? 'no'} opciones={{ no: NOMBRE_IVA.no, utilidad: NOMBRE_IVA.utilidad, total: NOMBRE_IVA.total }} onCambio={(x) => o.onAiu({ ...aiu, iva: x as BaseIva })} />
          <p className="ed-nota">En una obra nueva el IVA va sobre la utilidad. En un mantenimiento, sobre todo. Si no eres responsable de IVA, escoge Sin IVA. Ninguna norma fija los porcentajes de administración, imprevistos y utilidad: son los tuyos.</p>
        </TarjetaCalculo>
        <div className="ed-columna">
          <div className="ed-acciones">
            <Boton principal onClick={o.onExcel}>Guardar en Excel</Boton>
            <Boton onClick={o.onPdf}>Guardar en PDF</Boton>
          </div>
          <div className="ed-columna">
            <p className="ed-nota">{o.referencia ? `${deReferencia ?? 'Todos los ítems tienen precio tuyo.'}${aiu.iva === 'total' ? ' Al material se le quitó el IVA para no cobrarlo dos veces.' : ''}${mezcla ? ' Si tu precio de suministro ya trae la instalación, escribe 0 en Instalación.' : ''}` : 'Hay precios de tiendas de Colombia, con su fuente y su fecha. Lo que no tiene precio publicado va estimado y marcado. Donde escribas el tuyo, manda el tuyo.'}</p>
            <div className="ed-acciones"><Boton onClick={() => o.onReferencia(!o.referencia)}>{o.referencia ? 'Quitar los precios de referencia' : 'Usar precios de referencia'}</Boton></div>
          </div>
          {!sinPrecio && <dl className="ed-datos ed-cifras">
            {filasTotal(r.valor, aiu).map((f) => <div key={f.nombre}><dt>{f.nombre}{f.pct ? `, ${numero(f.pct, Number.isInteger(f.pct) ? 0 : 1)} %` : ''}</dt><dd className="ed-numero">{pesos(f.valor)}</dd></div>)}
          </dl>}
          <details className="ed-grupo">
            <summary>{lista?.name ? `Lista de precios: ${lista.name}` : 'Lista de precios'}</summary>
            <div>
              <label className="ed-campo"><span className="ed-etiqueta">Nombre de la lista</span><span className="ed-campo-caja"><input value={lista?.name ?? ''} onChange={(e) => o.onLista({ name: e.target.value })} /></span></label>
              <label className="ed-campo"><span className="ed-etiqueta">Fecha de los precios</span><span className="ed-campo-caja"><input type="date" value={lista?.date ?? ''} onChange={(e) => o.onLista({ date: e.target.value })} /></span></label>
              {o.guardadas.length > 0 && <CampoLista etiqueta="Usar una lista guardada" valor="" opciones={[['', 'Escoge una lista'], ...o.guardadas.map((l): [string, string] => [l.id, `${l.name}, ${Object.keys(l.rates).length} precios`])]} onCambio={(id) => id && o.onUsar(id)} />}
              <div className="ed-acciones">
                <Boton onClick={o.onHoja}>Descargar hoja para llenar</Boton>
                <Boton onClick={() => archivo.current?.click()}>Importar precios</Boton>
                <Boton onClick={o.onGuardarLista} disabled={!lista}>Guardar para otros proyectos</Boton>
              </div>
              <input ref={archivo} type="file" accept=".xlsx" hidden aria-label="Archivo de precios" onChange={(e) => { const f = e.target.files?.[0]; if (f) o.onImportar(f); e.target.value = ''; }} />
            </div>
          </details>
        </div>
      </section>
      {bom.sections.map((s) => (
        <section key={s.section} className="ed-seccion ed-columna" aria-label={s.title}>
          <header className="ed-capitulo"><h3>{s.title}</h3>{!sinPrecio && <span className="ed-numero">{pesos(s.amount)}</span>}</header>
          <ul className="ed-precios">
            <li aria-hidden="true"><span>Ítem</span><span>Suministro</span><span>Instalación</span><span>Total</span><span /></li>
            {s.items.map((it) => {
              const nota = sinCobro(it), campo = (k: Precio, etiqueta: string, cobra: boolean, falta: boolean) => (cobra && !nota
                ? <CampoPrecio etiqueta={etiqueta} item={it.description} valor={o.precioDe(it, k)} referencia={k === 'rate' ? it.referencia?.suministro : it.referencia?.instalacion} falta={falta} onCambio={(v) => o.onPrecio(it, k, v)} onError={o.onEstado} />
                : <span className="ed-precio">{nota ? '' : 'No aplica'}</span>);
              return (
                <li key={it.key}>
                  <span>{it.description}<small>{`${numero(it.qty, Number.isInteger(it.qty) ? 0 : 2)} ${unidadTexto(it.unit)}${it.where.length ? `, ${it.where.join(', ')}` : ''}${it.note ? `. ${it.note}` : ''}`}</small></span>
                  {campo('rate', 'Suministro', it.supplyCharge, it.supplyRateMissing)}
                  {campo('labour', 'Instalación', it.installCharge, false)}
                  <span className="ed-numero">{nota ?? pesos(it.amount)}</span>
                  <button type="button" className="ed-editar" aria-label={`Cambiar: ${it.description}`} title="Cambiar la cantidad, el nombre o quién lo pone" onClick={() => o.onAbrir(it)}><Pencil size={16} /></button>
                  {it.referencia && <Origen r={it.referencia} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <div className="ed-acciones ed-seccion">
        <Boton onClick={o.onAgregar}>Agregar un ítem</Boton>
        <Boton onClick={o.onAdicionales}>Agregar pruebas, trámites u obra</Boton>
      </div>
      <p className="ed-nota">{NO_INCLUYE}</p>
    </div>
  );
}
