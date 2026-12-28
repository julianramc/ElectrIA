import { tr } from '../idioma';
import { useState } from 'react';
import { CALIBRES, corregirFactorPotencia, leyOhm, potencia, seccionDeCalibre, type Magnitud } from '../calc/co/herramientas';
import { TarjetaAlumbrado } from './AlumbradoNormas';
import { TarjetaBandeja } from './BandejaPortacables';
import { TarjetaCargador } from './CargadorVehiculo';
import { TarjetaCalibreCircuito, TarjetaTuberia } from './CalibreTuberia';
import { TarjetaCortocircuito } from './CortocircuitoNormas';
import { TarjetaAcometida } from './AcometidaNormas';
import { TarjetaTransformador } from './TransformadorNormas';
import { TarjetaPuestaTierra } from './PuestaTierraNormas';
import { TarjetaMotor } from './ProteccionesNormas';
import { TarjetaRegulacion } from './RegulacionNormas';
import { CampoNumero, leerNumero, Selector, TarjetaCalculo } from '../ui/design';

/** Las cuentas de todos los días. Solo pregunta y muestra: los cálculos están en src/calc/co. */

const MAGNITUDES: Record<Magnitud, { nombre: string; unidad: string }> = {
  tension_V: { nombre: 'Tensión', unidad: 'V' }, corriente_A: { nombre: tr('Corriente'), unidad: 'A' },
  resistencia_ohm: { nombre: tr('Resistencia'), unidad: 'Ω' }, potencia_W: { nombre: tr('Potencia'), unidad: 'W' }
};
const ORDEN = Object.keys(MAGNITUDES) as Magnitud[];

function TarjetaOhm() {
  const [busca, setBusca] = useState<Magnitud>('corriente_A');
  const [textos, setTextos] = useState<Record<Magnitud, string>>({ tension_V: '120', corriente_A: '10', resistencia_ohm: '14,4', potencia_W: '1000' });
  // Los dos datos de entrada: los primeros que no son lo que se busca, con la tensión y la corriente por delante.
  const [conPotencia, setConPotencia] = useState<'no' | 'si'>('no');
  const otras = ORDEN.filter((k) => k !== busca);
  const datos = busca === 'potencia_W' ? (conPotencia === 'si' ? (['corriente_A', 'resistencia_ohm'] as Magnitud[]) : (['tension_V', 'corriente_A'] as Magnitud[]))
    : conPotencia === 'si' ? [otras[0], 'potencia_W' as Magnitud] : otras.filter((k) => k !== 'potencia_W');
  const r = leyOhm(Object.fromEntries(datos.map((k) => [k, leerNumero(textos[k])])));
  return (
    <TarjetaCalculo titulo="Ley de Ohm" resultado={r} principal={{ etiqueta: MAGNITUDES[busca].nombre, valor: r.valor?.[busca] ?? null, unidad: MAGNITUDES[busca].unidad }}>
      <span className="ed-etiqueta">{tr('Qué buscas')}</span>
      <Selector etiqueta="Qué buscas" valor={busca} onCambio={setBusca} opciones={ORDEN.map((id) => ({ id, texto: MAGNITUDES[id].unidad }))} />
      <span className="ed-etiqueta">{tr('Datos que conoces')}</span>
      <Selector etiqueta="Datos que conoces" valor={conPotencia} onCambio={setConPotencia}
        opciones={busca === 'potencia_W' ? [{ id: 'no', texto: 'V y A' }, { id: 'si', texto: 'A y Ω' }] : [{ id: 'no', texto: otras.filter((k) => k !== 'potencia_W').map((k) => MAGNITUDES[k].unidad).join(' y ') }, { id: 'si', texto: `${MAGNITUDES[otras[0]].unidad} y W` }]} />
      {datos.map((k) => <CampoNumero key={k} etiqueta={MAGNITUDES[k].nombre} unidad={MAGNITUDES[k].unidad} valor={textos[k]} onCambio={(v) => setTextos((t) => ({ ...t, [k]: v }))} />)}
    </TarjetaCalculo>
  );
}

function TarjetaPotencia() {
  const [fases, setFases] = useState<'1' | '3'>('1');
  const [tension, setTension] = useState('120');
  const [corriente, setCorriente] = useState('15');
  const [fp, setFp] = useState('0,9');
  const r = potencia({ fases: fases === '3' ? 3 : 1, tension_V: leerNumero(tension), corriente_A: leerNumero(corriente), factorPotencia: leerNumero(fp) });
  return (
    <TarjetaCalculo titulo="Potencia" resultado={r} principal={{ etiqueta: tr('Potencia activa'), valor: r.valor?.activa_kW ?? null, unidad: 'kW' }}>
      <Selector etiqueta="Fases" valor={fases} onCambio={setFases} opciones={[{ id: '1', texto: 'Monofásica' }, { id: '3', texto: 'Trifásica' }]} />
      <CampoNumero etiqueta={fases === '3' ? tr('Tensión entre fases') : tr('Tensión de la carga')} unidad="V" valor={tension} onCambio={setTension} />
      <CampoNumero etiqueta="Corriente" unidad="A" valor={corriente} onCambio={setCorriente} />
      <CampoNumero etiqueta="Factor de potencia" unidad="" valor={fp} onCambio={setFp} />
    </TarjetaCalculo>
  );
}

function TarjetaFactorPotencia() {
  const [activa, setActiva] = useState('50');
  const [actual, setActual] = useState('0,8');
  const [deseado, setDeseado] = useState('0,95');
  const r = corregirFactorPotencia({ activa_kW: leerNumero(activa), actual: leerNumero(actual), deseado: leerNumero(deseado) });
  return (
    <TarjetaCalculo titulo="Corregir el factor de potencia" resultado={r} principal={{ etiqueta: tr('Condensadores'), valor: r.valor?.condensador_kvar ?? null, unidad: 'kvar' }}>
      <CampoNumero etiqueta="Potencia activa" unidad="kW" valor={activa} onCambio={setActiva} />
      <CampoNumero etiqueta="Factor de potencia actual" unidad="" valor={actual} onCambio={setActual} />
      <CampoNumero etiqueta="Factor de potencia deseado" unidad="" valor={deseado} onCambio={setDeseado} />
    </TarjetaCalculo>
  );
}

function TarjetaCalibre() {
  const [calibre, setCalibre] = useState('12');
  const r = seccionDeCalibre(calibre);
  return (
    <TarjetaCalculo titulo="De AWG a mm²" resultado={r} principal={{ etiqueta: 'Sección', valor: r.valor?.seccion_mm2 ?? null, unidad: 'mm²' }}>
      <label className="ed-campo">
        <span className="ed-etiqueta">{tr('Calibre')}</span>
        <span className="ed-campo-caja">
          <select value={calibre} onChange={(e) => setCalibre(e.target.value)}>{CALIBRES.map((c) => <option key={c.calibre} value={c.calibre}>{c.texto}</option>)}</select>
        </span>
      </label>
    </TarjetaCalculo>
  );
}

export default function HerramientasBolsillo() {
  return (
    <section className="ed-bolsillo" aria-label={tr('Herramientas de bolsillo')}>
      <TarjetaOhm /><TarjetaPotencia /><TarjetaFactorPotencia /><TarjetaCalibre /><TarjetaCalibreCircuito /><TarjetaTuberia /><TarjetaBandeja /><TarjetaRegulacion /><TarjetaMotor /><TarjetaCargador /><TarjetaCortocircuito /><TarjetaPuestaTierra /><TarjetaAcometida /><TarjetaTransformador /><TarjetaAlumbrado />
    </section>
  );
}
