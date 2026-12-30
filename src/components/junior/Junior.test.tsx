// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cargarBuscador } from '../../consulta/cargar';
import { viviendaEjemplo } from '../../data/viviendaEjemplo';
import type { Equipo, EstadoEquipo } from '../../ia/equipo';
import { MODELOS } from '../../ia/modelos';
import type { Peticion, RespuestaModelo } from '../../ia/motor';
import type { Project } from '../../types';
import Junior from './Junior';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const dice = (texto: string): RespuestaModelo => ({ texto, llamadas: [] });
const usa = (nombre: string, datos: object): RespuestaModelo => ({ texto: '', llamadas: [{ id: 'c', nombre, argumentos: JSON.stringify(datos) }] });
const m = MODELOS[0];

function equipoDe(estado: Partial<EstadoEquipo>, guion: (RespuestaModelo | Error)[] = []) {
  let e: EstadoEquipo = { sirve: true, ram_GB: 11.4, espacio_GB: 200, modelos: [{ archivo: m.archivo, bytes: m.bytes }], descargas: [], ...estado };
  const poner = (x: Partial<EstadoEquipo>) => { e = { ...e, ...x }; };
  const equipo = {
    tipo: 'celular', estado: vi.fn(() => Promise.resolve(e)), encender: vi.fn(() => Promise.resolve({ gpu: null, segundos: 2 })), registro: () => Promise.resolve(''), apagar: () => Promise.resolve(),
    descargar: vi.fn(() => { poner({ descargas: [{ archivo: m.archivo, bajados: 1e9, estado: 'bajando' }] }); return Promise.resolve(); }),
    cancelarDescarga: vi.fn(() => { poner({ descargas: [] }); return Promise.resolve(); }), terminarDescarga: vi.fn(() => { poner({ descargas: [], modelos: [{ archivo: m.archivo, bytes: m.bytes }] }); return Promise.resolve(); }),
    borrar: vi.fn(() => { poner({ modelos: [] }); return Promise.resolve(); }),
    // Lo que la app resolvió sin preguntarle (quién atiende, la primera búsqueda o la cuenta) se salta del guion.
    pedir: vi.fn((p: Peticion) => {
      const que = () => (guion[0] instanceof Error ? undefined : guion[0]), [pide, resultado] = p.messages.slice(-2);
      if (!p.response_format && que()?.texto.startsWith('{"agentes"')) guion.shift();
      if (resultado?.role === 'tool' && pide.role === 'assistant' && pide.tool_calls?.[0].id === 'primero' && que()?.llamadas[0]?.nombre === pide.tool_calls[0].function.name) guion.shift();
      const r = guion.shift() ?? dice('Fin.'); return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    })
  };
  return { equipo: equipo as unknown as Equipo, espia: equipo, poner };
}

let caja: HTMLDivElement, raiz: Root;
// La pantalla pide el buscador al abrirse. Sin esto, las pruebas pueden acabar a mitad de esa carga y Vitest lo toma como un error.
afterAll(async () => { await cargarBuscador(); });
const texto = () => caja.textContent ?? '';
const boton = (t: string) => [...caja.querySelectorAll('button')].find((b) => b.textContent!.includes(t) || b.ariaLabel === t || b.getAttribute('aria-label') === t)!;
const toca = (t: string) => act(async () => { boton(t).click(); });
// Cada espera va en su propio `act`: React no pinta nada hasta que el `act` termina, y con uno solo no se veía lo que tarda en llegar, como el buscador la primera vez.
const esperar = async (que: () => boolean) => { for (let i = 0; i < 300 && !que(); i++) await act(async () => { await new Promise((r) => { setTimeout(r, 10); }); }); if (!que()) throw new Error(`No pasó. Se ve: ${texto()}`); };
const onAplicar = vi.fn(), onAbrir = vi.fn();
const montar = (equipo: Equipo, proyecto?: Project) => act(async () => { raiz.render(<Junior equipo={equipo} abierto proyecto={proyecto} onAplicar={onAplicar} onAbrir={onAbrir} onCerrar={() => {}} />); });
const preguntar = (q: string) => act(async () => {
  const t = caja.querySelector('textarea')!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(t, q);
  t.dispatchEvent(new Event('input', { bubbles: true }));
  await Promise.resolve();
  t.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
});

