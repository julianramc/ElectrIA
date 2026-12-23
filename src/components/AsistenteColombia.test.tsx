// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import es from '../idioma/es.json';
import { usarDiccionario } from '../idioma';
import { NewProjectWizard } from './BriefEditor';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
beforeEach(() => { localStorage.clear(); root = createRoot(document.body.appendChild(document.createElement('div'))); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; localStorage.clear(); usarDiccionario(null); });

const texto = () => document.body.textContent ?? '';
const boton = (t: string) => act(() => { [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === t)!.click(); });
const opcion = (t: string) => act(() => { [...document.querySelectorAll('label')].find((l) => l.textContent?.trim() === t)!.querySelector('input')!.click(); });

const abrir = () => {
  const onQuick = vi.fn();
  act(() => root.render(<NewProjectWizard initialName="Casa" folderParent="" onQuick={onQuick} onCreate={vi.fn()} onCancel={vi.fn()} />));
  return onQuick;
};

describe('asistente de proyecto nuevo', () => {
  it('en español empieza en Colombia, 120/240 V, y no pide la entidad de Dubái', () => {
    usarDiccionario(es);
    const onQuick = abrir();
    expect(texto()).not.toContain(es['Authority and design rules']);
    boton(es['Quick create']);
    expect(onQuick).toHaveBeenCalledWith('Casa', '1f3h-120-240');
  });

  it('crea con el sistema elegido, y sin sistema al pasar a IEC', () => {
    usarDiccionario(es);
    const onQuick = abrir();
    opcion('120/208');
    boton(es['Quick create']);
    expect(onQuick).toHaveBeenLastCalledWith('Casa', '3f4h-120-208');
    opcion('IEC');
    expect(texto()).toContain(es['Authority and design rules']);
    boton(es['Quick create']);
    expect(onQuick).toHaveBeenLastCalledWith('Casa', undefined);
  });

  it('en inglés sigue como siempre, sin perfil de normas', () => {
    abrir();
    expect(texto()).not.toContain('Perfil de normas');
    expect(texto()).toContain('Authority and design rules');
  });
});
