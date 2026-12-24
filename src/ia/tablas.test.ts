import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Buscador } from '../consulta/buscador';
import { armarBuscador } from '../consulta/cargar';
import { leerPedido } from '../consulta/leerPedido';
import { llano } from '../consulta/raiz';
import type { Sesion } from './herramienta';
import { contestarSinModelo } from './tablas';

interface Caso { id: string; grupo: string; pregunta: string; espera: { claves?: string[] } }
let buscador: Buscador;
beforeAll(async () => { buscador = await armarBuscador(); });
const contestar = async (q: string) => (leerPedido(q) ? undefined : (await contestarSinModelo(q, { cambios: [], buscador: async () => buscador } as Sesion))?.texto);

describe('lo que la app contesta sin el modelo', () => {
  it('de las preguntas de tabla de los dos bancos, contesta casi todas y ninguna mal', async () => {
    const casos: Caso[] = ['practica', 'examen2'].flatMap((f) => JSON.parse(readFileSync(`tools/ia/${f}.json`, 'utf8')).casos).filter((c: Caso) => c.grupo === 'tabla'), mal: string[] = [];
    let bien = 0;
    for (const c of casos) {
      const t = await contestar(c.pregunta);
      if (!t) continue;
      if (c.espera.claves!.every((k) => new RegExp(k).test(llano(t)))) bien++; else mal.push(`${c.id} «${c.pregunta}» » ${t}`);
    }
    expect(mal).toEqual([]);
    expect(bien / casos.length).toBeGreaterThan(0.95);
  }, 60000);

  it('sin todos los datos solo contesta si el buscador trae el mismo artículo', async () => {
    for (const q of ['¿Qué debo evitar cerca de partes energizadas?', '¿Hay que poner muro si el tubo está en una pared?', '¿Qué tan fuerte puede ser el campo eléctrico en el trabajo?', '¿Qué frecuencia mínima debe tener el equipo para medir la tierra?', '¿Cómo se marca el camino y la profundidad del cable enterrado?']) expect(await contestar(q), q).toBeUndefined();
    expect(await contestar('¿de qué color son los cables de cada fase?')).toMatch(/^Depende/);
  });

  it('si no se dice cuál va arriba, contesta con la de mayor tensión y avisa que al revés no se puede', async () => {
    expect(await contestar('¿Cuál es la separación vertical mínima entre conductores de 48 kV y de 452 V en el mismo poste?')).toMatch(/^0,804 m.* Al revés, con la de menor tensión arriba, no está permitido/);
    expect(await contestar('En el mismo poste, 452 V arriba y 48 kV abajo, ¿a qué distancia vertical van?')).toMatch(/^No se permite/);
  });

  it('no confunde los miliamperios con miles de voltios ni busca en alterna lo que solo está en continua', async () => {
    expect(await contestar('¿Qué porcentaje de las mujeres se protege con un disparo de 10 miliamperios?')).toMatch(/60 %/);
    expect(await contestar('¿Cuál es el límite de aproximación con una parte móvil expuesta a 620 kV?')).toMatch(/8,0 m.*corriente continua|corriente continua.*8,0 m/);
  });
});
