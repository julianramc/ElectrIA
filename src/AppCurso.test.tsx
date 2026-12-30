// @vitest-environment jsdom
import './idioma/activar';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from './App';
import { botones, escribe, espera, marca, prepararNavegador, texto, tira, toca, tocaEnLaTira } from './appDePrueba';
import { contenido, LECCIONES } from './aprender/curso';
import { leerProgreso } from './aprender/progreso';
import { setPerfil } from './calc/perfilActivo';
import { viviendaEjemplo } from './data/viviendaEjemplo';
import { migrateProject } from './model/projectMigrate';
import { saveProjectFile } from './model/projectStore';

/** Cada práctica del curso se puede terminar en la app real, haciendo lo que dice cada tarea con lo que señala. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 60000 });

let host: HTMLDivElement, root: Root | undefined;
const agrega = async (tipo: string) => { await toca('Agregar circuito'); await escribe('Qué alimenta', tipo); await toca('Agregar'); };
const cambia = (circuito: string, campo: string, v: string) => async () => { if (!botones(circuito).some((b) => b.getAttribute('aria-expanded') === 'true')) await toca(circuito); await escribe(campo, v); };
const deUna = async (t: string) => { await espera(`«${t}»`, () => botones(t).length > 0); while (botones(t).length) await toca(t); };

const HACER: Record<string, Record<string, () => Promise<void>>> = {
  'c-instalacion': { tomas: cambia('Tomas', 'Salidas', '10'), unifilar: () => toca('Unifilar'), revisar: () => toca('Revisar') },
  'c-potencia': { ducha: cambia('Ducha eléctrica', 'Cada una', '5500'), motor: () => agrega('motor'), fp: cambia('Motor o bomba', 'Factor de potencia', '0,9') },
  'c-circuitos': { cocina: () => agrega('cocina'), ropas: () => agrega('lavanderia'), luces: cambia('Alumbrado', 'Cada una', '12') },
  'c-cable': {
    grande: cambia('Tomas', 'Breaker', '30'), arreglar: () => toca('Que lo escoja la app'),
    tubo: async () => { await toca('Tabla completa'); await toca('Juntar circuitos en una tubería'); for (const x of await losDe120()) await marca(x); await toca('Juntar 5 circuitos'); }
  },
  'c-caida': { largo: cambia('Tomas', 'Largo del cable', '45'), delgado: cambia('Tomas', 'Cable', '12 AWG'), arreglar: async () => { await toca('Revisar'); await toca('Que lo escoja la app'); } },
  'c-demanda': { metodo: () => escribe('Cómo se calcula', 'general'), area: () => escribe('Área construida', '80'), acometida: async () => { await toca('Unifilar'); await toca('Acometida'); } },
  'c-tierra': {
    gfci: () => deUna('Poner GFCI en el toma'), ducha: () => toca('Usar breaker con diferencial de 30 mA'),
    terreno: async () => { await toca('Unifilar'); await toca('Puesta a tierra'); await escribe('Resistividad del terreno', '100'); }, varillas: () => escribe('Cantidad de varillas', '2')
  },
  'c-corto': { tablero: () => toca('Usar breakers de 10 kA en TD-1'), medidor: () => toca('Usar breakers de 25 kA en MEDIDOR'), trafo: async () => { await toca('Datos'); await escribe('Transformador que te alimenta', '25'); } },
  'c-revisar': { rojo: async () => { await deUna('Poner GFCI en el toma'); await deUna('Que lo escoja la app'); }, amarillo: async () => { await toca('Cargas'); await cambia('Aire acondicionado', 'Largo del cable', '16')(); }, memoria: async () => { await toca('Entregar'); await toca('Memoria'); } },
  'c-luces': { guia: async () => { await toca('Alumbrado'); await toca('Cómo se instala'); } },
  'c-equipos': { bomba: () => agrega('motor'), lejos: cambia('Motor o bomba', 'Largo del cable', '45'), guia: () => toca('Cómo se instala') },
  'c-local': { balancear: () => toca('Balancear'), tablero: () => toca('Tablero'), bodega: () => agrega('alumbrado') },
  'c-trafo': { demanda: () => escribe('Demanda', '60'), usar: () => toca('Usar 75 kVA en el proyecto'), red: async () => { await toca('Red aérea'); await toca('Ver un ramal de ejemplo'); } },
  'c-solar': { ciudad: () => escribe('Ciudad', 'Medellín'), barraje: () => escribe('Corriente nominal del barraje', '100'), unifilar: () => toca('Agregar PV-MEDIDOR al unifilar'), ver: () => toca('Unifilar') },
  'c-final': {
    circuitos: async () => { for (const t of ['alumbrado', 'tomas', 'cocina', 'cocina', 'lavanderia', 'ducha', 'aire', 'motor']) await agrega(t); },
    datos: async () => {
      await cambia('Alumbrado', 'Salidas', '12')(); await escribe('Cada una', '15'); await cambia('Ducha eléctrica', 'Cada una', '5500')(); await escribe('Largo del cable', '18'); await cambia('Motor o bomba', 'Largo del cable', '40')();
    },
    red: async () => { await toca('Datos'); await escribe('Transformador que te alimenta', '50'); },
    cumple: () => toca('Revisar'),
    portada: async () => { await toca('Datos'); for (const x of ['Propietario', 'Dirección o lote', 'Quién diseña']) await escribe(x, 'Prueba'); },
    memoria: async () => { await toca('Entregar'); await toca('Memoria'); }
  }
};
async function losDe120(): Promise<string[]> {
  const casillas = () => [...document.querySelectorAll('label')].filter((l) => l.querySelector('input[type=checkbox]')).map((l) => l.textContent!.trim());
  await espera('los circuitos para juntar', () => casillas().some((x) => x.includes('Tomas')));
  return casillas().filter((x) => /Alumbrado|Tomas|Lavadora/.test(x));
}

beforeEach(() => { prepararNavegador(); host = document.body.appendChild(document.createElement('div')); });
afterEach(() => { act(() => root?.unmount()); host.remove(); document.body.innerHTML = ''; vi.unstubAllGlobals(); setPerfil(undefined); });

async function abrirAprender() {
  await act(async () => { root = createRoot(host); root.render(<App />); });
  await espera('el inicio', () => texto().includes('Haz tu primera casa'));
  await act(async () => [...document.querySelectorAll<HTMLElement>('.or-barra button')].find((b) => b.textContent === 'Aprender')!.click());
}
const abrirLeccion = (titulo: string) => act(async () => [...document.querySelectorAll<HTMLElement>('.cu-lecciones button')].find((b) => b.querySelector('b')!.textContent === titulo)!.click());

it.each(LECCIONES.filter((l) => HACER[l.id]))('la práctica de «$titulo» se termina en la app', async (l) => {
  const p = contenido(l).practica!, n = p.tareas.length;
  await abrirAprender();
  await abrirLeccion(l.titulo);
  await toca('Practicar');
  for (const [i, t] of p.tareas.entries()) {
    await espera(`la tarea ${t.id}`, () => tira().includes(`${i + 1} de ${n}`));
    expect(tira()).toContain(t.haz);
    if (t.toca) await espera(`la señal de ${t.id}`, () => !!document.querySelector('[data-ap-toca]'));
    await HACER[l.id][t.id]();
  }
  await espera('el final', () => tira().includes('Terminada'));
  expect(tira()).toContain(p.tareas[n - 1].bien);
  expect(leerProgreso()[l.id]).toMatchObject({ practica: true });
  // Al volver no queda abierto el proyecto de práctica, y no se pregunta si guardarlo.
  await tocaEnLaTira('Volver a la lección');
  await espera('la lección', () => texto().includes('Ya la hiciste'));
  expect(texto()).not.toContain('de práctica: ');
  expect(document.querySelector('dialog[open], [role=dialog]')).toBeNull();
});
it('hay una forma de hacer cada práctica del curso', () => expect(LECCIONES.filter((l) => contenido(l).practica).map((l) => l.id)).toEqual(LECCIONES.filter((l) => HACER[l.id]).map((l) => l.id)));

it('una lección de obra se resuelve ahí mismo, se marca y queda para repasar', async () => {
  await abrirAprender();
  await abrirLeccion('Sin tensión y el primer toma');
  await espera('la lección', () => texto().includes('Vas a cambiar un toma'));
  const [orden, parejas] = contenido(LECCIONES.find((l) => l.id === 'c-sin-tension')!).ejercicios!;
  if (orden.es !== 'orden' || parejas.es !== 'parejas') throw new Error('cambió el ejercicio');
  await toca(orden.pasos[2]);
  expect(texto()).toContain('antes va otro paso');
  for (const x of orden.pasos) await toca(x);
  expect(texto()).toContain(orden.bien);
  await escribe(parejas.pares[0][0], parejas.pares[1][1]);
  for (const [a, b] of parejas.pares.slice(1)) await escribe(a, b);
  expect(texto()).toContain('Hay uno que no va ahí');
  expect(leerProgreso()['c-sin-tension']).toBeUndefined();
  await escribe(...parejas.pares[0] as [string, string]);
  expect(leerProgreso()['c-sin-tension']).toMatchObject({ practica: true });
  await act(async () => [...document.querySelectorAll<HTMLInputElement>('.cu-final input')][1].click());
  await toca('Todas las lecciones');
  await toca('Para repasar (1)');
  expect([...document.querySelectorAll('.cu-lecciones b')].map((b) => b.textContent)).toEqual(['Sin tensión y el primer toma']);
});

it('al salir de una práctica vuelve el proyecto que estaba abierto', async () => {
  await saveProjectFile(undefined, migrateProject({ ...viviendaEjemplo(), id: 'mia', name: 'La casa de mi cliente' }));
  setPerfil(undefined);
  await act(async () => { root = createRoot(host); root.render(<App />); });
  await toca('La casa de mi cliente');
  await espera('la casa', () => document.querySelectorAll('.or-tabla tbody tr').length === 8);
  await act(async () => [...document.querySelectorAll<HTMLElement>('.or-barra button')].find((b) => b.textContent === 'Aprender')!.click());
  await espera('Aprender', () => texto().includes('Curso de instalaciones'));
  await abrirLeccion('Caída de tensión');
  await toca('Practicar');
  await espera('la tira', () => tira().includes('1 de 3'));
  expect(document.querySelector('.or-titulo b')?.textContent).toBe('Casa de práctica');
  await cambia('Tomas', 'Largo del cable', '45')();
  await espera('la segunda', () => tira().includes('2 de 3'));
  await tocaEnLaTira('Salir de «Caída de tensión»');
  await espera('la lección otra vez', () => texto().includes('Practicar') && !tira());
  await toca('Volver a La casa de mi cliente');
  await espera('la casa otra vez', () => document.querySelector('.or-titulo b')?.textContent === 'La casa de mi cliente' && document.querySelectorAll('.or-tabla tbody tr').length === 8);
});
