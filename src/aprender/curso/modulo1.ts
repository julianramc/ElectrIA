import tabla220 from '../../norms/tables/ntc-2050-220.json';
import { numeroEs as n } from '../../calc/numeroEs';
import { corrienteDeCarga, potencia } from '../../calc/co/herramientas';
import { factorAgrupamiento } from '../../calc/co/ampacidad';
import { cortoTablero } from '../../calc/co/cortocircuitoProyecto';
import { demandaTablero } from '../../calc/co/demandaTablero';
import { calcularTierra, tierraDeProyecto } from '../../calc/co/puestaTierraProyecto';
import { regulacionCircuito } from '../../calc/co/regulacionProyecto';
import { tuberiasCompartidas } from '../../calc/co/tuberiaCompartida';
import { peorEstado, problemas } from '../../orden/circuitos';
import { revisar } from '../../orden/pendientes';
import type { Project } from '../../types';
import { cambia, casa, casaVacia, conCircuitos, conTransformador, deTipo, fila, sinProteccionTierra, TD, vatiosDe } from './casa';
import { NTC, RETIE, type Leccion } from './tipos';

/** Módulos 1 y 2: empezar, y diseñar una casa. */

const salidas = (p: Project, tipo: Parameters<typeof deTipo>[1]) => deTipo(p, tipo)[0]?.loadItems?.[0]?.quantity;
const cumple = (p: Project, tipo: Parameters<typeof deTipo>[1]) => deTipo(p, tipo).length > 0 && deTipo(p, tipo).every((f) => peorEstado(problemas(p, f)) === 'cumple');
const noCumple = (p: Project, tipo: Parameters<typeof deTipo>[1]) => deTipo(p, tipo).some((f) => problemas(p, f).some((x) => x.estado === 'no-cumple'));
const raiz_kVA = (p: Project) => p.boards.find((b) => b.supply)?.supply?.trafoKva;
const AREA_m2 = 80, TERRENO_ohm_m = 100;

