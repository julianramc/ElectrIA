import { useState } from 'react';
import { recinto } from '../calc/co/alumbradoRecinto';
import { GRUPOS_LUGAR, LUGARES, lugar, luxEnteros, USOS_VEEI, type Alumbrado } from '../calc/co/iluminacion';
import { CampoLista, CampoNumero, leerNumero, numero, TarjetaCalculo, type GrupoOpciones, type Limite } from '../ui/design';

/** El alumbrado interior con el RETILAP: la tarjeta de bolsillo y las piezas que usa el plano. Solo muestra: el cálculo está en calc/co/iluminacion. */

const LISTA_LUGARES: readonly GrupoOpciones[] = GRUPOS_LUGAR.map((g) => ({
  nombre: g.nombre, opciones: LUGARES.filter((x) => x.grupo === g.id).map((x) => [x.ref, x.minima_lux === null ? x.nombre : `${x.nombre}, ${numero(x.minima_lux, 0)} lux`] as const)
}));
const LISTA_USOS = USOS_VEEI.map((x) => [x.id, `${x.nombre}, ${numero(x.maximo, 1)}`] as const);
export const REFLECTANCIAS: readonly (readonly [string, string])[] = [
  ['753', 'Claros: 0,7, 0,5 y 0,2'], ['733', 'Techo claro y paredes medias: 0,7, 0,3 y 0,2'], ['533', 'Medios: 0,5, 0,3 y 0,2'], ['512', 'Paredes oscuras: 0,5, 0,1 y 0,2'], ['311', 'Oscuros: 0,3, 0,1 y 0,1'], ['000', 'Abierto, sin reflejos']
];

/** El lugar de la tabla de lux y la fila de VEEI. `uso` sin valor: la que propone la app para ese lugar. */
export function CamposLugar({ lugar: id, uso, propuesto, onLugar, onUso }: { lugar: string; uso?: string; propuesto?: string; onLugar: (v: string) => void; onUso: (v: string) => void }) {
  const x = lugar(id), fila = uso ?? propuesto ?? (x?.uso === 'especial' ? '' : x?.uso ?? '');
  return (
    <>
      <CampoLista etiqueta="Lugar, según el RETILAP" valor={id} grupos={LISTA_LUGARES} onCambio={onLugar} />
      {id !== 'vivienda' && <CampoLista etiqueta="Uso, para el máximo de VEEI" valor={fila} opciones={fila ? LISTA_USOS : [['', 'La tabla no lo trae'], ...LISTA_USOS]} onCambio={onUso} />}
    </>
  );
}

/** Los lux contra el mínimo y el VEEI contra el máximo. */
export function limitesAlumbrado(v: Alumbrado): Limite[] {
  const estado = (cumple: boolean | null) => (cumple === null ? 'revisar' : cumple ? 'cumple' : 'no-cumple');
  return [
    ...(v.minima_lux === null ? [] : [{ etiqueta: 'Iluminancia promedio', valor: luxEnteros(v.iluminancia_lux), limite: v.minima_lux, unidad: 'lux', estado: estado(v.cumpleIluminancia), tipo: 'minimo', decimales: 0 } as const]),
    ...(v.veeiMaximo === null ? [] : [{ etiqueta: 'VEEI', valor: v.veei, limite: v.veeiMaximo, unidad: 'W/m² por 100 lux', estado: estado(v.cumpleVeei) } as const])
  ];
}
export const selloDe = (v: Alumbrado | null | undefined) => (v && v.estado !== 'sin-exigencia' ? v.estado : undefined);

export function TarjetaAlumbrado() {
  const [t, setT] = useState({ lugar: '26.2', uso: '', propia: '', largo: '10', ancho: '8', altura: '3', flujo: '3600', potencia: '36', mantenimiento: '0,8', reflectancias: '753', utilizacion: '', luminarias: '' });
  const cambia = (k: keyof typeof t) => (v: string) => setT((x) => ({ ...x, [k]: v })), opcional = (v: string) => (v.trim() ? leerNumero(v) : undefined);
  const r = recinto({
    lugar: t.lugar, uso: t.uso || undefined, propia_lux: opcional(t.propia), largo_m: leerNumero(t.largo), ancho_m: leerNumero(t.ancho), altura_m: leerNumero(t.altura), flujo_lm: leerNumero(t.flujo), potencia_W: leerNumero(t.potencia),
    mantenimiento: leerNumero(t.mantenimiento), reflectancias: t.reflectancias, utilizacion: opcional(t.utilizacion), luminarias: opcional(t.luminarias)
  }), v = r.valor;
  return (
    <TarjetaCalculo titulo="Alumbrado de un recinto" resultado={r} estado={selloDe(v)} principal={{ etiqueta: t.luminarias.trim() ? 'Luminarias que hay' : 'Luminarias que hacen falta', valor: v?.luminarias ?? null, unidad: '', decimales: 0 }}
      limite={v ? limitesAlumbrado(v) : undefined} datos={v ? [
        ...(t.luminarias.trim() ? [] : [{ nombre: 'Distribución', valor: `${v.filas} ${v.filas === 1 ? 'fila' : 'filas'} de ${v.columnas}, cada ${numero(v.separacionLargo_m)} m a lo largo y ${numero(v.separacionAncho_m)} m a lo ancho` }]),
        { nombre: 'Potencia', valor: `${numero(v.densidad_Wm2, 1)} W/m²` },
        { nombre: 'Plano de trabajo', valor: v.plano_m ? `A ${numero(v.plano_m)} m del piso` : 'El piso' },
        ...(v.minima_lux === null ? [{ nombre: 'Iluminancia promedio', valor: `${numero(luxEnteros(v.iluminancia_lux), 0)} lux` }] : [])
      ] : []}>
      <CamposLugar lugar={t.lugar} uso={t.uso || undefined} onLugar={(x) => setT((y) => ({ ...y, lugar: x, uso: '' }))} onUso={cambia('uso')} />
      {lugar(t.lugar)?.minima_lux === null && <CampoNumero etiqueta="Lux de tu diseño" unidad="lux" valor={t.propia} onCambio={cambia('propia')} />}
      <CampoNumero etiqueta="Largo" unidad="m" valor={t.largo} onCambio={cambia('largo')} />
      <CampoNumero etiqueta="Ancho" unidad="m" valor={t.ancho} onCambio={cambia('ancho')} />
      <CampoNumero etiqueta="Altura de la luminaria al piso" unidad="m" valor={t.altura} onCambio={cambia('altura')} />
      <CampoNumero etiqueta="Flujo de cada luminaria" unidad="lm" valor={t.flujo} onCambio={cambia('flujo')} />
      <CampoNumero etiqueta="Potencia de cada una, con su driver" unidad="W" valor={t.potencia} onCambio={cambia('potencia')} />
      <details className="ed-grupo">
        <summary>Factores y luminarias que ya hay</summary>
        <div>
          <CampoNumero etiqueta="Luminarias que ya hay, si las quieres revisar" unidad="" valor={t.luminarias} onCambio={cambia('luminarias')} />
          <CampoNumero etiqueta="Factor de mantenimiento" unidad="" valor={t.mantenimiento} onCambio={cambia('mantenimiento')} />
          <CampoLista etiqueta="Techo, paredes y piso" valor={t.reflectancias} opciones={REFLECTANCIAS} onCambio={cambia('reflectancias')} />
          <CampoNumero etiqueta="Factor de utilización del fabricante, si lo tienes" unidad="" valor={t.utilizacion} onCambio={cambia('utilizacion')} />
        </div>
      </details>
    </TarjetaCalculo>
  );
}
