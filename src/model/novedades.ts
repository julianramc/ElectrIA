import type { Release } from './whatsNew';

/** Lo que ElectrIA agrega sobre el programa original. Es lo que se ve en «Novedades» cuando la app está en español. */
export const NOVEDADES: Release[] = [
  {
    version: 'ElectrIA', date: '2026-12-23',
    items: [
      { title: 'Perfil Colombia', text: 'Los proyectos nuevos usan NTC 2050 y RETIE: calibres en AWG y kcmil, colores de conductores, circuitos ramales y límites de caída de tensión.' },
      { title: 'Red residencial 120/240 V', text: 'El motor calcula la red monofásica trifilar: circuitos a 120 V, equipos a 240 V, neutro y balance entre fases.' },
      { title: 'Herramientas de bolsillo', text: 'Ley de Ohm, potencia, factor de potencia, conversión de calibres y sección mínima, con los pasos y la referencia de cada resultado.' },
      { title: 'Todo en español', text: 'Pantallas, planos, cuadros de cargas, cantidades en pesos e informes en español de Colombia.' }
    ]
  }
];
