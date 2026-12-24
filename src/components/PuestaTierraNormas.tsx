import { useState } from 'react';
import { tr } from '../idioma';
import { CALIBRES } from '../calc/co/herramientas';
import { MAX_VARILLAS, posicionesMalla, posicionesVarillas, USOS_TIERRA } from '../calc/co/puestaTierra';
import { calcularTierra, faseAcometida, POR_DEFECTO, type FaseAcometida, type PuestaTierraElegida, type TierraCalculada } from '../calc/co/puestaTierraProyecto';
import type { Project } from '../types';
import { CampoLista, CampoNumero, leerNumero, MedidorLimite, numero, TarjetaCalculo } from '../ui/design';
import { Page } from './ui';

/** Varillas o malla de puesta a tierra. Solo pregunta y muestra: el cálculo está en calc/co/puestaTierra. */

type Numerico = { [K in keyof PuestaTierraElegida]-?: NonNullable<PuestaTierraElegida[K]> extends number ? K : never }[keyof PuestaTierraElegida];
const plano = (n: number) => String(n).replace('.', ',');
const RESISTENCIAS = USOS_TIERRA.map((u): [string, string] => [u.id, `${u.nombre}: ${u.maximo_ohm} Ω`]);
const CALIBRES_MALLA = CALIBRES.filter((c) => ['1/0', '2/0', '3/0', '4/0', '250', '350', '500'].includes(c.calibre)).map((c): [string, string] => [c.calibre, c.texto]);
const CAPAS = { no: 'Ninguna, el terreno', si: 'Gravilla u otra capa' } as const;

