import { AdditiveBlending, Color, Mesh, MeshBasicMaterial, SphereGeometry, SpotLight } from 'three';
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
  const halo = new Mesh(new SphereGeometry(8, 32, 20), new MeshBasicMaterial({ color: '#FFE3A8', transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false }));
  halo.position.z = 9.4;
  halo.visible = false;
  g.add(halo);
  const borne = (x: number) => ({ en: [x, -5.6, 1.2] as [number, number, number], sale: [0, -1, 0] as [number, number, number] });
  return { grupo: g, bornes: { fase: borne(-3), neutro: borne(0), tierra: borne(3) }, poner: ({ encendida }) => { vidrio.emissiveIntensity = encendida ? 1.5 : 0; halo.visible = encendida; } };
};
