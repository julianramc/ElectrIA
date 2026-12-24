import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TABLAS } from '../data/retie/tablas';
import { limpiarDicho } from '../ia/numeros';
import { leerPedido } from './leerPedido';
import { consultarTablas, cuantoDice, leerTabla, renglon, seguirTabla, tablasDe } from './leerTablas';
import { llano } from './raiz';

/** Cada valor está en la tabla que se nombra (src/data/retie/tablas.ts, que se compara con el texto oficial). Aquí se prueba que la pregunta llegue a su casilla. */
const RESPONDE: [string, string, RegExp][] = [
  ['¿a qué distancia de una ventana puede pasar una línea de 13,2?', '3.10.1.a', /^2,3 m /],
  ['¿qué tan lejos del balcón debe ir la red de 34.5 kV?', '3.10.1.a', /^2,3 m /],
  ['¿a qué altura de la terraza debe pasar un cable de 13.2?', '3.10.1.a', /^4,1 m .*«c»/],
  ['altura mínima de una línea de 13.2 sobre una calle', '3.10.2.a', /^5,6 m .*cruces/],
  ['¿a qué altura va la red de baja tensión cuando cruza una avenida?', '3.10.2.a', /^5,6 m .*grandes avenidas/],
  ['¿a qué altura pasa una línea de 115 kV sobre un río navegable?', '3.10.2.a', /^10,6 m /],
  ['altura de una línea de 34,5 sobre un cultivo', '3.10.2.a', /^5,6 m /],
  ['¿qué altura mínima sobre una cancha de fútbol, línea de 13,2?', '3.10.2.a', /^12 m /],
  ['una línea de 13,2 cruza por encima de una de 34,5, ¿cuánto las separo?', '3.10.3.a', /^1,2 m .*34,5 kV arriba y la de 13,2 kV abajo/],
  ['¿cuánto separo la línea de 13,2 de la fibra óptica cuando se cruzan?', '3.10.3.a', /^1,8 m /],
  ['¿cuánto separo horizontalmente las fases de 13,2 en la misma cruceta?', '3.10.4.a', /^34,5 cm, que son 30 más 1 cm por kV sobre 8,7/],
  ['en el mismo poste una línea de 13,2 arriba y una de 220 V abajo, ¿a qué distancia?', '3.10.4.b', /^0,456 m, que son 0,4 más 0,01/],
  ['¿cuál es el límite de aproximación restringida a un tablero de 480 V?', '3.10.5.b', /0,30 m/],
  ['¿a qué distancia me puedo parar de un tablero energizado de 220 V?', '3.10.5.b', /3,0 m .*1,0 m .*0,30 m/],
  ['¿Cuál es el máximo tiempo permitido para inspección visual y mediciones en sistemas críticos de media tensión?', '3.12.6.a', /críticos.* cada 1 año,/],
  ['¿Cuánto mide la zona de trabajo horizontal en una subestación con BIL de 1.425 kV?', '3.22.1.c', /^Para un BIL de 1\.?425 kV: .*4,77 m/],
  ['Según el sistema monofásico de 120 V con dos hilos, ¿cómo debe quedar el conductor de tierra de protección?', '3.5.a', /desnudo o verde/],
  ['límite de campo magnético para el público', '3.11.1.a', /^200 µT/],
  ['tensión de contacto máxima si la falla se despeja en 0,5 segundos', '3.12.1.a', /80 V .*164 V/],
  ['constante KF para varilla de acero recubierta de cobre', '3.12.2.2.a', /KF = 14,64/],
  ['¿cuántos ohmios máximo la puesta a tierra de una casa?', '3.12.3.a', /^25 Ω/],
  ['resistencia máxima de puesta a tierra para una subestación de media tensión', '3.12.3.a', /^10 Ω/],
  ['¿cada cuánto se mide la puesta a tierra de un edificio?', '3.12.6.a', /cada 5 años/],
  ['¿qué calibre mínimo lleva una bajante de cobre en cable?', '3.13.1.3.2.a', /50 mm²/],
  ['¿cada cuánto van las bajantes con nivel de protección III?', '3.13.1.3.2.b', /^15 m /],
  ['¿qué tan cerca puede trabajar un liniero de una línea viva de 13,2 kV?', '3.15.6.a', /0,95 m/],
  ['¿un ayudante a qué distancia de una línea de 34,5 se puede arrimar?', '3.15.8.a', /3 m\b/],
  ['¿desde cuántos kWh una batería de litio tiene requisitos especiales?', '3.17.3.a', /^20 kWh/],
  ['¿qué distancia va de una cerca eléctrica a una línea de 13,2?', '3.17.9.a', /^4 m /],
  ['ancho de servidumbre de una línea de 110 kV en torres', '3.19.1.a', /^20 m /],
  ['¿cuánto mide la servidumbre de 230 kV en postes a doble circuito?', '3.19.1.a', /^30 m /],
  ['¿a qué distancia del cerramiento va la malla de una subestación de 13,2?', '3.22.1.a', /^3,1 m /],
  ['¿cuánto debe haber de la pared a las partes vivas en una subestación de 13,2 kV?', '3.22.1.b', /^1,8 m /],
  ['¿qué poste necesito para un transformador de 75 kVA?', '3.23.3.a', /mayor o igual a 510 kgf/],
  ['¿qué temperatura máxima puede tener una manija metálica?', '3.28.4.7.a', /^55 °C/],
  ['¿de qué color son las fases en 208/120?', '3.5.a', /amarillo, azul y rojo/],
  ['¿de qué color va el neutro?', '3.5.a', /^Blanco\. En sistemas de 480\/277 V también puede ser gris/],
  ['¿de qué color va el positivo de los paneles?', '3.5.b', /positivo en rojo/],
  ['diámetro mínimo de una varilla de cobre para puesta a tierra', '2.3.15.1.1.a', /12,7 mm/],
  ['espesor mínimo de un tubo EMT de 3/4', '2.3.29.4.1.a', /1,24 mm/],
  ['¿qué grosor tiene un PVC SCH 40 de 1 1/2?', '2.3.29.4.1.a', /3,68 mm/],
  ['¿cuántas mujeres se protegen con un diferencial que dispara a 10 mA?', '1.5.1.2.a', /60 %/],
  ['¿de qué color es una señal de prohibición?', '1.3.3.3.a', /redonda, de color blanco/]
];

