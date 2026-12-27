import { useState } from 'react';
import { tr } from '../idioma';
import { acometida, NOMBRE_MEDIDA, servicio, SERVICIOS, type Acometida, type ServicioId } from '../calc/co/acometida';
import { acometidaDeProyecto, datosDeProyecto, pedidoDe, type AcometidaDeProyecto, type AcometidaElegida } from '../calc/co/acometidaProyecto';
import { CALIBRES } from '../calc/co/herramientas';
import { nombreTamano } from '../calc/co/tuberia';
import type { Resultado } from '../calc/resultado';
import { EPM, type Operador } from '../norms/operadores';
import type { Project } from '../types';
import { CampoLista, CampoNumero, leerNumero, MedidorLimite, numero, Sello, TarjetaCalculo } from '../ui/design';
import { ConOperador, SelectorOperador } from './OperadorRed';
import { Page } from './ui';

/** Acometida con las normas del operador de red: medida, cable, interruptor y lo que se revisa en el sitio. Solo pregunta y muestra: el cálculo
 * está en calc/co/acometida. */

type Numerico = 'instalada_kVA' | 'demanda_kVA' | 'longitud_m' | 'medidores' | 'alturaVia_m' | 'transformadorPropio_kVA' | 'factorPotencia';
const calibreTexto = (c: string) => CALIBRES.find((x) => x.calibre === c)?.texto ?? c;
const manda = (m: Acometida['cable']['manda'], o: Operador) => ({ corriente: 'por la corriente', minimo: `el mínimo de ${o.nombre}`, caida: 'por la caída de tensión' })[m];

/** De la red al tablero, en un renglón. Es un dibujo propio, sin escala. */
function Esquema({ a, longitud_m, subterranea }: { a: Acometida; longitud_m: number; subterranea: boolean }) {
  const tc = a.medida.transformadores, texto = `De la red al tablero: ${calibreTexto(a.cable.calibre)}, ${tc ? `transformadores de corriente ${tc.primaria_A}/5, ` : ''}medidor, interruptor de ${a.cable.proteccion_A} A y tablero`;
  return (
    <figure className="ed-grafica ed-esquema ed-unifilar">
      <svg viewBox="0 0 360 96" role="img" aria-label={texto}>
        <polyline points="18,14 18,72" /><line x1={8} x2={28} y1={22} y2={22} />
        <polyline points={subterranea ? '18,30 30,30 30,66 96,66 96,30 116,30' : '18,30 116,30'} />
        <line x1={116} x2={tc ? 132 : 180} y1={30} y2={30} />
        {tc && <><path d="M132 30a8 8 0 0 1 16 0a8 8 0 0 1 16 0" /><line x1={164} x2={180} y1={30} y2={30} /></>}
        <circle cx={196} cy={30} r={16} /><text x={196} y={34}>kWh</text>
        <line x1={212} x2={246} y1={30} y2={30} /><line x1={246} x2={268} y1={30} y2={18} /><circle cx={246} cy={30} r={2.5} /><circle cx={270} cy={30} r={2.5} />
        <line x1={270} x2={312} y1={30} y2={30} /><rect x={312} y={12} width={26} height={38} />
        <text x={18} y={88}>Red</text><text x={74} y={subterranea ? 82 : 48}>{`${calibreTexto(a.cable.calibre)}`}</text><text x={74} y={subterranea ? 94 : 62}>{`${numero(longitud_m, 0)} m`}</text>
        {tc && <text x={148} y={14}>{`${tc.primaria_A}/5`}</text>}
        <text x={196} y={64}>Medidor</text><text x={258} y={64}>{`${a.cable.proteccion_A} A`}</text><text x={325} y={64}>Tablero</text>
      </svg>
      <figcaption>De la red al tablero, sin escala</figcaption>
    </figure>
  );
}

