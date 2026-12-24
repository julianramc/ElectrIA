import { BoxGeometry, CatmullRomCurve3, Color, CylinderGeometry, InstancedMesh, Matrix4, TubeGeometry, Vector3, type BufferGeometry, type Group, type Material, type Mesh } from 'three';
import { breaker } from './tablero';
import { caja, cajon, cilindro, grupo, malla, material, tornillo, type Acabado } from './kit';
import type { Borne, Fabrica, Modelo, Punto } from './tipos';

/** Equipos de un sistema solar. Los paneles y el techo se dibujan chicos en las guías; el resto va a su tamaño usual. */

/** Muchas piezas iguales de un solo trazo, para que el celular no las dibuje una por una. */
function repetir(g: BufferGeometry, m: Material, lugares: Punto[]): InstancedMesh {
  const x = new InstancedMesh(g, m, lugares.length), t = new Matrix4();
  lugares.forEach((q, i) => x.setMatrixAt(i, t.makeTranslation(...q)));
  x.receiveShadow = true;
  return x;
}
const pintado = (a: Acabado, color: string) => { const m = material(a); m.color = new Color(color); return m; };
const abajo = (en: Punto): Borne => ({ en, sale: [0, -1, 0] });
const arriba = (en: Punto): Borne => ({ en, sale: [0, 1, 0] });

/** Panel solar visto de frente. Los dos cables salen por detrás y asoman abajo, con sus conectores: 'mas' a la izquierda y 'menos' a la derecha. 'tierra' es el hueco del marco.
 * `ancho` y `alto` en centímetros; uno de 550 W mide 113 × 228. */
export const panel: Fabrica = ({ ancho = 113, alto = 228 }) => {
  const w = Number(ancho), h = Number(alto), marco = w > 60 ? 3 : 0.9, fondo = w > 60 ? 3.5 : 1.6;
  const celda = pintado('vidrio', '#1D3563'), columnas = 6, filas = Math.max(6, Math.round(h / w * 6));
  celda.roughness = 0.25;
  celda.emissive = new Color('#2F6FD0');
  celda.emissiveIntensity = 0;
  const util: [number, number] = [w - 2 * marco - 0.6, h - 2 * marco - 0.6], paso: [number, number] = [util[0] / columnas, util[1] / filas];
  const lugares: Punto[] = [];
  for (let i = 0; i < columnas; i++) for (let j = 0; j < filas; j++) lugares.push([(i + 0.5) * paso[0] - util[0] / 2, (j + 0.5) * paso[1] - util[1] / 2, fondo * 0.4]);
  const g = grupo(
    caja(w - marco, h - marco, fondo * 0.6, pintado('plasticoGris', '#8E9BAA'), [0, 0, 0], 0.1),
    caja(w, marco, fondo, 'acero', [0, h / 2 - marco / 2, 0], 0.15), caja(w, marco, fondo, 'acero', [0, -h / 2 + marco / 2, 0], 0.15),
    caja(marco, h, fondo, 'acero', [-w / 2 + marco / 2, 0, 0], 0.15), caja(marco, h, fondo, 'acero', [w / 2 - marco / 2, 0, 0], 0.15),
    repetir(new BoxGeometry(paso[0] * 0.93, paso[1] * 0.93, 0.25), celda, lugares)
  );
  const x = w * 0.27;
  for (const d of [-x, x]) g.add(cilindro([0.95, 0.8], 2.6, 'baquelita', [d, -h / 2 - 1, -0.4]), cilindro(1.05, 0.5, 'caucho', [d, -h / 2 - 1.9, -0.4]));
  return {
    grupo: g,
    bornes: { mas: abajo([-x, -h / 2 - 2.2, -0.4]), menos: abajo([x, -h / 2 - 2.2, -0.4]), tierra: { en: [w / 2 - 0.6, -h / 2 + 0.4, 0.8], sale: [0, -1, 0.4] } },
    poner: ({ encendida }) => { celda.emissiveIntensity = encendida ? 0.35 : 0; }
  };
};