/** La malla o las varillas vistas desde arriba, a escala. */
function Esquema({ v }: { v: PuestaTierraElegida }) {
  const d = { ...POR_DEFECTO, ...v }, esMalla = d.tipo === 'malla';
  const { largo_m, ancho_m, x, y, varillas } = esMalla ? posicionesMalla(d.largo_m, d.ancho_m, d.cuadro_m, d.varillasMalla) : { largo_m: 0, ancho_m: 0, x: [], y: [], varillas: posicionesVarillas(d.cantidad, d.separacion_m, d.disposicion) };
  const ancho = Math.max(largo_m, ...varillas.map((p) => p[0]), 1), alto = Math.max(ancho_m, ...varillas.map((p) => p[1]), 0), m = Math.max(ancho, alto) * 0.08, r = Math.max(ancho, alto) * 0.014;
  if (![ancho, alto].every(Number.isFinite) || x.length + y.length > 120) return null;
  const texto = esMalla ? `Malla de ${plano(largo_m)} por ${plano(ancho_m)} m con ${varillas.length} varillas, vista desde arriba` : `${varillas.length} ${varillas.length === 1 ? 'varilla' : `varillas separadas ${plano(d.separacion_m)} m`}, desde arriba`;
  return (
    <figure className="ed-grafica ed-esquema">
      <svg viewBox={`${-m} ${-m} ${ancho + 2 * m} ${Math.max(alto, 0) + 2 * m}`} role="img" aria-label={texto} preserveAspectRatio="xMidYMid meet">
        {x.map((a) => <line key={`x${a}`} x1={a} x2={a} y1={0} y2={ancho_m} vectorEffect="non-scaling-stroke" />)}
        {y.map((a) => <line key={`y${a}`} x1={0} x2={largo_m} y1={a} y2={a} vectorEffect="non-scaling-stroke" />)}
        {!esMalla && varillas.length > 1 && <polyline points={varillas.map((p) => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />}
        {varillas.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={r} />)}
      </svg>
      <figcaption>{texto}</figcaption>
    </figure>
  );
}

function Resultados({ t }: { t: TierraCalculada }) {
  const v = t.varillas?.valor, m = t.malla?.valor, c = t.conductor?.valor;
  return (
    <>
      {m && (
        <div className="ed-grafica ed-columna">
          <MedidorLimite etiqueta="Tensión de contacto" valor={m.contacto_V} limite={m.tolerable.contacto_V} unidad="V" decimales={0} estado={m.estadoContacto} />
          <MedidorLimite etiqueta="Tensión de paso" valor={m.paso_V} limite={m.tolerable.paso_V} unidad="V" decimales={0} estado={m.estadoPaso} />
          <MedidorLimite etiqueta="Resistencia" valor={m.resistencia_ohm} limite={m.maximo_ohm} unidad="Ω" estado={m.estadoResistencia} />
        </div>
      )}
      {v && <div className="ed-grafica ed-columna"><MedidorLimite etiqueta="Resistencia" valor={v.resistencia_ohm} limite={v.maximo_ohm} unidad="Ω" estado={v.estado} /></div>}
      <dl className="ed-datos">
        {v && <div><dt>Una varilla</dt><dd>{`${numero(v.una_ohm, 1)} Ω`}</dd></div>}
        {v?.necesarias && <div><dt>Para cumplir</dt><dd>{`${v.necesarias} varillas con esa separación`}</dd></div>}
        {m && <div><dt>Elevación</dt><dd>{`La malla sube a ${numero(m.elevacion_V, 0)} V durante la falla`}</dd></div>}
        {m && <div><dt>Conductor</dt><dd>{`${numero(m.conductor_m, 0)} m enterrados`}</dd></div>}
        {c?.calibre && <div><dt>{m ? 'Calibre mínimo' : 'Hasta el tablero'}</dt><dd>{`${CALIBRES.find((x) => x.calibre === c.calibre)?.texto ?? c.calibre} en cobre`}</dd></div>}
      </dl>
    </>
  );
}

/** La tarjeta con sus datos. En el proyecto se guardan; en Cálculos rápidos viven en la tarjeta. */
function useTierra(v: PuestaTierraElegida, onCambio: (v: PuestaTierraElegida) => void, acometida?: FaseAcometida) {
  const [textos, setTextos] = useState<Partial<Record<string, string>>>({}), [medidas, setMedidas] = useState(v.medidas_ohm_m?.map(plano).join('; ') ?? '');
  const d = { ...POR_DEFECTO, ...v }, t = calcularTierra(v, acometida), malla = d.tipo === 'malla';
  const pon = (x: Partial<PuestaTierraElegida>) => onCambio({ ...v, ...x });
  const campo = (k: Numerico, etiqueta: string, unidad: string) => (
    <CampoNumero etiqueta={etiqueta} unidad={unidad} valor={textos[k] ?? ((d as PuestaTierraElegida)[k] ? plano((d as PuestaTierraElegida)[k]!) : '')}
      onCambio={(x) => { setTextos((a) => ({ ...a, [k]: x })); const n = leerNumero(x); pon({ [k]: x.trim() && n >= 0 ? n : undefined }); }} />
  );
  const conMedidas = !!v.medidas_ohm_m?.length, ro = t.resistividad.valor?.resistividad_ohm_m, capa = v.capa_ohm_m !== undefined || v.capa_m !== undefined ? 'si' : 'no';
  const r = t.malla ?? t.varillas!, valor = r.valor;
  const tarjeta = (
    <TarjetaCalculo titulo="Varillas o malla" resultado={conMedidas ? { ...r, pasos: [...t.resistividad.pasos, ...r.pasos], advertencias: [...t.resistividad.advertencias, ...r.advertencias] } : r}
      estado={valor?.estado} principal={{ etiqueta: 'Resistencia', valor: valor?.resistencia_ohm ?? null, unidad: 'Ω' }}>
      <CampoLista etiqueta="Qué vas a construir" valor={d.tipo} opciones={{ varillas: 'Varillas', malla: 'Una malla' }} onCambio={(x) => pon({ tipo: x as 'varillas' | 'malla', uso: undefined })} />
      {!conMedidas && campo('resistividad_ohm_m', 'Resistividad del terreno', 'Ω·m')}
      <details className="ed-grupo" open={conMedidas}>
        <summary>{conMedidas ? `Terreno: ${numero(ro!, 1)} Ω·m con ${v.medidas_ohm_m!.length} medidas` : 'Tengo varias medidas del terreno'}</summary>
        <div>
          <label className="ed-campo">
            <span className="ed-etiqueta">Medidas en Ω·m, separadas por punto y coma</span>
            <span className="ed-campo-caja"><input value={medidas} inputMode="text" placeholder="85; 92,5; 110" onChange={(e) => {
              setMedidas(e.target.value);
              const lista = e.target.value.split(/[;\s]+/).filter(Boolean).map(leerNumero).filter((n) => n > 0);
              pon({ medidas_ohm_m: lista.length ? lista : undefined });
            }} /></span>
          </label>
        </div>
      </details>
      <CampoLista etiqueta="Valor de referencia del RETIE" valor={d.uso ?? (malla ? 'mt' : 'bt')} opciones={RESISTENCIAS} onCambio={(uso) => pon({ uso })} />
      {!malla && (
        <>
          <CampoLista etiqueta="Cantidad de varillas" valor={String(d.cantidad)} opciones={Array.from({ length: MAX_VARILLAS }, (_, i): [string, string] => [String(i + 1), String(i + 1)])} onCambio={(x) => pon({ cantidad: +x })} />
          {campo('longitud_m', 'Largo de la varilla', 'm')}
          {campo('diametro_mm', 'Diámetro de la varilla', 'mm')}
          {d.cantidad > 1 && campo('separacion_m', 'Separación entre varillas', 'm')}
          {d.cantidad > 2 && <CampoLista etiqueta="Cómo van" valor={d.disposicion} opciones={{ linea: 'En línea', cuadro: 'Repartidas en un cuadrado' }} onCambio={(x) => pon({ disposicion: x as 'linea' | 'cuadro' })} />}
        </>
      )}
      {malla && (
        <>
          {campo('corriente_A', 'Corriente que sale por la malla', 'A')}
          {campo('tiempo_s', 'Tiempo de despeje', 's')}
          {campo('largo_m', 'Largo de la malla', 'm')}
          {campo('ancho_m', 'Ancho de la malla', 'm')}
          {campo('cuadro_m', 'Separación entre conductores', 'm')}
          {campo('profundidad_m', 'Profundidad', 'm')}
          <CampoLista etiqueta="Conductor de cobre" valor={d.calibre} opciones={CALIBRES_MALLA} onCambio={(calibre) => pon({ calibre })} />
          {campo('varillasMalla', 'Cantidad de varillas', '')}
          {d.varillasMalla > 0 && campo('longitud_m', 'Largo de la varilla', 'm')}
          {d.varillasMalla > 0 && <CampoLista etiqueta="Dónde van las varillas" valor={d.varillasEnBorde ? 'borde' : 'pocas'} opciones={{ pocas: 'Son pocas, criterio de EPM', borde: 'Por todo el borde, IEEE 80' }} onCambio={(x) => pon({ varillasEnBorde: x === 'borde' })} />}
          <CampoLista etiqueta="Quién entra al sitio" valor={d.publico ? 'publico' : 'personal'} opciones={{ publico: 'Público en general', personal: 'Solo personal capacitado' }} onCambio={(x) => pon({ publico: x === 'publico' })} />
          <CampoLista etiqueta="Piso sobre la malla" valor={capa} opciones={CAPAS} onCambio={(x) => { setTextos((a) => ({ ...a, capa_ohm_m: undefined, capa_m: undefined })); pon(x === 'si' ? { capa_ohm_m: 2500, capa_m: 0.1 } : { capa_ohm_m: undefined, capa_m: undefined }); }} />
          {capa === 'si' && campo('capa_ohm_m', 'Resistividad de la capa, mojada', 'Ω·m')}
          {capa === 'si' && campo('capa_m', 'Espesor de la capa', 'm')}
        </>
      )}
    </TarjetaCalculo>
  );
  return { t, tarjeta };
}

export default function PuestaTierraNormas({ project, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const v = project.puestaTierra ?? {}, { t, tarjeta } = useTierra(v, (puestaTierra) => onChange({ ...project, puestaTierra }), faseAcometida(project));
  return (
    <Page title={tr('Puesta a tierra')} intro={tr('La resistencia de tus varillas o de tu malla y las tensiones de paso y contacto, con lo que exige el RETIE. Más abajo está el lazo de falla de cada circuito.')}>
      <section className="ed-pareja ed-seccion" lang="es" aria-label="Electrodo de puesta a tierra">
        {tarjeta}
        <div className="ed-columna">
          {(t.malla ?? t.varillas)?.valor ? <Resultados t={t} /> : <p className="ed-nota">La resistividad se mide en el sitio con un telurómetro y cuatro electrodos. Sin esa medida el diseño es solo una idea.</p>}
          <Esquema v={v} />
        </div>
      </section>
    </Page>
  );
}

/** Herramienta de bolsillo: la misma tarjeta sin proyecto. */
export function TarjetaPuestaTierra() {
  const [v, setV] = useState<PuestaTierraElegida>({ resistividad_ohm_m: 100, cantidad: 2 });
  return useTierra(v, setV).tarjeta;
}
