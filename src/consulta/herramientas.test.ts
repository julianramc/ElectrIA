import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { HERRAMIENTAS, herramientaPorNombre } from './herramientas';

const correr = (nombre: string, entradas: Record<string, unknown>) => herramientaPorNombre(nombre)!.correr(entradas);
const datos = (nombre: string, entradas: Record<string, unknown>) => Object.fromEntries(correr(nombre, entradas).datos.map((d) => [d.etiqueta, d.valor]));

describe('Herramientas para el modelo', () => {
  it('cada una tiene un nombre que un modelo puede pedir, dice para qué sirve y describe cada dato', () => {
    expect(new Set(HERRAMIENTAS.map((h) => h.nombre)).size).toBe(HERRAMIENTAS.length);
    for (const h of HERRAMIENTAS) {
      expect(h.nombre).toMatch(/^[a-z][a-z_]{3,39}$/);
      expect(h.descripcion.length, h.nombre).toBeGreaterThan(40);
      // Lo que lee el modelo es el esquema JSON.
      const { properties } = z.toJSONSchema(z.object(h.entradas), { io: 'input' }) as { properties: Record<string, { description?: string }> };
      for (const k of Object.keys(h.entradas)) expect(properties[k].description, `${h.nombre}.${k}`).toBeTruthy();
    }
  });

  // Hechos a mano o leídos de la tabla que se nombra.
  it.each([
    ['ley_de_ohm', { tension_V: 120, corriente_A: 10 }, 12, 'Ω', '120 V ÷ 10 A'],
    ['corriente_de_carga', { potencia_kW: 10, tension_V: 220, fases: 3 }, 29.159, 'A', '10.000 ÷ 0,9 ÷ (√3 × 220)'],
    ['potencia_de_corriente', { corriente_A: 50, tension_V: 240, factor_potencia: 0.8 }, 9.6, 'kW', '240 × 50 × 0,8'],
    ['corregir_factor_de_potencia', { potencia_kW: 100, actual: 0.8 }, 42.132, 'kvar', '100 × (0,75 − tan(acos 0,95))'],
    ['seccion_de_calibre', { calibre: '12' }, 3.31, 'mm²', 'NTC 2050, capítulo 9, Tabla 8'],
    ['ampacidad', { calibre: '12' }, 20, 'A', 'NTC 2050, Tabla 310.15(B)(16): 20 A en la columna de 60 °C'],
    ['caida_de_tension', { corriente_A: 20, longitud_m: 30, calibre: '12', tension_V: 120 }, 6.017, '%', '2 × 20 × (6,6 × 0,9 + 0,177 × 0,4359) × 0,03 ÷ 120'],
    ['circuito_de_motor', { potencia_hp: 5, tension_V: 220 }, 40, 'A', '15,2 A de la Tabla 430.250 × 250 % = 38, y el siguiente es 40'],
    ['varillas_de_tierra', { resistividad_ohm_m: 100 }, 40.43, 'Ω', '100 ÷ (2π × 2,4) × (ln(9,6 ÷ 0,00795) − 1)'],
    ['capacidad_de_transformador', { demanda_kVA: 23.228, fases: 1 }, 37.5, 'kVA', 'GM-05: 27,06 kVA a 5 años; la comercial que sigue en la NTC 818']
  ])('%s: %o', (nombre, entradas, valor, unidad, _fuente) => {
    const { principal } = correr(nombre, entradas);
    expect(principal.valor).toBeCloseTo(valor, 2);
    expect(principal.unidad).toBe(unidad);
  });

  it('el calibre de un circuito viene con su protección y su tierra', () => {
    // 20 A continuos piden 25 A: 10 AWG en la columna de 60 °C, y tierra 10 AWG en la Tabla 250.122.
    expect(correr('calibre_de_circuito', { continua_A: 20 }).principal.texto).toBe('10 AWG');
    expect(datos('calibre_de_circuito', { continua_A: 20 })).toMatchObject({ Protección: '25 A', Tierra: '10 AWG' });
    expect(correr('tierra_de_equipos', { proteccion_A: 20 }).principal.texto).toBe('12 AWG');
    expect(correr('tierra_de_equipos', { proteccion_A: 100, material: 'aluminio' }).principal.texto).toBe('6 AWG');
  });

  it('dice si cumple cuando la norma pone un límite', () => {
    expect(correr('caida_de_tension', { corriente_A: 20, longitud_m: 30, calibre: '12', tension_V: 120 }).estado).toBe('no-cumple');
    expect(correr('caida_de_tension', { corriente_A: 10, longitud_m: 15, calibre: '12', tension_V: 120 }).estado).toBe('cumple');
    expect(correr('varillas_de_tierra', { resistividad_ohm_m: 100 }).estado).toBe('revisar');
    expect(correr('tuberia_minima', { calibre: '12', cantidad: 4 }).principal.texto).toBe('16 mm (1/2")');
  });

  it('un circuito de punta a punta trae todo, y 220 V se acepta aunque la red sea de 208 o 240', () => {
    // 5,5 kW con factor de potencia 1 a 220 V son 25 A: interruptor de 25 A y 10 AWG por los terminales de 60 °C.
    expect(correr('circuito_completo', { potencia_kW: 5.5, tension_V: 220, longitud_m: 15, factor_potencia: 1 }).principal.texto).toBe('10 AWG');
    expect(datos('circuito_completo', { potencia_kW: 5.5, tension_V: 220, longitud_m: 15, factor_potencia: 1 })).toMatchObject({ Corriente: '25 A', Interruptor: '25 A', Tierra: '10 AWG' });
    expect(correr('caida_de_tension', { corriente_A: 20, longitud_m: 15, calibre: '12', tension_V: 220 }).estado).toBe('cumple');
    expect(datos('energia_del_mes', { potencia_W: 1500, horas_dia: 2, tarifa_COPkWh: 800 })).toEqual({ 'Costo del mes': '$ 72.000' });
  });

  it('la falla en bornes es la corriente nominal entre la impedancia', () => {
    const c = correr('cortocircuito', { transformador_kVA: 75, impedancia_pct: 4, tension_V: 208 });
    expect(c.principal.valor! / (75 / (Math.sqrt(3) * 208 * 0.04))).toBeCloseTo(1, 1);
  });

  it('con un dato que no sirve no inventa: falla, o dice qué falta', () => {
    expect(() => correr('ampacidad', { calibre: '13' })).toThrow();
    expect(() => correr('corriente_de_carga', { tension_V: 220 })).toThrow();
    expect(correr('ley_de_ohm', { tension_V: 120 })).toMatchObject({ principal: { valor: null }, resultado: { advertencias: ['Escribe dos datos mayores que cero.'] } });
    expect(correr('caida_de_tension', { corriente_A: 20, longitud_m: 30, calibre: '12', tension_V: 120, fases: 3 })).toMatchObject({ principal: { valor: null } });
    expect(correr('circuito_de_motor', { potencia_hp: 4, tension_V: 220 }).principal.valor).toBeNull();
  });
});
