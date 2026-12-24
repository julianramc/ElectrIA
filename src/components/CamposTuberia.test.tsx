// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { conductor } from '../calc/co/conductores';
import type { Feeder, Project } from '../types';
import CamposTuberia from './CamposTuberia';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let caja: HTMLElement, raiz: Root;
beforeEach(() => { caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); });
afterEach(() => { act(() => raiz.unmount()); caja.remove(); });

const p = viviendaEjemplo(), acometida = p.feeders.find((f) => f.id === 'ACOMETIDA')!;
const ver = (cambios: Partial<Feeder> = {}, proyecto: Project = p) => { const onCambio = vi.fn(); act(() => raiz.render(<CamposTuberia project={proyecto} f={{ ...acometida, ...cambios }} onCambio={onCambio} />)); return onCambio; };
const elegir = (i: number, v: string) => act(() => { const s = caja.querySelectorAll('select')[i]; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); });

it('propone el tamaño mínimo y dice qué tan lleno queda', () => {
  ver({ cableCsaMm2: conductor('2')!.seccion_mm2, breakerRatingA: 100, cores: 3 });
  // 3 × 74,71 + 32,71 (la tierra crece de 8 a 6 AWG si 2 AWG sobra) o 23,61: cabe en 35 mm.
  expect(caja.querySelectorAll('option')[6].textContent).toBe('Mínimo: 35 mm (1 1/4")');
  expect(caja.textContent).toContain('de 40 %, con 4 conductores');
});
it('guarda solo lo que se cambia y suelta el tamaño al cambiar de tubería', () => {
  const c = ver({ tuberia: { designacion_mm: 53 } });
  elegir(0, 'emt');
  expect(c).toHaveBeenLastCalledWith({ tipo: 'emt' });
  elegir(1, '');
  expect(c).toHaveBeenLastCalledWith(undefined);
  elegir(2, 'THW');
  expect(c).toHaveBeenLastCalledWith({ designacion_mm: 53, aislamiento: 'THW' });
});
it('avisa si el tamaño escogido no alcanza', () => { ver({ tuberia: { designacion_mm: 16 } }); expect(caja.querySelector('small.warn')).not.toBeNull(); });
it('las corridas separadas solo aparecen con conductores en paralelo, y nada fuera de Colombia', () => {
  ver(); expect(caja.querySelector('input')).toBeNull();
  const c = ver({ parallel: 2 });
  act(() => caja.querySelector('input')!.click());
  expect(c).toHaveBeenLastCalledWith({ separadas: true });
  ver({}, { ...p, perfil: undefined }); expect(caja.innerHTML).toBe('');
});
