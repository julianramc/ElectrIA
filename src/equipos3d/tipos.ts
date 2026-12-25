import type { Group, Object3D } from 'three';
import type { ColorHilo } from '../ui/design';

/** Equipos eléctricos en 3D, para armarlos desde datos: qué piezas hay, dónde van y qué borne se une con cuál.
 * Un montaje no sabe dibujar, así que lo puede escribir una guía hoy y la IA más adelante (tarea G.5 de FASES.md).
 *
 * Medidas en centímetros, con y hacia arriba y z hacia quien mira. Los tamaños son los usuales de cada aparato, no los de una marca. */

export type Punto = [number, number, number];

/** Dónde se conecta un cable y hacia dónde sale, en las medidas de la pieza. */
export interface Borne { en: Punto; sale: Punto }

export type OpcionesPieza = Record<string, string | number | boolean>;

export interface EstadoPieza {
  /** Con corriente y trabajando: la luz prende, el motor gira. */
  encendida: boolean;
  /** Para lo que se mueve con la mano: 'arriba' o 'abajo' en un breaker, 'a' o 'b' en un conmutable. */
  posicion?: string;
}

export interface Modelo {
  grupo: Group;
  bornes: Record<string, Borne>;
  poner?: (e: EstadoPieza) => void;
  /** Lo que gira mientras está encendida, alrededor de su eje x. */
  gira?: Object3D;
}

export type Fabrica = (o: OpcionesPieza) => Modelo;

export interface PiezaMontada {
  id: string;
  tipo: string;
  en: Punto;
  /** Giro en grados alrededor de x, y, z. */
  giro?: Punto;
  escala?: number;
  opciones?: OpcionesPieza;
  /** El nombre que se lee sobre la pieza y dónde, contado desde su centro. */
  rotulo?: { texto: string; en: Punto };
  /** Para los empalmes: el orden en que se hacen. */
  numero?: number;
}

export interface CableMontado {
  id: string;
  color: ColorHilo;
  /** 'pieza.borne'. Va de donde llega la corriente hacia donde sigue. */
  de: string;
  a: string;
  via?: Punto[];
  /** Con él se dibuja tan grueso, frente a los demás, como es. */
  calibre?: string;
  /** Lo que se lee sobre el cable y a qué altura, de 0 en `de` a 1 en `a`. */
  rotulo?: { texto: string; a: number };
}

export interface EstadoMontaje {
  /** Los cables por los que pasa corriente. */
  conCorriente: string[];
  /** De esos, los que ahora van de `a` hacia `de`: una batería que se carga. */
  alReves?: string[];
  encendidas: string[];
  posiciones?: Record<string, string>;
  noche?: boolean;
  /** Qué está pasando, en una o dos frases. */
  texto: string;
}

export interface Funcionamiento {
  controles: { id: string; pregunta: string; valores: { id: string; texto: string }[] }[];
  ver: (elegido: Record<string, string>) => EstadoMontaje;
}

export interface Montaje {
  piezas: PiezaMontada[];
  cables: CableMontado[];
  /** Por defecto todo cuelga de una pared. */
  sinPared?: boolean;
  /** Desde dónde se mira al abrirlo, contado desde el centro. Por defecto, de frente y un poco desde arriba. */
  desde?: Punto;
  funciona?: Funcionamiento;
}
