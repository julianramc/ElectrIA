import { Color, MeshStandardMaterial } from 'three';
import { caja, cajon, cilindro, grupo, material, tornillo } from './kit';
import type { Fabrica, Modelo, Punto } from './tipos';

/** Guardamotor de 3 polos: protege contra sobrecarga y corto, y sirve de suiche. Entra por '1', '3', '5' (arriba) y sale por '2', '4', '6' (abajo). */
export const guardamotor: Fabrica = () => {
  const g = grupo(caja(4.6, 9, 6, 'plasticoGris', [0, 0, 3], 0.3), caja(4.6, 4.6, 1.6, 'baquelita', [0, 0, 6.4], 0.3));
  const perilla = grupo(cilindro(1.25, 1, 'caucho', [0, 0, 0], 'z', 32), caja(0.45, 2.3, 0.7, 'laminaClara', [0, 0, 0.6], 0.15));
  perilla.position.set(0, 0.7, 7.4);
  // El dial con el que se ajusta la corriente del motor.
  g.add(perilla, cilindro(0.55, 0.4, 'plastico', [0, -1.45, 7.3], 'z', 24), caja(0.12, 0.8, 0.1, 'baquelita', [0, -1.45, 7.55], 0.02));
  const bornes: Modelo['bornes'] = {};
  [-1.45, 0, 1.45].forEach((x, i) => {
    g.add(tornillo('laton', [x, 3.4, 6.1], 0.5), tornillo('laton', [x, -3.4, 6.1], 0.5));
    bornes[String(2 * i + 1)] = { en: [x, 4.2, 5], sale: [0, 1, 0] };
    bornes[String(2 * i + 2)] = { en: [x, -4.2, 5], sale: [0, -1, 0] };
  });
  return { grupo: g, bornes, poner: ({ posicion }) => { perilla.rotation.z = posicion === 'prendido' ? 0 : Math.PI / 2; } };
};

/** Motor cerrado con su caja de bornes destapada. `conexion`: 'tres' (bornes U1, V1, W1 y U2, V2, W2) o 'mono' (L y N). La carcasa va a 'tierra'. */
export const motor: Fabrica = ({ conexion = 'tres' }) => {
  const carcasa = material('motor');
  const g = grupo(cilindro(7.4, 24, carcasa, [0, 0, 0], 'x', 48), cilindro([6.4, 7.6], 1.6, carcasa, [12.6, 0, 0], 'x', 48), cilindro([7.7, 7], 5, 'caucho', [-14, 0, 0], 'x', 48));
  // Aletas alrededor del cuerpo, patas y tapa del ventilador.
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2, r = 7.8;
    if (Math.sin(a) < -0.86) continue;
    const aleta = caja(22, 1.5, 0.35, carcasa, [0, Math.sin(a) * r, Math.cos(a) * r], 0.1);
    aleta.rotation.x = -a + Math.PI / 2;
    g.add(aleta);
  }
  for (const x of [-8, 8]) g.add(caja(4, 3, 15, carcasa, [x, -8.2, 0], 0.4), caja(4.6, 1, 19, carcasa, [x, -9.6, 0], 0.3));
  for (let y = -4; y <= 4; y += 2) g.add(caja(0.2, 0.7, 9, 'baquelita', [-16.6, y, 0], 0.05));
  const eje = grupo(cilindro(1.3, 9, 'acero', [4.5, 0, 0], 'x', 32), cilindro(4.4, 3, 'acero', [6, 0, 0], 'x', 40), caja(3.1, 0.7, 8.9, 'baquelita', [6, 0, 0], 0.1), caja(3.1, 8.9, 0.7, 'baquelita', [6, 0, 0], 0.1));
  eje.position.x = 13;
  g.add(eje);

  const bornera = grupo(cajon(15, 12, 4.4, 'motor', 0.7), caja(12, 8.4, 0.8, 'baquelita', [-0.6, 0, 1.2], 0.2));
  bornera.position.set(-1, 3.5, 7.4);
  g.add(bornera);
  const bornes: Modelo['bornes'] = {};
  const perno = (nombre: string, x: number, y: number) => {
    bornera.add(cilindro(0.75, 0.5, 'laton', [x, y, 1.8], 'z', 6), cilindro(0.35, 1.6, 'laton', [x, y, 2.4], 'z', 16));
    bornes[nombre] = { en: [x - 1, y + 3.5, 10.2] as Punto, sale: [0, y > 0 ? 1 : -1, 0.5] as Punto };
  };
  if (conexion === 'mono') { perno('L', -3, 1.5); perno('N', 1.6, 1.5); }
  else { ['U1', 'V1', 'W1'].forEach((n, i) => perno(n, -4.2 + i * 3.6, 2.2)); ['W2', 'U2', 'V2'].forEach((n, i) => perno(n, -4.2 + i * 3.6, -2.2)); }
  bornera.add(tornillo('verdeTierra', [6.1, 3.6, 1.2], 0.7));
  bornes.tierra = { en: [5.1, 7.1, 9.2], sale: [0, 1, 0.5] };
  // Los puentes entre bornes salen de frente: caben entre las dos filas.
  for (const n of ['U1', 'V1', 'W1', 'U2', 'V2', 'W2']) if (bornes[n]) bornes[`${n}p`] = { en: bornes[n].en, sale: [0, 0, 0.45] };
  return { grupo: g, bornes, gira: eje };
};

