import { useState } from 'react';
import { tr } from '../idioma';
import { paresCoordinados } from '../calc/co/coordinacionProyecto';
import type { Material } from '../calc/co/conductores';
import { CARGAS_TIERRA, lugaresDe, type CargaTierra } from '../calc/co/fallaTierra';
import { tierraCircuito, tierraExigida, usoDe, type TierraElegida } from '../calc/co/fallaTierraProyecto';
import { circuitoMotor, DISPOSITIVOS, potencias, type DispositivoMotor } from '../calc/co/motor';
import { conductor } from '../calc/co/conductores';
import type { Feeder, Project } from '../types';
import { CampoLista, CampoNumero, CampoVarios, leerNumero, numero, Sello, Selector, TarjetaCalculo } from '../ui/design';
import CortocircuitoNormas from './CortocircuitoNormas';
import { Page } from './ui';

/** Protección de personas y coordinación de los interruptores de un proyecto en perfil Colombia. Solo pregunta y muestra. */

const nombre = (f: Feeder) => [f.id, f.room || f.name].filter(Boolean).join(' · ');
type Eleccion = 'nada' | 'toma' | '30' | '6' | 'otro';

function FallaTierra({ project, onChange }: { project: Project; onChange: (p: Project) => void }) {
  const exigidos = tierraExigida(project), circuitos = project.feeders.filter((f) => tierraCircuito(project, f));
  const [visto, setVisto] = useState<string>(), f = circuitos.find((x) => x.id === visto) ?? exigidos[0]?.f ?? circuitos[0];
  if (!f) return null;
  const { datos, resultado: r } = tierraCircuito(project, f)!, v = r.valor, uso = usoDe(project);
  const cambia = (x: Partial<Feeder>) => onChange({ ...project, feeders: project.feeders.map((c) => (c.id === f.id ? { ...c, ...x } : c)) });
  const tierra = (x: Partial<TierraElegida>) => { setVisto(f.id); cambia({ tierra: { ...f.tierra, ...x } }); };
  const eleccion: Eleccion = f.tierra?.enToma ? 'toma' : f.rcdMa === 30 ? '30' : f.rcdMa === 6 ? '6' : f.rcdMa ? 'otro' : 'nada';
  const proteger = (e: string) => {
    setVisto(f.id);
    if (e === 'otro') return;
    const mA = e === '30' ? 30 : e === '6' ? 6 : undefined;
    // Un diferencial propio en el tablero: ocupa el lugar del interruptor del circuito.
    cambia({ rcdMa: mA, rcbo: mA && f.phase ? true : undefined, tierra: { ...f.tierra, enToma: e === 'toma' || undefined } });
  };
  const faltan = exigidos.filter((x) => x.resultado.valor.estado === 'no-cumple').length;
  return (
    <section className="ed-pareja ed-seccion" lang="es" aria-label="Protección contra falla a tierra">
      <TarjetaCalculo titulo="Protección contra falla a tierra" resultado={r} estado={v.estado}
        principal={{ etiqueta: '¿Exige GFCI o diferencial?', valor: +v.exige, unidad: '', texto: v.exige ? 'Sí' : 'No' }}>
        <CampoLista etiqueta="Uso" valor={uso} opciones={{ vivienda: 'Vivienda', otro: 'Comercio, oficina u otro' }} onCambio={(x) => onChange({ ...project, usoInstalacion: x as typeof uso })} />
        <CampoLista etiqueta="Circuito" valor={f.id} opciones={circuitos.map((x): [string, string] => [x.id, nombre(x)])} onCambio={setVisto} />
        <CampoLista etiqueta="Qué alimenta" valor={datos.carga} opciones={CARGAS_TIERRA} onCambio={(x) => tierra({ carga: x as CargaTierra })} />
        {(datos.carga === 'tomas' || datos.carga === 'alumbrado') && (
          <CampoVarios etiqueta="Dónde están" valores={datos.lugares} opciones={lugaresDe(uso).map((l) => ({ id: l.id, texto: l.nombre }))} onCambio={(lugares) => tierra({ lugares })} />
        )}
        {datos.sugerido && <p className="ed-nota">La app lo dedujo del nombre del circuito. Corrígelo si no es así.</p>}
        <CampoLista etiqueta="Protección" valor={eleccion} onCambio={proteger}
          opciones={[['nada', 'Ninguna propia'], ['toma', 'GFCI en el tomacorriente'], ['30', 'Diferencial de 30 mA en el tablero'], ['6', 'GFCI de 6 mA en el tablero'], ...(eleccion === 'otro' ? [['otro', `Diferencial de ${f.rcdMa} mA`] as [string, string]] : [])]} />
      </TarjetaCalculo>
      <div className="ed-columna">
        <p className="ed-nota">{exigidos.length === 0 ? 'Con los lugares marcados, ningún circuito la exige.' : faltan === 0 ? 'Todos los circuitos que la exigen la tienen.' : `La exigen ${exigidos.length} de ${circuitos.length} circuitos y ${faltan === 1 ? 'a 1 le falta' : `a ${faltan} les falta`}.`}</p>
        {exigidos.length > 0 && (
          <ul className="ed-estados">
            {exigidos.map((x) => <li key={x.f.id}><span>{nombre(x.f)}<small>{x.resultado.valor.motivos.map((m) => `${m.texto} (${m.ref.numeral})`).join('. ')}</small></span><Sello estado={x.resultado.valor.estado!} /></li>)}
          </ul>
        )}
      </div>
    </section>
  );
}

