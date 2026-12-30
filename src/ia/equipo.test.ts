// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encender, MotorApagado, MotorOcupado, sinGpu, type Equipo } from './equipo';
import { MODELOS, direccionDe, recomendado } from './modelos';
import type { Peticion } from './motor';
import { cuerpoOllama, equipoPC, leerOllama, nombreOllama, type PuenteIA } from './pc';
import { equipoTelefono } from './telefono';

const pedido: Peticion = { messages: [{ role: 'user', content: 'hola' }] };
/** Un equipo de mentira: `pedir` hace lo que diga la lista, en orden. */
function equipoDe(respuestas: (string | Error)[], alEncender: (gpu: boolean) => { gpu: string | null; segundos: number } = (gpu) => ({ gpu: gpu ? 'Adreno 840' : null, segundos: 1 })) {
  const encendidos: boolean[] = [];
  const e = {
    tipo: 'celular', encendidos,
    encender: (_: string, { gpu }: { gpu: boolean }) => { encendidos.push(gpu); try { return Promise.resolve(alEncender(gpu)); } catch (x) { return Promise.reject(x as Error); } },
    pedir: () => { const r = respuestas.shift() ?? 'listo'; return r instanceof Error ? Promise.reject(r) : Promise.resolve({ texto: r, llamadas: [] }); }
  };
  return e as unknown as Equipo & { encendidos: boolean[] };
}

describe('encender el modelo', () => {
  beforeEach(() => localStorage.clear());

  it('usa el chip gráfico si responde bien', async () => {
    const e = equipoDe(['listo', 'hola']), m = await encender(e, 'x.gguf', 'b1');
    expect(m.encendido.gpu).toBe('Adreno 840');
    expect((await m.pedir(pedido)).texto).toBe('hola');
    expect(e.encendidos).toEqual([true]);
  });

  it('si el chip gráfico responde cosas sin sentido o se cae, sigue con el procesador y lo recuerda', async () => {
    const e = equipoDe(['@@@@']);
    expect((await encender(e, 'x.gguf', 'b1')).encendido.gpu).toBeNull();
    expect(e.encendidos).toEqual([true, false]);
    const cae = equipoDe([], (gpu) => { if (gpu) throw new MotorApagado(false); return { gpu: null, segundos: 1 }; });
    await encender(cae, 'y.gguf', 'b1');
    expect([sinGpu('b1/x.gguf'), sinGpu('b1/y.gguf'), sinGpu('b2/x.gguf')]).toEqual([true, true, false]);
    const otra = equipoDe([]);
    await encender(otra, 'x.gguf', 'b1');
    expect(otra.encendidos).toEqual([false]);
  });

  it('si se cierra a mitad de una pregunta, lo enciende y repite', async () => {
    const e = equipoDe(['listo', new MotorApagado(false), 'listo', 'hola']), m = await encender(e, 'x.gguf', 'b1');
    expect((await m.pedir(pedido)).texto).toBe('hola');
    expect(sinGpu('b1/x.gguf')).toBe(false);
  });

  it('si se vuelve a cerrar en el chip gráfico, termina la pregunta en el procesador', async () => {
    const e = equipoDe(['listo', new MotorApagado(false), 'listo', new MotorApagado(false), 'hola']), m = await encender(e, 'x.gguf', 'b1');
    expect((await m.pedir(pedido)).texto).toBe('hola');
    expect(m.encendido.gpu).toBeNull();
    expect(e.encendidos).toEqual([true, true, false]);
  });

  it('sin memoria no insiste: lo dice', async () => {
    const e = equipoDe(['listo', new MotorApagado(true), 'listo', new MotorApagado(true)]), m = await encender(e, 'x.gguf', 'b1');
    await expect(m.pedir(pedido)).rejects.toThrow(/sin memoria/);
    expect(sinGpu('b1/x.gguf')).toBe(false);
  });

  it('si otra app está usando la IA lo dice, sin culpar al chip gráfico', async () => {
    const e = equipoDe([], () => { throw new MotorOcupado('Otra app está usando la IA'); });
    await expect(encender(e, 'x.gguf', 'b1')).rejects.toThrow(/Otra app/);
    expect(e.encendidos).toEqual([true]);
    expect(sinGpu('b1/x.gguf')).toBe(false);
  });
});

