import { MotorApagado, MotorOcupado, type Descarga, type Equipo, type EstadoEquipo } from './equipo';
import { direccionDe, MODELOS } from './modelos';
import { cuerpoDe, leerRespuesta } from './motor';

/** La IA en el celular: android/.../ElectriaIAPlugin.java. */

interface PluginIA {
  estado(): Promise<{ motor: boolean; ram: number; ramLibre: number; espacio: number; celular: string; procesador: string; encendido?: string | null; modelos: { archivo: string; bytes: number; compartido?: boolean; repetido?: boolean }[]; compartida?: EstadoEquipo['compartida']; descargas: (Partial<Descarga> & { archivo: string; estado: Descarga['estado'] })[] }>;
  descargar(o: { archivo: string; url: string; nombre: string; conDatos: boolean }): Promise<void>;
  cancelarDescarga(o: { archivo: string }): Promise<void>;
  terminarDescarga(o: { archivo: string; sha256: string }): Promise<void>;
  importar(): Promise<{ archivo?: string; sha256?: string }>;
  borrar(o: { archivo: string; soloPropio?: boolean }): Promise<void>;
  pedirPermiso(): Promise<{ permiso: boolean }>;
  compartir(o: { archivo: string }): Promise<void>;
  encender(o: { archivo: string; gpu: boolean; contexto: number }): Promise<{ gpu?: string | null; segundos: number }>;
  apagar(): Promise<void>;
  pedir(o: { cuerpo: string }): Promise<{ estado: number; cuerpo: string }>;
  cancelar(): Promise<void>;
  registro(): Promise<{ texto: string }>;
  addListener(evento: 'revisando', f: (x: { leidos: number; total: number }) => void): Promise<{ remove(): Promise<void> }>;
}

/** Fichas de conversación que caben. Los agentes usan cerca de la mitad; más gasta memoria sin servir. */
const CONTEXTO = 8192;
const GB = 1e9;

/** Lo que dijo el plugin, con el nombre que entiende el resto de la app. */
function traducir(x: unknown): unknown {
  const codigo = (x as { code?: string }).code;
  if (codigo === 'OCUPADA') return new MotorOcupado((x as Error).message);
  return codigo === 'APAGADO' || codigo === 'SIN_MEMORIA' ? new MotorApagado(codigo === 'SIN_MEMORIA') : x;
}

export function equipoTelefono(ia: PluginIA): Equipo {
  const revisando = async <T>(alRevisar: ((p: number) => void) | undefined, hacer: () => Promise<T>): Promise<T> => {
    const oye = alRevisar && await ia.addListener('revisando', (x) => alRevisar(x.total ? x.leidos / x.total : 0));
    try { return await hacer(); } finally { await oye?.remove(); }
  };
  return {
    tipo: 'celular',
    async estado() {
      const e = await ia.estado();
      // Un modelo conocido que no pesa lo que debe quedó a medias, por ejemplo al copiarlo con un cable.
      const entero = (m: { archivo: string; bytes: number }) => { const c = MODELOS.find((x) => x.archivo === m.archivo); return !c || c.bytes === m.bytes; };
      const usables = e.modelos.filter((m) => !m.repetido && entero(m));
      return {
        sirve: e.motor, ...(e.motor ? {} : { motivo: 'Este celular no puede correr el motor de la IA: hace falta Android 9 o más nuevo, de 64 bits.' }),
        ram_GB: e.ram / GB, espacio_GB: e.espacio / GB, nombre: [e.celular, e.procesador].filter(Boolean).join(', '), 
        modelos: usables.map(({ archivo, bytes, compartido }) => ({ archivo, bytes, ...(compartido ? { compartido } : {}) })), sobran: e.modelos.filter((m) => m.repetido).map(({ archivo, bytes }) => ({ archivo, bytes })),
        incompletos: e.modelos.filter((m) => !m.repetido && !entero(m) && !usables.some((u) => u.archivo === m.archivo)).map((m) => m.archivo), compartida: e.compartida,
        descargas: e.descargas.map((d) => ({ bajados: 0, ...d }))
      };
    },
    descargar: (m, o) => ia.descargar({ archivo: m.archivo, url: direccionDe(m), nombre: m.nombre, conDatos: o.conDatos }),
    cancelarDescarga: (m) => ia.cancelarDescarga({ archivo: m.archivo }),
    terminarDescarga: (m, alRevisar) => revisando(alRevisar, () => ia.terminarDescarga({ archivo: m.archivo, sha256: m.sha256 })),
    importar: (alRevisar) => revisando(alRevisar, async () => (await ia.importar()).archivo),
    borrar: (archivo, o) => ia.borrar({ archivo, ...o }),
    pedirPermiso: async () => (await ia.pedirPermiso()).permiso,
    compartir: (archivo, alRevisar) => revisando(alRevisar, () => ia.compartir({ archivo })),
    async encender(archivo, { gpu }) {
      try {
        const r = await ia.encender({ archivo, gpu, contexto: CONTEXTO });
        return { gpu: r.gpu ?? null, segundos: r.segundos };
      } catch (x) { throw traducir(x); }
    },
    apagar: () => ia.apagar(),
    async pedir(p, _archivo, senal) {
      senal?.throwIfAborted();
      const parar = () => { void ia.cancelar(); };
      senal?.addEventListener('abort', parar);
      try {
        const r = await ia.pedir({ cuerpo: JSON.stringify(cuerpoDe(p)) });
        return leerRespuesta(JSON.parse(r.cuerpo));
      } catch (x) {
        senal?.throwIfAborted();
        throw traducir(x);
      } finally { senal?.removeEventListener('abort', parar); }
    },
    async registro() { return (await ia.registro()).texto; }
  };
}

let cargado: Promise<Equipo> | undefined;
export const telefono = (): Promise<Equipo> => (cargado ??= import('@capacitor/core').then((c) => equipoTelefono(c.registerPlugin<PluginIA>('ElectriaIA'))));
