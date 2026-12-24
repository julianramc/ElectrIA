import { writeFileSync } from 'node:fs';
import os from 'node:os';
import { it } from 'vitest';
import { disenoFv } from '../../src/calc/fv/proyecto';
import { runCalculations } from '../../src/calc/runs';
import { cargarCiudad } from '../../src/data/radiacion';
import { casaDe } from '../fixtures/vivienda';

/** Meta de la 6.1: recalcular 50 circuitos en menos de 300 ms. Mide el motor solo, sin pantalla, con el perfil Colombia. Un celular de gama
 * media es varias veces más lento que un computador: por eso se mira cuántas veces cabe el resultado en la meta.
 * ESCRIBIR=archivo.lvds guarda el proyecto de 50 circuitos para abrirlo en la app. */
it('recalcular una vivienda grande', async () => {
  const lineas = [`${os.cpus()[0]?.model} · Node ${process.version}`];
  for (const n of [8, 50, 200]) {
    const p = casaDe(n), t: number[] = [];
    runCalculations({ ...p });
    for (let i = 0; i < 9; i++) { const s = performance.now(); runCalculations({ ...p }); t.push(performance.now() - s); }
    t.sort((a, b) => a - b);
    lineas.push(`${String(n).padStart(3)} circuitos: ${t[4].toFixed(1)} ms (el más lento, ${t[8].toFixed(1)} ms)${n === 50 ? ` · cabe ${Math.floor(300 / t[4])} veces en 300 ms` : ''}`);
    if (n === 50 && process.env.ESCRIBIR) writeFileSync(process.env.ESCRIBIR, JSON.stringify(p));
  }
  // Con radiación, cualquier cambio del proyecto vuelve a simular el año: 8.760 horas, dos veces.
  const solar = { ...casaDe(50), radiacion: await cargarCiudad('medellin') }, t: number[] = [];
  for (let i = 0; i < 9; i++) { const s = performance.now(); disenoFv({ ...solar }); t.push(performance.now() - s); }
  t.sort((a, b) => a - b);
  lineas.push(`Año solar: ${t[4].toFixed(1)} ms (el más lento, ${t[8].toFixed(1)} ms)`);
  process.stdout.write(`\n${lineas.join('\n')}\n\n`);
});
