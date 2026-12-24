import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import { caja, cajon, cilindro, grupo, malla, tornillo } from './kit';
import type { Fabrica, Modelo } from './tipos';

/** Breaker enchufable. La palanca va arriba cuando está conectado. `polos`: 1, 2 o 3 cuerpos con las palancas unidas.
 * Con `diferencial`, el botón de prueba; si es de un polo, además recibe el neutro de la carga. Bornes: 'polo1', 'polo2'..., por arriba, y 'polo1abajo'..., por abajo. */
export const breaker: Fabrica = ({ polos = 1, diferencial = false }) => {
  const n = Number(polos), ancho = 2.6;
  const g = grupo();
  const palanca = grupo();
  const bornes: Modelo['bornes'] = {};
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * ancho;
    g.add(caja(ancho - 0.12, 8, 5, 'baquelita', [x, 0, 2.5], 0.25), caja(1.5, 3, 0.3, 'caucho', [x, 0, 5.05], 0.1), tornillo('laton', [x, 3.1, 5.1], 0.5), tornillo('laton', [x, -3.1, 5.1], 0.5));
    palanca.add(caja(0.9, 1.1, 1.6, 'laminaClara', [x, 0.75, 0.6], 0.2));
    bornes[`polo${i + 1}`] = { en: [x, 3.6, 4.6], sale: [0, 1, 0] };
    bornes[`polo${i + 1}abajo`] = { en: [x, -3.6, 4.6], sale: [0, -1, 0] };
  }
  if (diferencial) g.add(caja(1.1, 0.9, 0.5, 'ambar', [0, -1.95, 5.15], 0.12));
  if (diferencial && n === 1) {
    g.add(caja(ancho, 8, 5, 'baquelita', [ancho, 0, 2.5], 0.25), tornillo('acero', [ancho, 3.1, 5.1], 0.5), tornillo('acero', [ancho, -3.1, 5.1], 0.5));
    bornes.neutro = { en: [ancho, 3.6, 4.6], sale: [0, 1, 0] };
    bornes.neutroabajo = { en: [ancho, -3.6, 4.6], sale: [0, -1, 0] };
  }
  if (n > 1) palanca.add(caja((n - 1) * ancho, 0.5, 0.6, 'laminaClara', [0, 0.75, 1.2], 0.1));
  palanca.position.set(0, 0, 4.8);
  g.add(palanca);
  return { grupo: g, bornes, poner: ({ posicion }) => { palanca.rotation.x = posicion === 'abajo' ? Math.PI * 0.72 : 0; } };
};

/** Tablero sin tapa, con un breaker y los barrajes de neutro y de tierra. Bornes: 'fase' (y 'fase2', 'fase3'), 'neutro' y 'tierra', hacia el lado de `salida`.
 * `orden`: de izquierda a derecha, para que los cables no se crucen. Sin 'neutro' en la lista, no lo lleva. `tierras`: cuántos cables llegan al barraje de tierra; el segundo es 'tierra2'. Con 0 solo llegan por abajo.
 * `tierrasAbajo`: los que además salen por abajo, a la varilla: 'tierraAbajo', 'tierraAbajo2'. `puente`: bornes 'puenteN' y 'puenteT', para unir neutro y tierra adentro. */
export const tablero: Fabrica = ({ polos = 1, ancho = 48, orden = 'fase,neutro,tierra', salida = 'arriba', diferencial = false, tierras = 1, tierrasAbajo = 0, puente = false }) => {
  const w = Number(ancho), alto = 24, n = Number(polos), s = salida === 'abajo' ? -1 : 1;
  const lista = String(orden).split(','), lugar = (q: string) => (lista.length > 1 ? -w / 2 + 8 + lista.indexOf(q) * (w - 16) / (lista.length - 1) : 0);
  const x0 = lugar('fase') + (n - 1) * 1.75, xn = lugar('neutro'), xt = lugar('tierra'), neutro = lista.includes('neutro');
  const b = breaker({ polos: n, diferencial }), k = 1.35;
  b.grupo.scale.setScalar(k);
  b.grupo.position.set(x0, 0, 1);
  const g = grupo(cajon(w, alto, 9, 'lamina'), b.grupo);
  const barraje = (x: number, a: 'laton' | 'verdeTierra') => {
    g.add(caja(9, 1.6, 1.4, a, [x, 0, 3], 0.2));
    for (const d of [-3, 0, 3]) g.add(tornillo('acero', [x + d, 0, 3.8], 0.5));
  };
  if (neutro) barraje(xn, 'laton');
  barraje(xt, 'verdeTierra');
  const bornes: Modelo['bornes'] = {
    neutro: { en: [xn, 0.8 * s, 3.4], sale: [0, s, 0] }, tierra: { en: [xt, 0.8 * s, 3.4], sale: [0, s, 0] }
  };
  if (!neutro) delete bornes.neutro;
  if (!Number(tierras)) delete bornes.tierra;
  for (let i = 1; i < Number(tierras); i++) bornes[`tierra${i + 1}`] = { en: [xt - 3 * i, 0.8 * s, 3.4], sale: [0, s, 0] };
  // El diferencial de un polo toma el neutro de la carga, y con su cable blanco se une al barraje.
  const suyo = b.bornes[`neutro${s < 0 ? 'abajo' : ''}`]?.en;
  if (neutro && suyo) {
    bornes.neutro = { en: [suyo[0] * k + x0, suyo[1] * k, suyo[2] * k + 1], sale: [0, s, 0] };
    const cola = new CatmullRomCurve3([[x0 + 2.6 * k, -4 * s, 4.5], [x0 + 2.6 * k, -7.5 * s, 4.5], [(x0 + xn) / 2 + 2, -8 * s, 4], [xn - 3, -5 * s, 4], [xn - 3, 0, 4]].map((p) => new Vector3(...p)));
    g.add(malla(new TubeGeometry(cola, 40, 0.45, 10), 'plastico'));
  }
  for (let i = 0; i < n; i++) {
    const [x, y, z] = b.bornes[`polo${i + 1}${s < 0 ? 'abajo' : ''}`].en;
    bornes[i ? `fase${i + 1}` : 'fase'] = { en: [x * k + x0, y * k, z * k + 1], sale: [0, s, 0] };
  }
  for (let i = 0; i < Number(tierrasAbajo); i++) bornes[i ? `tierraAbajo${i + 1}` : 'tierraAbajo'] = { en: [xt + 1.5 - 3 * i, -0.8 * s, 3.4], sale: [0, -s, 0] };
  // Boquillas por donde salen los cables.
  for (const { en, sale } of Object.values(bornes)) g.add(cilindro(1.5, 1.4, 'plasticoGris', [en[0], sale[1] * alto / 2, en[2]], 'y', 24));
  if (puente && neutro) {
    bornes.puenteN = { en: [xn + 3, -0.8 * s, 3.4], sale: [0, -s, 0.2] };
    bornes.puenteT = { en: [xt - 3, -0.8 * s, 3.4], sale: [0, -s, 0.2] };
  }
  return { grupo: g, bornes, poner: b.poner };
};
