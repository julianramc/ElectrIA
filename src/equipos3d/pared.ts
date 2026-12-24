import { caja, cilindro, grupo, tornillo } from './kit';
import type { Fabrica, Modelo, Punto } from './tipos';

/** Lo que va empotrado en la pared, sin su tapa para que se vean los tornillos de los lados. */

const soporte = () => grupo(caja(3.6, 11, 0.3, 'acero', [0, 0, 0.6], 0.1), cilindro(0.35, 0.3, 'baquelita', [0, 4.9, 0.8], 'z', 16), cilindro(0.35, 0.3, 'baquelita', [0, -4.9, 0.8], 'z', 16));

/** Toma doble de 15 A con polo a tierra (NEMA 5-15). Bornes: 'neutro' a la izquierda (plateado), 'fase' a la derecha (dorado), 'tierra' abajo (verde).
 * Con `gfci`, los botones TEST y RESET al centro; esos bornes son los de LINE. */
export const toma: Fabrica = ({ gfci = false }) => {
  const g = grupo(soporte(), caja(4.4, 7, 3, 'plastico', [0, 0, 0.2], 0.3));
  const cara = (y: number) => {
    const c = gfci ? grupo(caja(3.3, 2.5, 0.8, 'plastico', [0, 0, 2], 0.2)) : grupo(cilindro(1.72, 0.8, 'plastico', [0, 0, 2], 'z', 40));
    // De frente: la ranura larga es el neutro y la corta, la fase.
    c.add(caja(0.2, 0.95, 0.2, 'baquelita', [-0.64, 0.35, 2.36], 0.02), caja(0.2, 0.72, 0.2, 'baquelita', [0.64, 0.35, 2.36], 0.02), cilindro(0.27, 0.2, 'baquelita', [0, -0.62, 2.36], 'z', 20));
    c.position.y = y;
    return c;
  };
  g.add(cara(gfci ? 2.15 : 1.95), cara(gfci ? -2.15 : -1.95));
  if (gfci) g.add(caja(3.3, 1.7, 0.7, 'plastico', [0, 0, 2], 0.15), caja(1.2, 0.6, 0.4, 'baquelita', [-0.75, 0, 2.45], 0.1), caja(1.2, 0.6, 0.4, 'ambar', [0.75, 0, 2.45], 0.1));
  for (const y of [1.7, -1.7]) { const a = tornillo('acero', [-2.3, y, 0.3], 0.55), b = tornillo('laton', [2.3, y, 0.3], 0.55); a.rotation.y = -Math.PI / 2; b.rotation.y = Math.PI / 2; g.add(a, b); }
  g.add(tornillo('verdeTierra', [-1.2, -4, 0.9], 0.55));
  // Lo que se enchufa: una clavija con su cable, en la toma de abajo.
  const clavija = grupo(caja(2.4, 2.4, 2.2, 'baquelita', [0, 0, 1.1], 0.5), cilindro(0.42, 5, 'baquelita', [0, -2.4, 1.6]));
  clavija.position.set(0, gfci ? -2.15 : -1.95, 2.4);
  clavija.visible = false;
  g.add(clavija);
  return {
    grupo: g,
    bornes: { neutro: { en: [-2.7, -1.7, 0.4], sale: [-0.7, -1, 0] }, fase: { en: [2.7, -1.7, 0.4], sale: [0.7, -1, 0] }, tierra: { en: [-1.2, -4.2, 1.2], sale: [0.3, -1, 0.5] } },
    poner: ({ posicion }) => { clavija.visible = posicion === 'enchufado'; }
  };
};

/** Suiche de tecla. Conmutable: 'comun' (tornillo oscuro) arriba, 'v1' y 'v2' (dorados) abajo. Sencillo (`conmutable: false`): 'llega' abajo y 'sale' arriba.
 * La tecla se inclina con la posición: 'a' o 'b'. */
export const suiche: Fabrica = ({ conmutable = true }) => {
  const tecla = caja(2.6, 5, 1, 'plastico', [0, 0, 2.1], 0.35);
  const g = grupo(soporte(), caja(4.4, 7, 3, 'plastico', [0, 0, 0.2], 0.3), tecla);
  const bornes: Modelo['bornes'] = {};
  const lateral = (nombre: string, lado: 1 | -1, y: number, a: 'laton' | 'baquelita') => {
    const t = tornillo(a, [2.3 * lado, y, 0.3], 0.6);
    t.rotation.y = lado * Math.PI / 2;
    g.add(t);
    bornes[nombre] = { en: [2.7 * lado, y, 0.4], sale: [0.5 * lado, y > 0 ? 1 : -1, 0] as Punto };
  };
  if (conmutable) { lateral('comun', 1, 2, 'baquelita'); lateral('v1', -1, -2, 'laton'); lateral('v2', 1, -2, 'laton'); }
  else { lateral('sale', 1, 2, 'laton'); lateral('llega', 1, -2, 'laton'); }
  g.add(tornillo('verdeTierra', [-1.2, -4, 0.9], 0.5));
  bornes.tierra = { en: [-1.2, -4.2, 1.2], sale: [-0.3, -1, 0.5] };
  return { grupo: g, bornes, poner: ({ posicion }) => { tecla.rotation.x = posicion === 'b' ? -0.16 : 0.16; } };
};

/** Un punto con número donde no hay empalme: el tornillo de un aparato. */
export const marca: Fabrica = () => ({ grupo: grupo(), bornes: {} });

/** El borde de un muro que divide dos espacios, visto de frente: sale de la pared hacia quien mira. */
export const muro: Fabrica = ({ alto = 60, fondo = 24 }) => ({ grupo: grupo(caja(2, Number(alto), Number(fondo), 'laminaClara', [0, 0, Number(fondo) / 2], 0.1)), bornes: {} });