beforeEach(() => { localStorage.clear(); onAplicar.mockClear(); onAbrir.mockClear(); caja = document.body.appendChild(document.createElement('div')); raiz = createRoot(caja); });
afterEach(async () => { await act(async () => raiz.unmount()); caja.remove(); });

describe('la conversación con el ingeniero junior', () => {
  it('sin modelo ofrece el que le sirve al equipo, lo baja y lo revisa antes de usarlo', async () => {
    vi.useFakeTimers();
    try {
      const { equipo, espia, poner } = equipoDe({ modelos: [] });
      await montar(equipo);
      expect(texto()).toContain('Primero, baja el modelo');
      expect(texto()).toContain('Es el indicado para este equipo');
      expect(caja.querySelector('textarea')).toBeNull();
      await toca(`Descargar ${m.nombre}`);
      expect(espia.descargar).toHaveBeenCalledWith(expect.objectContaining({ archivo: m.archivo }), { conDatos: false });
      expect(texto()).toContain('1,0 GB de');
      poner({ descargas: [{ archivo: m.archivo, bajados: m.bytes, estado: 'bajado' }] });
      await act(async () => { await vi.advanceTimersByTimeAsync(1600); });
      expect(espia.terminarDescarga).toHaveBeenCalledTimes(1);
      expect(caja.querySelector('textarea')).not.toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('con el permiso, deja una sola copia del modelo para todas las apps', async () => {
    const { equipo, espia, poner } = equipoDe({ compartida: { existe: true, permiso: false, carpeta: 'ModelosIA' } }), e = equipo as unknown as Record<string, unknown>;
    const pedirPermiso = e.pedirPermiso = vi.fn(() => { poner({ compartida: { existe: true, permiso: true, carpeta: 'ModelosIA' } }); return Promise.resolve(true); });
    const compartir = e.compartir = vi.fn(() => { poner({ modelos: [{ archivo: m.archivo, bytes: m.bytes, compartido: true }] }); return Promise.resolve(); });
    await montar(equipo);
    await toca('Modelo de IA');
    expect(texto()).toContain('Un solo modelo para todas tus apps');
    await toca('Dar el permiso');
    expect(pedirPermiso).toHaveBeenCalled();
    expect(texto()).toContain('Solo lo ve ElectrIA');
    await toca('Pasarlo a ModelosIA');
    expect(compartir).toHaveBeenCalledWith(m.archivo, expect.anything());
    expect(texto()).toContain('lo usan todas tus apps de IA');
    // Borrar uno compartido avisa antes.
    await toca('Borrar');
    expect(espia.borrar).not.toHaveBeenCalled();
    expect(texto()).toContain('también se quedan sin él');
    await toca('Borrarlo de todas');
    expect(espia.borrar).toHaveBeenCalledWith(m.archivo, undefined);
  });

  it('ofrece borrar la copia que sobra, sin tocar la compartida', async () => {
    const { equipo, espia } = equipoDe({ compartida: { existe: true, permiso: true, carpeta: 'ModelosIA' }, modelos: [{ archivo: m.archivo, bytes: m.bytes, compartido: true }], sobran: [{ archivo: m.archivo, bytes: m.bytes }] });
    await montar(equipo);
    await toca('Modelo de IA');
    await toca('Borrar la copia que sobra');
    expect(espia.borrar).toHaveBeenCalledWith(m.archivo, { soloPropio: true });
  });

  it('en un celular con poca memoria lo dice y no recomienda ninguno', async () => {
    await montar(equipoDe({ modelos: [], ram_GB: 3.7 }).equipo);
    expect(texto()).toContain('Este equipo tiene 4 GB de memoria');
    expect(texto()).not.toContain('Es el indicado');
  });

  it('responde una cuenta con su resultado, lo que supuso y sus pasos', async () => {
    const { equipo, espia } = equipoDe({}, [dice('{"agentes":["calculo"]}'), usa('circuito_completo', { potencia_kW: 5.5, tension_V: 220, longitud_m: 18 }), dice('Ponle 10 AWG de cobre con interruptor de 30 A.')]);
    await montar(equipo);
    expect(espia.encender).toHaveBeenCalledTimes(1);
    await preguntar('¿Qué cable y breaker lleva una ducha de 5.500 W a 220 V, a 18 metros?');
    await esperar(() => texto().includes('Ponle 10 AWG'));
    expect(texto()).toMatch(/Supuse .*cobre/);
    await toca('Ver los pasos y las normas');
    expect(caja.querySelector('.ed-tarjeta')).not.toBeNull();
    expect(texto()).toContain('NTC 2050');
  });

  it('un cambio del proyecto espera el permiso y se aplica de una vez', async () => {
    const p = viviendaEjemplo(), ducha = { tablero: 'TD-1', nombre: 'Ducha', tipo: 'ducha', potencia_W: 5500, longitud_m: 12, conexion: 'dos fases' };
    const { equipo } = equipoDe({}, [dice('{"agentes":["proyecto"]}'), usa('agregar_circuito', ducha), dice('Quedó en el borrador.')]);
    await montar(equipo, p);
    await preguntar('Agrega en TD-1 una ducha de 5.500 W a 12 metros, a dos fases');
    await esperar(() => texto().includes('Un cambio sin aplicar'));
    expect(onAplicar).not.toHaveBeenCalled();
    await toca('Aplicar al proyecto');
    expect(onAplicar).toHaveBeenCalledTimes(1);
    const nuevo = onAplicar.mock.calls[0][0] as Project;
    expect(nuevo.feeders.map((f) => f.name)).toContain('Ducha');
    expect(p.feeders.map((f) => f.name)).not.toContain('Ducha');
    // La app vuelve a pasar el proyecto ya cambiado: no es un cambio por fuera.
    await montar(equipo, nuevo);
    expect(texto()).toContain('Cambio aplicado');
    expect(texto()).not.toContain('descarté');
  });

  it('si el proyecto cambia por otro lado, el borrador se descarta y se avisa', async () => {
    const p = viviendaEjemplo(), { equipo } = equipoDe({}, [dice('{"agentes":["proyecto"]}'), usa('eliminar', { que: 'circuito', cual: 'Tomas cocina' }), dice('Quedó en el borrador.')]);
    await montar(equipo, p);
    await preguntar('quita las tomas de la cocina');
    await esperar(() => texto().includes('Un cambio sin aplicar'));
    await montar(equipo, { ...p, name: 'Otra' });
    expect(texto()).toContain('descarté lo que tenía sin aplicar');
    expect(boton('Aplicar al proyecto')).toBeUndefined();
  });

  it('abre la pantalla que le piden', async () => {
    const { equipo } = equipoDe({}, [dice('{"agentes":["app"]}'), usa('ayuda_de_la_app', { tema: 'red aérea' }), dice('En Media tensión, Red aérea.')]);
    await montar(equipo);
    await preguntar('¿Dónde diseño una red aérea?');
    await esperar(() => !!boton('Abrir Red aérea'));
    await toca('Abrir Red aérea');
    expect(onAbrir).toHaveBeenCalledWith('red-aerea', undefined);
  });

  it('un valor de una tabla del RETIE lo contesta la app, sin preguntarle al modelo, y resalta la fila', async () => {
    const { equipo, espia } = equipoDe({});
    await montar(equipo);
    await preguntar('¿A qué distancia de la fachada debe quedar una línea de 13,2 kV?');
    await esperar(() => !!caja.querySelector('.ed-junior-tabla'));
    expect(espia.pedir).not.toHaveBeenCalled();
    expect(texto()).toContain('RETIE 3.10.1');
    expect(caja.querySelectorAll('tr[data-responde]').length).toBeGreaterThan(0);
    expect(caja.querySelector('tr[data-responde]')!.textContent).toContain('2,3');
    expect(texto()).not.toContain('de memoria');
  });

  it('un concepto que el RETIE no define lo explica la app, y dice que no sale de la norma', async () => {
    const { equipo, espia } = equipoDe({});
    await montar(equipo);
    await preguntar('¿Para qué sirve un totalizador?');
    await esperar(() => texto().includes('interruptor principal'));
    expect(espia.pedir).not.toHaveBeenCalled();
    expect(texto()).toContain('no viene del RETIE');
    expect(texto()).not.toContain('de memoria');
  });

  it('si algo falla lo dice y deja la pregunta escrita', async () => {
    const { equipo } = equipoDe({}, [new Error('El motor no respondió')]);
    await montar(equipo);
    await preguntar('hola');
    await esperar(() => texto().includes('No pude responder. El motor no respondió'));
    expect(caja.querySelector('textarea')!.value).toBe('hola');
  });
});