export const EMPEZAR: readonly Leccion[] = [
  {
    id: 'c-instalacion', modulo: 'empezar', titulo: 'La instalación y la app', aprendes: 'Las partes de una instalación, y dónde está cada una en la app.',
    arma: () => {
      const p = casa(), a = fila(p, 'Tomas'), b = fila(cambia(p, 'tomas', { cantidad: 10 }), 'Tomas');
      return {
        bloques: [
          { es: 'texto', t: 'La energía baja del transformador del poste, pasa por el medidor y llega al tablero. De ahí sale un circuito para cada grupo de cosas: unas luces, unos tomas o un equipo grande.' },
          { es: 'figura', id: 'camino', pie: 'De la red al toma. Cada tramo tiene su cable y su protección.' },
          { es: 'lista', filas: [
            ['Acometida', 'El cable que trae la energía de la red hasta el medidor y el primer corte.'],
            ['Alimentador', 'El que va de un tablero a otro. En la app, el del medidor al tablero de la casa sale como «Alimentador de TD-1».'],
            ['Tablero', 'Reparte la energía. Cada breaker protege el cable de un circuito.'],
            ['Circuito ramal', 'El cable que sale de un breaker y termina en las luces, los tomas o un equipo.'],
            ['Puesta a tierra', 'Las varillas y el cable verde o desnudo. En una falla, por ahí vuelve la corriente que hace disparar el breaker.']
          ] },
          { es: 'texto', t: 'En la app es el mismo camino. Tú escribes los circuitos en «Cargas», y lo que va antes sale solo: el tablero, el alimentador, el medidor y el unifilar que los dibuja.' },
          { es: 'ojo', t: 'Escoger primero el tablero y acomodar los circuitos a los puestos que traiga. Es al revés: primero se escriben las cargas, y de ellas sale el tablero.' }
        ],
        practica: {
          id: 'c-instalacion', titulo: 'La instalación y la app', proyecto: casa, abre: 'cargas',
          tareas: [
            { id: 'tomas', en: 'cargas', toca: ['Tomas', 'Salidas'], haz: 'Esta casa ya trae sus circuitos. Toca «Tomas» en la tabla y cambia las salidas de 8 a 10.', bien: `Con dos tomas más, la corriente pasó de ${n(a.corriente_A, 1)} A a ${n(b.corriente_A, 1)} A y el breaker subió de ${a.breaker_A} A a ${b.breaker_A} A.`, hecha: (m) => salidas(m.project, 'tomas') === 10 },
            { id: 'unifilar', en: 'design', toca: ['Unifilar'], haz: 'Abre el paso 3, Unifilar, y sigue el camino: medidor, alimentador, tablero y circuitos.', bien: 'Es el mismo camino del dibujo de la lección. Nadie lo dibujó: salió de los circuitos.', hecha: (m) => m.vista === 'design' },
            { id: 'revisar', en: 'revisar', toca: ['Revisar'], haz: 'Abre el paso 4, Revisar.', bien: 'No hay nada por arreglar: con diez tomas, la casa sigue cumpliendo.', hecha: (m) => m.vista === 'revisar' }
          ],
          fin: 'Ya sabes por dónde entra todo: se escribe en Cargas, y lo demás sale de ahí.'
        },
        preguntas: [
          { p: '¿Qué protege el breaker de un circuito?', opciones: ['El aparato que está conectado', 'El cable de ese circuito', 'A las personas, de un choque'], buena: 1, porque: 'El breaker corta antes de que el cable se caliente de más. El aparato trae su propia protección, y a las personas las cuida el diferencial o el GFCI.' },
          { p: 'Van a poner una lavadora nueva. ¿Por dónde empiezas en la app?', opciones: ['Por el unifilar', 'Por la memoria', 'Por Cargas'], buena: 2, porque: 'En Cargas escribes el circuito. El unifilar, la revisión y la memoria salen de lo que hay ahí.' }
        ]
      };
    }
  },
  {
    id: 'c-potencia', modulo: 'empezar', titulo: 'Tensión, corriente y potencia', aprendes: 'Sacar la corriente de una carga y saber si va a 120 V o a 240 V.',
    arma: () => {
      const ducha = (tension_V: number) => corrienteDeCarga({ fases: 1, tension_V, activa_kW: 3.5, factorPotencia: 1 }).valor!.corriente_A;
      const motor = (factorPotencia: number) => corrienteDeCarga({ fases: 1, tension_V: 120, activa_kW: 0.75, factorPotencia }).valor!.corriente_A;
      const p = casa(), d = fila(cambia(p, 'ducha', { vatios: 5500 }), 'Ducha eléctrica'), aire = corrienteDeCarga({ fases: 1, tension_V: 240, activa_kW: 1.4, factorPotencia: 0.85 }).valor!.corriente_A;
      const enOtra_W = potencia({ fases: 1, tension_V: 208, corriente_A: (5500 / 240) * (208 / 240), factorPotencia: 1 }).valor!.activa_kW * 1000;
      return {
        bloques: [
          { es: 'texto', t: 'A una casa suelen llegar dos fases y un neutro. Entre una fase y el neutro hay 120 V; entre las dos fases, 240 V. Las luces y los tomas van a 120 V. La ducha, la estufa y el aire, a 240 V.' },
          { es: 'figura', id: 'tensiones', pie: 'El transformador del poste da 240 V, y el neutro sale de la mitad.' },
          { es: 'cuenta', titulo: 'Una ducha de 3.500 W', filas: [
            { que: 'A 240 V', como: '3.500 ÷ 240', da: `${n(ducha(240), 1)} A` },
            { que: 'A 120 V', como: '3.500 ÷ 120', da: `${n(ducha(120), 1)} A` }
          ], entonces: 'Con la mitad de la tensión pide el doble de corriente. Por eso los equipos grandes van entre dos fases: el cable es más delgado y la tensión cae menos.' },
          { es: 'cuenta', titulo: 'Un motor de 750 W a 120 V, con factor de potencia 0,8', filas: [
            { que: 'Solo con los vatios', como: '750 ÷ 120', da: `${n(motor(1), 1)} A` },
            { que: 'Con el factor de potencia', como: '750 ÷ (120 × 0,8)', da: `${n(motor(0.8), 1)} A` }
          ], entonces: 'El cable y el breaker se escogen con la segunda. El factor de potencia está en la placa del motor, como cos φ.' },
          { es: 'ojo', t: `No mirar la tensión de la placa. Una ducha de 5.500 W a 240 V, conectada a 208 V, queda en ${n(enOtra_W, 0)} W: calienta menos y el cliente dice que quedó mal instalada.` }
        ],
        practica: {
          id: 'c-potencia', titulo: 'Tensión, corriente y potencia', proyecto: casa, abre: 'cargas',
          tareas: [
            { id: 'ducha', en: 'cargas', toca: ['Ducha eléctrica', 'Cada una'], haz: 'Toca la ducha y escribe 5500 en «Cada una».', bien: `Son 5.500 ÷ 240 = ${n(d.corriente_A, 1)} A. La app puso un breaker de ${d.breaker_A} A y cable ${d.cable}.`, hecha: (m) => vatiosDe(deTipo(m.project, 'ducha')[0]) === 5500 },
            { id: 'motor', en: 'cargas', toca: ['Agregar circuito', 'Circuito', 'Qué alimenta', 'Agregar'], haz: 'Agrega una bomba: toca «Agregar circuito» y escoge «Motor o bomba».', bien: `750 W a 120 V, y pide ${n(motor(0.8), 1)} A: ya cuenta el factor de potencia de 0,8.`, hecha: (m) => deTipo(m.project, 'motor').length > 0 },
            { id: 'fp', en: 'cargas', toca: ['Motor o bomba', 'Factor de potencia'], haz: 'Toca la bomba y cambia el factor de potencia por el de su placa: 0,9.', bien: `Bajó a ${n(motor(0.9), 1)} A. Con mejor factor de potencia, el mismo trabajo pide menos corriente.`, hecha: (m) => deTipo(m.project, 'motor').some((f) => f.powerFactor === 0.9) }
          ],
          fin: 'Con los vatios, la tensión y el factor de potencia ya sale la corriente. De ella depende todo lo demás.'
        },
        preguntas: [
          { p: 'Una ducha de 240 V quedó conectada a 120 V. ¿Qué pasa?', opciones: ['Calienta la mitad', 'Calienta la cuarta parte', 'Se dispara el breaker'], buena: 1, porque: 'Con la mitad de la tensión pasa la mitad de la corriente. La potencia es el producto de las dos: ½ × ½ = ¼.' },
          { p: 'Un aire de 1.400 W a 240 V, con factor de potencia 0,85. ¿Cuánta corriente pide?', opciones: [`${n(1400 / 240, 1)} A`, `${n(aire, 1)} A`, `${n(1400 / 120, 1)} A`], buena: 1, porque: `1.400 ÷ (240 × 0,85) = ${n(aire, 1)} A. La primera respuesta olvida el factor de potencia, y la última usa 120 V.` }
        ]
      };
    }
  }
];

