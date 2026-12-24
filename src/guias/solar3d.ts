import type { CableMontado, PiezaMontada, Punto } from '../equipos3d/tipos';

/** Lo que las guías solares comparten en 3D: el techo con sus paneles en serie y los cables que bajan a la caja de continua. */

/** Cuánto se acuesta el techo del dibujo contra la pared. */
const INCLINA = 38;

/** Un punto del techo, en las medidas de la pared: `x` a lo ancho, `y` hacia el caballete y `alto` sobre las tejas. */
function enTecho([cx, cy, cz]: Punto, [x, y, alto]: Punto): Punto {
  const s = Math.sin(INCLINA * Math.PI / 180), c = Math.cos(INCLINA * Math.PI / 180);
  return [cx + x, cy + y * c + alto * s, cz - y * s + alto * c];
}

const CADA = 27, PANEL: Punto = [25, 41, 6];
const xPanel = (i: number, paneles: number) => (i - (paneles - 1) / 2) * CADA;

export interface TechoSolar { paneles: number; tipo: string; en: Punto }

/** Los paneles de la cadena, de izquierda a derecha: el positivo sale del primero y el negativo del último. */
export function techoSolar({ paneles, tipo, en }: TechoSolar): PiezaMontada[] {
  const giro: Punto = [-INCLINA, 0, 0];
  return [
    { id: 'techo', tipo: 'techo', en, giro, opciones: { ancho: paneles * CADA + 6, largo: 50, tipo } },
    ...Array.from({ length: paneles }, (_, i): PiezaMontada => ({
      id: `panel${i + 1}`, tipo: 'panel', en: enTecho(en, [xPanel(i, paneles), 1, PANEL[2]]), giro, opciones: { ancho: PANEL[0], alto: PANEL[1] },
      ...(i === 0 ? { rotulo: { texto: 'Paneles en serie', en: [-xPanel(0, paneles), 4, 8] as Punto } } : {})
    }))
  ];
}

/** La cadena: los puentes entre paneles y las dos bajantes hasta 'continua', la caja de protecciones, que está en `x`, `y`. Los cables salen del techo por encima del alero. */
export function cadena({ paneles, en }: TechoSolar, x: number, y: number): CableMontado[] {
  const alto = y + 20, alero = (dx: number): Punto => enTecho(en, [dx, -28, 3]), m = PANEL[0] * 0.27;
  return [
    ...Array.from({ length: paneles - 1 }, (_, i): CableMontado => ({ id: `serie-${i + 1}`, color: 'negro', de: `panel${i + 2}.mas`, a: `panel${i + 1}.menos` })),
    { id: 'mas', color: 'rojo', de: 'panel1.mas', a: 'continua.masEntra', via: [alero(xPanel(0, paneles) - m), [x - 8.4, alto, 12]] },
    { id: 'menos', color: 'negro', de: 'continua.menosEntra', a: `panel${paneles}.menos`, via: [[x - 3.6, alto - 1, 12], alero(xPanel(paneles - 1, paneles) + m - 6)] },
    { id: 'tierra-paneles', color: 'verde', de: 'panel1.tierra', a: 'continua.tierraEntra', via: [alero(xPanel(0, paneles) + PANEL[0] / 2 - 1), [x + 13.4, alto - 2, 10]] }
  ];
}

export const idsSerie = (paneles: number): string[] => Array.from({ length: paneles - 1 }, (_, i) => `serie-${i + 1}`);
export const idsPaneles = (paneles: number): string[] => Array.from({ length: paneles }, (_, i) => `panel${i + 1}`);