/** Un pedazo de techo con sus rieles, acostado contra la pared: se inclina con `giro`. `tipo`: 'teja', 'lamina' o 'placa'. */
export const techo: Fabrica = ({ ancho = 84, largo = 50, tipo = 'teja' }) => {
  const w = Number(ancho), h = Number(largo), g = grupo();
  if (tipo === 'placa') g.add(caja(w, h, 3, pintado('plastico', '#B4B8BC'), [0, 0, -1.5], 0.3));
  else {
    const teja = tipo === 'teja', ondas: Punto[] = [], cada = teja ? 4.4 : 3, m = teja ? pintado('plastico', '#A9593A') : pintado('acero', '#A9B4BC');
    if (!teja) m.metalness = 0.55;
    for (let x = -w / 2 + cada / 2; x < w / 2; x += cada) ondas.push([x, 0, -0.6]);
    g.add(caja(w, h, 1, m, [0, 0, -1.4], 0.1), repetir(new CylinderGeometry(cada * (teja ? 0.46 : 0.3), cada * (teja ? 0.46 : 0.3), h, 12, 1), m, ondas));
    if (teja) for (let y = -h / 2 + h / 5; y < h / 2 - 1; y += h / 5) g.add(caja(w, 0.5, 2.8, pintado('plastico', '#8C452B'), [0, y, -0.4], 0.2));
  }
  const pies: Punto[] = [];
  for (const y of [-h * 0.24, h * 0.2]) {
    g.add(caja(w - 4, 1.8, 1.8, 'acero', [0, y, 4.2], 0.2));
    for (const x of [-w * 0.42, -w * 0.14, w * 0.14, w * 0.42]) pies.push([x, y - 1.6, 2]);
  }
  g.add(repetir(new BoxGeometry(2, 1, 5), material('acero'), pies));
  return { grupo: g, bornes: {} };
};

/** Seccionador de corriente continua de dos polos, con perilla. Bornes 'mas1' y 'menos1' arriba, 'mas2' y 'menos2' abajo. La perilla queda acostada cuando está abierto. */
export const seccionador: Fabrica = () => {
  const perilla = grupo(cilindro(2.1, 1, pintado('plastico', '#D23B2F'), [0, 0, 0.4], 'z', 32), caja(1, 4.4, 1.3, pintado('plastico', '#D23B2F'), [0, 0, 1.3], 0.3));
  const g = grupo(caja(8, 9, 5, 'laminaClara', [0, 0, 2.5], 0.4), caja(5.6, 5.6, 0.4, pintado('plastico', '#F2C230'), [0, 0, 5.1], 0.4), perilla);
  perilla.position.z = 5.3;
  for (const x of [-2.4, 2.4]) for (const y of [-3.9, 3.9]) g.add(tornillo('laton', [x, y, 5.05], 0.5));
  return {
    grupo: g, bornes: { mas1: arriba([-2.4, 4.4, 4]), menos1: arriba([2.4, 4.4, 4]), mas2: abajo([-2.4, -4.4, 4]), menos2: abajo([2.4, -4.4, 4]) },
    poner: ({ posicion }) => { perilla.rotation.z = posicion === 'abajo' ? Math.PI / 2 : 0; }
  };
};

/** Barraje corto con sus tornillos. */
const barra = (x0: number, x1: number, y: number, a: Acabado, tornillos: number[]) =>
  grupo(caja(x1 - x0, 1.5, 1, a, [(x0 + x1) / 2, y, 2.6], 0.15), ...tornillos.map((x) => tornillo('acero', [x, y, 3.3], 0.55)));

