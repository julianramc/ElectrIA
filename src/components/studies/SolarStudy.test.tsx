// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import referencia from '../../calc/fv/medellin.anual.json';
import { setPerfil } from '../../calc/perfilActivo';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { InstalacionFv } from '../../calc/fv/instalacion';
import type { Project } from '../../types';
import SolarStudy from './SolarStudy';

/** La página completa, desde la pantalla: elegir la ciudad, escribir el sistema y leer la energía del año. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root, visto: Project, guia: InstalacionFv | undefined;
function Prueba() {
  const [p, setP] = useState<Project>(() => viviendaEjemplo());
  visto = p;
  return <SolarStudy project={p} onChange={setP} onStatus={() => {}} onGuia={(g) => { guia = g; }} />;
}
const tarjeta = () => [...caja.querySelectorAll('.ed-tarjeta')].find((t) => t.textContent!.includes('Energía del año'))!;
const energia = () => Number(tarjeta().querySelector('output')!.textContent!.replace(/[^\d]/g, ''));
const campo = (etiqueta: string) => [...caja.querySelectorAll('label')].find((l) => l.textContent!.startsWith(etiqueta))!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
async function escribe(etiqueta: string, valor: string) {
  const e = campo(etiqueta), base = e instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(base.prototype, 'value')!.set!.call(e, valor);
    e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    e.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
}
beforeEach(async () => {
  setPerfil('co');
  caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja);
  await act(async () => raiz.render(<Prueba />));
});
afterEach(() => { act(() => raiz.unmount()); caja.remove(); setPerfil(undefined); });

it('5 kWp en Medellín quedan a menos de 3 % de pvlib, y la orientación cambia el resultado', async () => {
  expect(caja.textContent).toContain('Elige primero la ciudad');
  expect(caja.textContent).not.toContain('Peak sun hours');
  const ciudad = caja.querySelector<HTMLSelectElement>('.ed-radiacion select')!;
  await act(async () => { ciudad.value = 'medellin'; ciudad.dispatchEvent(new Event('change', { bubbles: true })); });
  await vi.waitFor(() => expect(tarjeta().querySelector('output')!.textContent).toContain('kWh'));
  await escribe('Pmax', '500');
  expect(visto.pv!.panel.pmaxW).toBe(500);
  expect(visto.pv!.tMinC).toBeLessThan(20); // la del sitio, no la de partida
  // Criterio de FASES.md. Referencia: 6.612,8 kWh (tools/solar/referencia_anual.py).
  expect(Math.abs(energia() / referencia.sur10.ac_kWh - 1)).toBeLessThan(0.03);
  expect(caja.querySelectorAll('.ed-barras button')).toHaveLength(12);

  await escribe('Orientación', '270');
  await escribe('Inclinación', '35');
  await escribe('Montaje', 'abierto');
  expect(Math.abs(energia() / referencia.oeste35.ac_kWh - 1)).toBeLessThan(0.03);
  expect(caja.textContent).toContain('Orientación: Occidente');
});

it('con el consumo de la factura dice cuánto cubre el sol, y la batería lo sube', async () => {
  const cubierto = () => Number([...caja.querySelectorAll('.ed-tarjeta')].find((t) => t.textContent!.includes('Consumo y batería'))!.querySelector('output')!.textContent!.replace(/[^\d]/g, ''));
  const ciudad = caja.querySelector<HTMLSelectElement>('.ed-radiacion select')!;
  await act(async () => { ciudad.value = 'medellin'; ciudad.dispatchEvent(new Event('change', { bubbles: true })); });
  await vi.waitFor(() => expect(caja.textContent).toContain('Consumo y batería'));
  await escribe('Consumo de un mes', '300');
  const sin = cubierto();
  expect(sin).toBeGreaterThan(40);
  expect(sin).toBeLessThan(55);
  // Con la tarifa de la factura dice el ahorro (CREG 174); los precios son de ejemplo.
  expect(caja.textContent).toContain('Excedentes y ahorro (CREG 174)');
  await escribe('Costo del kWh (CUv)', '900');
  expect(caja.textContent).toContain('Falta el costo de comercialización (Cv)');
  await escribe('Comercialización (Cv)', '100');
  await escribe('Precio de bolsa, promedio', '300');
  const ahorro = [...caja.querySelectorAll('.ed-tarjeta')].find((t) => t.textContent!.includes('CREG 174'))!.querySelector('output')!.textContent!;
  expect(Number(ahorro.replace(/[^\d]/g, ''))).toBeGreaterThan(3000000);
  await escribe('Batería', 'si');
  expect(cubierto()).toBeGreaterThan(95);
  expect(visto.pv!.almacenamiento!.bateria!.capacidad_kWh).toBe(12.5);
  await escribe('Capacidad', '0');
  expect(cubierto()).toBe(sin);
  await escribe('Sistema', 'aislado');
  expect(caja.textContent).toContain('necesita batería');
  expect(caja.textContent).toContain('Sin servicio');
});

it('«Cómo se instala» abre la guía de su sistema, con el breaker y el cable del unifilar', async () => {
  await act(async () => [...caja.querySelectorAll('button')].find((b) => b.textContent === 'Cómo se instala')!.click());
  expect(guia!.guia).toBe('solar-red');
  expect(guia!.numeros.find((x) => x.nombre === 'Conexión al tablero')!.valor).toMatch(/interruptor de 30 A.*10 AWG/);
});

it('revisa el barraje del tablero con los datos de la placa, y dice qué cambiar si no alcanza (NTC 2050, 705.12)', async () => {
  const seccion = () => caja.querySelector('[aria-label="Barraje con la energía solar"]')!.textContent!;
  const tablero = [...caja.querySelectorAll('select')].find((e) => e.querySelector('option[value="TD-1"]'))!;
  await act(async () => { tablero.value = 'TD-1'; tablero.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(seccion()).toContain('Está en la placa del tablero');
  expect(seccion()).toContain('No se revisa MEDIDOR');
  await escribe('Corriente nominal del barraje', '125');
  expect(visto.boards.find((b) => b.id === 'TD-1')!.barraje).toEqual({ corriente_A: 125 });
  expect(seccion()).toContain('Cumple');
  // 26 A de la fuente y 80 A del principal: 106 A, entre el 100 % y el 120 % de 90 A.
  await escribe('Corriente nominal del barraje', '90');
  expect(seccion()).toContain('Di dónde queda');
  await escribe('Por dónde entra la fuente', 'otro');
  expect(seccion()).toContain('No cumple');
  expect(seccion()).toContain('Pasar el interruptor de la fuente a la punta');
  await escribe('Por dónde entra la fuente', 'opuesta');
  expect(seccion()).toContain('no se puede cambiar de puesto');
  expect(seccion()).not.toContain('No cumple');
});
