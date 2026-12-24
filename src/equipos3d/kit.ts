import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, type BufferGeometry, type Material } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Punto } from './tipos';

/** Con qué se hacen las piezas. Los colores son los de los materiales reales: no cambian con el tema de la app. */

const COLORES = {
  lamina: '#5D6670', laminaClara: '#D9DDE2', plastico: '#F1F0EC', plasticoGris: '#A9B0B8', baquelita: '#1C1F24', caucho: '#2B2F35',
  cobre: '#C47A3D', laton: '#D9A93A', acero: '#C9CED4', verdeTierra: '#1E9E4A', vidrio: '#EAF3FA', ambar: '#F28C28', motor: '#2F5F8A', cromo: '#E4E8EC'
} as const;
export type Acabado = keyof typeof COLORES;
const METAL: Partial<Record<Acabado, [metal: number, aspereza: number]>> = {
  lamina: [0.35, 0.6], cobre: [0.9, 0.35], laton: [0.9, 0.35], acero: [0.9, 0.35], verdeTierra: [0.3, 0.5], cromo: [0.95, 0.18], motor: [0.35, 0.55], vidrio: [0, 0.1]
};

/** Un material nuevo cada vez: cada pieza cambia el suyo sin tocar a las demás. */
export function material(a: Acabado): MeshStandardMaterial {
  const [metalness, roughness] = METAL[a] ?? [0, 0.65];
  return new MeshStandardMaterial({ color: COLORES[a], metalness, roughness });
}

export function malla(g: BufferGeometry, m: Material | Acabado, en: Punto = [0, 0, 0]): Mesh {
  const x = new Mesh(g, typeof m === 'string' ? material(m) : m);
  x.position.set(...en);
  x.castShadow = x.receiveShadow = true;
  return x;
}

export const caja = (ancho: number, alto: number, fondo: number, m: Material | Acabado, en?: Punto, radio = 0.4) =>
  malla(new RoundedBoxGeometry(ancho, alto, fondo, 3, Math.min(radio, ancho / 2, alto / 2, fondo / 2)), m, en);

/** Cilindro a lo largo de un eje. Con dos radios es un cono cortado: el primero es el del extremo positivo. */
export function cilindro(radio: number | [number, number], largo: number, m: Material | Acabado, en?: Punto, eje: 'x' | 'y' | 'z' = 'y', lados = 32): Mesh {
  const [r1, r2] = typeof radio === 'number' ? [radio, radio] : radio;
  const g = new CylinderGeometry(r1, r2, largo, lados);
  if (eje === 'x') g.rotateZ(-Math.PI / 2);
  if (eje === 'z') g.rotateX(Math.PI / 2);
  return malla(g, m, en);
}

/** Tornillo de borne visto de frente: cabeza redonda con ranura. */
export function tornillo(a: Acabado, en: Punto, radio = 0.55): Group {
  const g = new Group();
  g.add(cilindro(radio, 0.5, a, [0, 0, 0], 'z', 20), caja(radio * 1.5, radio * 0.28, 0.1, 'baquelita', [0, 0, 0.25], 0.02));
  g.position.set(...en);
  return g;
}

export function grupo(...partes: (Group | Mesh)[]): Group {
  const g = new Group();
  if (partes.length) g.add(...partes);
  return g;
}

/** Una caja abierta por delante: fondo y cuatro paredes. */
export function cajon(ancho: number, alto: number, fondo: number, m: Acabado, pared = 0.8): Group {
  const mat = material(m);
  return grupo(
    caja(ancho, alto, pared, mat, [0, 0, pared / 2]),
    caja(ancho, pared, fondo, mat, [0, alto / 2 - pared / 2, fondo / 2]), caja(ancho, pared, fondo, mat, [0, -alto / 2 + pared / 2, fondo / 2]),
    caja(pared, alto, fondo, mat, [-ancho / 2 + pared / 2, 0, fondo / 2]), caja(pared, alto, fondo, mat, [ancho / 2 - pared / 2, 0, fondo / 2])
  );
}