export const CASA: readonly Leccion[] = [
  {
    id: 'c-circuitos', modulo: 'casa', titulo: 'Los circuitos de una casa', aprendes: 'Repartir las cargas en circuitos y cumplir los mínimos de la norma.',
    arma: () => {
      const VAm2 = tabla220.alumbrado.usos.find((u) => u.id === 'vivienda')!.carga_VAm2, VA = VAm2 * AREA_m2, A = VA / 120;
      return {
        bloques: [
          { es: 'texto', t: 'Se hacen varios circuitos para que una falla no apague toda la casa y para que una carga grande no moleste a las demás. La NTC 2050 pide unos mínimos en vivienda.' },
          { es: 'lista', filas: [
            ['Alumbrado y tomas de uso general', `Los que alcancen para ${VAm2} VA por cada metro cuadrado.`],
            ['Tomas de la cocina', 'Mínimo dos circuitos de 20 A, solo para los tomas del mesón, el comedor y la despensa.'],
            ['Zona de ropas', 'Mínimo uno de 20 A.'],
            ['Ducha eléctrica', 'Uno para ella sola, sin derivaciones.'],
            ['Estufa, aire, bomba o cargador', 'Uno para cada equipo.']
          ] },
          { es: 'cuenta', titulo: `Los de uso general, en una casa de ${AREA_m2} m²`, filas: [
            { que: 'Carga', como: `${VAm2} × ${AREA_m2}`, da: `${n(VA, 0)} VA` },
            { que: 'Corriente a 120 V', como: `${n(VA, 0)} ÷ 120`, da: `${n(A, 1)} A` },
            { que: 'Circuitos de 15 A', como: `${n(A, 1)} ÷ 15`, da: `${Math.ceil(A / 15)}` }
          ], entonces: 'Es el mínimo. En la práctica se separan las luces de los tomas: si un toma falla, la casa no queda a oscuras.' },
          { es: 'ojo', t: 'Colgar la ducha del circuito de los tomas porque «ahí pasa el cable». Ese cable no aguanta, y el RETIE pide un circuito solo para ella.' },
          { es: 'normas', refs: [NTC('210.11(C)'), NTC('220.12'), RETIE('3.17.15')] }
        ],
        practica: {
          id: 'c-circuitos', titulo: 'Los circuitos de una casa', proyecto: () => conCircuitos(casaVacia(), ['alumbrado', 'tomas', 'cocina', 'ducha']), abre: 'cargas',
          tareas: [
            { id: 'cocina', en: 'cargas', toca: ['Agregar circuito', 'Circuito', 'Qué alimenta', 'Agregar'], haz: 'A esta casa le faltan dos circuitos. Empieza por la cocina: agrega otro de «Tomas de cocina».', bien: 'Ya están los dos de 20 A. La nevera y el horno pueden trabajar al tiempo sin disparar el breaker.', hecha: (m) => deTipo(m.project, 'cocina').length >= 2 },
            { id: 'ropas', en: 'cargas', toca: ['Agregar circuito', 'Circuito', 'Qué alimenta', 'Agregar'], haz: 'Agrega el que falta: «Lavadora y plancha».', bien: 'Con ese quedan los mínimos de la norma. Cada circuito nuevo entra en la fase que tiene menos carga.', hecha: (m) => deTipo(m.project, 'lavanderia').length >= 1 },
            { id: 'luces', en: 'cargas', toca: ['Alumbrado', 'Cada una'], haz: 'Las luces son LED de 12 W, no de 100 W. Toca «Alumbrado» y cámbialo en «Cada una».', bien: 'El cable no cambió: 14 AWG es el más delgado que se permite en un circuito de 15 A. Con LED sobra espacio para más luces.', hecha: (m) => vatiosDe(deTipo(m.project, 'alumbrado')[0]) === 12 * (salidas(m.project, 'alumbrado') ?? 0) && salidas(m.project, 'alumbrado')! > 0 }
          ],
          fin: 'Esos seis circuitos son la base de casi cualquier casa. A la de verdad le sumas el aire, la bomba o el cargador.'
        },
        preguntas: [
          { p: '¿Cuántos circuitos de 20 A para tomas pide la NTC 2050 en una cocina, como mínimo?', opciones: ['Uno', 'Dos', 'Uno por cada toma'], buena: 1, porque: 'Dos, por 210.11(C)(1). Microondas, freidora y cafetera juntos pasan de lo que da uno solo.' },
          { p: 'El circuito de la ducha va casi vacío. ¿Le puedes colgar un toma del baño?', opciones: ['Sí, si el cable aguanta', 'Sí, si es GFCI', 'No'], buena: 2, porque: 'No. El RETIE pide un circuito exclusivo para la ducha y sin derivaciones, aunque el cable aguante.' }
        ]
      };
    }
  },
  {
    id: 'c-cable', modulo: 'casa', titulo: 'Cable, breaker y tubería', aprendes: 'Escoger el breaker por la carga, y el cable por el breaker.',
    arma: () => {
      const p = casa(), t = fila(p, 'Tomas'), diez = factorAgrupamiento(10), nueve = factorAgrupamiento(9);
      return {
        bloques: [
          { es: 'texto', t: 'El breaker cuida el cable. Por eso los tres números van en cadena: lo que pide la carga, lo que deja pasar el breaker y lo que aguanta el cable. Cada uno es igual o mayor que el anterior.' },
          { es: 'figura', id: 'cadena', pie: 'El circuito de tomas de la casa de práctica.', valores: [`${n(t.corriente_A, 1)} A`, `${t.breaker_A} A`, `${n(t.aguanta_A, 0)} A`] },
          { es: 'lista', filas: [
            ['14 AWG', 'Hasta con breaker de 15 A. Alumbrado.'],
            ['12 AWG', 'Hasta con breaker de 20 A. Tomas, cocina y zona de ropas.'],
            ['10 AWG', 'Hasta con breaker de 30 A. Ducha, calentador y aires grandes.']
          ] },
          { es: 'texto', t: `Si van varios circuitos en el mismo tubo, unos calientan a otros y cada cable aguanta menos. Con más de tres conductores con corriente se aplica un factor: hasta nueve, ${n(nueve, 2)}; con diez, ${n(diez, 2)}. Además, con tres o más cables, el tubo se llena máximo al 40 %.` },
          { es: 'ojo', t: 'El breaker se dispara y alguien lo cambia por uno más grande. Deja de dispararse, y el cable se calienta dentro de la pared. Primero se busca por qué se dispara.' },
          { es: 'normas', refs: [NTC('240.4(D)'), NTC('Tabla 210.24'), NTC('Tabla 310.15(B)(3)(a)'), NTC('Capítulo 9, Tabla 1')] }
        ],
        practica: {
          id: 'c-cable', titulo: 'Cable, breaker y tubería', proyecto: casa, abre: 'cargas',
          tareas: [
            { id: 'grande', en: 'cargas', toca: ['Tomas', 'Escoger breaker y cable a mano', 'Breaker'], haz: 'Haz la prueba del breaker grande: en «Tomas», abre «Escoger breaker y cable a mano» y pon 30 A.', bien: `No cumple. El breaker deja pasar 30 A y el cable ${t.cable} aguanta ${n(t.aguanta_A, 0)} A: se calentaría sin que nada lo corte.`, hecha: (m) => noCumple(m.project, 'tomas') },
            { id: 'arreglar', en: 'cargas', toca: ['Tomas', 'Que lo escoja la app'], haz: 'Déjalo bien: toca «Que lo escoja la app».', bien: `Volvió a ${t.breaker_A} A. También se arregla con un cable más grueso, pero aquí la carga no lo pide.`, hecha: (m) => cumple(m.project, 'tomas') },
            { id: 'tubo', en: 'load-schedule', toca: ['Cargas', 'Tabla completa', 'Juntar circuitos en una tubería', 'Juntar 5 circuitos', 'Subir los calibres'], haz: 'Abre «Tabla completa», baja hasta «Juntar circuitos en una tubería», marca los cinco de 120 V y júntalos.', bien: `Son diez conductores con corriente, así que el factor es ${n(diez, 2)}. Mira los calibres: subieron para que el breaker los siga protegiendo.`, hecha: (m) => tuberiasCompartidas(m.project).some((g) => g.circuitos.length >= 5) }
          ],
          fin: 'La carga manda sobre el breaker, y el breaker sobre el cable. En el tubo, menos circuitos juntos es cable más delgado.'
        },
        preguntas: [
          { p: 'Un circuito pide 17 A. ¿Qué breaker y qué cable le pones?', opciones: ['Breaker de 15 A y 14 AWG', 'Breaker de 20 A y 14 AWG', 'Breaker de 20 A y 12 AWG'], buena: 2, porque: 'El de 15 A se dispara. Con el de 20 A, el 14 AWG queda sin protección: ese calibre va hasta con 15 A.' },
          { p: 'Tienes cinco circuitos de 120 V con cable 12 AWG y breaker de 20 A. ¿Qué te conviene?', opciones: ['Llevarlos todos en un tubo grande', 'Repartirlos en dos tubos', 'Da lo mismo'], buena: 1, porque: `En un solo tubo son diez conductores y el factor baja a ${n(diez, 2)}: habría que subir a 10 AWG. En dos tubos, el 12 AWG alcanza.` }
        ]
      };
    }
  },
  {
    id: 'c-caida', modulo: 'casa', titulo: 'Caída de tensión', aprendes: 'Saber cuándo un cable que aguanta la corriente igual no sirve, por largo.',
    arma: () => {
      const p = casa(), a20 = fila(p, 'Tomas'), lejos = cambia(p, 'tomas', { largo_m: 45 }), a45 = fila(lejos, 'Tomas'), corto = cambia(lejos, 'tomas', { cable_mm2: 3.31 }), interior = regulacionCircuito(corto, deTipo(corto, 'tomas')[0]).valor!.limites.find((l) => l.id === 'interior')!;
      return {
        bloques: [
          { es: 'texto', t: 'El cable tiene resistencia, y en el camino se pierde tensión. Entre más corriente, más metros o menos calibre, más cae. Se nota en luces que bajan cuando arranca algo y en motores que se calientan.' },
          { es: 'figura', id: 'caida', pie: 'Los límites del RETIE, por tramos.', valores: ['3 %', '5 %'] },
          { es: 'texto', t: 'El RETIE pone un máximo de 3 % en la acometida y de 5 % en los alimentadores y el ramal juntos. En una casa, la app cuenta el cable del medidor al tablero como acometida, que es lo más exigente. En Datos está, aparte, el límite que tú te pones para todo el camino.' },
          { es: 'cuenta', titulo: 'El mismo circuito de tomas, más lejos', filas: [
            { que: 'A 20 m', como: `cable ${a20.cable}`, da: `${n(a20.caida_pct, 2)} %` },
            { que: 'A 45 m, con el mismo cable', como: 'cable 12 AWG', da: `${n(fila(corto, 'Tomas').caida_pct, 2)} %` },
            { que: 'A 45 m, con uno más grueso', como: `cable ${a45.cable}`, da: `${n(a45.caida_pct, 2)} %` }
          ], entonces: 'La corriente no cambió y el 12 AWG la aguanta. Se sube a 10 AWG solo por la distancia.' },
          { es: 'ojo', t: 'Medir el largo en línea recta sobre el plano. El cable sube, baja y da vueltas: se mide por donde va el tubo, hasta la última salida.' },
          { es: 'normas', refs: [RETIE('Título 26, literal f'), NTC('210.19(A)(1), nota 4')] }
        ],
        practica: {
          id: 'c-caida', titulo: 'Caída de tensión', proyecto: casa, abre: 'cargas',
          tareas: [
            { id: 'largo', en: 'cargas', toca: ['Tomas', 'Largo del cable'], haz: 'Los tomas quedaron en el solar, a 45 m. Toca «Tomas» y escríbelo en «Largo del cable».', bien: `El cable subió a ${a45.cable} y el breaker siguió en ${a45.breaker_A} A. Lo cambió la distancia, no la corriente.`, hecha: (m) => deTipo(m.project, 'tomas').some((f) => f.lengthM === 45) },
            { id: 'delgado', en: 'cargas', toca: ['Tomas', 'Escoger breaker y cable a mano', 'Cable'], haz: 'Mira qué pasaría por ahorrar cable: en «Escoger breaker y cable a mano», pon 12 AWG.', bien: `No cumple: cae ${n(interior.caida_pct, 2)} % en el ramal, y el RETIE permite ${n(interior.limite_pct, 0)} %.`, hecha: (m) => noCumple(m.project, 'tomas') && deTipo(m.project, 'tomas').some((f) => f.lengthM === 45) },
            { id: 'arreglar', en: 'revisar', toca: ['Revisar', 'Que lo escoja la app'], haz: 'Arréglalo desde Revisar, con «Que lo escoja la app».', bien: 'Otra salida, si son muchos metros, es poner un tablero más cerca de las cargas.', hecha: (m) => cumple(m.project, 'tomas') }
          ],
          fin: 'Un cable se escoge dos veces: por la corriente y por la caída. Queda el más grueso de los dos.'
        },
        preguntas: [
          { p: 'La caída de un circuito dio 6 % y el cable aguanta bien la corriente. ¿Qué haces?', opciones: ['Subir el breaker', 'Subir el calibre del cable', 'Nada, el cable aguanta'], buena: 1, porque: 'Un cable más grueso tiene menos resistencia. El breaker no tiene nada que ver con la caída.' },
          { p: 'Duplicas el largo de un circuito y dejas la carga y el cable iguales. ¿Qué pasa con la caída del ramal?', opciones: ['Se duplica', 'Sube cuatro veces', 'No cambia'], buena: 0, porque: 'El doble de cable tiene el doble de resistencia. La caída del ramal crece igual que los metros.' }
        ]
      };
    }
  },
  {
    id: 'c-demanda', modulo: 'casa', titulo: 'Demanda y acometida', aprendes: 'Calcular la carga con que se escogen el alimentador y la acometida.',
    arma: () => {
      const p = casa(), con = { ...p, boards: p.boards.map((b) => (b.id === TD ? { ...b, demanda: { metodo: 'general' as const, area_m2: AREA_m2 } } : b)) };
      const d = demandaTablero(con, con.boards.find((b) => b.id === TD))!.resultado.valor!, antes = fila(p, 'TD-1', 'MEDIDOR') ?? fila(p, 'Alimentador de TD-1', 'MEDIDOR'), despues = fila(con, antes.nombre, 'MEDIDOR');
      return {
        bloques: [
          { es: 'texto', t: 'En una casa no se prende todo al tiempo. Si la acometida se escoge sumando todo, sale más gruesa y más cara de lo necesario. La demanda es la parte que sí puede estar prendida junta.' },
          { es: 'texto', t: 'La NTC 2050 trae los factores. En vivienda, el alumbrado, la cocina y la zona de ropas se suman: los primeros 3.000 VA cuentan completos y el resto, al 35 %. La ducha y los demás equipos fijos cuentan completos, y desde cuatro equipos, al 75 %.' },
          { es: 'cuenta', titulo: `La casa de práctica, de ${AREA_m2} m²`, filas: [
            ...d.grupos.filter((g) => g.demanda_VA > 0).map((g) => ({ que: g.nombre, ...(Math.abs(g.factor - 1) > 1e-9 && { como: `${n(g.contada_VA, 0)} VA × ${n(g.factor, 2)}` }), da: `${n(g.demanda_VA, 0)} VA` })),
            { que: 'Demanda', da: `${n(d.demanda_VA, 0)} VA` }
          ], entonces: `Sumando todo serían ${n(d.conectada_VA, 0)} VA. Con la demanda se escogen el alimentador, el medidor y la acometida; los circuitos no cambian.` },
          { es: 'ojo', t: 'Usar el factor de demanda en un circuito ramal. Ahí sí puede estar todo prendido: el factor es para el alimentador y la acometida.' },
          { es: 'normas', refs: [NTC('Tabla 220.42'), NTC('220.52'), NTC('220.53')] }
        ],
        practica: {
          id: 'c-demanda', titulo: 'Demanda y acometida', proyecto: casa, abre: 'load-schedule',
          tareas: [
            { id: 'metodo', en: 'load-schedule', toca: ['Cargas', 'Tabla completa', 'Cómo se calcula'], haz: 'Baja hasta «Demanda del tablero» y en «Cómo se calcula» escoge «NTC 2050, general».', bien: 'La norma pide el área de la casa para la carga de alumbrado: falta escribirla.', hecha: (m) => m.project.boards.some((b) => b.demanda?.metodo === 'general') },
            { id: 'area', en: 'load-schedule', toca: ['Cargas', 'Tabla completa', 'Área construida'], haz: `Escribe ${AREA_m2} en «Área construida».`, bien: `La demanda quedó en ${n(d.demanda_VA / 1000, 2)} kVA. El alimentador pasó de ${n(antes.corriente_A, 1)} A a ${n(despues.corriente_A, 1)} A, con los mismos aparatos en la casa.`, hecha: (m) => m.project.boards.some((b) => b.demanda?.area_m2 === AREA_m2) },
            { id: 'acometida', en: 'acometida', toca: ['Unifilar', 'Acometida'], haz: 'Abre el paso 3 y su pestaña «Acometida».', bien: 'Aquí la app usa esa demanda con las tablas del operador de red: salen el cable, el breaker y el medidor que te va a pedir.', hecha: (m) => m.vista === 'acometida' }
          ],
          fin: 'Los circuitos se calculan con lo que tienen conectado. El alimentador y la acometida, con la demanda.'
        },
        preguntas: [
          { p: '¿Con qué escoges el breaker del circuito de la cocina?', opciones: ['Con su carga completa', 'Con la carga por el factor de demanda', 'Con la demanda de toda la casa'], buena: 0, porque: 'En un ramal puede estar todo prendido. El factor de demanda es para el alimentador y la acometida.' },
          { p: 'En vivienda, ¿cuánto cuenta el alumbrado que pasa de los primeros 3.000 VA?', opciones: ['100 %', '75 %', '35 %'], buena: 2, porque: 'La Tabla 220.42 cuenta completos los primeros 3.000 VA y al 35 % lo que sigue. El 75 % es para cuatro o más equipos fijos.' }
        ]
      };
    }
  },
  {
    id: 'c-tierra', modulo: 'casa', titulo: 'Tierra, neutro y diferencial', aprendes: 'Qué hace cada uno, dónde se unen y dónde se exige protección contra fugas.',
    arma: () => {
      const con = (cantidad: number) => calcularTierra({ resistividad_ohm_m: TERRENO_ohm_m, cantidad }).varillas!.valor!, una = con(1), dos = con(2);
      return {
        bloques: [
          { es: 'texto', t: 'Por el neutro vuelve la corriente siempre que algo está prendido. Por la tierra no pasa nada, hasta que un cable toca la carcasa de un aparato. Ahí la tierra le da un camino fácil a la corriente, y el breaker se dispara.' },
          { es: 'figura', id: 'tierra', pie: 'El neutro y la tierra se unen una sola vez, en el primer corte. De ahí en adelante van separados.' },
          { es: 'lista', filas: [
            ['Breaker', 'Corta por sobrecarga y por cortocircuito. Una fuga pequeña por el cuerpo de alguien no lo dispara.'],
            ['GFCI', 'Compara lo que sale por la fase con lo que vuelve por el neutro. Si faltan 6 mA, corta. Va en el toma o en el breaker.'],
            ['Diferencial', 'Hace lo mismo. Para proteger personas es de 30 mA o menos.'],
            ['Varilla', 'Lleva a tierra los rayos y fija la tensión de la instalación. Sola no hace disparar un breaker: para eso está el cable de tierra hasta el tablero.']
          ] },
          { es: 'cuenta', titulo: `Una varilla de 2,4 m en un terreno de ${TERRENO_ohm_m} Ω·m`, filas: [
            { que: 'Una varilla', da: `${n(una.resistencia_ohm, 1)} Ω` }, { que: 'Dos, separadas', da: `${n(dos.resistencia_ohm, 1)} Ω` }
          ], entonces: `El valor de referencia del RETIE para la acometida de una casa es ${n(una.maximo_ohm, 0)} Ω. El terreno se mide: cambia mucho de un lote a otro.` },
          { es: 'ojo', t: 'Unir el neutro y la tierra en el toma porque «es lo mismo». La carcasa del aparato queda haciendo de neutro: si ese neutro se suelta, queda con tensión.' },
          { es: 'normas', refs: [RETIE('3.25'), RETIE('3.12.3'), RETIE('3.17.15'), NTC('210.8')] }
        ],
        practica: {
          id: 'c-tierra', titulo: 'Tierra, neutro y diferencial', proyecto: () => sinProteccionTierra(casa()), abre: 'revisar',
          tareas: [
            { id: 'gfci', en: 'revisar', toca: ['Revisar', 'Poner GFCI en el toma'], haz: 'En esta casa nadie pensó en las fugas. Toca «Poner GFCI en el toma» en los de la cocina y la zona de ropas.', bien: 'Donde hay agua cerca, la NTC 2050 pide esa protección. Se prueba cada mes con el botón TEST.', hecha: (m) => [...deTipo(m.project, 'cocina'), ...deTipo(m.project, 'lavanderia')].every((f) => f.tierra?.enToma) },
            { id: 'ducha', en: 'revisar', toca: ['Revisar', 'Usar breaker con diferencial de 30 mA'], haz: 'Falta la ducha: toca «Usar breaker con diferencial de 30 mA».', bien: 'El RETIE lo pide cuando la ducha no es blindada, que es lo normal: el agua toca la resistencia.', hecha: (m) => cumple(m.project, 'ducha') },
            { id: 'terreno', en: 'earthing', toca: ['Unifilar', 'Puesta a tierra', 'Resistividad del terreno'], haz: `En el paso 3 abre «Puesta a tierra» y escribe ${TERRENO_ohm_m} en «Resistividad del terreno».`, bien: `Con una varilla da ${n(una.resistencia_ohm, 1)} Ω: pasa de los ${n(una.maximo_ohm, 0)} Ω de referencia.`, hecha: (m) => m.project.puestaTierra?.resistividad_ohm_m === TERRENO_ohm_m },
            { id: 'varillas', en: 'earthing', toca: ['Unifilar', 'Puesta a tierra', 'Cantidad de varillas'], haz: 'Sube la «Cantidad de varillas» hasta que cumpla.', bien: `Con dos queda en ${n(dos.resistencia_ohm, 1)} Ω. No es la mitad exacta, porque las dos comparten parte del terreno.`, hecha: (m) => (m.project.puestaTierra?.cantidad ?? 1) > 1 && tierraDeProyecto(m.project)?.varillas?.valor?.estado === 'cumple' }
          ],
          fin: 'El neutro trabaja siempre, la tierra solo en una falla, y el diferencial es el que cuida a las personas.'
        },
        preguntas: [
          { p: 'Una persona toca una fase y le pasan 50 mA. ¿Qué corta?', opciones: ['El breaker de 20 A', 'El GFCI o el diferencial', 'La varilla de puesta a tierra'], buena: 1, porque: 'Para un breaker de 20 A, 50 mA no son nada. El GFCI ve que esa corriente no volvió por el neutro y corta.' },
          { p: '¿Dónde se unen el neutro y la tierra?', opciones: ['En cada tablero', 'En cada toma', 'Una sola vez, en el primer corte'], buena: 2, porque: 'Si se unen otra vez más adelante, parte de la corriente del neutro se va por las tierras y las carcasas.' }
        ]
      };
    }
  },
  {
    id: 'c-corto', modulo: 'casa', titulo: 'Cortocircuito y protecciones', aprendes: 'Escoger breakers que puedan cortar el cortocircuito del sitio.',
    arma: () => {
      const con = (kVA: number, b: string) => cortoTablero(conTransformador(casa(), kVA), b).valor!.mayor_kA, kA = (kVA: number, b: string) => `${n(con(kVA, b), 1)} kA`;
      return {
        bloques: [
          { es: 'texto', t: 'En un cortocircuito casi no hay resistencia y la corriente llega a miles de amperios. Un breaker tiene dos números: la corriente a la que trabaja, como 20 A, y la mayor que puede cortar sin dañarse, como 10 kA. El segundo no puede ser menor que el cortocircuito del sitio.' },
          { es: 'figura', id: 'corto', pie: 'Con un transformador de 75 kVA. Baja con cada metro de cable.', valores: [kA(75, 'MEDIDOR'), kA(75, TD)] },
          { es: 'cuenta', titulo: 'El cortocircuito de la casa de práctica, en su tablero', filas: [
            { que: 'Transformador de 25 kVA', da: kA(25, TD) }, { que: 'Transformador de 75 kVA', da: kA(75, TD) }
          ], entonces: 'El mismo tablero, con el mismo cable. Lo cambió el transformador de la calle: por eso la app lo pregunta en Datos.' },
          { es: 'texto', t: 'También importa quién se dispara. Si falla un toma, debe caer su breaker y no el de toda la casa. Para una sobrecarga basta con que el de arriba sea al menos 1,6 veces el de abajo. En un cortocircuito hay que mirar las tablas del fabricante.' },
          { es: 'ojo', t: 'Suponer que todos los breakers cortan lo mismo. Los de riel más económicos suelen ser de 6 kA. Al lado de un transformador grande no alcanzan, y al cortar pueden explotar.' },
          { es: 'normas', refs: [NTC('110.9'), RETIE('Artículo 3.8.1, literal a')] }
        ],
        practica: {
          id: 'c-corto', titulo: 'Cortocircuito y protecciones', proyecto: () => conTransformador(casa(), 75), abre: 'revisar',
          tareas: [
            { id: 'tablero', en: 'revisar', toca: ['Revisar', `Usar breakers de 10 kA en ${TD}`], haz: `Compraron los breakers de 6 kA sin mirar que el transformador del poste es de 75 kVA. Toca «Usar breakers de 10 kA en ${TD}».`, bien: `Ahí el cortocircuito es de ${kA(75, TD)}. Cambiaron todos los del tablero, porque es el mismo para los que salen de él.`, hecha: (m) => m.project.feeders.filter((f) => f.boardId === TD).every((f) => f.breakerIcuKa >= 10) },
            { id: 'medidor', en: 'revisar', toca: ['Revisar', 'Usar breakers de 25 kA en MEDIDOR'], haz: 'Falta el del medidor, que está más cerca del transformador. Arréglalo también.', bien: `Ahí el cortocircuito es de ${kA(75, 'MEDIDOR')}. Entre más cerca del transformador, más corriente tiene que cortar.`, hecha: (m) => revisar(m.project).pendientes.every((x) => x.estado !== 'no-cumple') },
            { id: 'trafo', en: 'datos', toca: ['Datos', 'Transformador que te alimenta'], haz: 'Mira cuánto pesa el transformador. En Datos, cambia «Transformador que te alimenta» por uno de 25 kVA.', bien: `En el mismo tablero, el cortocircuito bajó de ${kA(75, TD)} a ${kA(25, TD)}. Cuando lo cambias en Datos, la app vuelve a escoger los breakers.`, hecha: (m) => raiz_kVA(m.project) === 25 }
          ],
          fin: 'Antes de comprar los breakers, mira la placa del transformador. De ella sale cuánto tienen que cortar.'
        },
        preguntas: [
          { p: '¿Dónde es mayor el cortocircuito?', opciones: ['En el tablero más lejano', 'Junto al transformador', 'Es igual en toda la casa'], buena: 1, porque: 'Cada metro de cable suma resistencia y baja la corriente de falla. Al lado del transformador casi no hay cable.' },
          { p: 'En un tablero con 8 kA de cortocircuito, ¿sirve un breaker de 20 A y 6 kA?', opciones: ['Sí, porque la carga es de 20 A', 'No', 'Solo si el cable es grueso'], buena: 1, porque: 'Tiene que cortar al menos los 8 kA del sitio. El siguiente que se consigue es de 10 kA.' }
        ]
      };
    }
  },
  {
    id: 'c-revisar', modulo: 'casa', titulo: 'Revisar y entregar', aprendes: 'Encontrar y arreglar los errores de un proyecto, y saber qué se entrega.',
    arma: () => ({
      bloques: [
        { es: 'texto', t: 'Un proyecto se revisa antes de imprimirlo. En la app es una sola lista: lo que no cumple va en rojo y lo que falta por escribir, en amarillo. Casi todo trae el botón que lo arregla.' },
        { es: 'lista', filas: [
          ['Memoria de cálculo', 'Las cuentas con sus pasos y el numeral de cada norma.'],
          ['Unifilar', 'De la red al último circuito, con breakers, cables y tuberías.'],
          ['Planos', 'Dónde va cada salida y por dónde va el tubo.'],
          ['Cuadro de cargas', 'Los circuitos de cada tablero y cómo quedan las fases.'],
          ['Presupuesto', 'Las cantidades con sus precios. No lo pide el RETIE, lo pide el cliente.']
        ] },
        { es: 'texto', t: 'El diseño lo firma un ingeniero con matrícula, con su nombre y su número. Si algo no aplica a tu proyecto, la memoria lo dice y explica por qué: el RETIE pide que quede escrito.' },
        { es: 'ojo', t: 'Entregar con los datos de ejemplo. Un largo o unos vatios que nadie midió dan un cálculo que cumple en el papel y falla en la obra.' },
        { es: 'normas', refs: [RETIE('3.2.1'), RETIE('3.3.1.1'), RETIE('3.3.1.2')] }
      ],
      practica: {
        id: 'c-revisar', titulo: 'Revisar y entregar', proyecto: casaConFallas, abre: 'revisar',
        tareas: [
          { id: 'rojo', en: 'revisar', toca: ['Revisar', 'Poner GFCI en el toma', 'Que lo escoja la app'], haz: 'Esta casa tiene tres errores. Lee cada uno y arréglalo con su botón.', bien: 'Eran un breaker chico para la ducha, un cable delgado para tomas lejanos y una cocina sin GFCI: los tres más comunes.', hecha: (m) => revisar(m.project).pendientes.every((x) => x.estado !== 'no-cumple') },
          { id: 'amarillo', en: 'cargas', toca: ['Cargas', 'Aire acondicionado', 'Largo del cable'], haz: 'Queda uno en amarillo: al aire le falta el largo. En Cargas, ábrelo y escribe los 16 m que mediste.', bien: 'Sin ese dato la app no inventa: lo deja pendiente hasta que lo midas.', hecha: (m) => revisar(m.project).pendientes.length === 0 },
          { id: 'memoria', en: 'report', toca: ['Entregar', 'Memoria'], haz: 'Ahora sí: en el paso 5, Entregar, abre «Memoria».', bien: 'Léela como la leería el revisor: en cada capítulo está la cuenta, el límite y si cumple.', hecha: (m) => m.vista === 'report' }
        ],
        fin: 'Con esto ya puedes hacer una casa de principio a fin. Las lecciones que siguen son de la obra.'
      },
      preguntas: [
        { p: 'Un numeral del diseño detallado no aplica a tu casa. ¿Qué haces?', opciones: ['Lo quitas de la memoria', 'Lo dejas escrito, con la razón', 'Lo calculas de todas formas'], buena: 1, porque: 'El RETIE pide que el diseñador mencione lo que no aplica y diga por qué.' },
        { p: 'Falta el largo de un circuito y no has ido a la obra. ¿Qué pones?', opciones: ['Un número grande, por si acaso', 'Nada: queda pendiente hasta medirlo', 'El mismo de otro circuito'], buena: 1, porque: 'Un número inventado se vuelve un dato. En amarillo, tú y el que revise saben que falta medirlo.' }
      ]
    })
  }
];

/** Tres errores de cálculo y un dato que falta. */
export function casaConFallas(): Project {
  let p = conCircuitos(casa(), ['aire']);
  p = cambia(cambia(p, 'ducha', { vatios: 5500 }), 'ducha', { breaker_A: 20 });
  p = cambia(cambia(p, 'tomas', { largo_m: 45 }), 'tomas', { cable_mm2: 3.31 });
  const cocina = deTipo(p, 'cocina')[0].id;
  p = { ...p, feeders: p.feeders.map((f) => (f.id === cocina ? { ...f, tierra: undefined } : f)) };
  return cambia(p, 'aire', { largo_m: 0 });
}
