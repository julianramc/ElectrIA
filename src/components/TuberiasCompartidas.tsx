import { useState } from 'react';
import { sizeText } from '../calc/cableTable';
import { circuitosTexto, nombreDeCircuito, revisarTuberias } from '../calc/co/canalizacionProyecto';
import { nombreTamano, tuberia, TUBERIAS, type TipoTuberia } from '../calc/co/tuberia';
import { notaAislamientos } from '../calc/co/aislamientoCircuito';
import { TIPO_BASE } from '../calc/co/tuberiaCircuito';
import { tuberiasDeTablero } from '../calc/co/tuberiaCompartida';
import { ajustarCalibres, cambiarTuberia, circuitosParaJuntar, juntarCircuitos, separarTuberia } from '../model/tuberias';
import type { Board, Project } from '../types';
import { Boton, CampoLista, CampoRango, CampoVarios, numero, Sello, TarjetaCalculo } from '../ui/design';

const NUEVA = 'nueva', AUTO = 'auto';
const TIPOS = Object.fromEntries(TUBERIAS.map((t) => [t.id, t.nombre]));
/** Un decimal solo cuando hace falta. */
const corto = (n: number) => numero(n, Math.abs(n - Math.round(n)) < 0.05 ? 0 : 1);
const amperios = (n: number) => `${corto(n)} A`;
const VACIO = { pasos: [], advertencias: [], referencias: [] };

/** Juntar en una misma tubería varios circuitos de un tablero. Solo pregunta y muestra: el cálculo está en calc/co/canalizacion
 * y los cambios del proyecto en model/tuberias. */
