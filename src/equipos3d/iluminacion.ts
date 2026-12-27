import {
  CatmullRomCurve3, Color, CylinderGeometry, Euler, ExtrudeGeometry, InstancedMesh, Matrix4, PointLight, Shape, SphereGeometry, SpotLight, TubeGeometry, Vector3, type BufferGeometry, type Material, type Mesh
} from 'three';
import { caja, cilindro, grupo, malla, material, type Acabado } from './kit';
import type { Fabrica, Modelo, Punto } from './tipos';

/** Fotocelda de giro sobre su base, con el soporte de pared. Bornes de la base, por debajo: 'negro' (llega la fase), 'blanco' y 'rojo' (sale a la lámpara).
 * Con `base: false` es solo el cuerpo, para encajarlo en una luminaria. */
export const fotocelda: Fabrica = ({ base = true }): Modelo => {
  const cuerpo = grupo(cilindro(4.2, 5, 'plasticoGris', [0, 3.1, 0]), cilindro([3.4, 4.2], 0.9, 'plasticoGris', [0, 6, 0]), cilindro(4.4, 0.7, 'baquelita', [0, 0.5, 0]));
  // La ventana del sensor mira al frente.
  const ventana = material('vidrio');
  ventana.color = new Color('#7FB2D9');
  cuerpo.add(caja(3.4, 2.4, 0.8, ventana, [0, 3.4, 3.95], 0.3));
  if (!base) return { grupo: cuerpo, bornes: {} };
  cuerpo.position.set(0, 1.5, 8);
  const g = grupo(cuerpo, cilindro([4.6, 3.6], 3, 'baquelita', [0, 0, 8]), caja(3.4, 1, 6.5, 'acero', [0, -0.6, 3.6], 0.15), caja(5, 9, 0.8, 'acero', [0, -1.5, 0.4], 0.2));
  const borne = (x: number) => ({ en: [x, -1.4, 8] as [number, number, number], sale: [0, -1, 0] as [number, number, number] });
  return { grupo: g, bornes: { negro: borne(-2), blanco: borne(0), rojo: borne(2) } };
};

/** Reflector LED de pared. Bornes por debajo: 'fase', 'neutro' y 'tierra'. */
export const luminaria: Fabrica = () => {
  const vidrio = material('vidrio');
  vidrio.color = new Color('#8FA0AE');
  vidrio.emissive = new Color('#FFE3A8');
  vidrio.emissiveIntensity = 0;
  const cabeza = grupo(caja(20, 15, 4, 'baquelita', [0, 0, 0], 0.8), caja(17.4, 12.4, 0.6, vidrio, [0, 0, 2.05], 0.3));
  for (let i = -4; i <= 4; i++) cabeza.add(caja(0.5, 12, 1.6, 'baquelita', [i * 2, 0, -2.6], 0.1));
  cabeza.position.set(0, 0, 9);
  cabeza.rotation.x = 0.42;
  const luz = new SpotLight('#FFE3A8', 0, 260, 1.15, 1, 1);
  luz.position.set(0, -2, 22);
  luz.target.position.set(0, -70, 6);
  const g = grupo(cabeza, caja(6, 8, 1, 'acero', [0, 0, 0.5], 0.2), caja(1, 4, 8, 'acero', [-10.6, 0, 5], 0.2), caja(1, 4, 8, 'acero', [10.6, 0, 5], 0.2), caja(22, 3, 0.8, 'acero', [0, 0, 1.2], 0.2), caja(9, 5, 4, 'baquelita', [0, -8.5, 3.6], 0.5));
  g.add(luz, luz.target);
  const borne = (x: number) => ({ en: [x, -10.6, 3.6] as [number, number, number], sale: [0, -1, 0] as [number, number, number] });
  return {
    grupo: g, bornes: { fase: borne(-3), neutro: borne(0), tierra: borne(3) },
    poner: ({ encendida }) => { vidrio.emissiveIntensity = encendida ? 1.6 : 0; luz.intensity = encendida ? 900 : 0; }
  };
};

