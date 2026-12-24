import type { Release } from './whatsNew';

/** Lo que ElectrIA agrega sobre el programa original. Es lo que se ve en «Novedades» cuando la app está en español. */
export const NOVEDADES: Release[] = [
  {
    version: 'ElectrIA', date: '2026-12-23',
    items: [
      { title: 'Perfil Colombia', text: 'Los proyectos nuevos usan NTC 2050 y RETIE: calibres en AWG y kcmil, colores de conductores, circuitos ramales y límites de caída de tensión.' },
      { title: 'Red residencial 120/240 V', text: 'El motor calcula la red monofásica trifilar: circuitos a 120 V, equipos a 240 V, neutro y balance entre fases.' },
      { title: 'Herramientas de bolsillo', text: 'Ley de Ohm, potencia, factor de potencia, conversión de calibres y sección mínima, con los pasos y la referencia de cada resultado.' },
      { title: 'Energía solar de un año', text: 'Elige una de las 32 capitales o importa los datos de otro sitio, y la página Solar simula el año hora por hora: energía de cada mes, inclinación, orientación y cada pérdida a la vista. Funciona sin internet y también en redes 120/240 V.' },
      { title: 'Consumo y batería', text: 'Con el consumo de tu factura, la página Solar dice cuánto cubren los paneles, cuánto sobra y cuánto hay que comprar, con batería o sin ella. También sirve para sistemas aislados, con sus días de autonomía.' },
      { title: 'Excedentes con la CREG 174', text: 'Con la tarifa de tu comercializador, la página Solar calcula el crédito de energía, la venta de lo que sobra y el ahorro del año. Los precios los escribes tú.' },
      { title: 'Guías de instalación', text: 'Desde el inicio, paso a paso y con esquema en 3D: qué comprar, cómo se conecta cada cable, por dónde pasa la corriente, cómo probarlo y cuándo llamar a un electricista. Van la luz exterior con fotocelda, el toma de 120 V, la luz con suiche conmutable, la ducha eléctrica y el motor.' },
      { title: 'Todo en español', text: 'Pantallas, planos, cuadros de cargas, cantidades en pesos e informes en español de Colombia.' }
    ]
  }
];