function CoordinacionPares({ project }: { project: Project }) {
  const pares = paresCoordinados(project), orden = { 'no-cumple': 0, revisar: 1, cumple: 2 } as const;
  const [visto, setVisto] = useState<string>();
  const porRevisar = pares.filter((p) => p.resultado.valor && p.resultado.valor.sobrecarga !== 'cumple').sort((a, b) => orden[a.resultado.valor!.sobrecarga] - orden[b.resultado.valor!.sobrecarga]);
  const peor = pares.reduce<(typeof pares)[number] | undefined>((m, p) => (p.resultado.valor && (!m?.resultado.valor || p.resultado.valor.razon < m.resultado.valor.razon) ? p : m), undefined);
  const par = pares.find((p) => p.abajo.id === visto) ?? peor;
  if (!par) return null;
  const v = par.resultado.valor;
  return (
    <section className="ed-pareja ed-seccion" lang="es" aria-label="Coordinación por corriente">
      <TarjetaCalculo titulo="Coordinación por corriente" resultado={par.resultado} estado={v?.sobrecarga} principal={{ etiqueta: `${par.arriba.id}, ${par.arriba.breakerRatingA} A, sobre ${par.abajo.breakerRatingA} A`, valor: v?.razon ?? null, unidad: 'veces' }}>
        <CampoLista etiqueta="Interruptor de abajo" valor={par.abajo.id} opciones={pares.map((p): [string, string] => [p.abajo.id, `${nombre(p.abajo)}, ${p.abajo.breakerRatingA} A`])} onCambio={setVisto} />
      </TarjetaCalculo>
      <div className="ed-columna">
        <p className="ed-nota">{porRevisar.length === 0 ? `En sobrecarga, los ${pares.length} pares guardan una razón de 1,6 o más: dispara primero el de abajo.` : `En sobrecarga, ${porRevisar.length} de ${pares.length} pares no llegan a 1,6.`}</p>
        {porRevisar.length > 0 && <ul className="ed-estados">{porRevisar.slice(0, 12).map((p) => <li key={p.abajo.id}><span>{nombre(p.abajo)}<small>{`${p.arriba.breakerRatingA} A sobre ${p.abajo.breakerRatingA} A, ${numero(p.resultado.valor!.razon)} veces`}</small></span><Sello estado={p.resultado.valor!.sobrecarga} /></li>)}</ul>}
        {v?.limite_A !== undefined && (
          <dl className="ed-datos">
            <div><dt>Cortocircuito</dt><dd>{v.cortocircuito === 'sin-dato' ? `Dispara solo el de abajo hasta ${numero(v.limite_A, 0)} A. Falta el cortocircuito de la red para saber si alcanza.` : v.cortocircuito === 'total' ? 'Dispara solo el de abajo en cualquier cortocircuito.' : `Dispara solo el de abajo hasta ${numero(v.limite_A, 0)} A.`}</dd></div>
          </dl>
        )}
      </div>
    </section>
  );
}