/** Caja de protecciones de corriente continua, sin tapa: el seccionador y el DPS. Bornes: 'masEntra' y 'menosEntra' arriba, de los paneles; 'masSale' y 'menosSale' abajo, al equipo. En el barraje de tierra, 'tierraEntra' es la de los marcos y 'tierra' la que sigue al tablero. */
export const cajaContinua: Fabrica = () => {
  const s = seccionador({}), rojo = pintado('plastico', '#C9342B'), x0 = -6;
  s.grupo.position.set(x0, 0, 1);
  const g = grupo(cajon(32, 24, 9, 'plasticoGris'), s.grupo, caja(7.6, 9, 5, 'plastico', [8, 1, 3.2], 0.3), caja(6.4, 1.4, 0.3, pintado('plastico', '#2E9E57'), [8, 2.6, 5.8], 0.1), barra(4, 14.4, -7.6, 'verdeTierra', [6, 10, 13.4]));
  for (const x of [6, 10]) g.add(tornillo('laton', [x, 4.6, 5.8], 0.45));
  // Del seccionador al DPS, por dentro.
  g.add(cilindro(0.35, 14.4, rojo, [x0 - 2.4 + 7.2, 8.6, 4], 'x', 10), cilindro(0.35, 7.6, 'baquelita', [x0 + 2.4 + 6.8, 7.4, 4], 'x', 10), cilindro(0.35, 4, rojo, [6, 6.7, 4.6], 'y', 10), cilindro(0.35, 2.8, 'baquelita', [10, 6.1, 4.6], 'y', 10), cilindro(0.35, 4.6, 'verdeTierra', [8, -5.2, 4], 'y', 10));
  const bornes: Modelo['bornes'] = {
    masEntra: arriba([x0 - 2.4, 4.4, 5]), menosEntra: arriba([x0 + 2.4, 4.4, 5]), masSale: abajo([x0 - 2.4, -4.4, 5]), menosSale: abajo([x0 + 2.4, -4.4, 5]), tierra: abajo([10, -8, 3.4]), tierraEntra: arriba([13.4, -7, 3.4])
  };
  for (const [n, b] of Object.entries(bornes)) g.add(cilindro(1.4, 1.4, 'caucho', [b.en[0], n.endsWith('Entra') ? 12 : -12, b.en[2]], 'y', 20));
  return { grupo: g, bornes, poner: s.poner };
};

/** Caja de la batería, sin tapa: el breaker de continua del regulador, el barraje negativo y el fusible del inversor.
 * Bornes 'regMas', 'regMenos', 'invMenos' e 'invMas' arriba; 'batMas' y 'batMenos' abajo. */
export const cajaBateria: Fabrica = () => {
  const b = breaker({}), xb = -14, xf = 13;
  const g = grupo(cajon(40, 24, 9, 'plasticoGris'), barra(-15, xf + 1.5, -7, 'cobre', [-8, xf]), barra(-7.5, 5.5, 0, 'acero', [-5, -1, 3.5]), b.grupo);
  b.grupo.position.set(xb, 0.5, 1);
  const fusible = grupo(caja(4.6, 9, 4, pintado('vidrio', '#D9E3EA'), [0, 0, 2.2], 0.4), cilindro(1.1, 6.4, 'plastico', [0, 0, 4.2], 'y', 20), cilindro(1.2, 1, 'laton', [0, 3, 4.2], 'y', 20), cilindro(1.2, 1, 'laton', [0, -3, 4.2], 'y', 20));
  fusible.position.set(xf, 0.5, 1);
  g.add(fusible);
  const bornes: Modelo['bornes'] = {
    regMas: arriba([xb, 4.4, 5.6]), regMenos: arriba([-5, 0.8, 4]), invMenos: arriba([3.5, 0.8, 4]), invMas: arriba([xf, 5, 5]), batMas: abajo([-8, -7.4, 4]), batMenos: abajo([-1, -0.6, 4.8])
  };
  for (const [n, x] of Object.entries(bornes)) g.add(cilindro(1.4, 1.4, 'caucho', [x.en[0], n.startsWith('bat') ? -12 : 12, x.en[2]], 'y', 20));
  return { grupo: g, bornes, poner: (e) => { b.poner!(e); fusible.visible = e.posicion !== 'abajo'; } };
};