describe('los modelos que se ofrecen', () => {
  it('se bajan de una revisión fija y con su huella', () => {
    for (const m of MODELOS) {
      expect(direccionDe(m)).toMatch(/^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[0-9a-f]{40}\/[\w.-]+\.gguf$/);
      expect(m.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(m.bytes).toBeGreaterThan(5e8);
      expect(m.licencia).toBe('Apache-2.0');
    }
  });
  it('según la memoria del equipo', () => {
    expect([11.4, 7.6, 3.7].map((g) => recomendado(g)?.ram_GB)).toEqual([MODELOS[0].ram_GB, MODELOS[MODELOS.length - 1].ram_GB, undefined]);
  });
});

describe('el celular', () => {
  it('separa lo que se usa, lo que sobra y lo que quedó a medias', async () => {
    const [grande, chico] = MODELOS, compartida = { existe: true, permiso: true, carpeta: 'ModelosIA' };
    const estado = () => Promise.resolve({ motor: true, ram: 12e9, ramLibre: 5e9, espacio: 9e9, celular: 'x', procesador: 'y', descargas: [], compartida, modelos: [
      { archivo: grande.archivo, bytes: grande.bytes, compartido: true }, { archivo: grande.archivo, bytes: grande.bytes, compartido: false, repetido: true },
      { archivo: chico.archivo, bytes: 1e9, compartido: true }, { archivo: 'mio.gguf', bytes: 5, compartido: false }] });
    expect(await equipoTelefono({ estado } as never).estado()).toMatchObject({
      modelos: [{ archivo: grande.archivo, compartido: true }, { archivo: 'mio.gguf' }], sobran: [{ archivo: grande.archivo, bytes: grande.bytes }], incompletos: [chico.archivo], compartida });
  });

  it('le habla al motor y traduce lo que falla', async () => {
    const pedir = vi.fn(({ cuerpo }: { cuerpo: string }) => Promise.resolve({ estado: 200, cuerpo: JSON.stringify({ choices: [{ message: { content: `<think>x</think>${JSON.parse(cuerpo).messages[0].content}!` } }] }) })), cancelar = vi.fn(() => Promise.resolve());
    const e = equipoTelefono({ pedir, cancelar } as never);
    expect((await e.pedir(pedido, 'x.gguf')).texto).toBe('hola!');
    pedir.mockRejectedValueOnce(Object.assign(new Error('El motor se cerró'), { code: 'SIN_MEMORIA' }));
    await expect(e.pedir(pedido, 'x.gguf')).rejects.toBeInstanceOf(MotorApagado);
    const c = new AbortController();
    pedir.mockImplementationOnce(() => new Promise((_, no) => { c.signal.addEventListener('abort', () => no(new Error('cortado'))); }));
    const p = e.pedir(pedido, 'x.gguf', c.signal);
    c.abort();
    await expect(p).rejects.toThrow(/abort/i);
    expect(cancelar).toHaveBeenCalledTimes(1);
  });
});

describe('el PC, con Ollama', () => {
  it('pide los mismos archivos que el celular', () => {
    expect(MODELOS.map(nombreOllama).every((n) => /^hf\.co\/[\w.-]+\/[\w.-]+:[\w.]+$/.test(n))).toBe(true);
  });
  it('traduce el pedido y la respuesta', () => {
    const c = cuerpoOllama({
      messages: [{ role: 'user', content: 'x' }, { role: 'assistant', content: '', tool_calls: [{ id: 'a', type: 'function', function: { name: 'cuenta', arguments: '{"expresion":"2+2"}' } }] }, { role: 'tool', tool_call_id: 'a', content: '4' }], max_tokens: 30
    }, 'm');
    expect(c).toMatchObject({ model: 'm', stream: false, think: false, options: { num_predict: 30, num_ctx: 8192 } });
    expect(c.messages.slice(1)).toEqual([{ role: 'assistant', content: '', tool_calls: [{ function: { name: 'cuenta', arguments: { expresion: '2+2' } } }] }, { role: 'tool', content: '4', tool_name: 'cuenta' }]);
    expect(leerOllama(JSON.stringify({ message: { content: '', tool_calls: [{ function: { name: 'cuenta', arguments: { expresion: '2+2' } } }] }, prompt_eval_count: 10, eval_count: 5, prompt_eval_duration: 1e9, eval_duration: 5e8 })))
      .toMatchObject({ llamadas: [{ nombre: 'cuenta', argumentos: '{"expresion":"2+2"}' }], tiempos: { leidas: 10, escribir_s: 0.5 } });
    expect(() => leerOllama('{"error":"model not found"}')).toThrow('model not found');
  });
  it('sin Ollama dice cómo instalarlo', async () => {
    const e = equipoPC({ estado: () => Promise.resolve({ ollama: false, ram: 16e9, modelos: [], descargas: [] }) } as unknown as PuenteIA);
    expect(await e.estado()).toMatchObject({ sirve: false, motivo: expect.stringContaining('ollama.com') });
  });
});
