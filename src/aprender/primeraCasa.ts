import { conPasos } from '../orden/mapa';
import { cuantosCircuitos, problemas, tipoDe, type TipoCircuito } from '../orden/circuitos';
import { revisar } from '../orden/pendientes';
import type { Feeder, Project } from '../types';
import type { Practica } from './practica';

/** La guía de uso: hacer una casa completa, de crearla a guardarla, tocando la app de verdad. */

export const deTipo = (p: Project, tipo: TipoCircuito): Feeder[] => p.feeders.filter((f) => !f.feedsBoardId && !!f.way && tipoDe(p, f) === tipo);
export const vatiosDe = (f: Feeder | undefined): number => (f?.loadItems ?? []).reduce((s, x) => s + x.quantity * x.unitWatts, 0);

export const PRIMERA_CASA: Practica = {
  id: 'primera-casa', titulo: 'Tu primera casa', abre: 'projects',
  tareas: [
    {
      id: 'crear', en: 'projects', toca: ['Diseñar una instalación', 'Crear y escribir circuitos'],
      haz: 'Toca «Diseñar una instalación». Deja «Casa o apartamento» y toca «Crear y escribir circuitos».',
      bien: 'Con eso basta para empezar: la app armó el medidor y el tablero TD-1. El propietario y la dirección se escriben al final.',
      hecha: (m) => conPasos(m.project) && m.project.id !== m.antes.id && cuantosCircuitos(m.project) === 0 && m.vista !== 'projects'
    },
    {
      id: 'circuitos', en: 'cargas', toca: ['Empezar con los de una casa'],
      haz: 'Toca «Empezar con los de una casa».',
      bien: 'Son seis circuitos: alumbrado, tomas, dos de cocina, lavadora y ducha. En tu obra cambias las cantidades, los vatios y los metros por los de verdad.',
      hecha: (m) => cuantosCircuitos(m.project) >= 6
    },
    {
      id: 'ducha', en: 'cargas', toca: ['Ducha eléctrica', 'Cada una'],
      haz: 'La placa de la ducha dice 5.500 W. Toca la ducha en la tabla y escribe 5500 en «Cada una».',
      bien: 'El breaker subió a 30 A y el cable a 10 AWG, solos. Abre «Por qué este cable» para ver la razón con los números de este circuito.',
      hecha: (m) => vatiosDe(deTipo(m.project, 'ducha')[0]) === 5500
    },
    {
      id: 'aire', en: 'cargas', toca: ['Agregar circuito', 'Circuito', 'Qué alimenta', 'Agregar'],
      haz: 'Agrega un aire acondicionado: toca «Agregar circuito», escógelo en «Qué alimenta» y agrégalo.',
      bien: 'Entró en las dos fases, a 240 V. Abajo se ve la carga del tablero y qué tan parejas quedan las fases.',
      hecha: (m) => deTipo(m.project, 'aire').length > 0
    },
    {
      id: 'mano', en: 'cargas', toca: ['Ducha eléctrica', 'Escoger breaker y cable a mano', 'Breaker'],
      haz: 'Ahora dáñalo a propósito: en la ducha, abre «Escoger breaker y cable a mano» y pon el breaker en 20 A.',
      bien: 'El circuito pide más corriente que esa, así que ese breaker se dispararía. La app lo marcó «No cumple».',
      hecha: (m) => deTipo(m.project, 'ducha').some((f) => problemas(m.project, f).some((x) => x.estado === 'no-cumple'))
    },
    {
      id: 'arreglar', en: 'revisar', toca: ['Revisar', 'Que lo escoja la app'],
      haz: 'Ve al paso 4, Revisar, y toca «Que lo escoja la app».',
      bien: 'Todo cumple otra vez. Revisar junta lo que no cumple de todo el proyecto, con el botón que lo arregla.',
      hecha: (m) => m.vista === 'revisar' && revisar(m.project).pendientes.length === 0
    },
    {
      id: 'unifilar', en: 'design', toca: ['Unifilar'],
      haz: 'Abre el paso 3, Unifilar.',
      bien: 'El diagrama se dibujó solo con lo que escribiste. Toca un tablero para ver sus datos.',
      hecha: (m) => m.vista === 'design'
    },
    {
      id: 'acometida', en: 'acometida', toca: ['Unifilar', 'Acometida'],
      haz: 'En ese mismo paso, abre la pestaña «Acometida».',
      bien: 'Con la demanda de la casa dice el cable, el breaker y el medidor que pide el operador de red. En las otras pestañas están la puesta a tierra, el transformador y los paneles.',
      hecha: (m) => m.vista === 'acometida'
    },
    {
      id: 'portada', en: 'datos', toca: ['Datos', 'Propietario', 'Dirección o lote', 'Quién diseña'],
      haz: 'En el paso 1, Datos, escribe el propietario, la dirección y quién diseña.',
      bien: 'Salen en la portada de la memoria y en el rótulo de los planos. No cambian ningún cálculo.',
      hecha: (m) => revisar(m.project).enBlanco.length === 0
    },
    {
      id: 'memoria', en: 'report', toca: ['Entregar', 'Memoria'],
      haz: 'En el paso 5, Entregar, abre «Memoria».',
      bien: 'Trae las cuentas con sus pasos y el numeral de cada norma. Sale en PDF o en Word, y la firma un ingeniero con matrícula.',
      hecha: (m) => m.vista === 'report'
    },
    {
      id: 'presupuesto', en: 'boq', toca: ['Entregar', 'Presupuesto', 'Usar precios de referencia'],
      haz: 'Abre «Presupuesto» y toca «Usar precios de referencia».',
      bien: 'Son precios de tiendas de Colombia, con su fuente y su fecha. Donde escribas el tuyo, manda el tuyo.',
      hecha: (m) => !!m.project.boq?.referencia
    },
    {
      id: 'guardar', en: 'boq', toca: ['Guardar'],
      haz: 'Toca «Guardar», al lado del nombre del proyecto.',
      bien: 'Queda en Mis proyectos, en Proyectos. La próxima vez abre en la pantalla donde ibas.',
      hecha: (m) => m.guardado && conPasos(m.project)
    }
  ],
  fin: 'Hiciste una casa completa: circuitos, revisión, unifilar, memoria y presupuesto. Cualquier proyecto se hace en ese mismo orden.'
};