/** El corte de una batería: un breaker de continua de dos polos en su caja. Bornes 'mas1' y 'menos1' arriba, al equipo; 'mas2' y 'menos2' abajo, a la batería. */
export const corteBateria: Fabrica = () => {
  const b = breaker({ polos: 2 }), k = 1.5;
  b.grupo.scale.setScalar(k);
  b.grupo.position.z = 1;
  const g = grupo(cajon(20, 20, 9, 'plasticoGris'), b.grupo), bornes: Modelo['bornes'] = {};
  for (const [n, polo] of [['mas', 'polo1'], ['menos', 'polo2']]) for (const [i, lado] of [[1, ''], [2, 'abajo']] as const) {
    const [x, y, z] = b.bornes[polo + lado].en, s = i === 1 ? 1 : -1;
    bornes[n + i] = { en: [x * k, y * k, z * k + 1], sale: [0, s, 0] };
    g.add(cilindro(1.4, 1.4, 'caucho', [x * k, 10 * s, z * k + 1], 'y', 20));
  }
  return { grupo: g, bornes, poner: b.poner };
};

const COLOR_BORNE: Record<string, string> = { mas: '#C9342B', menos: '#22262C', tierra: '#1E9E4A' };
/** Un equipo electrónico colgado en la pared, con pantalla y los bornes por debajo. `lista`: los nombres, de izquierda a derecha; un espacio vacío separa grupos. */
function equipo([w, h, d]: Punto, cuerpo: MeshCuerpo, lista: string, aletas: boolean): Modelo {
  const nombres = lista.split(','), pantalla = pintado('baquelita', '#16202B'), testigo = pintado('plastico', '#3A4149');
  pantalla.emissive = new Color('#4FA3FF');
  pantalla.emissiveIntensity = 0;
  testigo.emissive = new Color('#35E07A');
  testigo.emissiveIntensity = 0;
  const g: Group = grupo(caja(w, h, d, cuerpo, [0, 0, d / 2 + 1], 1.4), caja(w * 0.4, h * 0.17, 0.4, pantalla, [0, h * 0.2, d + 1.05], 0.3), cilindro(0.7, 0.4, testigo, [w * 0.3, h * 0.2, d + 1.1], 'z', 20));
  if (aletas) for (let i = 0; i < 7; i++) g.add(caja(w * 0.7, 0.5, 0.5, cuerpo, [0, -h * 0.08 - i * h * 0.045, d + 1.1], 0.1));
  const bornes: Modelo['bornes'] = {}, paso = (w - 6) / Math.max(1, nombres.length - 1);
  nombres.forEach((n, i) => {
    if (!n) return;
    const x = nombres.length > 1 ? -w / 2 + 3 + i * paso : 0, z = d * 0.55 + 1, clave = n.toLowerCase();
    const color = COLOR_BORNE[clave.endsWith('mas') ? 'mas' : clave.endsWith('menos') ? 'menos' : clave] ?? '#59626D';
    g.add(cilindro(Math.min(1.5, paso * 0.42), 2.2, pintado('caucho', color), [x, -h / 2 - 0.8, z], 'y', 20));
    bornes[n] = abajo([x, -h / 2 - 1.8, z]);
  });
  return { grupo: g, bornes, poner: ({ encendida }) => { pantalla.emissiveIntensity = encendida ? 0.7 : 0; testigo.emissiveIntensity = encendida ? 1.6 : 0; } };
}
type MeshCuerpo = Mesh['material'] & Material;

/** Inversor. `bornes`: cuáles trae, como 'mas,menos,,L1,L2,,tierra'. Los híbridos suman la batería, la red y la salida de respaldo. */
export const inversor: Fabrica = ({ bornes = 'mas,menos,,L1,L2,,tierra', ancho = 36, alto = 36 }) => equipo([Number(ancho), Number(alto), 13], pintado('plastico', '#E6E9ED'), String(bornes), true);

/** Regulador de carga: entre los paneles y la batería. */
export const regulador: Fabrica = ({ bornes = 'panelMas,panelMenos,,batMas,batMenos,,tierra' }) => equipo([24, 15, 6], pintado('plastico', '#2F6DB5'), String(bornes), false);

