import { beforeAll, describe, expect, it } from 'vitest';
import type { Buscador } from '../consulta/buscador';
import { armarBuscador } from '../consulta/cargar';
import { viviendaEjemplo } from '../data/viviendaEjemplo';
import { AGENTES, leerReparto } from './agentes';
import type { Sesion } from './herramienta';
import { preguntar } from './junior';
import { RespuestaMala, type Motor, type Peticion, type RespuestaModelo } from './motor';

/** Un modelo de mentira: responde lo que se le escriba, en orden, y guarda lo que le pidieron. */
type Guion = string | { herramienta: string; datos: Record<string, unknown> }[];
function motorDe(...guion: Guion[]): Motor & { pedidos: Peticion[] } {
  const pedidos: Peticion[] = [];
  let i = 0;
  return {
    pedidos,
    async pedir(p): Promise<RespuestaModelo> {
      pedidos.push(structuredClone(p));
      // Lo que la app resolvió sin preguntarle (quién atiende, la primera búsqueda o la cuenta) se salta del guion.
      const [pide, resultado] = p.messages.slice(-2), llamada = resultado?.role === 'tool' && pide.role === 'assistant' ? pide.tool_calls?.[0] : undefined, deLaApp = llamada?.id === 'primero' ? llamada.function.name : undefined, sigue = () => guion[i];
      if (!p.response_format && String(sigue()).startsWith('{"agentes"')) i++;
      const g0 = sigue();
      if (deLaApp && Array.isArray(g0) && g0[0].herramienta === deLaApp) i++;
      const g = guion[i++];
      if (g === undefined) throw new Error('El guion se acabó');
      return typeof g === 'string' ? { texto: g, llamadas: [] } : { texto: '', llamadas: g.map((x, i) => ({ id: `c${pedidos.length}-${i}`, nombre: x.herramienta, argumentos: JSON.stringify(x.datos) })) };
    }
  };
}

let buscador: Buscador;
beforeAll(async () => { buscador = await armarBuscador(); });
const sesion = (con = false): Sesion => ({ cambios: [], buscador: async () => buscador, ...(con ? { proyecto: viviendaEjemplo() } : {}) });
const reparto = (...a: string[]) => JSON.stringify({ agentes: a });

