import { CatmullRomCurve3, Color, PointLight, SphereGeometry, SpotLight, TubeGeometry, Vector3 } from 'three';
import { caja, cilindro, grupo, malla, material } from './kit';
import type { Fabrica, Modelo } from './tipos';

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

/** Reflector LED de pared. Bornes por debajo: 'fase', 'neutro' y 'tierra'. Con `base: true` lleva encima la base de la fotocelda. */
export const luminaria: Fabrica = ({ base = false }) => {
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
  if (base) g.add(cilindro([4.6, 4], 2, 'baquelita', [0, 9.4, 5]));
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

/** Luminaria de calle con el sensor en la carcasa, montada en su brazo. Los cables de la luminaria bajan por dentro del tubo y asoman por la punta de abajo:
 * bornes 'fase', 'neutro' y 'tierra'. El origen es esa punta. */
export const luminariaVial: Fabrica = () => {
  const vidrio = material('vidrio'), carcasa = material('lamina');
  vidrio.emissive = new Color('#FFF1D0');
  vidrio.emissiveIntensity = 0;
  const domo = material('vidrio');
  domo.color = new Color('#7FB2D9');
  // De lado: el cuello a la izquierda, la óptica hacia abajo y el sensor hacia el cielo.
  const cabeza = grupo(
    cilindro(3.7, 13, carcasa, [6, 0, 0], 'x', 40), cilindro(4.1, 1.2, carcasa, [0.6, 0, 0], 'x', 40), cilindro(4.1, 1.2, carcasa, [6.4, 0, 0], 'x', 40), cilindro([3, 3.7], 4, carcasa, [14.2, 0, 0], 'x', 40),
    caja(38, 4.6, 17, carcasa, [34, 0, 0], 1.6), caja(29, 0.8, 13, vidrio, [36, -2.5, 0], 0.3),
    cilindro(2, 1.2, 'baquelita', [21, 2.8, 0], 'y', 32), malla(new SphereGeometry(1.7, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), domo, [21, 3.4, 0])
  );
  for (let i = 0; i < 9; i++) cabeza.add(caja(1, 1.2, 12, carcasa, [27.5 + i * 2.6, 2.7, 0], 0.2));
  for (const x of [3.5, 9.3]) cabeza.add(cilindro(0.7, 1.4, 'acero', [x, 3.9, 0], 'y', 6));
  const brazo = new CatmullRomCurve3([[0, 0, 6], [0, 16, 6], [3, 25, 6], [11, 29.5, 6], [22, 32, 6]].map((q) => new Vector3(...q)), false, 'catmullrom', 0.4);
  cabeza.position.set(17, 30.9, 6);
  cabeza.rotation.z = 0.2;
  const luz = new SpotLight('#FFF1D0', 0, 300, 1.1, 1, 1);
  luz.position.set(52, 32, 16);
  luz.target.position.set(46, -60, 0);
  const g = grupo(malla(new TubeGeometry(brazo, 60, 2.9, 24), 'acero'), caja(9, 3, 1, 'acero', [0, 4, 0.5], 0.2), caja(9, 3, 1, 'acero', [0, 14, 0.5], 0.2), caja(3, 3, 5, 'acero', [0, 4, 3], 0.2), caja(3, 3, 5, 'acero', [0, 14, 3], 0.2), cabeza);
  g.add(luz, luz.target);
  const borne = (x: number) => ({ en: [x, 0.4, 6] as [number, number, number], sale: [x * 0.12, -1, 0] as [number, number, number] });
  return {
    grupo: g, bornes: { fase: borne(-1.4), neutro: borne(0), tierra: borne(1.4) },
    poner: ({ encendida }) => { vidrio.emissiveIntensity = encendida ? 1.8 : 0; luz.intensity = encendida ? 1400 : 0; }
  };
};