export default function ProteccionesNormas({ project, onChange }: { project: Project; onChange: (p: Project) => void }) {
  return (
    <Page title={tr('Protecciones')} intro={tr('Qué circuitos necesitan GFCI o diferencial, si cada interruptor aguanta el cortocircuito y si guarda la proporción con el de arriba.')}>
      <FallaTierra project={project} onChange={onChange} />
      <CortocircuitoNormas project={project} onChange={onChange} />
      <CoordinacionPares project={project} />
    </Page>
  );
}

const TENSIONES: Record<'1' | '3', [string, string][]> = { 1: [['120', '120 V'], ['208', '208 V'], ['240', '240 V']], 3: [['208', '208 V'], ['220', '220 V'], ['240', '240 V'], ['440', '440 V'], ['480', '480 V']] };

/** Herramienta de bolsillo: conductor, protección y relé de un motor. */
export function TarjetaMotor() {
  const [fases, setFases] = useState<'1' | '3'>('3');
  const [tension, setTension] = useState('220');
  const [hp, setHp] = useState('5');
  const [dispositivo, setDispositivo] = useState<DispositivoMotor>('interruptor');
  const [placa, setPlaca] = useState('');
  const [servicio, setServicio] = useState<'si' | 'no'>('si');
  const [material, setMaterial] = useState<Material>('cobre');
  const lista = potencias(fases === '3' ? 3 : 1);
  const r = circuitoMotor({ fases: fases === '3' ? 3 : 1, tension_V: +tension, potencia_hp: +hp, dispositivo, material, placa_A: placa.trim() ? leerNumero(placa) : undefined, factorServicio: servicio === 'si' }), v = r.valor;
  const cambiaFases = (x: '1' | '3') => {
    setFases(x);
    if (!TENSIONES[x].some(([t]) => t === tension)) setTension(x === '1' ? '240' : '220');
    if (!potencias(x === '3' ? 3 : 1).some((p) => String(p.potencia_hp) === hp)) setHp('1');
  };
  return (
    <TarjetaCalculo titulo="Circuito de un motor" resultado={r} principal={{ etiqueta: DISPOSITIVOS.find((d) => d.id === dispositivo)!.nombre, valor: v?.proteccion_A ?? null, unidad: 'A', decimales: 0 }}>
      <Selector etiqueta="Fases" valor={fases} onCambio={cambiaFases} opciones={[{ id: '1', texto: 'Monofásico' }, { id: '3', texto: 'Trifásico' }]} />
      <CampoLista etiqueta="Potencia" valor={hp} opciones={lista.map((p): [string, string] => [String(p.potencia_hp), `${p.nombre} hp`])} onCambio={setHp} />
      <CampoLista etiqueta="Tensión" valor={tension} opciones={TENSIONES[fases]} onCambio={setTension} />
      <CampoLista etiqueta="Protección" valor={dispositivo} opciones={DISPOSITIVOS.map((d): [string, string] => [d.id, d.nombre])} onCambio={(x) => setDispositivo(x as DispositivoMotor)} />
      <CampoNumero etiqueta="Corriente de la placa" unidad="A" valor={placa} onCambio={setPlaca} />
      <span className="ed-etiqueta">Factor de servicio de 1,15 o más</span>
      <Selector etiqueta="Factor de servicio de 1,15 o más" valor={servicio} onCambio={setServicio} opciones={[{ id: 'si', texto: 'Sí' }, { id: 'no', texto: 'No' }]} />
      <span className="ed-etiqueta">Material</span>
      <Selector etiqueta="Material" valor={material} onCambio={setMaterial} opciones={[{ id: 'cobre', texto: 'Cobre' }, { id: 'aluminio', texto: 'Aluminio' }]} />
      {v && (
        <dl className="ed-datos">
          <div><dt>Corriente</dt><dd>{`${numero(v.corriente_A, 1)} A a plena carga`}</dd></div>
          <div><dt>Conductor</dt><dd>{`${v.calibre} ${conductor(v.calibre)!.unidad}, para ${numero(v.conductor_A, 1)} A`}</dd></div>
          <div><dt>Si no arranca</dt><dd>{v.maximo_A > v.proteccion_A ? `Se puede subir la protección hasta ${numero(v.maximo_A, 0)} A` : 'La protección no se puede subir más'}</dd></div>
          <div><dt>Relé térmico</dt><dd>{`${numero(v.rele_A, 1)} A, y hasta ${numero(v.releMaximo_A, 1)} A si no arranca`}</dd></div>
        </dl>
      )}
    </TarjetaCalculo>
  );
}
