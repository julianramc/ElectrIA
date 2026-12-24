import type { Release } from './whatsNew';

/** Lo que ElectrIA agrega sobre el programa original. Es lo que se ve en «Novedades» cuando la app está en español. */
export const NOVEDADES: Release[] = [
  {
    version: 'ElectrIA', date: '2026-12-23',
    items: [
      { title: 'Perfil Colombia', text: 'Los proyectos nuevos usan NTC 2050 y RETIE: calibres en AWG y kcmil, colores de conductores, circuitos ramales y límites de caída de tensión.' },
      { title: 'Red residencial 120/240 V', text: 'El motor calcula la red monofásica trifilar: circuitos a 120 V, equipos a 240 V, neutro y balance entre fases.' },
      { title: 'Herramientas de bolsillo', text: 'Ley de Ohm, potencia, factor de potencia, conversión de calibres y sección mínima, con los pasos y la referencia de cada resultado.' },
      { title: 'Guías de instalación', text: 'Desde el inicio, paso a paso y con esquema en 3D: qué comprar, cómo se conecta cada cable, por dónde pasa la corriente, cómo probarlo y cuándo llamar a un electricista. Van la luz exterior con fotocelda (aparte o integrada en la luminaria), el toma de 120 V, la luz con suiche conmutable, la ducha eléctrica y el motor.' },
      { title: 'Energía solar de un año', text: 'Elige una de las 32 capitales o importa los datos de otro sitio, y la página Solar simula el año hora por hora: energía de cada mes, inclinación, orientación y cada pérdida a la vista. Funciona sin internet y también en redes 120/240 V.' },
      { title: 'Consumo y batería', text: 'Con el consumo de tu factura, la página Solar dice cuánto cubren los paneles, cuánto sobra y cuánto hay que comprar, con batería o sin ella. También sirve para sistemas aislados, con sus días de autonomía.' },
      { title: 'Excedentes con la CREG 174', text: 'Con la tarifa de tu comercializador, la página Solar calcula el crédito de energía, la venta de lo que sobra y el ahorro del año. Los precios los escribes tú.' },
      { title: 'Demanda del tablero', text: 'En el cuadro de cargas eliges cómo se calcula la demanda máxima: con los factores de la NTC 2050 para una casa o un local, o con las curvas de EPM para el tablero de varias viviendas. Se ve el factor de cada tipo de carga y la acometida usa ese valor.' },
      { title: 'Calibre y tubería', text: 'Cada circuito dice en qué tubería caben sus conductores y qué tan llena queda. En Cálculos rápidos puedes sacar el calibre, la protección y la tierra de una carga, y la tubería de cualquier grupo de cables.' },
      { title: 'Regulación de tensión', text: 'La página de caída de tensión separa la acometida, los alimentadores y el ramal, y los compara con lo que exige el RETIE y lo que recomienda la NTC 2050. En Cálculos rápidos puedes hacer la misma cuenta sin tener un proyecto.' },
      { title: 'Protecciones', text: 'La página de protección dice qué circuitos necesitan GFCI o diferencial, por el lugar de las tomas, y cuáles no lo tienen. También revisa que cada interruptor guarde la proporción con el de arriba. En Cálculos rápidos hay una tarjeta para el circuito de un motor: conductor, interruptor o fusible y relé térmico.' },
      { title: 'Cortocircuito', text: 'Con la potencia y la impedancia del transformador que te alimenta, la página de protección calcula el cortocircuito en cada tablero, también en 120/240 V, y dice qué interruptores no lo aguantan. En Cálculos rápidos está la misma cuenta para un transformador y un cable.' },
      { title: 'Acometida de EPM', text: 'Con la carga y la longitud, la app dice si la medida es directa o con transformadores de corriente, qué medidor va, el calibre, el interruptor, la caja o el tablero y la tubería. También da la lista de lo que se revisa en el sitio, con el numeral de cada norma.' },
      { title: 'Puesta a tierra', text: 'Escribes la resistividad del terreno y la app calcula la resistencia de tus varillas y cuántas faltan para cumplir. Para una subestación calcula la malla completa: resistencia, tensión de paso y de contacto y calibre del conductor, con los límites del RETIE.' },
      { title: 'Memoria de cálculo', text: 'Con un botón sale la memoria del proyecto en PDF o en Word: cargas, acometida, cortocircuito, conductores, regulación, protecciones, puesta a tierra y solar, con las fórmulas, los números y el numeral de cada norma. Al final queda la lista de lo que falta por revisar.' },
      { title: 'Presupuesto', text: 'En Cantidades y costo salen los materiales de tu proyecto: tableros por polos, medidor y caja de EPM, cable, tubería, varillas y salidas. Escribes los precios en pesos, o los importas, y la app suma administración, imprevistos, utilidad e IVA. Se guarda en PDF y en un Excel con fórmulas.' },
      { title: 'Transformador', text: 'En Media tensión, con la demanda de tu proyecto y lo que va a crecer, la app dice la potencia del transformador, el fusible y el interruptor más grandes que se permiten, las pérdidas de energía del año y la caída. Con un botón queda en el proyecto y el cortocircuito se calcula con él.' },
      { title: 'Red aérea de 13,2 kV', text: 'Armas la red por tramos, con sus transformadores y ramales, y la app dice la caída hasta cada punto, qué tan cargado va el conductor según el clima, las pérdidas del año y el calibre más pequeño que cumple. Trae un ramal de ejemplo.' },
      { title: 'Estructuras de la red aérea', text: 'La app escoge la estructura de EPM de cada poste según el vano, el giro de la línea y el conductor, y cuenta postes, retenidas y puestas a tierra. Si el vano es muy largo, dice cuál sirve. Trae el catálogo con dibujos y límites.' },
      { title: 'Retenidas', text: 'Donde la línea gira, se deriva o termina, la app calcula cuánto jalan los cables con viento y dice el cable de la retenida, la varilla según el suelo y a qué distancia va el ancla, con un dibujo a escala. También da la tabla de tendido, y todo sale en la memoria de cálculo.' },
      { title: 'Preguntar al RETIE', text: 'Desde el inicio, pregunta como hablas en la obra: sale el párrafo del RETIE que responde, con su numeral y su página, y las tablas como se publicaron. Si la pregunta es una cuenta, la app la hace y dice qué supuso. Funciona sin internet, y en toda la app las citas del RETIE abren su artículo.' },
      { title: 'Todo en español', text: 'Pantallas, planos, cuadros de cargas, cantidades en pesos e informes en español de Colombia.' }
    ]
  }
];
