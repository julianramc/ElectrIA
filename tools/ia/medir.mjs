#!/usr/bin/env node
// Mide al ingeniero junior con un modelo que ya está corriendo: npm run ia:medir -- --url http://127.0.0.1:8080 --nombre gemma
//   --banco examen|banco|ajuste   examen es el que nunca se mira para ajustar   --grupo norma,calculo   solo esos grupos
//   --parte 1/3   una de cada tres preguntas, para repartir el trabajo  --salida carpeta        deja el informe y los datos ahí
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { calificarCaso, informe } from './calificar.mjs';

const arg = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const url = arg('url', 'http://127.0.0.1:8080'), nombre = arg('nombre', 'modelo'), grupos = arg('grupo')?.split(','), [parte, partes] = arg('parte', '1/1').split('/').map(Number), salida = arg('salida');
const banco = JSON.parse(readFileSync(new URL(`./${arg('banco', 'examen')}.json`, import.meta.url), 'utf8'));
const casos = banco.casos.filter((c) => !grupos || grupos.includes(c.grupo)).filter((_, i) => i % partes === parte - 1);

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const filas = [];
try {
  const cargar = (m) => vite.ssrLoadModule(m);
  const [{ preguntar }, { armarBuscador }, { usarDiccionario }, { viviendaEjemplo }, { cuerpoDe, leerRespuesta }] = await Promise.all(
    ['/src/ia/junior.ts', '/src/consulta/cargar.ts', '/src/idioma/index.ts', '/src/data/viviendaEjemplo.ts', '/src/ia/motor.ts'].map(cargar));
  usarDiccionario(JSON.parse(readFileSync('src/idioma/es.json', 'utf8')));
  const buscador = await armarBuscador();
  // Con --pensar el modelo razona antes de contestar: algunos solo así usan las herramientas. La app no lo hace, por la espera.
  const cuerpo = (p) => { const c = cuerpoDe(p, arg('modelo')); return arg('pensar') ? { ...c, reasoning_effort: undefined, chat_template_kwargs: { enable_thinking: true }, max_tokens: c.max_tokens + 3000 } : c; };
  const motor = {
    async pedir(p, o) {
      const r = await fetch(`${url}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo(p)), signal: AbortSignal.any([AbortSignal.timeout(600000), ...(o?.senal ? [o.senal] : [])]) });
      return leerRespuesta(await r.json());
    }
  };
  for (const caso of casos) {
    const sesion = { proyecto: viviendaEjemplo(), cambios: [], buscador: async () => buscador }, turnos = [], t0 = Date.now();
    let turno, mal;
    try {
      for (const q of caso.antes ?? []) turnos.push(await preguntar(q, sesion, turnos, motor));
      turno = await preguntar(caso.pregunta, sesion, turnos, motor);
      mal = calificarCaso(caso, turno, sesion.borrador);
    } catch (e) { mal = [`falló: ${e.message}`]; turno = { texto: '', agentes: [], pasos: [], muestras: [], quitadas: [], correcciones: 0 }; }
    const segundos = (Date.now() - t0) / 1000;
    filas.push({ id: caso.id, grupo: caso.grupo, pregunta: caso.pregunta, mal, segundos, texto: turno.texto, agentes: turno.agentes, correcciones: turno.correcciones, quitadas: turno.quitadas, tiempos: turno.tiempos, pasos: turno.pasos.map((p) => ({ herramienta: p.herramienta, datos: p.datos, error: !!p.hecho.error, dijo: p.hecho.paraModelo.slice(0, 300) })) });
    console.log(`${mal.length ? '✗' : '✓'} ${caso.id} ${segundos.toFixed(1)} s [${turno.agentes.join(',')}] ${caso.pregunta}${mal.length ? `\n    ${mal.join('\n    ')}\n    · ${turno.pasos.map((p) => `${p.herramienta} ${JSON.stringify(p.datos)}${p.hecho.error ? ` ERROR ${p.hecho.paraModelo.slice(0, 160)}` : ''}`).join('\n    · ')}` : ''}\n    » ${turno.texto.replace(/\n/g, ' ').slice(0, 300)}`);
  }
} finally { await vite.close(); }
console.log(`\n${informe(nombre, filas)}`);
if (salida) {
  mkdirSync(salida, { recursive: true });
  writeFileSync(`${salida}/${nombre}-${parte}.json`, JSON.stringify({ nombre, filas }, null, 1));
}
