import { CatmullRomCurve3, Euler, Group, MathUtils, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three';
import { areaConductor_mm2 } from '../calc/co/tuberia';
import { COLOR } from '../ui/design/coloresConductor';
import { PIEZAS } from '.';
import type { Modelo, Montaje, Punto } from './tipos';

export interface CableArmado { curva: CatmullRomCurve3; malla: Mesh<TubeGeometry, MeshStandardMaterial> }
export interface Armado { grupo: Group; modelos: Map<string, Modelo>; cables: Map<string, CableArmado> }

/** Más grueso que uno real (12 AWG con aislamiento: unos 0,4 cm) para que el color se vea en un celular. */
const RADIO_CABLE = 0.62, REFERENCIA_mm2 = areaConductor_mm2('12', 'THHN')!;
/** El de un calibre guarda la proporción real frente al 12 AWG, con el aislamiento. */
const radioCable = (calibre?: string) => RADIO_CABLE * Math.sqrt(((calibre && areaConductor_mm2(calibre, 'THHN')) || REFERENCIA_mm2) / REFERENCIA_mm2);
const v = (p: Punto) => new Vector3(...p);

/** Pone las piezas en su sitio y tiende los cables entre los bornes. Falla con el nombre de lo que no exista. */
export function montar(m: Montaje): Armado {
  const grupo = new Group();
  const modelos = new Map<string, Modelo>();
  for (const p of m.piezas) {
    const fabrica = PIEZAS[p.tipo];
    if (!fabrica) throw new Error(`No hay una pieza "${p.tipo}"`);
    if (modelos.has(p.id)) throw new Error(`Dos piezas se llaman "${p.id}"`);
    const modelo = fabrica(p.opciones ?? {});
    modelo.grupo.position.set(...p.en);
    modelo.grupo.rotation.copy(new Euler(...(p.giro ?? [0, 0, 0]).map(MathUtils.degToRad) as Punto));
    modelo.grupo.scale.setScalar(p.escala ?? 1);
    modelo.grupo.updateMatrixWorld();
    modelos.set(p.id, modelo);
    grupo.add(modelo.grupo);
  }
  const punta = (ruta: string) => {
    const [pieza, borne] = ruta.split('.');
    const modelo = modelos.get(pieza), b = modelo?.bornes[borne];
    if (!modelo || !b) throw new Error(`No existe el borne "${ruta}"`);
    const en = v(b.en).applyMatrix4(modelo.grupo.matrixWorld);
    // Sale derecho un trecho antes de curvarse, como un cable de verdad.
    return { en, sale: v(b.sale).normalize().transformDirection(modelo.grupo.matrixWorld).multiplyScalar(3).add(en) };
  };
  const cables = new Map<string, CableArmado>();
  for (const c of m.cables) {
    const a = punta(c.de), b = punta(c.a);
    const curva = new CatmullRomCurve3([a.en, a.sale, ...(c.via ?? []).map(v), b.sale, b.en], false, 'centripetal');
    const malla = new Mesh(new TubeGeometry(curva, 64, radioCable(c.calibre), 12), new MeshStandardMaterial({ color: COLOR[c.color], roughness: 0.45 }));
    malla.castShadow = true;
    cables.set(c.id, { curva, malla });
    grupo.add(malla);
  }
  return { grupo, modelos, cables };
}