/** Ducha eléctrica en su tubo. Bornes en el conector, a la izquierda: 'fase', 'neutro' (o la segunda fase) y 'tierra'. Con la posición 'agua' sale agua; encendida, tibia. */
export const ducha: Fabrica = () => {
  const cuerpo = grupo(cilindro([4.6, 7], 7, 'plastico', [0, 0, 0], 'y', 48), cilindro([7, 7.4], 2.2, 'plastico', [0, -4.6, 0], 'y', 48), cilindro(6.7, 0.5, 'plasticoGris', [0, -5.8, 0], 'y', 48), cilindro([3, 4.6], 1.8, 'plastico', [0, 4.4, 0], 'y', 48));
  cuerpo.add(caja(3.2, 1, 1.2, 'laminaClara', [0, -1.2, 6.2], 0.3));
  cuerpo.position.set(0, -4, 17);
  const g = grupo(cuerpo, cilindro(1.15, 17, 'cromo', [0, 2, 8.5], 'z', 24), cilindro(1.15, 2.6, 'cromo', [0, 1.6, 17], 'y', 24), cilindro(2.8, 0.8, 'cromo', [0, 2, 0.4], 'z', 32), caja(6, 9, 3.4, 'plasticoGris', [-7, -3, 1.9], 0.4));
  const agua = new MeshStandardMaterial({ color: '#7CC4F2', transparent: true, opacity: 0.55, roughness: 0.2 });
  const chorro = grupo();
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 6 * Math.sqrt((i + 0.5) / 26);
    chorro.add(cilindro(0.16, 26, agua, [Math.cos(a) * r, -23, 17 + Math.sin(a) * r], 'y', 6));
  }
  chorro.traverse((o) => { o.castShadow = false; });
  chorro.visible = false;
  g.add(chorro);
  // El conector a prueba de agua, a un lado del tubo.
  g.add(cilindro(0.7, 14, 'plasticoGris', [-4, -3.4, 9.5], 'z', 16));
  const borne = (y: number) => ({ en: [-9.6, y, 2.4] as Punto, sale: [-1, 0, 0] as Punto });
  return {
    grupo: g, bornes: { fase: borne(0), neutro: borne(-3), tierra: borne(-6) },
    poner: ({ encendida, posicion }) => { chorro.visible = posicion === 'agua'; agua.color = new Color(encendida ? '#F2B58A' : '#7CC4F2'); }
  };
};