describe('las preguntas que contesta una tabla del RETIE', () => {
  it.each(RESPONDE)('%s', (pregunta, id, dice) => {
    const r = consultarTablas(pregunta);
    expect(r.map((x) => x.tabla.id)).toEqual([id]);
    expect(r[0].texto).toMatch(dice);
    expect(r[0].texto).toContain(`(RETIE ${r[0].tabla.numeral}, Tabla ${id})`);
  });

  it('no contesta lo que ninguna tabla dice', () => {
    for (const q of ['¿a qué distancia de la pared va el tablero?', '¿a qué altura va un toma en la cocina?', '¿qué cable lleva una ducha de 5500 W a 220 V a 18 metros?', '¿se puede sembrar árboles en la servidumbre?', '¿qué resistencia me da una varilla de 2,4 m?', '¿De qué tamaño es la caja para revisar la varilla de tierra?',
      '¿Qué significa una señal triangular amarilla?', '¿Hasta qué distancia por fuera de la cerca de la subestación se miden las tensiones de paso?', '¿quién puede revisar la puesta a tierra?', '¿cómo se mide la resistencia de puesta a tierra?', '¿de qué color se pintan los tubos eléctricos?', '¿a qué altura va el breaker?', '¿a qué profundidad se entierra la varilla?'])
      expect(consultarTablas(q).map((r) => r.tabla.id), q).toEqual([]);
  });

  it('si la pregunta no dice quién, van las dos distancias, y si falta el dato, las opciones', () => {
    expect(consultarTablas('¿qué tanto se puede acercar una persona a una línea de 13,2?').map((r) => r.texto.match(/\d(?:,\d+)? m\b/)?.[0])).toEqual(['0,95 m', '3 m']);
    const techo = consultarTablas('¿qué tan retirado va un cable de baja tensión del techo de una casa?')[0];
    expect(techo.texto).toMatch(/^Depende del caso[^]*0,45 m\n[^]*3,5 m$/);
    expect(techo.faltan.map((e) => e.clave)).toEqual(['donde']);
  });

  it('un valor que la tabla no trae no se interpola', () => {
    const r = consultarTablas('tensión de contacto máxima si despeja en 600 ms')[0];
    expect(r.fuera).toBe('600 ms');
    expect(r.texto).toMatch(/^La tabla no trae 600 ms\. Trae 700 ms: .*70 V.* y 500 ms: .*80 V.*no da un valor intermedio/);
    expect(consultarTablas('¿a qué distancia de una ventana puede pasar una línea de 115 kV?')[0].texto).toMatch(/^La tabla no trae 115 kV\. Trae .*66\/57,5 kV: 2,5 m\. Fuera de eso no da valor/);
  });

  it('las preguntas de los bancos que contesta sin modelo dan el valor publicado', () => {
    // Las que no reconoce las busca el modelo con el artículo; las que reconoce no pueden salir mal. Las cuatro de «practica4» preguntan por otra cosa que la que esperan.
    interface Caso { id: string; grupo: string; pregunta: string; espera: { claves?: string[] } }
    for (const [f, minimo, malas] of [['examen2', 0.9, []], ['examen3', 0.88, []], ['practica4', 0.9, ['4t075', '4t167', '4t651', '4t673']], ['examen4', 0.9, []]] as const) {
      const casos = (JSON.parse(readFileSync(`tools/ia/${f}.json`, 'utf8')) as { casos: Caso[] }).casos.filter((c) => c.grupo === 'tabla'), mal: string[] = [];
      let bien = 0;
      for (const c of casos) {
        const q = limpiarDicho(c.pregunta), r = leerPedido(q) ? [] : consultarTablas(q);
        if (!r.length || !r.every((x) => cuantoDice(x) === 'todo')) continue;
        if (c.espera.claves!.every((k) => new RegExp(k).test(llano(r.map((x) => x.texto).join('\n'))))) bien++; else mal.push(c.id);
      }
      expect(mal.filter((id) => !(malas as readonly string[]).includes(id)), f).toEqual([]);
      expect(bien / casos.length, f).toBeGreaterThan(minimo);
    }
  });

  it('a quien trabaja cerca de algo energizado le da los dos valores del RETIE', () => {
    const t = consultarTablas('¿a qué distancia de una línea energizada de 34.500 voltios trabaja un electricista?').map((r) => r.tabla.id);
    expect(t).toEqual(['3.15.6.a', '3.10.5.b']);
    expect(consultarTablas('límite de aproximación restringida a 34,5 kV').map((r) => r.tabla.id)).toEqual(['3.10.5.b']);
  });

  it('lee lo que la pregunta niega o aclara, como en el cuarto examen', () => {
    const dice = (q: string) => consultarTablas(q).map((r) => r.texto).join('\n');
    expect(dice('¿Cuál es la temperatura máxima del mando manual de un tablero, sin ser de material metálico, para que no queme al tocarlo?')).toMatch(/^65 °C/);
    expect(dice('¿Qué temperatura máxima puede alcanzar una parte metálica que no se toca con las manos, pero sí se puede tocar por accidente?')).toMatch(/^70 °C/);
    expect(dice('¿Cuál es la resistencia de puesta a tierra máxima de una subestación que trabaja en tensiones altas o extra altas?')).toMatch(/^1 Ω/);
    expect(dice('¿Qué conductividad tiene el cobre blando, el que usan para las varillas y conexiones de puesta a tierra?')).toMatch(/^Cobre blando: conductividad de 100 %/);
    expect(dice('¿Qué distancia vertical va de una línea de 110 kV a una carretera con tráfico de vehículos de más de 2,45 m?')).toMatch(/^6,1 m.*Tabla 3\.10\.1\.a/);
    // El valor de las grandes avenidas es otro: si también nombra una calle, van los dos.
    expect(dice('¿A qué altura cruza un cable de 440 voltios por encima de una avenida, carretera o calle?')).toMatch(/5,6 m[^]*5,0 m|5,0 m[^]*5,6 m/);
    // «Lo que maneja la gente» no es alguien del público.
    expect(consultarTablas('Un técnico trabaja cerca de un cable de 30 kV energizado. ¿Hasta dónde se acerca en zona restringida, según lo que maneja la gente en el oficio?').map((r) => r.tabla.id)).toEqual(['3.10.5.b']);
  });

  it('«áreas de alto riesgo» no es el resultado de un análisis', () => {
    expect(consultarTablas('¿Qué requisitos deben cumplir las instalaciones en áreas de alto riesgo?')).toEqual([]);
    expect(consultarTablas('si el trabajo sale de alto riesgo, ¿quién da luz verde al permiso?')[0].tabla.id).toBe('1.5.1.4.1.b');
  });

  it('«¿y para 66?» sigue en la misma tabla', () => {
    const r = consultarTablas('¿a qué distancia de una ventana puede pasar una línea de 13,2?')[0], s = seguirTabla(r, '¿y para una de 66?')!;
    expect(s.texto).toMatch(/^2,5 m .*66 kV.*«b»/);
    expect(seguirTabla(s, '¿y si es de baja tensión?')!.texto).toMatch(/^1,7 m .*«b»/);
    expect(seguirTabla(r, '¿y quién la revisa?')).toBeUndefined();
  });

  it('cada fila de cada tabla se puede leer, para la app y para el modelo', () => {
    for (const t of TABLAS) {
      expect(leerTabla(t, '').filas.length, t.id).toBe(t.filas.length);
      for (const f of t.filas) expect(renglon(t, f, t.columnas), t.id).toMatch(/^\S.*: \S/);
      expect(tablasDe(t.numeral, '').some((x) => x.id === t.id), t.id).toBe(true);
    }
  });
});
