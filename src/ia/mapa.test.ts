import { afterEach, expect, it } from 'vitest';
import { usarNavegacion } from '../orden/mapa';
import { COMO, LUGARES, pasosDe, segunOrden } from './mapa';

const de = (vista: string) => LUGARES.find((l) => l.vista === vista)!;
afterEach(() => usarNavegacion('cinta'));

it('con la cinta, el mapa queda como está escrito', () => {
  for (const l of LUGARES) expect(segunOrden(l)).toBe(l);
  for (const c of COMO) expect(pasosDe(c)).toBe(c.pasos);
});

it('con los cinco pasos dice por dónde se entra ahí, y en un proyecto IEC sigue la cinta', () => {
  usarNavegacion('pasos');
  expect(segunOrden(de('load-schedule'))).toMatchObject({ vista: 'cargas', nombre: 'Circuitos', donde: 'Paso 2, Cargas' });
  expect(segunOrden(de('acometida'))).toMatchObject({ vista: 'acometida', donde: 'Paso 3, Unifilar › Acometida' });
  expect(segunOrden(de('dashboard')).vista).toBe('revisar');
  expect(segunOrden(de('settings')).vista).toBe('datos');
  expect(segunOrden(de('lightning')).donde).toBe('Más herramientas › Otros estudios › Rayos');
  expect(segunOrden(de('load-schedule'), { perfil: undefined })).toBe(de('load-schedule'));
  // Ninguna ruta de la cinta se queda en lo que se le dice a quien usa los pasos.
  const dicho = [...LUGARES.map((l) => segunOrden(l)).map((l) => `${l.donde} ${l.como ?? ''}`), ...COMO.map((c) => pasosDe(c))].join('\n');
  expect(dicho).not.toMatch(/Etapas ›|la cinta|Documentos ›|Proyecto ›|«Calcular»/);
});
