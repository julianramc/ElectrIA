import type { ModeloIA } from './modelos';
import type { Motor, Peticion, RespuestaModelo } from './motor';

/** Dónde corre el modelo: el celular o el PC. La pantalla y los agentes no saben cuál es. */

export interface Descarga { archivo: string; bajados: number; estado: 'bajando' | 'en espera' | 'bajado' | 'falló'; motivo?: string }
export interface EstadoEquipo {
  /** El equipo puede correr modelos. Si no, `motivo` dice qué falta. */
  sirve: boolean;
  motivo?: string;
  /** Memoria y espacio, en GB (10⁹ bytes). */
  ram_GB?: number;
  espacio_GB?: number;
  nombre?: string;
  /** Los que se pueden usar. `compartido`: está en la carpeta que ven todas las apps de IA. */
  modelos: { archivo: string; bytes: number; compartido?: boolean }[];
  /** Copias propias de un modelo que ya está en la carpeta compartida: solo ocupan espacio. */
  sobran?: { archivo: string; bytes: number }[];
  /** Modelos conocidos que no están completos. */
  incompletos?: string[];
  /** La carpeta del celular donde un modelo sirve para todas las apps (docs/modelo-compartido.md). */
  compartida?: { existe: boolean; permiso: boolean; carpeta: string };
  descargas: Descarga[];
}
export interface Encendido { /** El chip gráfico que lo corre; null si es el procesador. */ gpu: string | null; segundos: number }

export interface Equipo {
  tipo: 'celular' | 'pc';
  estado(): Promise<EstadoEquipo>;
  descargar(m: ModeloIA, o: { conDatos: boolean }): Promise<void>;
  cancelarDescarga(m: ModeloIA): Promise<void>;
  /** Revisa que lo que se bajó sea el modelo de verdad y lo deja listo. */
  terminarDescarga(m: ModeloIA, alRevisar?: (parte: number) => void): Promise<void>;
  /** Trae un modelo que la persona ya tiene. undefined si se devolvió. */
  importar?(alRevisar?: (parte: number) => void): Promise<string | undefined>;
  borrar(archivo: string, o?: { soloPropio?: boolean }): Promise<void>;
  /** Lleva a la persona a dar el permiso para la carpeta compartida. */
  pedirPermiso?(): Promise<boolean>;
  /** Pasa a la carpeta compartida un modelo que solo tenía ElectrIA. */
  compartir?(archivo: string, alRevisar?: (parte: number) => void): Promise<void>;
  encender(archivo: string, o: { gpu: boolean }): Promise<Encendido>;
  apagar(): Promise<void>;
  pedir(p: Peticion, archivo: string, senal?: AbortSignal): Promise<RespuestaModelo>;
  /** Lo último que dijo el motor, para saber qué pasó. */
  registro(): Promise<string>;
}

/** El motor se cerró. `sinMemoria`: lo cerró Android para liberar memoria. */
export class MotorApagado extends Error {
  constructor(readonly sinMemoria: boolean) { super(sinMemoria ? 'El celular se quedó sin memoria para el modelo. Cierra otras aplicaciones o escoge un modelo más liviano.' : 'El motor de la IA se cerró.'); }
}

/** Otra app del celular está respondiendo con su modelo, y los dos no caben en la memoria. */
export class MotorOcupado extends Error {}

const SALUDO: Peticion = { messages: [{ role: 'user', content: 'Responde solo con esta palabra: listo' }], max_tokens: 12, temperature: 0 };
const CLAVE = 'electria-ia-sin-gpu';
const lista = (): string[] => { try { return JSON.parse(localStorage.getItem(CLAVE) ?? '[]') as string[]; } catch { return []; } };
/** Los modelos que en este equipo no corren bien en el chip gráfico, con la versión del motor: con uno nuevo se vuelve a probar. */
export const sinGpu = (llave: string) => lista().includes(llave);
export function marcarSinGpu(llave: string, no = true): void { try { localStorage.setItem(CLAVE, JSON.stringify(no ? [...new Set([...lista(), llave])] : lista().filter((x) => x !== llave))); } catch { /* se vuelve a probar */ } }

export interface MotorListo extends Motor { archivo: string; encendido: Encendido }

/** Enciende un modelo y lo deja listo para preguntar. El chip gráfico es varias veces más rápido, pero su controlador lo hace cada fabricante: se prueba con
 * un saludo y, si se cae o responde cosas sin sentido, se sigue con el procesador y no se vuelve a intentar. Si el motor se cierra a mitad de una pregunta, se
 * enciende otra vez y se repite; si se vuelve a cerrar en el chip gráfico, pasa al procesador. */
export async function encender(e: Equipo, archivo: string, version: string): Promise<MotorListo> {
  const llave = `${version}/${archivo}`;
  const probar = async (gpu: boolean): Promise<Encendido> => {
    const r = await e.encender(archivo, { gpu });
    if (r.gpu && !/listo/i.test((await e.pedir(SALUDO, archivo)).texto)) throw new Error('el chip gráfico respondió mal');
    return r;
  };
  const arrancar = async (): Promise<Encendido> => {
    if (sinGpu(llave)) return probar(false);
    try { return await probar(true); } catch (x) {
      // Ninguna de las dos es culpa del chip gráfico.
      if (x instanceof MotorOcupado || (x instanceof MotorApagado && x.sinMemoria)) throw x;
      const r = await probar(false);
      marcarSinGpu(llave);
      return r;
    }
  };
  const listo: MotorListo = {
    archivo, encendido: await arrancar(),
    async pedir(p, o) {
      for (let caidas = 0; ; ) {
        try { return await e.pedir(p, archivo, o?.senal); } catch (x) {
          if (!(x instanceof MotorApagado) || o?.senal?.aborted || caidas === 2) throw x;
          caidas++;
          if (caidas === 2) { if (x.sinMemoria || !listo.encendido.gpu) throw x; marcarSinGpu(llave); }
          listo.encendido = await arrancar();
        }
      }
    }
  };
  return listo;
}
