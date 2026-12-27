// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { analisisFinanciero, type SupuestosFinancieros } from '../calc/fv/financiero';
import { supuestosDe } from '../calc/fv/proyecto';
import type { LiquidacionAnio } from '../calc/co/creg174';
import type { Resultado } from '../calc/resultado';
import { PV_DEFAULTS, type PvSystem } from '../calc/solar';
import FinanzasSolar from './FinanzasSolar';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root, guardado: Partial<SupuestosFinancieros> | undefined;
const liquidacion = { valor: { ahorro_COP: 2.5e6 }, pasos: [], advertencias: [], referencias: [] } as unknown as Resultado<LiquidacionAnio | null>;
function Prueba() {
  const [f, setF] = useState<Partial<SupuestosFinancieros>>();
  guardado = f;
  const pv: PvSystem = { ...PV_DEFAULTS, finanzas: f };
  return <FinanzasSolar pv={pv} liquidacion={liquidacion} finanzas={f?.inversion_COP ? analisisFinanciero(supuestosDe(pv, liquidacion)) : undefined} onCambio={setF} />;
}
beforeEach(() => { caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); act(() => raiz.render(<Prueba />)); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); });
const campo = (nombre: string) => [...caja.querySelectorAll('label')].find((l) => l.querySelector('.ed-etiqueta')?.textContent === nombre)!.querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
const escribe = (nombre: string, texto: string) => act(() => {
  const c = campo(nombre), clase = c instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(clase.prototype, 'value')!.set!.call(c, texto);
  c.dispatchEvent(new Event(c instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
});
const salida = () => caja.querySelector('output')!.textContent;

it('arranca vacía, sin avisos, con el ahorro de la factura puesto', () => {
  expect(salida()).toBe('Faltan datos');
  expect(caja.querySelector('.ed-advertencias')).toBeNull();
  expect((campo('Ahorro del primer año') as HTMLInputElement).value).toBe('2500000');
});

it('con el costo dice en cuántos años se recupera, y con la tasa el valor presente', () => {
  escribe('Costo del sistema, sin IVA', '10000000');
  escribe('Lo que pierden los paneles en un año', '0');
  expect(salida()).toBe('4,0 años'); // 10 ÷ 2,5
  expect(caja.textContent).toContain('Falta la tasa');
  escribe('Tasa de descuento', '10');
  // 2,5 millones × (1 − 1,1⁻²⁵) ÷ 0,1 − 10 millones = 12.692.600
  expect(caja.querySelector('dl')!.textContent).toContain('$ 12.692.600');
});

it('un ahorro escrito a mano se puede devolver al de la factura', () => {
  escribe('Ahorro del primer año', '1000000');
  const boton = [...caja.querySelectorAll('button')].find((b) => b.textContent!.startsWith('Usar el de la factura'))!;
  act(() => boton.click());
  expect(guardado!.ahorro_COP).toBeUndefined();
  expect((campo('Ahorro del primer año') as HTMLInputElement).value).toBe('2500000');
});

it('pide la renta líquida solo cuando la deducción cuenta', () => {
  const hay = (t: string) => caja.textContent!.includes(t);
  act(() => [...caja.querySelectorAll('label')].find((l) => l.textContent === 'Deducción de renta')!.querySelector('input')!.click());
  expect(hay('Tu renta líquida')).toBe(false);
  escribe('Quién lo compra', 'persona');
  expect(hay('Tu renta líquida')).toBe(true);
  expect(hay('Depreciación en un año')).toBe(false);
});

it('la gráfica se lee con las flechas y la tabla trae todos los años', () => {
  escribe('Costo del sistema, sin IVA', '10000000');
  const g = caja.querySelector('[role=slider]')!, tecla = (key: string) => act(() => { g.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); });
  tecla('Home');
  expect(g.getAttribute('aria-valuetext')).toBe('Año 0: −$ 10.000.000');
  tecla('ArrowRight');
  expect(g.getAttribute('aria-valuetext')).toBe('Año 1: −$ 7.500.000');
  expect(caja.querySelectorAll('.ed-tabla tbody tr')).toHaveLength(26);
});
