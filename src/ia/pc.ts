import type { Descarga, Equipo } from './equipo';
import { MODELOS, type ModeloIA } from './modelos';
import { leerRespuesta, type Peticion } from './motor';

/** La IA en el PC: Ollama, un programa gratis que corre modelos y escucha solo en este computador (electron/ia.cjs habla con él). Usa los mismos archivos
 * que el celular, que Ollama baja de Hugging Face. */

export interface PuenteIA {
  estado(): Promise<{ ollama: boolean; ram: number; modelos: { nombre: string; bytes: number }[]; descargas: { nombre: string; bajados: number; total: number; falla?: string }[] }>;
  descargar(nombre: string): Promise<void>;
  cancelar(nombre: string): Promise<void>;
  borrar(nombre: string): Promise<void>;
  pedir(cuerpo: string, id: number): Promise<string>;
  parar(id: number): Promise<void>;
}

/** Como lo llama Ollama: el repositorio y la variante de su archivo. */
export const nombreOllama = (m: ModeloIA) => `hf.co/${m.repo}:${/-([^-]+)\.gguf$/.exec(m.archivo)![1]}`;
const GB = 1e9;

/** El pedido en el formato propio de Ollama. El que imita a OpenAI no deja decir cuánto contexto se usa, y con el que trae no caben las herramientas. */
export function cuerpoOllama(p: Peticion, model: string) {
  const nombres = new Map(p.messages.flatMap((m) => (m.role === 'assistant' ? (m.tool_calls ?? []).map((c) => [c.id, c.function.name] as const) : [])));
  return {
    model, stream: false, think: false, keep_alive: '10m', options: { temperature: p.temperature ?? 0.1, num_predict: p.max_tokens ?? 400, num_ctx: 8192 },
    ...(p.tools && p.tool_choice !== 'none' ? { tools: p.tools } : {}), ...(p.response_format ? { format: p.response_format.json_schema.schema } : {}),
    messages: p.messages.map((m) => (m.role === 'tool' ? { role: 'tool', content: m.content, tool_name: nombres.get(m.tool_call_id) } : m.role === 'assistant' && m.tool_calls ? { role: 'assistant', content: m.content, tool_calls: m.tool_calls.map((c) => ({ function: { name: c.function.name, arguments: argumentos(c.function.arguments) } })) } : { role: m.role, content: m.content }))
  };
}
const argumentos = (t: string): unknown => { try { return JSON.parse(t); } catch { return {}; } };
/** Su respuesta, con la forma que lee el resto de la app. Los tiempos vienen en nanosegundos. */
export function leerOllama(texto: string) {
  const r = JSON.parse(texto) as { error?: string; message?: { content?: string }; prompt_eval_count?: number; eval_count?: number; prompt_eval_duration?: number; eval_duration?: number };
  return leerRespuesta({ ...(r.error ? { error: r.error } : {}), choices: [{ message: r.message }], timings: { prompt_n: r.prompt_eval_count, predicted_n: r.eval_count, prompt_ms: (r.prompt_eval_duration ?? 0) / 1e6, predicted_ms: (r.eval_duration ?? 0) / 1e6 } });
}

export function equipoPC(ia: PuenteIA): Equipo {
  let pedidos = 0;
  const archivoDe = (nombre: string) => MODELOS.find((m) => nombreOllama(m).toLowerCase() === nombre.toLowerCase())?.archivo ?? nombre;
  const nombreDe = (archivo: string) => { const m = MODELOS.find((x) => x.archivo === archivo); return m ? nombreOllama(m) : archivo; };
  return {
    tipo: 'pc',
    async estado() {
      const e = await ia.estado();
      return {
        sirve: e.ollama, ...(e.ollama ? {} : { motivo: 'Para usarlo en el PC instala Ollama, que es gratis (ollama.com), ábrelo y vuelve a entrar aquí.' }), ram_GB: e.ram / GB,
        modelos: e.modelos.map((m) => ({ archivo: archivoDe(m.nombre), bytes: m.bytes })),
        descargas: e.descargas.map((d): Descarga => ({ archivo: archivoDe(d.nombre), bajados: d.bajados, estado: d.falla ? 'falló' : 'bajando', ...(d.falla ? { motivo: d.falla } : {}) }))
      };
    },
    descargar: (m) => ia.descargar(nombreOllama(m)),
    cancelarDescarga: (m) => ia.cancelar(nombreOllama(m)),
    // Ollama revisa la huella de lo que baja y solo entonces lo muestra en su lista.
    terminarDescarga: () => Promise.resolve(),
    borrar: (archivo) => ia.borrar(nombreDe(archivo)),
    async encender(archivo) {
      const t0 = Date.now();
      // Una palabra basta para que lo cargue en memoria.
      leerOllama(await ia.pedir(JSON.stringify(cuerpoOllama({ messages: [{ role: 'user', content: 'Hola' }], max_tokens: 1 }, nombreDe(archivo))), ++pedidos));
      return { gpu: null, segundos: (Date.now() - t0) / 1000 };
    },
    apagar: () => Promise.resolve(),
    async pedir(p, archivo, senal) {
      senal?.throwIfAborted();
      const id = ++pedidos, parar = () => { void ia.parar(id); };
      senal?.addEventListener('abort', parar);
      try { return leerOllama(await ia.pedir(JSON.stringify(cuerpoOllama(p, nombreDe(archivo))), id)); }
      catch (x) { senal?.throwIfAborted(); throw x; }
      finally { senal?.removeEventListener('abort', parar); }
    },
    registro: () => Promise.resolve('')
  };
}
