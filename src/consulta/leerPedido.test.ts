import { describe, expect, it } from 'vitest';
import banco from '../../tools/consulta/banco.json';
import { herramientaPorNombre } from './herramientas';
import { leerDatos, leerPedido } from './leerPedido';

describe('Leer un cálculo en una pregunta', () => {
  it.each([
    ['¿Cuánta caída de tensión hay con 20 A a 30 m en 12 AWG a 120 V?', 'caida_de_tension', { corriente_A: 20, longitud_m: 30, calibre: '12', tension_V: 120 }],
    ['regulación de una acometida trifásica de 100 amperios, 25 metros en calibre 1/0 de aluminio a 208 voltios', 'caida_de_tension', { corriente_A: 100, longitud_m: 25, calibre: '1/0', tension_V: 208, fases: 3, material: 'aluminio', tramo: 'acometida' }],
    ['¿Qué calibre necesito para 40 amperios?', 'calibre_de_circuito', { continua_A: 40 }],
    ['que cable le pongo a un breaker de 50 A en aluminio', 'calibre_de_circuito', { continua_A: 50, material: 'aluminio' }],
    ['¿Cuántos amperios aguanta un cable del 10 a 40 °C?', 'ampacidad', { calibre: '10', ambiente_C: 40 }],
    ['capacidad de corriente de un cable de cobre 1/0 AWG a 75 °C', 'ampacidad', { calibre: '1/0', material: 'cobre' }],
    ['¿Cuántos amperios toma un aire de 3.500 W a 220 V?', 'corriente_de_carga', { potencia_kW: 3.5, tension_V: 220 }],
    ['¿Qué cable y breaker para una bomba de 2 kW a 208 V que queda a 45 metros?', 'circuito_completo', { potencia_kW: 2, tension_V: 208, longitud_m: 45 }],
    ['conductor para un horno trifásico de 12 kW a 208 V a 35 m, trabaja todo el día', 'circuito_completo', { potencia_kW: 12, tension_V: 208, longitud_m: 35, fases: 3, continua: 'true' }],
    ['regulación de una acometida de 60 A, 25 m, cable 4, 120/208 trifásica', 'caida_de_tension', { corriente_A: 60, longitud_m: 25, calibre: '4', tension_V: 208, fases: 3, tramo: 'acometida' }],
    ['protección de un motor trifásico de 10 caballos a 220', 'circuito_de_motor', { potencia_hp: 10, tension_V: 220, fases: 3 }],
    ['kvar para una planta de 120 kW con factor de potencia 0,78 que quiero corregir a 0,95', 'corregir_factor_de_potencia', { potencia_kW: 120, actual: 0.78, deseado: 0.95 }],
    ['Tierra para un breaker de 100 amperios', 'tierra_de_equipos', { proteccion_A: 100 }],
    ['corriente de 10 kW trifásicos a 208 V con factor de potencia 0,85', 'corriente_de_carga', { potencia_kW: 10, tension_V: 208, fases: 3, factor_potencia: 0.85 }],
    ['¿Qué protección lleva un motor de 7,5 hp trifásico a 220 V?', 'circuito_de_motor', { potencia_hp: 7.5, tension_V: 220, fases: 3 }],
    ['¿En qué tubo caben 4 cables del 12?', 'tuberia_minima', { calibre: '12', cantidad: 4 }],
    ['¿De qué calibre va la tierra con un interruptor de 60 A?', 'tierra_de_equipos', { proteccion_A: 60 }],
    ['¿Cuántos mm² tiene el 2/0 AWG?', 'seccion_de_calibre', { calibre: '2/0' }],
    ['resistencia de 3 varillas en un terreno de 200 Ω·m', 'varillas_de_tierra', { resistividad_ohm_m: 200, cantidad: 3 }],
    ['3 varillas de 2,4 m separadas 3 m en un terreno de 150 ohm-metro', 'varillas_de_tierra', { resistividad_ohm_m: 150, cantidad: 3, longitud_m: 2.4, separacion_m: 3 }],
    ['4 electrodos cada 4 metros, suelo de 80 ohm·m', 'varillas_de_tierra', { resistividad_ohm_m: 80, cantidad: 4, separacion_m: 4 }],
    ['dos varillas a 3 m entre ellas en 100 Ω·m', 'varillas_de_tierra', { resistividad_ohm_m: 100, cantidad: 2, separacion_m: 3 }],
    ['puesta a tierra con resistividad de 150', 'varillas_de_tierra', { resistividad_ohm_m: 150 }],
    ['¿Cuántos amperes son para una carga de 9 kW a 220 V monofásica?', 'corriente_de_carga', { potencia_kW: 9, tension_V: 220, fases: 1 }],
    ['¿Qué tamaño de tubo se necesita para acomodar 4 cables calibre 4 AWG THHN?', 'tuberia_minima', { calibre: '4', cantidad: 4 }],
    ['Si la demanda de 140 kVA se va a subir un 2 % cada año por ocho años, ¿de cuántos kVA me toca el transformador?', 'capacidad_de_transformador', { demanda_kVA: 140, crecimiento_pct: 2, anios: 8 }],
    ['¿Cuántos kvar de condensadores para una carga de 180 kW que hoy tiene 0,8 hasta llegar a 0,95?', 'corregir_factor_de_potencia', { potencia_kW: 180, actual: 0.8, deseado: 0.95 }],
    ['cortocircuito de un transformador de 75 kVA y 4 % a 208 V', 'cortocircuito', { transformador_kVA: 75, impedancia_pct: 4, tension_V: 208 }],
    ['¿Qué transformador necesito para 60 kVA de demanda?', 'capacidad_de_transformador', { demanda_kVA: 60 }],
    ['condensadores para 50 kW con factor de potencia 0,8 a 0,95', 'corregir_factor_de_potencia', { potencia_kW: 50, actual: 0.8, deseado: 0.95 }],
    ['¿Qué potencia sale de 15 A a 120 V?', 'potencia_de_corriente', { corriente_A: 15, tension_V: 120 }],
    ['resistencia de una estufa de 1500 W a 120 V', 'ley_de_ohm', { potencia_W: 1500, tension_V: 120 }]
  ])('%s', (pregunta, herramienta, datos) => expect(leerPedido(pregunta)).toEqual({ herramienta, datos }));

  it('la columna de otra temperatura no es la que usa la cuenta, y una sección ya dicha no se pregunta', () => {
    expect(leerPedido('capacidad de corriente de un cable 12 AWG a 75 °C')).toBeUndefined();
    expect(leerPedido('En un cable de 5,25 mm² (10 AWG), ¿qué debo revisar en el terminal?')).toBeUndefined();
  });

  it('«que no se quede corto» no es un cortocircuito, y «AWG 8» es un calibre', () => {
    expect(leerPedido('¿qué transformador para 80 kVA que sube 3 % anual, para que no se quede corto en 10 años?')).toEqual({ herramienta: 'capacidad_de_transformador', datos: { demanda_kVA: 80, crecimiento_pct: 3, anios: 10 } });
    expect(leerPedido('¿cuántos amperios soporta un cable AWG 8?')).toEqual({ herramienta: 'ampacidad', datos: { calibre: '8' } });
    expect(leerPedido('una bandeja portacables de 500 milímetros de ancho, ¿qué área puedo ocupar?')).toBeUndefined();
    expect(leerPedido('una casa que consume 400 kilovatios hora al mes')).toBeUndefined();
  });

  it('lo que falta queda sin poner: nunca lo supone', () => {
    expect(leerPedido('¿Cuánta caída de tensión hay a 30 m?')).toEqual({ herramienta: 'caida_de_tension', datos: { longitud_m: 30 } });
  });

  it('«cable 10 a 30 metros» son el calibre 10 y 30 metros, no 10 amperios', () => {
    expect(leerPedido('caída de tensión de un cable 10 a 30 metros')).toEqual({ herramienta: 'caida_de_tension', datos: { calibre: '10', longitud_m: 30 } });
  });

  it('un número con punto de miles o de decimales se lee como se escribió', () => {
    expect(leerDatos('1.500 W').potencia_kW).toBe(1.5);
    expect(leerDatos('13.2 kV').tension_V).toBeCloseTo(13200, 6);
    expect(leerDatos('7.5 hp').potencia_hp).toBe(7.5);
  });

  it('los datos leídos son de los que la herramienta conoce', () => {
    for (const q of ['caída de tensión con 20 A a 30 m en 12 AWG a 120 V', 'motor de 5 hp a 220 V', 'calibre para 40 A', '4 cables del 12 en qué tubo caben']) {
      const p = leerPedido(q)!;
      const h = herramientaPorNombre(p.herramienta)!;
      expect(Object.keys(p.datos).filter((k) => !(k in h.entradas))).toEqual([]);
      expect(h.correr(p.datos).principal.valor, q).not.toBeNull();
    }
  });

  it('una pregunta sobre lo que dice la norma no se vuelve un cálculo', () => {
    expect(banco.preguntas.map((p) => p.pregunta).filter((q) => leerPedido(q))).toEqual([]);
    expect(banco.fuera.filter((q) => leerPedido(q))).toEqual([]);
  });
});