function Resultados({ a, o, proyecto }: { a: Acometida; o: Operador; proyecto?: AcometidaDeProyecto['cable'] }) {
  const m = a.medida, c = a.cable, tc = m.transformadores;
  return (
    <>
      <div className="ed-grafica ed-columna"><MedidorLimite etiqueta="Caída en la acometida" valor={c.caida_pct} limite={c.limite_pct} unidad="%" estado={c.caida_pct <= c.limite_pct ? 'cumple' : 'no-cumple'} /></div>
      <dl className="ed-datos">
        <div><dt>Medida</dt><dd>{NOMBRE_MEDIDA[m.tipo]}</dd></div>
        <div><dt>Medidor</dt><dd>{`${m.medidor}, clase ${m.claseActiva} en activa${m.claseReactiva ? ` y ${m.claseReactiva} en reactiva` : ''}`}</dd></div>
        {tc && <div><dt>Transformadores</dt><dd>{`${tc.cantidad} de ${tc.primaria_A}/5 A, clase ${tc.clase}${tc.opciones_A.length > 1 ? `. También sirven de ${tc.opciones_A.filter((x) => x !== tc.primaria_A).join(' o ')} A` : ''}`}</dd></div>}
        <div><dt>Interruptor</dt><dd>{`${c.proteccion_A} A, ${a.polos} ${a.polos === 1 ? 'polo' : 'polos'}, desde ${numero(a.ruptura_kA, 0)} kA`}</dd></div>
        <div><dt>Cable</dt><dd>{`${calibreTexto(c.calibre)} ${c.concentrico ? 'con neutro concéntrico' : 'de varios conductores'}, ${manda(c.manda, o)}`}</dd></div>
        {a.tuberia && <div><dt>Tubería</dt><dd>{`PVC tipo 40 de ${nombreTamano(a.tuberia)}`}</dd></div>}
        <div><dt>A la varilla</dt><dd>{`${calibreTexto(a.tierra)} en cobre`}</dd></div>
        {proyecto && <div><dt>En tu proyecto</dt><dd>{`${calibreTexto(proyecto.calibre)} en ${proyecto.material}. ${proyecto.estado === 'cumple' ? 'Alcanza.' : `${o.nombre} pide ${calibreTexto(c.calibre)} o más.`}`}</dd></div>}
      </dl>
    </>
  );
}

const Requisitos = ({ a }: { a: Acometida }) => (
  <ul className="ed-estados" aria-label="Para revisar en el sitio">
    {a.requisitos.map((r) => <li key={r.texto}><span>{r.texto}<small>{`${r.ref.norma}, ${r.ref.numeral}`}</small></span>{r.estado && <Sello estado={r.estado} />}</li>)}
  </ul>
);

function useAcometida(v: AcometidaElegida, datos: AcometidaElegida, onCambio: (v: AcometidaElegida) => void, resultado: Resultado<Acometida | null>, o: Operador) {
  const [textos, setTextos] = useState<Partial<Record<Numerico, string>>>({}), p = pedidoDe(v, datos), a = resultado.valor;
  const pon = (x: AcometidaElegida) => onCambio({ ...v, ...x });
  const campo = (k: Numerico, etiqueta: string, unidad: string) => (
    <CampoNumero etiqueta={etiqueta} unidad={unidad} valor={textos[k] ?? (p[k] ? String(p[k]).replace('.', ',') : '')}
      onCambio={(x) => { setTextos((t) => ({ ...t, [k]: x })); const n = leerNumero(x); pon({ [k]: x.trim() && n > 0 ? n : undefined }); }} />
  );
  const varias = p.medidores > 1;
  return (
    <TarjetaCalculo titulo={`Acometida de ${o.nombre}`} resultado={resultado} estado={a?.estado} principal={{ etiqueta: 'Cable', valor: a ? a.cable.seccion_mm2 : null, texto: a?.cable.calibre, unidad: a ? calibreTexto(a.cable.calibre).split(' ')[1] : '' }}>
      <CampoLista etiqueta="Servicio" valor={p.servicio} opciones={SERVICIOS.map((s): [string, string] => [s.id, s.nombre])} onCambio={(x) => pon({ servicio: x as ServicioId })} />
      <CampoLista etiqueta="Uso" valor={p.uso} opciones={{ residencial: 'Vivienda', comercial: 'Comercio o industria' }} onCambio={(x) => pon({ uso: x as 'residencial' | 'comercial' })} />
      {campo('medidores', 'Medidores en esta acometida', '')}
      {campo('instalada_kVA', varias ? 'Carga instalada de cada cuenta' : 'Carga instalada', 'kVA')}
      {campo('demanda_kVA', varias ? 'Demanda de todas las cuentas' : 'Demanda', 'kVA')}
      <CampoLista etiqueta="Tendido" valor={p.tendido} opciones={{ aerea: 'Aérea', subterranea: 'Subterránea' }} onCambio={(x) => pon({ tendido: x as 'aerea' | 'subterranea' })} />
      {campo('longitud_m', 'Longitud', 'm')}
      <CampoLista etiqueta="Material" valor={p.material} opciones={{ cobre: 'Cobre', aluminio: 'Aluminio AA-8000' }} onCambio={(x) => pon({ material: x as 'cobre' | 'aluminio' })} />
      <details className="ed-grupo">
        <summary>Más datos del sitio</summary>
        <div>
          <CampoLista etiqueta="Zona" valor={p.zona} opciones={{ urbana: 'Urbana', rural: 'Rural' }} onCambio={(x) => pon({ zona: x as 'urbana' | 'rural' })} />
          {p.tendido === 'aerea' && campo('alturaVia_m', 'Altura si cruza una vía', 'm')}
          {campo('transformadorPropio_kVA', 'Transformador solo para esta cuenta', 'kVA')}
          <CampoLista etiqueta="Bornes del interruptor" valor={String(p.terminales_C)} opciones={{ 60: '60 °C, si no lo sabes', 75: 'Certificados a 75 °C' }} onCambio={(x) => pon({ terminales_C: x === '75' ? 75 : 60 })} />
          {campo('factorPotencia', 'Factor de potencia', '')}
        </div>
      </details>
    </TarjetaCalculo>
  );
}

