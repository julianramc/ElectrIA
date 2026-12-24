import { caja, cajon, cilindro, grupo, material, tornillo } from './kit';
import type { Fabrica } from './tipos';

/** Caja de conexiones sin tapa. `boquillas`: dónde van los prensaestopas, como "arriba:-20,20;abajo:0". Borne 'metal': el tornillo de tierra. */
export const cajaConexiones: Fabrica = ({ ancho = 56, alto = 30, boquillas = '' }) => {
  const w = Number(ancho), h = Number(alto);
  const g = grupo(cajon(w, h, 8, 'plasticoGris', 0.9));
  for (const lado of String(boquillas).split(';').filter(Boolean)) {
    const [nombre, xs] = lado.split(':');
    const y = nombre === 'arriba' ? h / 2 : -h / 2;
    for (const x of xs.split(',')) g.add(cilindro(2.2, 2.4, 'caucho', [Number(x), y, 4.5], 'y', 24), cilindro(2.7, 0.8, 'caucho', [Number(x), y, 4.5], 'y', 6));
  }
  g.add(tornillo('verdeTierra', [w / 2 - 3, -h / 2 + 4, 1.4], 0.9));
  return { grupo: g, bornes: { metal: { en: [w / 2 - 3, -h / 2 + 4, 2], sale: [0, 0.5, 0.8] } } };
};

/** Conector de empalme. Tiene un borne por lado para que el dibujo no se enrede; uno real los trae todos del mismo lado. */
export const empalme: Fabrica = () => {
  const cuerpo = material('ambar');
  cuerpo.transparent = true;
  cuerpo.opacity = 0.92;
  const g = grupo(caja(5.4, 4.4, 3.2, cuerpo, [0, 0, 0], 0.9));
  const r = 1.05;
  g.add(cilindro(r, 0.6, 'baquelita', [0, 2.1, 0]), cilindro(r, 0.6, 'baquelita', [0, -2.1, 0]), cilindro(r, 0.6, 'baquelita', [-2.6, 0, 0], 'x'), cilindro(r, 0.6, 'baquelita', [2.6, 0, 0], 'x'));
  return {
    grupo: g,
    bornes: { arriba: { en: [0, 2, 0], sale: [0, 1, 0] }, abajo: { en: [0, -2, 0], sale: [0, -1, 0] }, izquierda: { en: [-2.5, 0, 0], sale: [-1, 0, 0] }, derecha: { en: [2.5, 0, 0], sale: [1, 0, 0] } }
  };
};
