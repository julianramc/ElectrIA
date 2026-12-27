#!/usr/bin/env node
// Mide cuántas preguntas del banco citan el numeral correcto con el buscador de la app: npm run normas:medir
//   --ajuste  usa las preguntas con que se ajusta el buscador        --todo  muestra también las que acertó
//   --examen  usa las de obra, que no se han usado para entrenar ni ajustar: es la nota que dice la verdad
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { calificar, resumen, revisarBanco } from './calificar.mjs';

const banco = JSON.parse(readFileSync(new URL(process.argv.includes('--ajuste') ? './ajuste.json' : process.argv.includes('--examen') ? './examen.json' : './banco.json', import.meta.url), 'utf8'));
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  // El mismo que usa la app, con lo que aprendió (tools/ia/entrenar.mjs).
  const { armarBuscador } = await vite.ssrLoadModule('/src/consulta/cargar.ts');
  const buscador = await armarBuscador();
  const texto = (n) => buscador.articulos.filter((a) => a.numeral === n).flatMap((a) => a.texto.map((t) => t.texto)).join('\n') || null;
  const problemas = revisarBanco(banco, texto);
  if (problemas.length) throw new Error(`El banco no coincide con la norma cargada:\n${problemas.join('\n')}`);
  const nota = calificar(banco, (pregunta) => { const h = buscador.buscar(pregunta, 10); return { numerales: h.map((x) => x.articulo.numeral), seguro: h[0]?.seguro ?? false, pasaje: h[0] && `${h[0].pasaje}\n${h[0].ademas?.pasaje ?? ''}` }; });
  console.log(resumen(nota, process.argv.includes('--todo')));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await vite.close();
}