/** Batería. `tipo`: 'plomo', un bloque de 12 V con sus postes arriba; o 'litio', un módulo con la electrónica adentro y borne de tierra. */
export const bateria: Fabrica = ({ tipo = 'litio' }): Modelo => {
  if (tipo === 'plomo') {
    const g = grupo(caja(14, 17, 18, pintado('plastico', '#2B3038'), [0, 0, 10], 0.6), caja(14.3, 1.6, 18.3, pintado('plastico', '#C7CCD2'), [0, 7.4, 10], 0.4));
    for (const [x, c] of [[-4, '#C9342B'], [4, '#22262C']] as const) g.add(cilindro(1.5, 0.6, pintado('plastico', c), [x, 8.5, 14]), cilindro(0.95, 1.8, 'acero', [x, 9.3, 14]));
    return { grupo: g, bornes: { mas: arriba([-4, 9.8, 14]), menos: arriba([4, 9.8, 14]) } };
  }
  const testigo = pintado('plastico', '#3A4149');
  testigo.emissive = new Color('#35E07A');
  testigo.emissiveIntensity = 0;
  const g = grupo(caja(46, 16, 20, pintado('lamina', '#3A424D'), [0, 0, 11], 0.6), caja(43, 13, 0.4, pintado('plastico', '#E6E9ED'), [0, 0, 21.1], 0.3));
  for (const x of [-20, 20]) g.add(caja(1, 8, 1.6, 'baquelita', [x, 0, 22], 0.4));
  for (let i = 0; i < 4; i++) g.add(cilindro(0.5, 0.3, testigo, [-13 + i * 1.8, 3.4, 21.4], 'z', 16));
  for (const [x, c] of [[8, '#C9342B'], [13, '#22262C']] as const) g.add(cilindro(1.5, 2, pintado('plastico', c), [x, 2, 22], 'z', 24));
  g.add(tornillo('verdeTierra', [-6, -4, 21.5], 0.8));
  return {
    grupo: g, bornes: { mas: { en: [8, 2, 23], sale: [0, 0.8, 1] }, menos: { en: [13, 2, 23], sale: [0, 0.8, 1] }, tierra: { en: [-6, -4, 22], sale: [0, 0.6, 1] } },
    poner: ({ encendida }) => { testigo.emissiveIntensity = encendida ? 1.6 : 0; }
  };
};

/** Medidor bidireccional del operador de red, con el tubo que lo une al tablero, hacia `lado`. */
export const medidor: Fabrica = ({ lado = 'izquierda', tubo = 12 }) => {
  const s = lado === 'izquierda' ? -1 : 1, l = Number(tubo);
  return { grupo: grupo(caja(16, 21, 7, 'plastico', [0, 0, 4.5], 0.8), caja(10, 4, 0.4, pintado('baquelita', '#9DB59A'), [0, 4.6, 8.1], 0.2), caja(12, 0.5, 0.3, 'plasticoGris', [0, -1, 8.1], 0.1), caja(12, 4.4, 0.6, 'plasticoGris', [0, -7, 8.1], 0.3), cilindro(1.6, l, 'plasticoGris', [s * (8 + l / 2), -5, 3], 'x', 20)), bornes: {} };
};

/** Varilla de tierra clavada junto a la pared, con su grapa. Borne 'tierra'. */
export const varilla: Fabrica = ({ largo = 26 }) => {
  const l = Number(largo);
  return {
    grupo: grupo(cilindro(0.75, l, 'cobre', [0, -l / 2 + 3, 4], 'y', 20), caja(2.6, 1.6, 2.6, 'laton', [0, 0, 4], 0.3), tornillo('acero', [0, 0, 5.4], 0.5), caja(17, 2.4, 11, pintado('plastico', '#6B5540'), [0, -l * 0.42, 5.5], 0.8)),
    bornes: { tierra: arriba([0, 0.8, 4.4]) }
  };
};

