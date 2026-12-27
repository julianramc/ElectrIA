import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const { crearIA, OLLAMA } = createRequire(import.meta.url)('../electron/ia.cjs') as { crearIA(red?: typeof fetch): Record<string, (...a: unknown[]) => Promise<unknown>>; OLLAMA: string };

/** Un Ollama de mentira, para probar lo que hace el proceso principal con la red. */
let servidor: Server, base: string;
const visto: { ruta: string; metodo: string; cuerpo: string }[] = [];
beforeAll(async () => {
  servidor = createServer((q, r) => {
    let cuerpo = '';
    q.on('data', (d) => { cuerpo += d; }).on('end', () => {
      visto.push({ ruta: q.url!, metodo: q.method!, cuerpo });
      if (q.url === '/api/tags') r.end(JSON.stringify({ models: [{ name: 'hf.co/a/b:Q4_0', size: 5 }] }));
      else if (q.url === '/api/pull') { r.write('{"status":"pulling","digest":"x","total":10,"completed":4}\n{"status":"pulling","dig'); setTimeout(() => r.end(/malo/.test(cuerpo) ? 'est":"x","total":10,"completed":5}\n{"error":"no existe"}\n' : 'est":"x","total":10,"completed":10}\n{"status":"success"}\n'), 60); }
      else if (q.url === '/api/chat' && /lento/.test(cuerpo)) setTimeout(() => r.end('{}'), 5000);
      else r.end('{"message":{"content":"hola"}}');
    });
  });
  await new Promise<void>((si) => { servidor.listen(0, '127.0.0.1', si); });
  base = `http://127.0.0.1:${(servidor.address() as { port: number }).port}`;
});
afterAll(() => { servidor.closeAllConnections(); servidor.close(); });
const ia = () => crearIA(((u: string, o?: RequestInit) => fetch(u.replace(OLLAMA, base), o)) as typeof fetch);
const espera = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

describe('la IA del PC', () => {
  it('solo habla con este computador', () => { expect(OLLAMA).toBe('http://127.0.0.1:11434'); });
  it('dice si Ollama está y qué modelos tiene', async () => {
    expect(await ia().estado()).toMatchObject({ ollama: true, modelos: [{ nombre: 'hf.co/a/b:Q4_0', bytes: 5 }] });
    expect(await crearIA((() => Promise.reject(new Error('apagado'))) as typeof fetch).estado()).toMatchObject({ ollama: false, modelos: [] });
  });
  it('baja un modelo, cuenta cómo va y dice si falla', async () => {
    const x = ia();
    await x.descargar('hf.co/a/b:Q4_0');
    await espera(30);
    expect(await x.estado()).toMatchObject({ descargas: [{ bajados: 4, total: 10 }] });
    await espera(80);
    expect(await x.estado()).toMatchObject({ descargas: [] });
    await x.descargar('malo');
    await espera(120);
    expect(await x.estado()).toMatchObject({ descargas: [{ nombre: 'malo', falla: 'no existe' }] });
    await x.cancelar('malo');
    expect(await x.estado()).toMatchObject({ descargas: [] });
  });
  it('pregunta, y parar corta de verdad', async () => {
    const x = ia();
    expect(await x.pedir('{"model":"m","messages":[]}', 1)).toBe('{"message":{"content":"hola"}}');
    const p = x.pedir('{"model":"lento"}', 2);
    await espera(20);
    await x.parar(2);
    await expect(p).rejects.toThrow(/abort/i);
  });
  it('rechaza lo que no tiene forma de pedido', async () => {
    const antes = visto.length, x = ia();
    await expect(x.borrar('../../etc')).rejects.toThrow('Refused');
    await expect(x.descargar({})).rejects.toThrow('Refused');
    await expect(x.pedir('{"model":"a b"}', 1)).rejects.toThrow('Refused');
    await expect(x.pedir('x'.repeat(3e6), 1)).rejects.toThrow('Refused');
    expect(visto.length).toBe(antes);
  });
});
