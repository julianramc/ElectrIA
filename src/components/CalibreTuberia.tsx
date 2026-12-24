import { useState } from 'react';
import { tierraEquipos } from '../calc/co/ampacidad';
import { calibreCircuito } from '../calc/co/calibre';
import { conductor, type Material } from '../calc/co/conductores';
import { AISLAMIENTOS, areaConductor_mm2, nombreTamano, TUBERIAS, tuberiaMinima, type Aislamiento, type TipoTuberia } from '../calc/co/tuberia';
import { CALIBRES } from '../calc/co/herramientas';
import { CampoLista, CampoNumero, leerNumero, Selector, TarjetaCalculo } from '../ui/design';

/** Dos cuentas sueltas de conductores: qué calibre pide una carga y en qué tubería caben los cables. */

const texto = (calibre: string) => { const c = conductor(calibre); return c ? `${c.calibre} ${c.unidad}` : calibre; };

export function TarjetaCalibreCircuito() {
  const [continua, setContinua] = useState('20');
  const [noContinua, setNoContinua] = useState('0');
  const [material, setMaterial] = useState<Material>('cobre');
  const [aislamiento, setAislamiento] = useState<'75' | '90'>('90');
  const [terminales, setTerminales] = useState<'auto' | '60' | '75'>('auto');
  const [ambiente, setAmbiente] = useState('30');
  const [portadores, setPortadores] = useState('3');
  const r = calibreCircuito({
    continua_A: leerNumero(continua), noContinua_A: leerNumero(noContinua), material, aislamiento_C: aislamiento === '90' ? 90 : 75,
    terminales_C: terminales === 'auto' ? undefined : terminales === '60' ? 60 : 75, ambiente_C: leerNumero(ambiente), portadores: leerNumero(portadores)
  });
  const v = r.valor, tierra = v && tierraEquipos({ proteccion_A: v.proteccion_A, seccionFase_mm2: v.seccion_mm2, material }).valor.calibre;
  return (
    <TarjetaCalculo titulo="Calibre de un circuito" resultado={r}
      principal={{ etiqueta: v ? `Protección ${v.proteccion_A} A · tierra ${tierra ? texto(tierra) : 'sin dato'}` : 'Conductor', valor: v?.seccion_mm2 ?? null, unidad: material, texto: v ? texto(v.calibre) : undefined }}>
      <CampoNumero etiqueta="Carga continua, de 3 horas o más" unidad="A" valor={continua} onCambio={setContinua} />
      <CampoNumero etiqueta="Carga no continua" unidad="A" valor={noContinua} onCambio={setNoContinua} />
      <CampoNumero etiqueta="Conductores con corriente en la tubería" unidad="" valor={portadores} onCambio={setPortadores} />
      <CampoNumero etiqueta="Temperatura ambiente" unidad="°C" valor={ambiente} onCambio={setAmbiente} />
      <span className="ed-etiqueta">Material</span>
      <Selector etiqueta="Material" valor={material} onCambio={setMaterial} opciones={[{ id: 'cobre', texto: 'Cobre' }, { id: 'aluminio', texto: 'Aluminio' }]} />
      <span className="ed-etiqueta">Aislamiento del conductor</span>
      <Selector etiqueta="Aislamiento del conductor" valor={aislamiento} onCambio={setAislamiento} opciones={[{ id: '75', texto: '75 °C' }, { id: '90', texto: '90 °C' }]} />
      <span className="ed-etiqueta">Terminales del equipo</span>
      <Selector etiqueta="Terminales del equipo" valor={terminales} onCambio={setTerminales} opciones={[{ id: 'auto', texto: 'Auto' }, { id: '60', texto: '60 °C' }, { id: '75', texto: '75 °C' }]} />
    </TarjetaCalculo>
  );
}

export function TarjetaTuberia() {
  const [tipo, setTipo] = useState<TipoTuberia>('pvc40');
  const [aislamiento, setAislamiento] = useState<Aislamiento>('THHN');
  const [fase, setFase] = useState('12');
  const [cantidad, setCantidad] = useState('3');
  const [tierra, setTierra] = useState('12');
  const [tierras, setTierras] = useState('1');
  const [niple, setNiple] = useState<'no' | 'si'>('no');
  const calibres = CALIBRES.filter((c) => areaConductor_mm2(c.calibre, aislamiento) !== undefined).map((c): [string, string] => [c.calibre, c.texto]);
  const r = tuberiaMinima({ tipo, aislamiento, niple: niple === 'si', conductores: [{ calibre: fase, cantidad: leerNumero(cantidad) }, { calibre: tierra, cantidad: leerNumero(tierras) }] }), v = r.valor;
  return (
    <TarjetaCalculo titulo="Llenado de tubería" resultado={r} estado="cumple"
      principal={{ etiqueta: 'Tubería mínima', valor: v?.tamano.designacion_mm ?? null, unidad: '', texto: v ? nombreTamano(v.tamano) : undefined }}
      limite={v ? { etiqueta: 'Llenado', valor: v.llenado_pct, limite: v.limite_pct, unidad: '%', estado: 'cumple', decimales: 1 } : undefined}>
      <CampoLista etiqueta="Tubería" valor={tipo} opciones={TUBERIAS.map((t): [string, string] => [t.id, t.nombre])} onCambio={(x) => setTipo(x as TipoTuberia)} />
      <CampoLista etiqueta="Aislamiento" valor={aislamiento} opciones={AISLAMIENTOS.map((a): [string, string] => [a.id, a.nombre])} onCambio={(x) => setAislamiento(x as Aislamiento)} />
      <CampoLista etiqueta="Calibre de fases y neutro" valor={fase} opciones={calibres} onCambio={setFase} />
      <CampoNumero etiqueta="Cantidad de fases y neutro" unidad="" valor={cantidad} onCambio={setCantidad} />
      <CampoLista etiqueta="Calibre de la tierra" valor={tierra} opciones={calibres} onCambio={setTierra} />
      <CampoNumero etiqueta="Cantidad de tierras" unidad="" valor={tierras} onCambio={setTierras} />
      <span className="ed-etiqueta">Tramo</span>
      <Selector etiqueta="Tramo" valor={niple} onCambio={setNiple} opciones={[{ id: 'no', texto: 'Normal' }, { id: 'si', texto: 'Niple, 60 cm' }]} />
    </TarjetaCalculo>
  );
}
