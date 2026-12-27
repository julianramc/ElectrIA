#!/usr/bin/env node
// Escribe, para cada párrafo del RETIE, las preguntas que contesta, dichas como las diría alguien en la obra. El buscador de la app las usa para encontrar el
// párrafo aunque la persona no use las palabras de la norma. Corre una vez, con un modelo encendido: en el celular no se genera nada.
//   node tools/ia/preguntas.mjs --url http://127.0.0.1:8080 --parte 1/16 > parte.txt
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const arg = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const url = arg('url', 'http://127.0.0.1:8080'), [parte, partes] = arg('parte', '1/1').split('/').map(Number), limite = Number(arg('limite', 1e9));
const CUANTAS = 6;
const SISTEMA = `Ayudas a armar el buscador de una app para electricistas e ingenieros electricistas de Colombia. Te doy un párrafo del RETIE, el reglamento de instalaciones eléctricas.
Escribe ${CUANTAS} preguntas distintas que ese párrafo contesta, como las haría alguien en la obra que no conoce el reglamento.
- Cada pregunta se entiende sola: nombra la cosa de la que habla (el poste, el tablero, la ducha), sin decir «este párrafo», «el artículo» ni «el reglamento».
- Usa palabras de todos los días y no las del párrafo: breaker, taco, toma, suiche, polo a tierra, cuchilla, contador, varilla, corrientazo, bombillo, tubo, caja, planta, trafo, línea, cable pelado.
- Pregunta por los datos y las obligaciones del párrafo: cuánto, a qué distancia, cada cuánto, si se puede, quién, de qué material, qué pasa si.
- Cortas, de 5 a 15 palabras. Cambia la forma de una a otra.
Responde solo con el JSON.`;
const esquema = { type: 'object', properties: { preguntas: { type: 'array', items: { type: 'string', maxLength: 140 }, minItems: CUANTAS, maxItems: CUANTAS } }, required: ['preguntas'], additionalProperties: false };

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const salida = [];
try {
  const [{ cargarRetie }, { partirEnPasajes }] = await Promise.all(['/src/data/retie/index.ts', '/src/consulta/buscador.ts'].map((m) => vite.ssrLoadModule(m)));
  const utiles = (await cargarRetie()).filter((a) => a.texto.length), pasajes = partirEnPasajes(utiles);
  // El Libro 2 es para quien fabrica y certifica productos, y los títulos sueltos no contestan nada.
  const van = pasajes.map((p, i) => ({ ...p, i, a: utiles[p.de] })).filter((p) => p.a.libro !== 2 && p.a.tipo !== 'anexo' && p.texto.length > 90).filter((_, i) => i % partes === parte - 1).slice(0, limite);
  const t0 = Date.now();
  for (const p of van) {
    const texto = `Tema: ${p.a.titulo}\nPárrafo: ${p.texto.slice(0, 1600)}`;
    try {
      const r = await fetch(`${url}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(300000), body: JSON.stringify({
        messages: [{ role: 'system', content: SISTEMA }, { role: 'user', content: texto }], temperature: 0.8, top_p: 0.95, max_tokens: 330, cache_prompt: true, chat_template_kwargs: { enable_thinking: false },
        response_format: { type: 'json_schema', json_schema: { name: 'preguntas', strict: true, schema: esquema } } }) });
      salida.push([p.i, JSON.parse((await r.json()).choices[0].message.content).preguntas]);
    } catch (e) { console.error(`✗ ${p.i} ${e.message}`); }
    if (salida.length % 25 === 1) console.error(`${salida.length}/${van.length} ${((Date.now() - t0) / 1000 / salida.length).toFixed(1)} s cada uno · ${JSON.stringify(salida.at(-1)[1])}`);
  }
} finally { await vite.close(); }
// Va comprimido al registro del trabajo, en renglones cortos.
const datos = gzipSync(JSON.stringify(salida)).toString('base64');
for (let i = 0; i < datos.length; i += 4000) console.log(`@@${datos.slice(i, i + 4000)}`);
console.log(`@@FIN ${salida.length} de ${salida.length}`);