export default function TuberiasCompartidas({ project, board, onChange }: { project: Project; board: Board; onChange: (p: Project) => void }) {
  const posibles = circuitosParaJuntar(project, board.id), guardadas = tuberiasDeTablero(project, board.id);
  const [vista, setVista] = useState<string>(), [marcados, setMarcados] = useState<string[]>([]);
  if (posibles.length < 2 && !guardadas.length) return null;
  const actual = vista === NUEVA ? undefined : guardadas.find((g) => g.tuberia.id === vista) ?? guardadas[0], nueva = vista === NUEVA;
  // Una nueva se ve con números antes de juntar: es el mismo proyecto con esos circuitos ya juntos.
  const previo = nueva && marcados.length > 1 ? juntarCircuitos(project, board.id, marcados) : undefined;
  const p = previo ?? project, id = previo ? previo.feeders.find((f) => f.id === marcados[0])?.tuberia?.compartida : actual?.tuberia.id;
  const t = id ? revisarTuberias(p).find((x) => x.tablero.id === board.id && x.tuberia.id === id) : undefined, v = t?.resultado.valor, l = v?.llenado;
  const solos = t && !previo ? separarTuberia(p, board.id, t.tuberia.id) : project;
  const cambiar = (x: Parameters<typeof cambiarTuberia>[3]) => actual && onChange(cambiarTuberia(project, board.id, actual.tuberia.id, x));
  const juntar = () => { onChange(previo!); setVista(id); setMarcados([]); };
  const empezar = () => { setVista(NUEVA); setMarcados([]); };
  const opciones = posibles.map((f) => {
    const otra = guardadas.find((g) => g.tuberia.id === f.tuberia?.compartida && g.tuberia.id !== actual?.tuberia.id);
    return { id: f.id, texto: `${nombreDeCircuito(project, f)}${otra ? ` (en ${otra.tuberia.nombre})` : ''}` };
  });
  const porSubir = t?.circuitos.some((f, i) => !f.manualSize && !f.existing && !v?.circuitos[i].cumple);

  if (!actual && !nueva) return (
    <section className="ed-seccion ed-columna" lang="es" aria-label="Tuberías compartidas">
      <p className="ed-nota">Hoy cada circuito de este tablero se calcula solo en su tubería. Si en la obra van varios juntos, dilo aquí: la ampacidad de todos baja y el tubo se cuenta una vez.</p>
      <div><Boton onClick={empezar}>Juntar circuitos en una tubería</Boton></div>
    </section>
  );
  return (
    <section className="ed-pareja ed-seccion" lang="es" aria-label="Tuberías compartidas">
      <TarjetaCalculo titulo={nueva ? 'Juntar circuitos en una tubería' : `Tubería ${actual!.tuberia.nombre}`} resultado={t?.resultado ?? VACIO} estado={v ? (v.cumple ? 'cumple' : 'no-cumple') : undefined}
        principal={{ etiqueta: `Factor por agrupamiento${v ? `, con ${v.portadores} conductores` : ''}`, valor: v?.factor ?? null, unidad: '' }}
        limite={l ? { etiqueta: `Llenado de ${nombreTamano(l.tamano)}`, valor: l.llenado_pct, limite: l.limite_pct, unidad: '%', estado: l.cumple ? 'cumple' : 'no-cumple', decimales: 0 } : undefined}>
        {guardadas.length > 1 && !nueva && <CampoLista etiqueta="Tubería" valor={actual!.tuberia.id} opciones={guardadas.map((g): [string, string] => [g.tuberia.id, `${g.tuberia.nombre}: ${circuitosTexto(project, g)}`])} onCambio={setVista} />}
        {actual && t && (
          <>
            <CampoLista etiqueta="Clase de tubería" valor={t.material.id} opciones={TIPOS} onCambio={(x) => cambiar({ tipo: x === TIPO_BASE ? undefined : x as TipoTuberia, designacion_mm: undefined })} />
            <CampoLista etiqueta="Tamaño" valor={String(actual.tuberia.designacion_mm ?? AUTO)} onCambio={(x) => cambiar({ designacion_mm: x === AUTO ? undefined : Number(x) })}
              opciones={[[AUTO, actual.tuberia.designacion_mm === undefined && l ? `El mínimo: ${nombreTamano(l.tamano)}` : 'El mínimo que cumple'], ...tuberia(t.material.id)!.tamanos.map((x): [string, string] => [String(x.designacion_mm), nombreTamano(x)])]} />
            <CampoRango key={actual.tuberia.id} etiqueta="Metros que van juntos" unidad="m" valor={t.longitud_m} min={0.1} max={10000} onValor={(longitud_m) => cambiar({ longitud_m })} />
            {actual.tuberia.longitud_m === undefined && <p className="ed-nota">Se supone que van juntos hasta la carga más cercana.</p>}
            <CampoLista etiqueta="Tierra" valor={actual.tuberia.tierra ?? 'una'} opciones={{ una: 'Una para todos, la más gruesa', 'por-circuito': 'Una por circuito' }} onCambio={(x) => cambiar({ tierra: x === 'por-circuito' ? x : undefined })} />
          </>
        )}
        {nueva
          ? <CampoVarios etiqueta="Circuitos que van en ella" valores={marcados} opciones={opciones} onCambio={setMarcados} />
          : (
            <details className="ed-grupo">
              <summary>{`Circuitos (${actual!.circuitos.length})`}</summary>
              <div>
                <CampoVarios etiqueta="Van en esta tubería" valores={actual!.circuitos.map((f) => f.id)} opciones={opciones} onCambio={(ids) => onChange(juntarCircuitos(project, board.id, ids, actual!.tuberia.id))} />
                <p className="ed-nota">Con un solo circuito, la tubería compartida se quita.</p>
              </div>
            </details>
          )}
      </TarjetaCalculo>
      <div className="ed-columna">
        {nueva && marcados.length < 2 && <p className="ed-nota">Marca dos circuitos o más y verás cuánto baja la ampacidad y qué calibres suben, antes de cambiar nada.</p>}
        {t && v && (
          <ul className="ed-estados">
            {t.circuitos.map((f, i) => {
              const c = v.circuitos[i], solo_mm2 = solos.feeders.find((x) => x.id === f.id)!.cableCsaMm2;
              return (
                <li key={f.id}>
                  <span>{nombreDeCircuito(p, f)}<small>{[
                    c.junta_A === null ? `${sizeText(f.cableCsaMm2)}, sin dato de ampacidad` : `${sizeText(f.cableCsaMm2)}: ${amperios(c.junta_A)} en esta tubería, y necesita ${amperios(c.requerida_A)}`,
                    solo_mm2 !== f.cableCsaMm2 && (previo ? `Sube desde ${sizeText(solo_mm2)}` : `Si fuera solo, bastaría ${sizeText(solo_mm2)}`),
                    !c.cumple && f.manualSize && 'El calibre está puesto a mano: cámbialo en el cuadro'
                  ].filter(Boolean).join('. ')}</small></span>
                  <Sello estado={c.cumple ? 'cumple' : 'no-cumple'} />
                </li>
              );
            })}
          </ul>
        )}
        {t && <p className="ed-nota">{notaAislamientos(p, t.circuitos)}</p>}
        {t && <p className="ed-nota">{`En las cantidades, los ${corto(t.longitud_m)} m que van juntos cuentan una sola vez${t.tuberia.tierra ? '' : ', con una sola tierra'}. Lo que cada circuito sigue solo va en su propia tubería.`}</p>}
        <div className="ed-acciones">
          {nueva ? (
            <>
              <Boton principal disabled={!previo} onClick={juntar}>{previo ? `Juntar ${t?.circuitos.length ?? marcados.length} circuitos` : 'Juntar'}</Boton>
              <Boton onClick={() => { setVista(undefined); setMarcados([]); }}>Cancelar</Boton>
            </>
          ) : (
            <>
              {porSubir && <Boton principal onClick={() => onChange(ajustarCalibres(project, board.id, actual!.tuberia.id))}>Subir los calibres</Boton>}
              {posibles.length > actual!.circuitos.length + 1 && <Boton onClick={empezar}>Otra tubería</Boton>}
              <Boton onClick={() => { onChange(separarTuberia(project, board.id, actual!.tuberia.id)); setVista(undefined); }}>Separar los circuitos</Boton>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