/** Un punto de luz: bombillo en su portalámparas. Bornes por detrás: 'fase' (contacto del centro), 'neutro' (rosca) y 'tierra'. */
export const bombillo: Fabrica = () => {
  const vidrio = material('plastico');
  vidrio.emissive = new Color('#FFE3A8');
  vidrio.emissiveIntensity = 0;
  const g = grupo(cilindro([3.2, 6.5], 2.4, 'plastico', [0, 0, 1.2], 'z'), cilindro(2.4, 3.5, 'plastico', [0, 0, 3.6], 'z'), cilindro([3.4, 2.1], 3, vidrio, [0, 0, 6.6], 'z'), malla(new SphereGeometry(4, 32, 20), vidrio, [0, 0, 9.4]));
  const luz = new PointLight('#FFE3A8', 0, 120, 1.2);
  luz.position.z = 17;
  g.add(luz);
  const borne = (x: number) => ({ en: [x, -5.6, 1.2] as [number, number, number], sale: [0, -1, 0] as [number, number, number] });
  return { grupo: g, bornes: { fase: borne(-3), neutro: borne(0), tierra: borne(3) }, poner: ({ encendida }) => { vidrio.emissiveIntensity = encendida ? 1.5 : 0; luz.intensity = encendida ? 260 : 0; } };
};

/** El borde de una luminaria de calle vista desde abajo: ancha junto al cuello, angosta y redondeada en la punta. `dentro` la encoge por todos los lados. */
function contorno(dentro: number, desde = 16): Shape {
  const x0 = desde + dentro, x1 = 60 - dentro, r = Math.max(0.6, 3 - dentro);
  const ancho = (x: number) => 8.8 - (x - 16) * 0.055 - dentro;
  const a = ancho(x0), b = ancho(x1), s = new Shape();
  s.moveTo(x0 + r, -a);
  s.lineTo(x1 - r, -b);
  s.quadraticCurveTo(x1, -b, x1 + 0.5, r - b);
  s.quadraticCurveTo(x1 + 1.6, 0, x1 + 0.5, b - r);
  s.quadraticCurveTo(x1, b, x1 - r, b);
  s.lineTo(x0 + r, a);
  s.quadraticCurveTo(x0, a, x0, a - r);
  s.lineTo(x0, r - a);
  s.quadraticCurveTo(x0, -a, x0 + r, -a);
  return s;
}

