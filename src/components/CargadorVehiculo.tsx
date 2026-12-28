import { useState } from 'react';
import { cargadorVehiculo } from '../calc/co/cargadorVehiculo';
import { conductor, type Material } from '../calc/co/conductores';
import { nombreTamano, tuberia } from '../calc/co/tuberia';
import { CampoLista, CampoNumero, leerNumero, numero, Selector, TarjetaCalculo } from '../ui/design';

/** Cómo se conecta un cargador de alterna: fases, tensión entre sus conductores y de una fase a tierra. */
const CONEXIONES = {
  '1-120': { texto: '120 V, fase y neutro', fases: 1, tension_V: 120, tierra_V: 120 },
  '1-208': { texto: '208 V, entre dos fases', fases: 1, tension_V: 208, tierra_V: 120 },
  '1-240': { texto: '240 V, entre dos fases', fases: 1, tension_V: 240, tierra_V: 120 },
  '3-208': { texto: '208 V, trifásico', fases: 3, tension_V: 208, tierra_V: 120 },
  '3-220': { texto: '220 V, trifásico', fases: 3, tension_V: 220, tierra_V: 127 },
  '3-440': { texto: '440 V, trifásico', fases: 3, tension_V: 440, tierra_V: 254 },
  '3-480': { texto: '480 V, trifásico', fases: 3, tension_V: 480, tierra_V: 277 }
} as const;
type Conexion = keyof typeof CONEXIONES;
const cable = (calibre: string) => `${calibre} ${conductor(calibre)!.unidad}`;

/** El circuito de un cargador de vehículo eléctrico, sin tener un proyecto. Solo pregunta y muestra: el cálculo está en calc/co/cargadorVehiculo. */
export function TarjetaCargador() {
  const [conexion, setConexion] = useState<Conexion>('1-240');
  const [corriente, setCorriente] = useState('32');
  const [cantidad, setCantidad] = useState('1');
  const [gestion, setGestion] = useState<'no' | 'si'>('no');
  const [limite, setLimite] = useState('');
  const [uso, setUso] = useState<'vivienda' | 'otro'>('vivienda');
  const [lugar, setLugar] = useState<'adentro' | 'afuera'>('adentro');
  const [longitud, setLongitud] = useState('15');
  const [ambiente, setAmbiente] = useState('30');
  const [material, setMaterial] = useState<Material>('cobre');
  const c = CONEXIONES[conexion], n = leerNumero(cantidad), varios = n > 1;
  const r = cargadorVehiculo({
    fases: c.fases, tension_V: c.tension_V, tensionTierra_V: c.tierra_V, corriente_A: leerNumero(corriente), cantidad: n, gestion_A: varios && gestion === 'si' ? leerNumero(limite) : undefined,
    vivienda: uso === 'vivienda', exterior: lugar === 'afuera', longitud_m: leerNumero(longitud), material, tipoTuberia: 'pvc40', ambiente_C: leerNumero(ambiente)
  });
  const v = r.valor, f = v?.alimentador;
  return (
    <TarjetaCalculo titulo="Cargador de vehículo eléctrico" resultado={r}
      principal={{ etiqueta: varios ? 'Circuito de cada cargador' : 'Circuito', valor: v?.proteccion_A ?? null, unidad: 'A', decimales: 0 }}
      datos={v ? [
        { nombre: 'Conductor', valor: `${cable(v.calibre)} en ${material}` },
        { nombre: 'Tierra', valor: v.tierra ? cable(v.tierra) : 'Sin dato' },
        { nombre: 'Tubería', valor: v.tuberia ? `${tuberia('pvc40')!.nombre} de ${nombreTamano(v.tuberia.tamano)}` : 'Sin dato' },
        { nombre: 'Caída de tensión', valor: `${numero(v.regulacion.total_pct)} %` },
        { nombre: 'Potencia', valor: `${numero(v.potencia_kVA, 1)} kVA` },
        ...(f ? [
          { nombre: `Los ${n} al tiempo`, valor: `${numero(f.suma_A, 0)} A${f.limitada ? `, y la gestión deja pasar ${numero(f.corriente_A, 0)} A` : ''}` },
          { nombre: 'Alimentador', valor: `${f.proteccion_A} A con ${cable(f.calibre)}, sin contar la caída de tensión` }
        ] : [])
      ] : []}>
      <CampoLista etiqueta="Conexión" valor={conexion} opciones={Object.entries(CONEXIONES).map(([id, x]): [string, string] => [id, x.texto])} onCambio={(x) => setConexion(x as Conexion)} />
      <CampoNumero etiqueta="Corriente máxima del cargador" unidad="A" valor={corriente} onCambio={setCorriente} />
      <CampoNumero etiqueta="Cargadores iguales" unidad="" valor={cantidad} onCambio={setCantidad} />
      {varios && (
        <>
          <span className="ed-etiqueta">Gestión automática de carga</span>
          <Selector etiqueta="Gestión automática de carga" valor={gestion} onCambio={setGestion} opciones={[{ id: 'no', texto: 'No hay' }, { id: 'si', texto: 'Sí' }]} />
          {gestion === 'si' && <CampoNumero etiqueta="Límite para todos juntos" unidad="A" valor={limite} onCambio={setLimite} />}
        </>
      )}
      <CampoNumero etiqueta="Longitud del circuito" unidad="m" valor={longitud} onCambio={setLongitud} />
      <CampoNumero etiqueta="Temperatura ambiente" unidad="°C" valor={ambiente} onCambio={setAmbiente} />
      <span className="ed-etiqueta">Dónde</span>
      <Selector etiqueta="Dónde" valor={uso} onCambio={setUso} opciones={[{ id: 'vivienda', texto: 'Vivienda' }, { id: 'otro', texto: 'Otro lugar' }]} />
      <Selector etiqueta="Adentro o afuera" valor={lugar} onCambio={setLugar} opciones={[{ id: 'adentro', texto: 'Adentro' }, { id: 'afuera', texto: 'Al aire libre' }]} />
      <span className="ed-etiqueta">Material</span>
      <Selector etiqueta="Material" valor={material} onCambio={setMaterial} opciones={[{ id: 'cobre', texto: 'Cobre' }, { id: 'aluminio', texto: 'Aluminio' }]} />
      {v && (
        <details className="ed-grupo">
          <summary>Qué más pide la norma</summary>
          <div><ul>{v.requisitos.map((x) => <li key={x.texto}>{x.texto} <span className="ed-nota">{`${x.ref.norma}, ${x.ref.numeral}.`}</span></li>)}</ul></div>
        </details>
      )}
    </TarjetaCalculo>
  );
}