describe('el ingeniero junior', () => {
  it('la cuenta que trae todos sus datos la hace la app, y el modelo solo la cuenta', async () => {
    const m = motorDe('Ponle 10 AWG en cobre con un interruptor de 30 A.');
    const t = await preguntar('Tengo una ducha de 5500 W a 220 V a 18 metros. ¿Qué cable y breaker?', sesion(), [], m);
    expect(t).toMatchObject({ agentes: ['calculo'], sinRespaldo: false, correcciones: 0, muestras: [{ tipo: 'calculo', herramienta: 'circuito_completo' }] });
    expect(t.texto).toContain('10 AWG');
    expect(m.pedidos).toHaveLength(1);
  });

  it('reparte la app; el modelo solo lo hace cuando la pregunta sigue de una charla', async () => {
    const primera = motorDe('Te sirve una PVC de 1/2".'), una = await preguntar('con qué tubo me voy para llevar 4 del 12', sesion(), [], primera);
    expect(una).toMatchObject({ agentes: ['calculo'], pasos: [{ herramienta: 'tuberia_minima', datos: { calibre: '12', cantidad: 4 } }] });
    expect(primera.pedidos).toHaveLength(1);

    const hola = await preguntar('hola, ¿en qué me ayudas?', sesion(), [], motorDe('En la norma, los cálculos y tu proyecto.'));
    const m = motorDe(reparto('calculo'), [{ herramienta: 'tuberia_minima', datos: { calibre: '12', cantidad: 4 } }], 'Te sirve una PVC de 1/2".');
    const t = await preguntar('¿y para meter 4 de los del 12 cuál uso?', sesion(), [hola], m);
    expect(t).toMatchObject({ agentes: ['calculo'], sinRespaldo: false, correcciones: 0, muestras: [{ tipo: 'calculo', herramienta: 'tuberia_minima' }] });
    // Quien reparte no ve herramientas; el agente solo ve las suyas y la primera vez tiene que usar una.
    expect(m.pedidos[0].tools).toBeUndefined();
    expect(m.pedidos[1]).toMatchObject({ tool_choice: 'required' });
    expect(m.pedidos[1].tools).toHaveLength(AGENTES.calculo.herramientas.length);
  });

  it('un dato que nadie dijo no se acepta: le toca preguntarlo', async () => {
    const m = motorDe(reparto('calculo'), [{ herramienta: 'circuito_completo', datos: { potencia_kW: 5.5, tension_V: 220, longitud_m: 20 } }], '¿A qué tensión va y a cuántos metros queda del tablero?');
    const t = await preguntar('¿Qué cable le pongo a una ducha de 5500 W?', sesion(), [], m);
    expect(t.pasos[0].hecho).toMatchObject({ error: true });
    expect(t.pasos[0].hecho.paraModelo).toMatch(/tension_V .*longitud_m/);
    expect(t.muestras).toEqual([]);
    expect(t.texto).toContain('tensión');
  });

  it('los números del proyecto abierto no sirven como datos: «TD-1-R2» no son 2 kW', async () => {
    const m = motorDe(reparto('calculo'), [{ herramienta: 'corriente_de_carga', datos: { potencia_kW: 2, tension_V: 120 } }], '¿De cuántos vatios es y a qué tensión va?');
    expect((await preguntar('¿qué calibre uso para una estufa eléctrica?', sesion(true), [], m)).muestras).toEqual([]);
  });

  it('uno opcional que inventó se cambia por el de la herramienta y queda como supuesto', async () => {
    const m = motorDe(reparto('calculo'), [{ herramienta: 'corriente_de_carga', datos: { potencia_kW: 3.5, tension_V: 240, factor_potencia: 0.8 } }], 'Toma 16,2 A.');
    const t = await preguntar('cuántos amperios jala un horno de 3,5 kW a 240 voltios', sesion(), [], m);
    expect(t.pasos[0].datos).toMatchObject({ factor_potencia: 0.9 });
    expect(t.muestras[0]).toMatchObject({ supuestos: expect.arrayContaining(['factor de potencia 0,9']) });
  });

  it('un número que no dio ninguna herramienta se corrige una vez y, si insiste, se quita', async () => {
    const llamar = [{ herramienta: 'corriente_de_carga', datos: { potencia_kW: 3.5, tension_V: 240 } }];
    const corrige = await preguntar('amperios de 3,5 kW a 240 V', sesion(), [], motorDe(reparto('calculo'), llamar, 'Toma 16,2 A. Usa un breaker de 25 A.', 'Toma 16,2 A.'));
    expect(corrige).toMatchObject({ texto: 'Toma 16,2 A.', correcciones: 1, quitadas: [] });
    const insiste = await preguntar('amperios de 3,5 kW a 240 V', sesion(), [], motorDe(reparto('calculo'), llamar, 'Toma 16,2 A. Usa un breaker de 25 A.', 'Toma 16,2 A. Usa un breaker de 25 A.'));
    expect(insiste).toMatchObject({ texto: 'Toma 16,2 A.', quitadas: ['Usa un breaker de 25 A.'] });
  });

  it('cita solo numerales que leyó', async () => {
    const buscar = [{ herramienta: 'buscar_retie', datos: { consulta: 'ducha eléctrica circuito exclusivo' } }];
    const t = await preguntar('¿La ducha necesita su propio circuito?', sesion(), [], motorDe(reparto('norma'), buscar, 'Sí, un circuito exclusivo (RETIE 3.17.15).'));
    expect(t.texto).toContain('3.17.15');
    const falso = await preguntar('¿La ducha necesita su propio circuito?', sesion(), [], motorDe(reparto('norma'), buscar, 'Sí (RETIE 8.88.8).', 'Sí (RETIE 8.88.8).'));
    expect(falso.texto).not.toContain('8.88.8');
    // Queda el párrafo de la norma tal como está, con su artículo.
    expect(falso.texto).toMatch(/^El RETIE dice esto: «.*duchas.*» \(RETIE 3\.17\.15\)\.$/s);
  });

  it('una definición no le gana al artículo que exige', async () => {
    const primero = async (q: string) => { const m = (await preguntar(q, sesion(), [], motorDe(reparto('norma'), [{ herramienta: 'buscar_retie', datos: { consulta: q } }], 'Está en el artículo.'))).muestras[0]; return m.tipo === 'norma' ? m.hallazgos[0].articulo.titulo : ''; };
    expect(await primero('¿a qué altura máxima va el breaker?')).toBe('Interruptores automáticos de baja tensión');
    expect(await primero('¿Qué significa interruptor de falla a tierra?')).toMatch(/^Definiciones/);
  });

  it('si el modelo olvida la cita, la app la pone', async () => {
    const buscar = [{ herramienta: 'buscar_retie', datos: { consulta: 'caja de inspección puesta a tierra dimensiones' } }];
    const t = await preguntar('¿De qué tamaño es la caja para revisar la varilla de tierra?', sesion(), [], motorDe(reparto('norma'), buscar, 'La caja de inspección del electrodo de puesta a tierra debe tener dimensión interna mínima de 30 cm por 30 cm, o 30 cm de diámetro si es circular.'));
    expect(t.texto).toMatch(/si es circular \(RETIE 3\.12\.1\)\.$/);
    // El artículo de un decreto no es la cita del RETIE.
    const registro = await preguntar('¿En qué sistema registran los certificados los organismos de certificación?', sesion(), [], motorDe('El organismo de certificación acreditado debe registrar los certificados de conformidad en SICERCO, según el artículo 2.2.1.7.17.5 del Decreto 1074 de 2015.'));
    expect(registro.texto).toMatch(/\(RETIE 4\.2\.6\)\.$/);
    // Esta respuesta junta otros párrafos del artículo, no el que mejor se parece a la pregunta.
    const sancion = await preguntar('¿Quién sanciona si no cumplo el RETIE?', sesion(), [], motorDe(reparto('norma'), [{ herramienta: 'buscar_retie', datos: { consulta: 'sanciones por incumplimiento RETIE' } }],
      'El incumplimiento del RETIE se sanciona según lo establecido en la legislación colombiana vigente, dependiendo de si es una empresa de servicios públicos o una persona competente responsable de las instalaciones. Las sanciones disciplinarias también pueden ser impuestas por los consejos profesionales.'));
    expect(sancion.texto).toMatch(/\(RETIE 4\.[56]\)\.$/);
  });

  it('antes de decir que el RETIE no trae algo, lee los párrafos que siguen en parecido', async () => {
    const m = motorDe('El RETIE no lo dice ahí.', 'No lo encontré en el RETIE.'), t = await preguntar('¿Qué dice el RETIE del color de la carcasa de una planta?', sesion(), [], m);
    expect(t.pasos.map((p) => p.herramienta)).toEqual(['buscar_retie', 'buscar_retie']);
    const [a, b] = t.pasos.map((p) => p.hecho.paraModelo.split('\n').filter((l) => l.length > 80 && !l.startsWith('[')));
    expect(b.length).toBeGreaterThan(2);
    expect(b.filter((l) => a.includes(l))).toEqual([]);
    // Una sola vez: si tampoco aparece, lo dice sin suponer.
    expect(m.pedidos).toHaveLength(2);
    expect(t.texto).toMatch(/^No lo encontré en el RETIE\. Busqué dos veces/);
  });

  it('si está en los que siguen, contesta con ese', async () => {
    const m = motorDe('El RETIE no lo especifica.', 'Eso sí está regulado, en otro artículo.'), t = await preguntar('¿Puedo guardar herramientas y cajas en el cuarto eléctrico?', sesion(), [], m);
    expect(m.pedidos).toHaveLength(2);
    expect(t.texto).toContain('Eso sí está regulado');
  });

  it('si pone el numeral de otro artículo, la app lo cambia por el de donde salió la frase', async () => {
    const t = await preguntar('¿Qué normas aplican para las instalaciones eléctricas en minas?', sesion(), [], motorDe('Las instalaciones eléctricas en las minas deben cumplir los requisitos adaptados de las normas IEC 61557-8 y NTC 6057 (RETIE L3 · 3.1.1).'));
    expect(t.texto).toMatch(/\(RETIE 3\.28\.6\)\.$/);
  });

  it('los cambios van a un borrador y el proyecto no se toca', async () => {
    const s = sesion(true), antes = s.proyecto!;
    const ducha = { herramienta: 'agregar_circuito', datos: { tablero: 'TD-1', nombre: 'Ducha', tipo: 'ducha', potencia_W: 5000, longitud_m: 12, conexion: 'dos fases' } };
    const t = await preguntar('Agrega en el TD-1 una ducha de 5000 W a dos fases a 12 metros', s, [], motorDe(reparto('proyecto'), [ducha], 'Dejé la ducha en el borrador. Revísala y aplícala.'));
    expect(s.proyecto).toBe(antes);
    expect(s.cambios).toHaveLength(1);
    const f = s.borrador!.feeders.find((x) => x.name === 'Ducha')!;
    // A mano: 5.000 W ÷ 240 V = 20,8 A, interruptor de 25 A.
    expect(f).toMatchObject({ boardId: 'TD-1', loadKw: 5, lengthM: 12, phase: 'RYB', cores: 2, breakerRatingA: 25 });
    expect(t.muestras).toMatchObject([{ tipo: 'cambio' }]);
  });

  it('no deja decir que hizo un cambio que no se hizo', async () => {
    const quita = 'quita la lavadora y agrega una secadora de 5 kW a dos fases a 14 m', mal = [{ herramienta: 'eliminar', datos: { que: 'circuito', cual: 'el jacuzzi' } }];
    const s = sesion(true), t = await preguntar(quita, s, [], motorDe(mal, 'El circuito de la lavadora ha sido eliminado del proyecto. Ahora agregaré la secadora.', 'Listo: eliminé la lavadora.'));
    expect(t.texto).toMatch(/^No pude hacer ese cambio y el proyecto sigue igual/);
    expect(s.cambios).toEqual([]);
    // Con el reclamo a tiempo, lo hace. El modelo a veces escribe el código y el nombre juntos.
    const lavadora = viviendaEjemplo().feeders.find((f) => /lavadora/i.test(f.name))!, s2 = sesion(true), m = motorDe(mal, 'Ya quité la lavadora.', [{ herramienta: 'eliminar', datos: { que: 'circuito', cual: `${lavadora.id} ${lavadora.name}` } }], 'Dejé lista la quitada de la lavadora.');
    const t2 = await preguntar('quita la lavadora', s2, [], m);
    expect(m.pedidos[2].messages.slice(-1)[0].content).toContain('Eso no está hecho');
    expect(s2.cambios).toHaveLength(1);
    expect(t2).toMatchObject({ texto: 'Dejé lista la quitada de la lavadora.', muestras: [{ tipo: 'cambio' }] });
  });

  it('una pregunta de seguimiento puede usar los datos de la anterior', async () => {
    const s = sesion(), datos = { potencia_kW: 5.5, tension_V: 220, longitud_m: 18 };
    const uno = await preguntar('Ducha de 5500 W a 220 V a 18 metros, ¿qué cable?', s, [], motorDe(reparto('calculo'), [{ herramienta: 'circuito_completo', datos }], 'Listo.'));
    const m = motorDe(reparto('calculo'), [{ herramienta: 'circuito_completo', datos: { ...datos, longitud_m: 40 } }], 'Listo.');
    const dos = await preguntar('¿y si queda a 40 metros?', s, [uno], m);
    expect(dos.pasos[0]).toMatchObject({ datos: { potencia_kW: 5.5, longitud_m: 40 }, hecho: { muestra: { tipo: 'calculo' } } });
    // La cuenta la repite la app con el dato que cambió; el modelo solo la redacta.
    expect(m.pedidos).toHaveLength(1);
    expect(JSON.stringify(m.pedidos[0].messages)).toContain('circuito_completo');
  });

  it('«¿y con 8 horas al día?» repite la cuenta con el dato que cambió', async () => {
    const casos: [string, string, Record<string, unknown>][] = [
      ['¿cuánto consume al mes un equipo de 1200 W prendido 3 horas al día?', '¿y con 8 horas al día?', { potencia_W: 1200, horas_dia: 8 }],
      ['¿qué cable y protección lleva un motor trifásico de 15 hp a 220 V?', '¿y si fuera a 440 V?', { potencia_hp: 15, tension_V: 440 }],
      ['caída de tensión con 30 A a 25 m en cable 8 a 240 V', '¿y a 60 metros?', { corriente_A: 30, longitud_m: 60, calibre: '8' }]
    ];
    for (const [antes, despues, datos] of casos) {
      const s = sesion(), uno = await preguntar(antes, s, [], motorDe('Listo.')), m = motorDe('Listo.');
      expect((await preguntar(despues, s, [uno], m)).pasos[0].datos, despues).toMatchObject(datos);
      expect(m.pedidos).toHaveLength(1);
    }
  });

  it('una ciudad que nadie dijo no sirve: la pide', async () => {
    const mal = [{ herramienta: 'energia_solar', datos: { ciudad: 'Bogotá', potencia_kWp: 0.55 } }];
    const t = await preguntar('¿cuánta energía da un panel de 550 W?', sesion(), [], motorDe(mal, ''));
    expect(t.muestras).toEqual([]);
    expect(t.texto).toMatch(/^Para hacerlo dime .*la ciudad/);
    const bien = await preguntar('¿cuánta energía da un panel de 550 W en Bogotá?', sesion(), [], motorDe(mal, 'Listo.'));
    expect(bien.muestras).toHaveLength(1);
  });

  it('«¿y con cuatro?» la atiende quien venía atendiendo', async () => {
    const s = sesion(), una = await preguntar('¿Qué resistencia dan 2 varillas de 2,4 m en un suelo de 80 ohm-metro?', s, [], motorDe('Está en la tarjeta.'));
    expect(una.agentes).toEqual(['calculo']);
    const m = motorDe([{ herramienta: 'varillas_de_tierra', datos: { resistividad_ohm_m: 80, cantidad: 4, longitud_m: 2.4 } }], 'Listo, está en la tarjeta.');
    const t = await preguntar('¿y con cuatro?', s, [una], m);
    expect(t).toMatchObject({ agentes: ['calculo'], pasos: [{ datos: { cantidad: 4, resistividad_ohm_m: 80 } }] });
    expect(m.pedidos).toHaveLength(2);
  });

  it('sin herramientas avisa que no tiene respaldo, y un modelo que se enreda no deja la pantalla vacía', async () => {
    expect(await preguntar('¿qué es un superconductor?', sesion(), [], motorDe(reparto('charla'), 'Es un material que no opone resistencia a la corriente.'))).toMatchObject({ sinRespaldo: true });
    const vacio = await preguntar('corriente de 3 kW a 240 V', sesion(), [], motorDe(reparto('calculo'), [{ herramienta: 'corriente_de_carga', datos: { potencia_kW: 3, tension_V: 240 } }], ''));
    expect(vacio.texto).toBe('Este es el resultado. Los pasos y las normas están en la tarjeta.');
  });

  it('lo que el RETIE trata no se contesta de memoria, y un reparto equivocado se corrige', async () => {
    const buscar = [{ herramienta: 'buscar_retie', datos: { consulta: 'señal triangular amarilla' } }], pregunta = '¿Qué significa una señal triangular amarilla?';
    expect(await preguntar(pregunta, sesion(), [], motorDe(reparto('charla'), buscar, 'Es de advertencia (RETIE 1.3.3.3).'))).toMatchObject({ agentes: ['norma'], texto: 'Es de advertencia (RETIE 1.3.3.3).' });
    const perdido = [{ herramienta: 'no_existe', datos: {} }];
    expect(await preguntar(pregunta, sesion(), [], motorDe(perdido, '', buscar, 'Es de advertencia (RETIE 1.3.3.3).'), { agentes: ['app'] })).toMatchObject({ agentes: ['app', 'norma'], texto: 'Es de advertencia (RETIE 1.3.3.3).' });
  });

  it('una cuenta sin cifras se le pasa a quien sí la contesta', async () => {
    const a = await preguntar('¿Con cuántas cuentas de energía ya se necesita diseño?', sesion(), [], motorDe(reparto('calculo'), [{ herramienta: 'buscar_retie', datos: { consulta: 'cuentas de energía diseño' } }], 'Depende de la obra (RETIE 3.3.1).'));
    expect(a.agentes).toEqual(['norma']);
    const b = await preguntar('¿cómo hago el presupuesto de la obra?', sesion(), [], motorDe(reparto('calculo'), [{ herramienta: 'ayuda_de_la_app', datos: { tema: 'presupuesto' } }], 'En Cantidades de obra.'));
    expect(b.agentes).toEqual(['app']);
    const c = await preguntar('¿qué calibre uso para una estufa eléctrica?', sesion(), [], motorDe(reparto('calculo'), [{ herramienta: 'circuito_completo', datos: {} }], '¿De cuántos vatios es?'));
    expect(c.agentes).toEqual(['calculo']);
    const d = await preguntar('los circuitos con caída mayor al 2 %', sesion(true), [], motorDe(reparto('calculo'), [{ herramienta: 'buscar_circuitos', datos: {} }], 'Son estos.'));
    expect(d.agentes).toEqual(['proyecto']);
  });

  it('a 480 V, sin decir las fases, supone trifásico y lo avisa', async () => {
    const t = await preguntar('¿Cuántos amperios toma una carga de 84 kW a 480 V?', sesion(), [], motorDe('Toma 112 A.'));
    expect(t.pasos[0].hecho.muestra).toMatchObject({ tipo: 'calculo', herramienta: 'corriente_de_carga', supuestos: expect.arrayContaining([expect.stringMatching(/trif[aá]sic/i)]) });
  });

  it('si el modelo confunde vatios con kilovatios, la cuenta sale bien', async () => {
    const m = motorDe(reparto('calculo'), [{ herramienta: 'corriente_de_carga', datos: { potencia_kW: 3500, tension_V: 240, fases: 1, factor_potencia: 0.9 } }], 'Son 16,2 A.');
    const t = await preguntar('corriente de una carga de 3500 W a 240 V monofásica', sesion(), [], m, { agentes: ['calculo'] });
    // A mano: 3.500 / (240 × 0,9) = 16,2 A.
    expect(t.muestras[0]).toMatchObject({ datos: { potencia_kW: 3.5 }, calculo: { principal: { valor: expect.closeTo(16.2, 1) } } });
    expect(t.texto).toBe('Son 16,2 A.');
  });

  it('sin cifras, no ofrece hacer cuentas', async () => {
    const m = motorDe(reparto('calculo'), [{ herramienta: 'no_existe', datos: {} }], '¿De cuántos vatios es?'), ver = (x: typeof m) => (x.pedidos.find((p) => p.tools)!.tools ?? []).map((t) => t.function.name);
    await preguntar('¿qué calibre lleva una estufa?', sesion(), [], m);
    expect(ver(m)).not.toContain('cuenta');
    const n = motorDe(reparto('calculo'), [{ herramienta: 'cuenta', datos: { expresion: '3*180' } }], 'Son 540.');
    await preguntar('¿cuánto suman 3 tomas de 180 W?', sesion(), [], n);
    expect(ver(n)).toContain('cuenta');
  });

  it('de una pregunta doble, a la norma le llega su parte', async () => {
    const m = motorDe(reparto('calculo', 'norma'), [{ herramienta: 'circuito_completo', datos: { potencia_kW: 5, tension_V: 220, longitud_m: 15 } }], 'Va en 10 AWG.', [{ herramienta: 'buscar_retie', datos: { consulta: 'cable para ducha 5 kW y altura máxima breaker' } }], 'La palanca va máximo a 2 m (RETIE 3.17.19).');
    const t = await preguntar('¿Qué cable para una ducha de 5 kW a 220 V a 15 m y a qué altura máxima va el breaker según el RETIE?', sesion(), [], m);
    expect(t.muestras[1]).toMatchObject({ tipo: 'norma', hallazgos: expect.arrayContaining([expect.objectContaining({ articulo: expect.objectContaining({ numeral: '3.17.19' }) })]) });
  });

  it('si nada sirvió y se parece a una pantalla, atiende la guía de la app', async () => {
    const m = motorDe([{ herramienta: 'no_existe', datos: {} }], '', [{ herramienta: 'ayuda_de_la_app', datos: { tema: 'cámaras' } }], 'En Seguridad electrónica.');
    const t = await preguntar('calcula las cámaras de la obra', sesion(), [], m);
    expect(t.agentes).toEqual(['calculo', 'app']);
    expect(t.muestras).toMatchObject([{ tipo: 'abrir' }]);
    // Lo que se ve en las palabras no llega al modelo.
    expect((await preguntar('necesito el presupuesto de la obra', sesion(), [], motorDe('En Cantidades de obra.'))).muestras).toMatchObject([{ tipo: 'abrir', vista: 'boq' }]);
  });

  it('el botón abre la pantalla que nombra la respuesta', async () => {
    const t = await preguntar('cómo cambio la tensión del proyecto a 208', sesion(true), [], motorDe('Ve a Ajustes del proyecto y escoge 208.'));
    expect(t.muestras).toMatchObject([{ tipo: 'abrir', vista: 'settings' }]);
  });

  it('si el modelo insiste en calcular sin los datos, la app los pide', async () => {
    const mal = [{ herramienta: 'circuito_completo', datos: { potencia_kW: 5.5, tension_V: 220, longitud_m: 20 } }];
    const t = await preguntar('¿Qué cable para una ducha de 5500 W?', sesion(), [], motorDe(reparto('calculo'), mal, ''));
    expect(t.texto).toMatch(/^Para hacerlo dime tensión y distancia/);
  });

  it('una llamada escrita a medias se intenta otra vez', async () => {
    const bueno = motorDe(reparto('calculo'), [{ herramienta: 'corriente_de_carga', datos: { potencia_kW: 3, tension_V: 240 } }], 'Toma 13,89 A.');
    let n = 0;
    const m: Motor = { pedir: (p) => (++n === 1 ? Promise.reject(new RespuestaMala('a medias')) : bueno.pedir(p)) };
    expect((await preguntar('corriente de 3 kW a 240 V', sesion(), [], m, { agentes: ['calculo'] })).texto).toBe('Toma 13,89 A.');
  });

  it('entiende el reparto aunque venga mal escrito', () => {
    expect(leerReparto('{"agentes":["calculo","norma"]}')).toEqual(['calculo', 'norma']);
    expect(leerReparto('proyecto')).toEqual(['proyecto']);
    expect(leerReparto('charla, norma')).toEqual(['norma']);
    expect(leerReparto('???')).toEqual(['norma']);
  });
});
