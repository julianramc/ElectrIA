/** Un modelo de lenguaje, esté donde esté: llama.cpp dentro del celular, Ollama en el PC o un servidor en las pruebas. Todos hablan el mismo
 * formato (el de «chat/completions»), así que lo que se mide en GitHub es lo mismo que corre en el celular. */

export interface Llamada { id: string; nombre: string; /** Lo que escribió el modelo, sin revisar. */ argumentos: string }
export type Mensaje =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface EsquemaHerramienta { type: 'function'; function: { name: string; description: string; parameters: Record<string, unknown> } }

export interface Peticion {
  messages: Mensaje[];
  tools?: EsquemaHerramienta[];
  tool_choice?: 'auto' | 'required' | 'none';
  /** Obliga la forma de la respuesta. */
  response_format?: { type: 'json_schema'; json_schema: { name: string; strict: true; schema: Record<string, unknown> } };
  max_tokens?: number;
  temperature?: number;
}

export interface RespuestaModelo {
  texto: string;
  llamadas: Llamada[];
  /** Cuánto tardó, si el motor lo dice: fichas leídas y escritas, y su velocidad. */
  tiempos?: { leidas: number; escritas: number; leer_s: number; escribir_s: number };
}

export interface Motor {
  pedir(p: Peticion, o?: { senal?: AbortSignal; alEscribir?: (trozo: string) => void }): Promise<RespuestaModelo>;
}

/** Lo que se le manda al servidor. El razonamiento en voz alta va apagado: en un celular son muchos segundos y las herramientas ya hacen lo difícil. */
export const cuerpoDe = (p: Peticion, modelo?: string) => ({
  ...(modelo ? { model: modelo } : {}), temperature: 0.1, max_tokens: 400, ...p,
  reasoning_effort: 'none', chat_template_kwargs: { enable_thinking: false }, cache_prompt: true, stream: false
});

interface Eleccion { message?: { content?: string | null; tool_calls?: { id?: string; function?: { name?: string; arguments?: unknown } }[] } }
interface Cruda { choices?: Eleccion[]; error?: { message?: string } | string; timings?: { prompt_n?: number; predicted_n?: number; prompt_ms?: number; predicted_ms?: number } }

/** El modelo contestó algo que el motor no pudo leer. Con otro intento suele salir bien. */
export class RespuestaMala extends Error {}

/** Lee la respuesta del servidor. Algunos modelos dejan sus marcas de pensamiento aunque esté apagado: no se muestran. */
export function leerRespuesta(cruda: unknown): RespuestaModelo {
  const r = cruda as Cruda;
  if (r.error) throw new RespuestaMala(typeof r.error === 'string' ? r.error : r.error.message ?? 'El modelo respondió con un error.');
  const m = r.choices?.[0]?.message;
  if (!m) throw new RespuestaMala('El modelo no respondió.');
  const t = r.timings;
  return {
    texto: (m.content ?? '').replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim(),
    llamadas: (m.tool_calls ?? []).filter((c) => c.function?.name).map((c, i) => ({ id: c.id || `llamada-${i}`, nombre: c.function!.name!, argumentos: typeof c.function!.arguments === 'string' ? c.function!.arguments : JSON.stringify(c.function!.arguments ?? {}) })),
    ...(t?.prompt_ms !== undefined && t.predicted_ms !== undefined ? { tiempos: { leidas: t.prompt_n ?? 0, escritas: t.predicted_n ?? 0, leer_s: t.prompt_ms / 1000, escribir_s: t.predicted_ms / 1000 } } : {})
  };
}
