import type { Ref } from '../calc/resultado';
import type { Montaje } from '../equipos3d/tipos';
import type { DatosEsquema } from '../ui/design';

/** Una guía de instalación: para quien nunca lo ha hecho y la lee en el celular, junto al tablero.
 * El contenido depende de lo que la persona tiene en la mano (voltaje, tipo de aparato), así que cada guía lo arma con sus opciones. */

export interface OpcionGuia {
  id: string;
  pregunta: string;
  /** La primera es la más común. `ayuda` dice cómo reconocerla. */
  valores: { id: string; texto: string; ayuda: string }[];
}

export interface PasoGuia {
  /** Fijo entre opciones: con él se recuerda lo que ya se hizo. */
  id: string;
  titulo: string;
  detalle: string;
  /** Lo que puede herir a alguien o dañar algo si se pasa por alto. */
  cuidado?: string;
  /** Los hilos y empalmes del esquema que toca este paso. */
  resalta?: string[];
}

export interface ContenidoGuia {
  /** Para las que no son de primera vez: se lee antes que todo. */
  aviso?: string;
  /** Cuándo no seguir y llamar a un electricista. */
  parar: string[];
  /** Lo que se resuelve antes de comprar: tamaños, trámites. */
  previo?: { titulo: string; puntos: string[] }[];
  /** Una manera más fácil de lograr lo mismo, si la hay. */
  atajo?: { titulo: string; texto: string };
  esquema: DatosEsquema;
  /** Qué son los números del esquema. */
  notaEsquema: string;
  /** Lo mismo en 3D: sus cables y empalmes se llaman igual que en el esquema. */
  montaje: Montaje;
  materiales: string[];
  herramientas: string[];
  etapas: { titulo: string; pasos: PasoGuia[] }[];
  fallas: { sintoma: string; revisar: string }[];
  referencias: Ref[];
  /** Instructivos de fabricantes que se leyeron. */
  fuentes: string[];
  /** Lo que se citó sin poder confirmarlo en la norma misma. */
  salvedad?: string;
}

export type Elegido = Record<string, string>;

/** Una guía: lo que se pregunta y cómo se arma con las respuestas. */
export interface Guia {
  id: string;
  titulo: string;
  resumen: string;
  opciones: OpcionGuia[];
  armar: (elegido: Elegido) => ContenidoGuia;
}

/** La primera opción de cada pregunta. */
export const porDefecto = (g: Guia): Elegido => Object.fromEntries(g.opciones.map((o) => [o.id, o.valores[0].id]));
