import { useState } from 'react';
import type { AislamientoC } from '../calc/co/ampacidad';
import { bandeja, corrienteEnBandeja, REQUISITOS_BANDEJA, textoGrupo, TIPOS_BANDEJA, type TipoBandeja } from '../calc/co/bandeja';
import { conductor, CONDUCTORES, type Material } from '../calc/co/conductores';
import { Boton, CampoLista, CampoNumero, leerNumero, numero, Selector, TarjetaCalculo } from '../ui/design';

/** Unos cables iguales, como se escriben. */
interface Fila { id: number; cantidad: string; conductores: string; calibre: string; diametro: string }
const NUEVA = { cantidad: '1', conductores: '3', calibre: '2/0', diametro: '' };
const CALIBRES: [string, string][] = CONDUCTORES.map((c) => [c.calibre, `${c.calibre} ${c.unidad}`]);
const CONDUCTORES_POR_CABLE: [string, string][] = [['1', '1, cable de un solo conductor'], ['2', '2'], ['3', '3'], ['4', '4, tres fases y neutro']];
const MAXIMO = 8;
const mayuscula = (t: string) => t[0].toUpperCase() + t.slice(1);
const nombre = (f: Fila) => `${f.conductores} × ${f.calibre} ${conductor(f.calibre)!.unidad}`;

/** La lista de lo que no sale de la cuenta, con su literal. */
export const RequisitosBandeja = () => <ul>{REQUISITOS_BANDEJA.map((x) => <li key={x.texto}>{x.texto} <span className="ed-nota">{`${x.ref.norma}, ${x.ref.numeral}.`}</span></li>)}</ul>;

/** El ancho de una bandeja portacables, sin tener un proyecto. Solo pregunta y muestra: el cálculo está en calc/co/bandeja. */
export function TarjetaBandeja() {
  const [filas, setFilas] = useState<Fila[]>([{ id: 1, ...NUEVA }]);
  const [tipo, setTipo] = useState<TipoBandeja>('escalera');
  const [reserva, setReserva] = useState('25');
  const [ambiente, setAmbiente] = useState('30');
  const [tapa, setTapa] = useState<'no' | 'si'>('no');
  const [aislamiento, setAislamiento] = useState<'75' | '90'>('90');
  const [material, setMaterial] = useState<Material>('cobre');
  const cambiar = (id: number, x: Partial<Fila>) => setFilas((v) => v.map((f) => (f.id === id ? { ...f, ...x } : f)));

  const r = bandeja({ tipo, reserva_pct: leerNumero(reserva), cables: filas.map((f) => ({ cantidad: leerNumero(f.cantidad), conductores: +f.conductores, calibre: f.calibre, diametro_mm: leerNumero(f.diametro) })) });
  const v = r.valor, corrientes = filas.map((f) => ({ f, i: corrienteEnBandeja({ calibre: f.calibre, material, portadores: Math.min(3, +f.conductores), ambiente_C: leerNumero(ambiente), aislamiento_C: +aislamiento as AislamientoC, conTapa: tapa === 'si' }) }));
  const distintos = corrientes.filter((x, i) => corrientes.findIndex((y) => nombre(y.f) === nombre(x.f)) === i);
  const resultado = { ...r, advertencias: [...new Set([...r.advertencias, ...(v ? distintos.flatMap((x) => (x.i.valor === null ? x.i.advertencias : [])) : [])])], referencias: v ? [...r.referencias, ...distintos.filter((x) => x.i.valor !== null).slice(0, 1).flatMap((x) => x.i.referencias)] : r.referencias };
  return (
    <TarjetaCalculo titulo="Bandeja portacables" resultado={resultado}
      principal={{ etiqueta: v && v.niveles > 1 ? `Ancho de cada una de las ${v.niveles} bandejas` : 'Ancho de la bandeja', valor: v?.ancho_mm ?? null, unidad: 'mm', decimales: 0 }}
      datos={v ? [
        ...v.grupos.map((g) => ({ nombre: v.grupos.length > 1 ? (g.clase === 'unSoloConductor' ? 'Un solo conductor' : 'Multiconductores') : 'Regla', valor: mayuscula(textoGrupo(g).replace(/^[^:]+: /, '')) })),
        { nombre: 'Ocupan hoy', valor: `${numero(v.ocupado_mm, 0)} mm de ancho` },
        ...distintos.map((x) => ({ nombre: nombre(x.f), valor: x.i.valor === null ? 'Sin dato de corriente' : `${numero(x.i.valor, 0)} A cada cable` }))
      ] : []}>
      {filas.map((f) => (
        <details key={f.id} className="ed-grupo" open={filas.length === 1 || !f.diametro}>
          <summary>{`${f.cantidad || '0'} de ${nombre(f)}${f.diametro ? `, ${f.diametro} mm` : ''}`}</summary>
          <div>
            <CampoNumero etiqueta="Cables iguales" unidad="" valor={f.cantidad} onCambio={(x) => cambiar(f.id, { cantidad: x })} />
            <CampoLista etiqueta="Conductores de cada cable" valor={f.conductores} opciones={CONDUCTORES_POR_CABLE} onCambio={(x) => cambiar(f.id, { conductores: x })} />
            <CampoLista etiqueta="Calibre" valor={f.calibre} opciones={CALIBRES} onCambio={(x) => cambiar(f.id, { calibre: x })} />
            <CampoNumero etiqueta="Diámetro exterior, de la ficha técnica" unidad="mm" valor={f.diametro} onCambio={(x) => cambiar(f.id, { diametro: x })} />
            {filas.length > 1 && <Boton onClick={() => setFilas((x) => x.filter((y) => y.id !== f.id))}>Quitar estos cables</Boton>}
          </div>
        </details>
      ))}
      {filas.length < MAXIMO && <Boton onClick={() => setFilas((x) => [...x, { id: Math.max(...x.map((y) => y.id)) + 1, ...NUEVA }])}>Agregar otros cables</Boton>}
      <CampoLista etiqueta="Tipo de bandeja" valor={tipo} opciones={Object.entries(TIPOS_BANDEJA)} onCambio={(x) => setTipo(x as TipoBandeja)} />
      <CampoNumero etiqueta="Espacio de reserva" unidad="%" valor={reserva} onCambio={setReserva} />
      <CampoNumero etiqueta="Temperatura ambiente" unidad="°C" valor={ambiente} onCambio={setAmbiente} />
      <span className="ed-etiqueta">Tapa en más de 1,8 m seguidos</span>
      <Selector etiqueta="Tapa en más de 1,8 m seguidos" valor={tapa} onCambio={setTapa} opciones={[{ id: 'no', texto: 'Sin tapa' }, { id: 'si', texto: 'Con tapa' }]} />
      <span className="ed-etiqueta">Aislamiento del cable</span>
      <Selector etiqueta="Aislamiento del cable" valor={aislamiento} onCambio={setAislamiento} opciones={[{ id: '75', texto: '75 °C' }, { id: '90', texto: '90 °C' }]} />
      <span className="ed-etiqueta">Material</span>
      <Selector etiqueta="Material" valor={material} onCambio={setMaterial} opciones={[{ id: 'cobre', texto: 'Cobre' }, { id: 'aluminio', texto: 'Aluminio' }]} />
      {v && (
        <details className="ed-grupo">
          <summary>Qué más pide el RETIE</summary>
          <div><RequisitosBandeja /></div>
        </details>
      )}
    </TarjetaCalculo>
  );
}