/** Microinversor, de los que se atornillan al riel bajo cada panel. Bornes 'mas' y 'menos' arriba, del panel; 'llega' y 'sigue' a los lados, del cable troncal. */
export const microinversor: Fabrica = () => {
  const testigo = pintado('plastico', '#3A4149');
  testigo.emissive = new Color('#35E07A');
  testigo.emissiveIntensity = 0;
  const g = grupo(caja(12, 7, 2.6, pintado('lamina', '#4A535E'), [0, 0, 1.4], 0.6), caja(15, 1.2, 0.6, 'acero', [0, 2.2, 0.3], 0.2), caja(5, 2.4, 0.2, 'plasticoGris', [-2, -0.6, 2.75], 0.2), cilindro(0.5, 0.3, testigo, [3.4, -0.6, 2.8], 'z', 16));
  for (const x of [-3, 3]) g.add(cilindro([0.7, 0.85], 1.6, 'baquelita', [x, 4.1, 1.4]));
  for (const x of [-6.6, 6.6]) g.add(cilindro(0.85, 1.4, 'baquelita', [x, -1.6, 1.4], 'x', 20));
  return {
    grupo: g, poner: ({ encendida }) => { testigo.emissiveIntensity = encendida ? 1.8 : 0; },
    bornes: { mas: arriba([-3, 4.8, 1.4]), menos: arriba([3, 4.8, 1.4]), llega: { en: [6.9, -1.6, 1.4], sale: [0.6, -1, 0] }, sigue: { en: [-6.9, -1.6, 1.4], sale: [-0.6, -1, 0] } }
  };
};

/** Caja donde el cable troncal de los microinversores pasa a cables sueltos. Borne 'troncal' arriba; 'L1' y 'L2' abajo. */
export const cajaTroncal: Fabrica = () => {
  const g = grupo(cajon(20, 15, 8, 'plasticoGris'), cilindro(1.7, 1.6, 'caucho', [0, 7.5, 4], 'y', 24), cilindro(0.75, 4, 'caucho', [0, 5.4, 4], 'y', 16));
  for (const x of [-4, 4]) g.add(caja(4.6, 3.6, 2.8, 'ambar', [x, 0.6, 4], 0.7), cilindro(1.4, 1.4, 'caucho', [x, -7.5, 4], 'y', 20));
  g.add(cilindro(0.4, 4.4, 'baquelita', [-2, 2.8, 4], 'x', 10), cilindro(0.4, 4.4, pintado('plastico', '#C9342B'), [2, 2.8, 4], 'x', 10));
  return { grupo: g, bornes: { troncal: arriba([0, 8.4, 4]), L1: abajo([-4, -1.2, 4]), L2: abajo([4, -1.2, 4]) } };
};

/** Pozo cortado por la mitad, con su bomba colgada, el tubo, el lazo y la sonda de nivel. El origen es la boca. Bornes de la bomba: 'L1', 'L2', 'L3' y 'tierra'; de la sonda, un cable de dos hilos: 'sonda'.
 * `posicion` 'bajo': el nivel del agua cayó por debajo de la sonda. */
export const pozo: Fabrica = ({ alto = 62 }) => {
  const h = Number(alto), fondo = -h, agua = pintado('vidrio', '#4F9BD9'), tierra = pintado('plastico', '#7A5F45');
  agua.transparent = true;
  agua.opacity = 0.42;
  agua.depthWrite = false;
  const nivel = caja(17, h * 0.55, 8, agua, [0, fondo + h * 0.275 + 1, 5], 0.2);
  nivel.castShadow = false;
  const g = grupo(
    caja(5, h, 10, tierra, [-11.5, fondo / 2, 5], 0.6), caja(5, h, 10, tierra, [11.5, fondo / 2, 5], 0.6), caja(28, 3, 10, tierra, [0, fondo - 1, 5], 0.6), caja(18, h, 0.8, 'plasticoGris', [0, fondo / 2, 0.6], 0.2),
    caja(0.8, h + 4, 9.4, 'acero', [-8.6, fondo / 2 + 2, 5], 0.2), caja(0.8, h + 4, 9.4, 'acero', [8.6, fondo / 2 + 2, 5], 0.2), caja(20, 1.6, 10, 'lamina', [0, 4.4, 5], 0.4),
    // El motor abajo, la bomba arriba con su rejilla, y el tubo que sube.
    cilindro(3, 11, 'acero', [0, fondo + 9, 5]), cilindro(3.1, 1.8, 'baquelita', [0, fondo + 15.4, 5]), cilindro(3, 9, 'cromo', [0, fondo + 20.8, 5]), cilindro([1.2, 2.8], 2, 'acero', [0, fondo + 26.2, 5]),
    cilindro(1.2, h - 21, 'plastico', [0, fondo + 27 + (h - 21) / 2 - 1, 5], 'y', 20), cilindro(0.25, h - 24, 'ambar', [-2.6, fondo + 27 + (h - 24) / 2, 5], 'y', 10),
    cilindro(0.9, 4, 'baquelita', [5.6, fondo + 29, 5], 'y', 20), nivel
  );
  const cabo = (x: number): Borne => ({ en: [x, fondo + 14.4, 7.6], sale: [0, 1, 0.5] });
  return {
    grupo: g, poner: ({ posicion }) => { const lleno = posicion !== 'bajo'; nivel.scale.y = lleno ? 1 : 0.62; nivel.position.y = fondo + (lleno ? h * 0.275 : h * 0.275 * 0.62) + 1; },
    bornes: { L1: cabo(-2.2), L2: cabo(-0.7), L3: cabo(0.8), tierra: cabo(2.3), sonda: arriba([5.6, fondo + 31, 5.4]) }
  };
};

