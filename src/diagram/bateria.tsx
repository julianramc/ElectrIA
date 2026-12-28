import type { BateriaDeProyecto } from '../model/bateriaProyecto';
import { conductor } from '../calc/co/conductores';
import { numeroEs } from '../calc/numeroEs';
import { Sym, SYM_SCALE } from './symbolLibrary';

/** La batería colgada de su inversor, en el unifilar: desconexión, protección en continua y batería, con lo que calcula calc/fv/proteccionBateria. */

const TRAMO = 8, APARATO = 32 * SYM_SCALE.switch, CABLE = 16;

/** Lo que ocupa debajo del inversor: los textos del circuito bajan eso. */
export function altoBateria(b: BateriaDeProyecto): number {
  const v = b.resultado.valor;
  return TRAMO + APARATO + 6 + (v?.cc ? APARATO + CABLE + (v.desconexiones === 2 ? APARATO + CABLE : 0) : 0);
}

const es = (x: number, d = 1) => numeroEs(x, d);

/** `y`: el borde de abajo del inversor. */
export function BateriaSym({ x, y, b }: { x: number; y: number; b: BateriaDeProyecto }) {
  const v = b.resultado.valor, cc = v?.cc, partes: JSX.Element[] = [];
  let en = y;
  const linea = (alto: number) => { partes.push(<line key={`l${en}`} x1={x} y1={en} x2={x} y2={en + alto} className="ln" />); en += alto; };
  const aparato = (id: 'swdisc' | 'fusesw' | 'battery', textos: string[]) => {
    partes.push(
      <g key={id}>
        <Sym id={id} x={x} y={en + APARATO / 2} s={SYM_SCALE.switch} />
        {textos.map((t, i) => <text key={t} x={x + 15} y={en + APARATO / 2 + 3.5 + (i - (textos.length - 1) / 2) * 11} className="m" data-fit-width={50}>{t}</text>)}
      </g>
    );
    en += APARATO;
  };
  linea(TRAMO);
  if (cc && v.desconexiones === 2) { aparato('swdisc', ['c.c.']); linea(CABLE); }
  if (cc) {
    aparato('fusesw', [`${es(cc.proteccion_A, 0)} A c.c.`]);
    const yCable = en + CABLE / 2 + 3.5;
    linea(CABLE);
    partes.push(<text key="cable" x={x + 15} y={yCable} className="m" data-fit-width={50}>{`2 × ${cc.calibre} ${conductor(cc.calibre)!.unidad}`}</text>);
  }
  aparato('battery', [...(b.conexion.tension_V ? [`${es(b.conexion.tension_V)} V`] : []), `${es(b.bateria.capacidad_kWh)} kWh`]);
  return <g className="bateria-cc"><title>{v ? 'Batería, con su protección y su desconexión en corriente continua' : 'Batería: faltan datos de la ficha técnica en la página Solar'}</title>{partes}</g>;
}
