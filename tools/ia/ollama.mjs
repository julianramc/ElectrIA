#!/usr/bin/env node
// Prueba el lado del PC con un Ollama de verdad: baja un modelo pequeño, le pide usar una herramienta y le hace una pregunta completa al ingeniero junior.
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { crearIA } = createRequire(import.meta.url)('../../electron/ia.cjs'), puente = crearIA(), NOMBRE = 'hf.co/unsloth/Qwen3.5-0.8B-GGUF:Q4_0';
const exigir = (si, t) => { if (!si) throw new Error(`FALLÓ: ${t}`); console.log(`✓ ${t}`); };
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const [{ equipoPC }, { encender }, { preguntar }, { crearBuscador }, { cargarRetie }] = await Promise.all(['/src/ia/pc.ts', '/src/ia/equipo.ts', '/src/ia/junior.ts', '/src/consulta/buscador.ts', '/src/data/retie/index.ts'].map((m) => vite.ssrLoadModule(m)));
  const equipo = equipoPC(puente);
  exigir((await equipo.estado()).sirve, 'Ollama está encendido');
  await puente.descargar(NOMBRE);
  for (let visto = false; ;) {
    await new Promise((r) => { setTimeout(r, 1000); });
    const e = await puente.estado(), d = e.descargas[0];
    if (d?.falla) throw new Error(d.falla);
    if (d?.total && !visto) { visto = true; console.log(`bajando ${d.bajados} de ${d.total}`); }
    if (!d) { exigir(e.modelos.some((m) => m.nombre.toLowerCase() === NOMBRE.toLowerCase()), `quedó en su lista: ${e.modelos.map((m) => m.nombre)}`); break; }
  }
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const motor = await encender(equipo, NOMBRE, 'prueba');
  console.log(motor.encendido);
  const tools = [{ type: 'function', function: { name: 'clima', description: 'Clima de una ciudad', parameters: { type: 'object', properties: { ciudad: { type: 'string' } }, required: ['ciudad'] } } }];
  const r = await motor.pedir({ messages: [{ role: 'user', content: '¿Qué clima hace en Medellín? Usa la herramienta clima.' }], tools });
  exigir(r.llamadas[0]?.nombre === 'clima' && /medell/i.test(r.llamadas[0].argumentos), `usa herramientas: ${JSON.stringify(r)}`);
  const forma = await motor.pedir({ messages: [{ role: 'user', content: 'Responde sí en JSON' }], response_format: { type: 'json_schema', json_schema: { name: 'x', strict: true, schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] } } } });
  exigir(typeof JSON.parse(forma.texto).ok === 'boolean', 'respeta la forma pedida');
  const buscador = crearBuscador(await cargarRetie()), t = await preguntar('¿La ducha eléctrica necesita un circuito para ella sola?', { cambios: [], buscador: async () => buscador }, [], motor);
  exigir(t.texto.length > 10, `responde: ${t.texto} ${JSON.stringify(t.tiempos)}`);
} finally { await vite.close(); }