/** Tanque elevado cortado para ver el nivel, con su flotador. Borne 'flotador', un cable de dos hilos; el agua entra por arriba a la izquierda. Encendida: cae el chorro. `posicion` 'lleno': el flotador arriba. */
export const tanque: Fabrica = () => {
  const plastico = pintado('plastico', '#2F5F8A'), agua = pintado('vidrio', '#4F9BD9'), boya = cilindro(1.7, 3.2, pintado('plastico', '#E2572B'), [0, 0, 0], 'y', 24);
  agua.transparent = true;
  agua.opacity = 0.75;
  const nivel = caja(26, 20, 9, agua, [0, 0, 5], 0.2), chorro = cilindro(0.8, 1, agua, [-8, 0, 6], 'y', 12), cordon = cilindro(0.2, 1, 'baquelita', [7, 0, 9.6], 'y', 8);
  chorro.visible = false;
  boya.position.set(7, 0, 9.6);
  const g = grupo(caja(28, 27, 1, plastico, [0, 0, 0.6], 0.4), caja(1.2, 27, 10, plastico, [-13.6, 0, 5], 0.3), caja(1.2, 27, 10, plastico, [13.6, 0, 5], 0.3), caja(28, 1.2, 10, plastico, [0, -13, 5], 0.3), caja(30, 1.6, 11, plastico, [0, 13.6, 5], 0.4),
    caja(5, 3.4, 4, 'plasticoGris', [8.4, 16, 5], 0.4), cilindro(1.2, 3, 'plastico', [-8, 15.4, 6], 'y', 20), nivel, chorro, cordon, boya);
  const poner = ({ encendida, posicion }: { encendida: boolean; posicion?: string }) => {
    const lleno = posicion === 'lleno', alto = lleno ? 22 : 9, cima = -12.4 + alto;
    nivel.scale.y = alto / 20;
    nivel.position.y = -12.4 + alto / 2;
    boya.position.y = cima;
    cordon.scale.y = 12.8 - cima;
    cordon.position.y = (12.8 + cima) / 2;
    chorro.visible = encendida;
    chorro.scale.y = 12.8 - cima;
    chorro.position.y = (12.8 + cima) / 2;
  };
  poner({ encendida: false });
  return { grupo: g, poner, bornes: { flotador: arriba([8.4, 17.6, 5]) } };
};

/** Un tubo por los puntos dados, como "0,0,5;20,8,5": para agua o para canalizar cables. */
export const tubo: Fabrica = ({ puntos = '0,0,3;0,20,3', radio = 1.2 }) => {
  const curva = new CatmullRomCurve3(String(puntos).split(';').map((q) => new Vector3(...(q.split(',').map(Number) as Punto))), false, 'catmullrom', 0.2);
  return { grupo: grupo(malla(new TubeGeometry(curva, 60, Number(radio), 16), 'plastico')), bornes: {} };
};
