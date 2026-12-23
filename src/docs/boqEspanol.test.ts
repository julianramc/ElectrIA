import { afterAll, beforeAll, expect, it } from 'vitest';
import es from '../idioma/es.json';
import { usarDiccionario } from '../idioma';
import { buildPriceTemplate, readPriceWorkbook } from './boqWorkbook';

// Con la app en español la lista de precios sale con encabezados en español y tiene que volver a entrar.
beforeAll(() => usarDiccionario(es));
afterAll(() => usarDiccionario(null));

it('la lista de precios en español se exporta y se vuelve a importar', async () => {
  const item = { key: 'cable:1', description: 'Cable de prueba', unit: 'm' } as Parameters<typeof buildPriceTemplate>[0][number];
  const wb = buildPriceTemplate([item], { rates: { 'cable:1': { rate: 12.5, labour: 3 } } } as unknown as Parameters<typeof buildPriceTemplate>[1]);
  expect(wb.worksheets[0].getCell('D1').value).toBe('Precio de suministro');
  const leido = await readPriceWorkbook((await wb.xlsx.writeBuffer()) as ArrayBuffer, [item]);
  expect(leido.rates['cable:1']).toMatchObject({ rate: 12.5, labour: 3 });
});