/** Una lámina con ese borde, acostada: su cara de abajo queda en `y`. */
function lamina(forma: Shape, grueso: number, m: Material | Acabado, y: number, bisel = 0): Mesh {
  const g = new ExtrudeGeometry(forma, { depth: grueso - 2 * bisel, bevelEnabled: bisel > 0, bevelSize: bisel, bevelOffset: -bisel, bevelThickness: bisel, bevelSegments: 3, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  return malla(g, m, [0, y + bisel, 0]);
}

/** Muchas piezas iguales y pequeñas de un solo trazo, para que el celular no las dibuje una por una. */
function repetir(g: BufferGeometry, m: Material, lugares: Punto[]): InstancedMesh {
  const x = new InstancedMesh(g, m, lugares.length), t = new Matrix4();
  lugares.forEach((q, i) => x.setMatrixAt(i, t.makeTranslation(...q)));
  return x;
}

/** Luminaria LED de calle montada en su brazo: cuello redondo, carcasa que se angosta y la placa de LED por debajo. Sus cables bajan por dentro del tubo y asoman por la
 * punta de abajo: bornes 'fase', 'neutro' y 'tierra'. El origen es esa punta. `fotocelda` dice qué lleva encima: 'sensor' (integrado, un domo pequeño), 'base' (la fotocelda de giro en su base) o 'aparte' (nada). */
export const luminariaVial: Fabrica = ({ fotocelda: cual = 'sensor' }) => {
  const carcasa = material('lamina'), marco = material('plasticoGris'), placa = material('plastico'), led = material('ambar');
  carcasa.color = new Color('#4B515B');
  marco.color = new Color('#C4CAD0');
  led.color = new Color('#F2CF7E');
  for (const m of [placa, led]) { m.emissive = new Color('#FFF1D0'); m.emissiveIntensity = 0; }
  const borde = contorno(0);
  borde.holes.push(contorno(0.9));
  const chispas: Punto[] = [], tornillos: Punto[] = [];
  for (let i = 0; i < 17; i++) for (let j = 0; j < 6; j++) { const x = 29.5 + i * 1.65; chispas.push([x, -2.05, (j - 2.5) * (2.2 - (x - 16) * 0.012)]); }
  for (let i = 0; i < 5; i++) for (const l of [-1, 1]) { const x = 19.5 + i * 9.2; tornillos.push([x, -1.95, l * (7.25 - (x - 16) * 0.055)]); }
  const cabeza = grupo(
    cilindro(3.6, 13, carcasa, [6.5, 0, 0], 'x', 40), ...[0.7, 6.4, 12].map((x) => cilindro(4, 1.2, carcasa, [x, 0, 0], 'x', 40)), cilindro([2.6, 4], 4.4, carcasa, [14.8, 0, 0], 'x', 40),
    lamina(contorno(0), 3.4, carcasa, -1.2, 0.8), lamina(borde, 2.4, carcasa, -3), lamina(contorno(1.1), 0.5, marco, -1.7), lamina(contorno(2.2, 27), 0.3, placa, -1.95),
    caja(8.6, 0.9, 11.6, placa, [22.6, -1.9, 0], 0.4), repetir(new CylinderGeometry(0.52, 0.6, 0.3, 10), led, chispas), repetir(new CylinderGeometry(0.42, 0.42, 0.3, 8), material('acero'), tornillos)
  );
  for (let i = 0; i < 9; i++) cabeza.add(caja(0.8, 1.1, 11, carcasa, [32 + i * 2.7, 2.5, 0], 0.2));
  for (const x of [3.6, 9.2]) cabeza.add(cilindro(0.7, 1.2, 'acero', [x, 3.8, 0], 'y', 6));
  if (cual === 'base') {
    const encima = fotocelda({ base: false }).grupo;
    encima.position.set(22, 4.4, 0);
    encima.scale.setScalar(1.35);
    cabeza.add(cilindro([5.4, 6], 2.6, 'baquelita', [22, 3.2, 0]), encima);
  } else if (cual === 'sensor') {
    const domo = material('vidrio');
    domo.color = new Color('#7FB2D9');
    cabeza.add(cilindro(2.6, 2.8, 'baquelita', [21, 3.5, 4.8], 'y', 32), malla(new SphereGeometry(2.3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), domo, [21, 4.9, 4.8]));
  }
  // Un poco ladeada hacia quien mira, para que se vea la placa de LED.
  const sitio = new Vector3(18, 31, 8.5), giro = new Euler(-0.14, -0.3, 0.2, 'ZYX');
  cabeza.position.copy(sitio);
  cabeza.rotation.copy(giro);
  const eje = new Vector3(1, 0, 0).applyEuler(giro);
  const brazo = new CatmullRomCurve3([new Vector3(0, 0, 6), new Vector3(0, 16, 6), new Vector3(2.4, 24.6, 6.2), sitio.clone().addScaledVector(eje, -7), sitio.clone().addScaledVector(eje, 6)], false, 'catmullrom', 0.4);
  const luz = new SpotLight('#FFF1D0', 0, 300, 1.1, 1, 1);
  luz.position.copy(sitio).addScaledVector(eje, 42).add(new Vector3(0, -6, 4));
  luz.target.position.set(46, -60, 0);
  const g = grupo(malla(new TubeGeometry(brazo, 60, 2.9, 24), 'acero'), caja(9, 3, 1, 'acero', [0, 4, 0.5], 0.2), caja(9, 3, 1, 'acero', [0, 14, 0.5], 0.2), caja(3, 3, 5, 'acero', [0, 4, 3], 0.2), caja(3, 3, 5, 'acero', [0, 14, 3], 0.2), cabeza);
  g.add(luz, luz.target);
  const borne = (x: number) => ({ en: [x, 0.4, 6] as Punto, sale: [x * 0.12, -1, 0] as Punto });
  return {
    grupo: g, bornes: { fase: borne(-1.4), neutro: borne(0), tierra: borne(1.4) },
    poner: ({ encendida }) => { placa.emissiveIntensity = encendida ? 0.9 : 0; led.emissiveIntensity = encendida ? 2.4 : 0; luz.intensity = encendida ? 1400 : 0; }
  };
};
