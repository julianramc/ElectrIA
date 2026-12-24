import { caja, cajon, cilindro, grupo, tornillo } from './kit';
import type { Fabrica, Modelo } from './tipos';

/** Breaker enchufable. La palanca va arriba cuando está conectado. `polos`: 1, 2 o 3 cuerpos con las palancas unidas.
 * Bornes: 'polo1', 'polo2'..., por arriba. */
export const breaker: Fabrica = ({ polos = 1 }) => {
  const n = Number(polos), ancho = 2.6;
  const g = grupo();
  const palanca = grupo();
  const bornes: Modelo['bornes'] = {};
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * ancho;
    g.add(caja(ancho - 0.12, 8, 5, 'baquelita', [x, 0, 2.5], 0.25), caja(1.5, 3, 0.3, 'caucho', [x, 0, 5.05], 0.1), tornillo('laton', [x, 3.1, 5.1], 0.5));
    palanca.add(caja(0.9, 1.1, 1.6, 'laminaClara', [x, 0.75, 0.6], 0.2));
    bornes[`polo${i + 1}`] = { en: [x, 3.6, 4.6], sale: [0, 1, 0] };
  }
  if (n > 1) palanca.add(caja((n - 1) * ancho, 0.5, 0.6, 'laminaClara', [0, 0.75, 1.2], 0.1));
  palanca.position.set(0, 0, 4.8);
  g.add(palanca);
  return { grupo: g, bornes, poner: ({ posicion }) => { palanca.rotation.x = posicion === 'abajo' ? Math.PI * 0.72 : 0; } };
};

/** Tablero sin tapa, con un breaker y los barrajes de neutro y de tierra. Bornes: 'fase' (y 'fase2', 'fase3'), 'neutro' y 'tierra', por arriba. */
export const tablero: Fabrica = ({ polos = 1, ancho = 48, neutro = true }) => {
  const w = Number(ancho), alto = 24, n = Number(polos), x0 = -w / 2 + 8 + (n - 1) * 1.75;
  const b = breaker({ polos: n }), k = 1.35;
  b.grupo.scale.setScalar(k);
  b.grupo.position.set(x0, 0, 1);
  const g = grupo(cajon(w, alto, 9, 'lamina'), b.grupo);
  const barraje = (x: number, a: 'laton' | 'verdeTierra') => {
    g.add(caja(9, 1.6, 1.4, a, [x, 0, 3], 0.2));
    for (const d of [-3, 0, 3]) g.add(tornillo('acero', [x + d, 0, 3.8], 0.5));
  };
  const xt = w / 2 - 8;
  if (neutro) barraje(0, 'laton');
  barraje(xt, 'verdeTierra');
  const bornes: Modelo['bornes'] = {
    neutro: { en: [0, 0.8, 3.4], sale: [0, 1, 0] }, tierra: { en: [xt, 0.8, 3.4], sale: [0, 1, 0] }
  };
  if (!neutro) delete bornes.neutro;
  for (let i = 0; i < n; i++) {
    const [x, y, z] = b.bornes[`polo${i + 1}`].en;
    bornes[i ? `fase${i + 1}` : 'fase'] = { en: [x * k + x0, y * k, z * k + 1], sale: [0, 1, 0] };
  }
  // Boquillas por donde salen los cables.
  for (const { en } of Object.values(bornes)) g.add(cilindro(1.5, 1.4, 'plasticoGris', [en[0], alto / 2, en[2]], 'y', 24));
  return { grupo: g, bornes, poner: b.poner };
};