export default function AcometidaNormas({ project, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const v = project.acometidaEpm ?? {}, datos = datosDeProyecto(project), { operador, resultado, cable, otraTension_V } = acometidaDeProyecto(project), a = resultado.valor, p = pedidoDe(v, datos);
  const tarjeta = useAcometida(v, datos, (acometidaEpm) => onChange({ ...project, acometidaEpm }), resultado, operador);
  return (
    <Page title={tr('Acometida')} intro={tr('El tipo de medida, el medidor, el cable, el interruptor y la caja que pide el operador de red para conectar tu proyecto a la baja tensión.')}>
      <div className="ed-operador ed-seccion" lang="es"><SelectorOperador project={project} onChange={onChange} /></div>
      <ConOperador o={operador} temas={['acometida']}>
        {(o) => (
          <>
          {otraTension_V && <p className="ed-nota">{`Tu proyecto trabaja a ${numero(otraTension_V, 0)} V. ${o.nombre} entrega en baja tensión a 120/240 o 120/208 V, así que aquí se calcula con ${servicio(p.servicio).nombre.toLowerCase()}.`}</p>}
          <section className="ed-pareja ed-seccion" lang="es" aria-label={`Acometida de ${o.nombre}`}>
            {tarjeta}
            <div className="ed-columna">
              {a ? <><Esquema a={a} longitud_m={p.longitud_m} subterranea={p.tendido === 'subterranea'} /><Resultados a={a} o={o} proyecto={cable} /></> : <p className="ed-nota">Escribe la carga y la longitud para ver el cable, el medidor y la caja.</p>}
            </div>
          </section>
          {a && <section className="ed-seccion ed-columna" lang="es"><h3 className="ed-etiqueta">Para revisar en el sitio</h3><Requisitos a={a} /></section>}
          </>
        )}
      </ConOperador>
    </Page>
  );
}

/** Herramienta de bolsillo: la misma tarjeta sin proyecto, con las normas de EPM. */
export function TarjetaAcometida() {
  const [v, setV] = useState<AcometidaElegida>({ instalada_kVA: 12, demanda_kVA: 8, longitud_m: 20 }), resultado = acometida(pedidoDe(v), EPM), a = resultado.valor;
  const tarjeta = useAcometida(v, {}, setV, resultado, EPM);
  return <div className="ed-columna">{tarjeta}{a && <Resultados a={a} o={EPM} />}</div>;
}
