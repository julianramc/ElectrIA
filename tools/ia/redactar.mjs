#!/usr/bin/env node
// Arma un banco de preguntas nuevas: escoge al azar casillas de las tablas del RETIE, datos de los cálculos, pantallas de la app y párrafos de la norma, y un modelo distinto al de la
// app las escribe como las diría un electricista. La respuesta correcta sale del dato con que se armó, no del modelo que redacta.
//   node tools/ia/redactar.mjs --url http://127.0.0.1:8080 --semilla 1 --parte 1/4 > parte.txt
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const arg = (n, si) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? si : process.argv[i + 1]; };
const url = arg('url', 'http://127.0.0.1:8080'), semilla = Number(arg('semilla', 1)), [parte, partes] = arg('parte', '1/1').split('/').map(Number), soloVer = process.argv.includes('--ver');
const CUANTAS = { tabla: Number(arg('tablas', 320)), calculo: Number(arg('calculos', 90)), app: Number(arg('app', 60)), norma: Number(arg('norma', 130)) };

// mulberry32: la misma semilla arma el mismo banco.
let s = semilla * 7919;
const azar = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const uno = (x) => x[Math.floor(azar() * x.length)], barajar = (x) => x.map((v) => [azar(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);

const ESTILOS = ['corta, como un mensaje de chat, en minúsculas y sin signo de apertura', 'normal, completa y bien escrita', 'de maestro de obra, con palabras de la calle', 'directa: solo lo que necesita saber, sin verbo si no hace falta', 'con una frase antes que cuenta en qué trabajo está', 'de ingeniero que le pregunta a un colega'];
const SISTEMA = `Escribes preguntas para probar una app que ayuda a ingenieros y técnicos electricistas de Colombia. Te doy un dato y escribes UNA pregunta que se contesta con ese dato.
- La pregunta tiene que traer todo lo que dice «Caso», con sus cifras y unidades, para que solo tenga una respuesta. Se entiende sola: nombra la cosa de la que habla (el poste, la bandeja, la subestación). No agregues datos que no estén.
- No digas la respuesta ni des pistas de ella. No nombres la tabla ni el numeral.
- Dila como habla la gente en Colombia, no copies las palabras del dato si hay una manera más natural.
- No digas «el reglamento», «la norma», «el párrafo» ni «lo más útil»: pregunta por la cosa. Sin saludos ni explicaciones.
Responde solo con el JSON.`;
const esquema = { type: 'object', properties: { pregunta: { type: 'string', maxLength: 260 } }, required: ['pregunta'], additionalProperties: false };

/** De qué habla cada tabla cuando el título no basta para distinguirla de otra. */
const DE_QUE = {
  '3.5.a': 'cables de corriente alterna', '3.5.b': 'cables de corriente continua', '3.10.3.a': 'dos líneas aéreas que se cruzan, una por encima de la otra', '3.10.4.a': 'conductores en la misma cruceta o estructura, separados en horizontal', '3.10.4.b': 'conductores en el mismo poste, unos arriba y otros abajo',
  '3.10.5.b': 'trabajo cerca de partes energizadas en corriente alterna', '3.10.5.c': 'trabajo cerca de partes energizadas en corriente continua', '3.12.6.a': 'revisión del sistema de puesta a tierra', '3.13.1.3.2.a': 'puntas captadoras y bajantes de un sistema contra rayos', '3.13.1.3.2.b': 'bajantes de un sistema contra rayos',
  '3.15.6.a': 'un trabajador competente cerca de una línea energizada', '3.15.8.a': 'una persona que no es competente en electricidad', '3.17.6.2.a': 'bandeja portacables con cables de varios conductores', '3.17.6.2.b': 'bandeja portacables con cables de un solo conductor', '3.17.9.a': 'cerca eléctrica junto a una red de distribución',
  '3.22.1.a': 'cerramiento de una subestación a la intemperie', '3.22.1.b': 'subestación, distancia de la pared a las partes energizadas', '3.22.1.c': 'subestación, distancias en el aire según su BIL', '2.3.15.1.1.a': 'electrodo de puesta a tierra', '2.3.26.2.2.1.a': 'galvanizado de herrajes', '2.3.29.4.1.a': 'espesor de la pared de un tubo', '3.12.2.2.a': 'conductor de puesta a tierra'
};

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const casos = [];
try {
  const [{ TABLAS }, { LUGARES }, { cargarRetie }, { partirEnPasajes }] = await Promise.all(['/src/data/retie/tablas.ts', '/src/ia/mapa.ts', '/src/data/retie/index.ts', '/src/consulta/buscador.ts'].map((m) => vite.ssrLoadModule(m)));

  // ---- Tablas: una casilla con su caso. Las más grandes ponen más preguntas, sin dejar ninguna por fuera.
  const dichoDe = (t, f, e) => {
    const v = f.en[e.clave];
    if (typeof v === 'string') return e.opciones.find((o) => o.id === v)?.nombre ?? v;
    if (Array.isArray(v)) return v.length === 1 && v[0] === 0 ? (f.rotulos?.[e.clave] ?? '0') : `${String(uno(v)).replace('.', ',')} ${e.unidad ?? ''}`.trim();
    const a = v.desde, b = v.hasta, x = a === undefined ? (e.clave === 'kV' && b < 1.01 ? uno([0.12, 0.208, 0.22, 0.44]) : b * (0.4 + 0.5 * azar())) : b === undefined ? a * (1.1 + 0.6 * azar()) : a + (b - a) * (0.15 + 0.7 * azar());
    if (e.unidad === 'kV' && x < 1) return `${Math.round(x * 1000)} V`;
    return `${String(Number(x.toPrecision(x > 100 ? 2 : 2))).replace('.', ',')} ${e.unidad ?? ''}`.trim();
  };
  const peso = (t) => Math.min(16, Math.max(4, Math.round(Math.sqrt(t.filas.length * t.columnas.length) * 1.6))), total = TABLAS.reduce((n, t) => n + peso(t), 0);
  for (const t of TABLAS) {
    const n = Math.max(3, Math.round((peso(t) * CUANTAS.tabla) / total)), vistas = new Set();
    for (let i = 0, k = 0; i < n && k < 200; k++) {
      const f = uno(t.filas), c = uno(t.columnas.filter((x) => f.valores[x.clave] && !/^(?:---|\(\*\))$/.test(f.valores[x.clave]))), llave = `${t.filas.indexOf(f)}/${c.clave}`;
      if (vistas.has(llave) && vistas.size < t.filas.length * t.columnas.length * 0.6) continue;
      vistas.add(llave); i++;
      const caso = [...(DE_QUE[t.id] ? [DE_QUE[t.id]] : []), ...t.ejes.map((e) => `${e.nombre}: ${dichoDe(t, f, e)}`)];
      casos.push({ grupo: 'tabla', hechos: `Tema: ${t.titulo}\nCaso: ${caso.join('; ')}\nSe pregunta por: ${t.columnas.length > 1 ? c.nombre : t.titulo.toLowerCase()}\nRespuesta (no la digas): ${f.valores[c.clave]} ${c.unidad}`, espera: { tabla: t.id, numerales: [t.numeral], valor: f.valores[c.clave], unidad: c.unidad, columna: c.clave, caso } });
    }
  }

  // ---- Cálculos: datos al azar en rangos de obra.
  const n = (a, b, paso = 1) => Number((Math.round((a + azar() * (b - a)) / paso) * paso).toFixed(3)), co = (x) => String(x).replace('.', ',');
  const equipo = () => uno([['una ducha eléctrica', 3.5, 7.5], ['una estufa eléctrica', 5, 10], ['un aire acondicionado', 1.2, 5], ['un horno', 2, 8], ['un calentador de agua', 1.5, 4.5], ['una soldadora', 4, 9]]);
  const CALCULOS = [
    () => { const [q, a, b] = equipo(), W = n(a * 1000, b * 1000, 100), V = uno([208, 220, 240]), m = n(6, 45); return [`Una ducha, estufa u otro equipo: ${q} de ${W} W a ${V} V, a ${m} m del tablero`, 'qué cable y qué breaker lleva', { herramienta: ['circuito_completo'], datos: { potencia_kW: W / 1000, tension_V: V, longitud_m: m } }]; },
    () => { const kW = n(1, 12, 0.5), V = uno([120, 208, 220, 240]); return [`Una carga de ${co(kW)} kW a ${V} V, monofásica`, 'cuántos amperios consume', { herramienta: ['corriente_de_carga'], datos: { potencia_kW: kW, tension_V: V } }]; },
    () => { const kW = n(10, 90, 1), V = uno([208, 220, 440, 480]); return [`Una carga trifásica de ${kW} kW a ${V} V`, 'cuántos amperios consume', { herramienta: ['corriente_de_carga'], datos: { potencia_kW: kW, tension_V: V, fases: 3 } }]; },
    () => { const A = n(10, 60), m = n(10, 80), c = uno(['12', '10', '8', '6', '4']), V = uno([120, 208, 240]); return [`${A} A, ${m} m de distancia, cable de cobre calibre ${c} AWG, ${V} V`, 'cuánta caída de tensión hay', { herramienta: ['caida_de_tension'], datos: { corriente_A: A, longitud_m: m, calibre: c, tension_V: V } }]; },
    () => { const hp = uno([1, 2, 3, 5, 7.5, 10, 15, 20, 25, 30]), V = uno([208, 220, 440, 480]); return [`Un motor trifásico de ${co(hp)} hp a ${V} V`, 'qué cable y qué protección lleva', { herramienta: ['circuito_de_motor'], datos: { potencia_hp: hp, tension_V: V } }]; },
    () => { const c = uno(['14', '12', '10', '8', '6', '4', '2', '1/0', '2/0', '4/0']); return [`Cable de cobre calibre ${c} AWG`, 'cuántos amperios aguanta', { herramienta: ['ampacidad', 'calibre_de_circuito'], datos: { calibre: c } }]; },
    () => { const c = uno(['14', '12', '10', '8', '6', '4', '2', '1/0', '3/0']); return [`Calibre ${c} AWG`, 'a cuántos milímetros cuadrados equivale', { herramienta: ['seccion_de_calibre'], datos: { calibre: c } }]; },
    () => { const q = uno([3, 4, 5, 6]), c = uno(['12', '10', '8', '6', '4', '2']); return [`${q} cables calibre ${c} AWG THHN por el mismo tubo`, 'qué tubo se necesita', { herramienta: ['tuberia_minima'], datos: { cantidad: q, calibre: c } }]; },
    () => { const A = uno([15, 20, 30, 40, 60, 100, 200]); return [`Un circuito protegido con un breaker de ${A} A`, 'de qué calibre va el cable de tierra', { herramienta: ['tierra_de_equipos'], datos: { proteccion_A: A } }]; },
    () => { const W = n(60, 2500, 20), h = n(1, 12), t = uno([680, 750, 820, 900]); return [`Un equipo de ${W} W prendido ${h} horas al día, con el kWh a ${t} pesos`, 'cuánto consume y cuánto cuesta al mes', { herramienta: ['energia_del_mes'], datos: { potencia_W: W, horas_dia: h, tarifa_COPkWh: t } }]; },
    () => { const r = uno([50, 80, 100, 150, 200, 300]), q = uno([1, 2, 3, 4]); return [`Terreno de ${r} ohm-metro, ${q} ${q > 1 ? 'varillas' : 'varilla'} de 2,4 m`, 'qué resistencia de puesta a tierra da', { herramienta: ['varillas_de_tierra'], datos: { resistividad_ohm_m: r, cantidad: q, longitud_m: 2.4 } }]; },
    () => { const k = uno([30, 45, 75, 112.5, 150]), z = uno([2, 2.5, 3, 4]), V = uno([208, 220, 480]); return [`Transformador trifásico de ${co(k)} kVA, impedancia ${co(z)} %, ${V} V en baja`, 'qué corriente de cortocircuito hay en los bornes', { herramienta: ['cortocircuito'], datos: { transformador_kVA: k, impedancia_pct: z, tension_V: V } }]; },
    () => { const k = n(15, 200, 5), g = uno([2, 3, 4]), a = uno([5, 8, 10]); return [`Demanda de ${k} kVA que crece ${g} % cada año, para ${a} años`, 'de cuántos kVA debe ser el transformador', { herramienta: ['capacidad_de_transformador'], datos: { demanda_kVA: k, crecimiento_pct: g, anios: a } }]; },
    () => { const k = n(20, 200, 5), f = uno([0.7, 0.75, 0.8, 0.82]); return [`Una carga de ${k} kW con factor de potencia ${co(f)}, para llevarla a 0,95`, 'cuántos kvar de condensadores se necesitan', { herramienta: ['corregir_factor_de_potencia'], datos: { potencia_kW: k, actual: f, deseado: 0.95 } }]; },
    () => { const c = uno(['Medellín', 'Bogotá', 'Cali', 'Barranquilla', 'Pereira', 'Bucaramanga']), k = n(150, 700, 10); return [`Una casa en ${c} que gasta ${k} kWh al mes`, 'cuántos paneles solares necesita', { herramienta: ['paneles_para_consumo'], datos: { consumo_kWh_mes: k } }]; },
    () => { const c = uno(['Medellín', 'Bogotá', 'Cali', 'Cartagena', 'Pasto', 'Montería']), k = n(2, 20, 0.5); return [`Un sistema solar de ${co(k)} kWp en ${c}`, 'cuánta energía genera', { herramienta: ['energia_solar'], datos: { potencia_kWp: k } }]; },
    () => { const R = uno([10, 20, 24, 40, 48]), V = uno([120, 220, 240]); return [`Una resistencia de ${R} ohmios conectada a ${V} V`, 'qué corriente pasa', { herramienta: ['ley_de_ohm'], datos: { tension_V: V, resistencia_ohm: R } }]; }
  ];
  for (let i = 0; i < CUANTAS.calculo; i++) { const [caso, pide, espera] = CALCULOS[i % CALCULOS.length](); casos.push({ grupo: 'calculo', hechos: `Tema: un cálculo eléctrico\nCaso: ${caso}\nSe pregunta por: ${pide}`, espera }); }

  // ---- La app: para qué sirve una pantalla, sin decir su nombre.
  const pantallas = barajar(LUGARES.filter((l) => !['help', 'projects'].includes(l.vista)));
  for (let i = 0; i < CUANTAS.app; i++) { const l = pantallas[i % pantallas.length]; casos.push({ grupo: 'app', hechos: `Tema: ElectrIA, una app para diseñar instalaciones eléctricas. La persona no sabe en qué parte de la app se hace algo.\nCaso: quiere hacer una sola cosa de estas (escoge una): ${l.paraQue}\nSe pregunta por: dónde o cómo lo hace en la app`, espera: { vista: [l.vista] } }); }

  // ---- Norma abierta: un párrafo que exige algo. Las tablas van aparte.
  const utiles = (await cargarRetie()).filter((a) => a.texto.length), pasajes = partirEnPasajes(utiles).map((p, i) => ({ ...p, i, a: utiles[p.de] }));
  const sirven = barajar(pasajes.filter((p) => [3, 4].includes(p.a.libro) && p.a.tipo !== 'anexo' && p.texto.length > 140 && p.texto.length < 1500 && (p.texto.match(/\d+(?:,\d+)?/g) ?? []).length < 12 && !/^(?:Tabla|Figura|Fuente)/.test(p.texto) && /\b(?:deben?|podr\w+|puede\w*|prohib\w+|permit\w+|mínim\w+|máxim\w+|requier\w+)\b/i.test(p.texto)));
  for (const p of sirven.slice(0, CUANTAS.norma)) casos.push({ grupo: 'norma', hechos: `Tema: ${p.a.titulo}\nCaso: lo que dice este párrafo del reglamento: «${p.texto.slice(0, 1300)}»\nSe pregunta por: un dato o una obligación concreta del párrafo, la que más le sirva a quien instala`, espera: { numerales: [p.a.numeral], pasaje: p.i, parrafo: p.texto.slice(0, 1300) } });

  casos.forEach((c, i) => { c.id = `${semilla}${c.grupo[0]}${String(i + 1).padStart(3, '0')}`; c.estilo = ESTILOS[i % ESTILOS.length]; });
  const van = barajar(casos).filter((_, i) => i % partes === parte - 1);
  if (soloVer) { for (const c of van.slice(0, Number(arg('limite', 40)))) console.log(c.id, c.estilo, '\n', c.hechos, '\n', JSON.stringify(c.espera).slice(0, 300), '\n'); process.exit(); }
  const t0 = Date.now(), salida = [];
  const cifras = (t) => (t.toLowerCase().match(/\d+(?:[.,]\d+)*/g) ?? []).map((x) => x.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  /** Lo que tiene mal una pregunta: le falta una cifra del caso o habla del papel y no de la cosa. */
  const revisar = (c, q) => {
    const caso = c.grupo === 'norma' || c.grupo === 'app' ? '' : /Caso: (.*)/.exec(c.hechos)[1].replace(/\([^)]*\)/g, ' '), hay = cifras(q), faltan = c.grupo === 'tabla' ? c.espera.caso.filter((x) => /: [\d.,]+ ?(?:k?V|mm|ms|mA|pulgadas|kVA)$/.test(x)).flatMap(cifras) : cifras(caso);
    return faltan.some((x) => !hay.includes(x) && !hay.some((y) => Number(y) === Number(x) || Number(y) === Number(x) * 1000 || Number(y) * 1000 === Number(x))) ? 'falta una cifra' : /\b(?:reglamento|p[aá]rrafo|m[aá]s [uú]til|numeral|tabla)\b/i.test(q) ? 'habla del papel' : undefined;
  };
  for (const c of van) {
    try {
      let pregunta;
      for (let vez = 0; vez < 3; vez++) {
        const r = await fetch(`${url}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(400000), body: JSON.stringify({
          messages: [{ role: 'system', content: SISTEMA }, { role: 'user', content: `${c.hechos}\nManera de escribirla: ${c.estilo}.` }], temperature: 0.7 + 0.1 * vez, top_p: 0.95, max_tokens: 160, cache_prompt: true, chat_template_kwargs: { enable_thinking: false },
          response_format: { type: 'json_schema', json_schema: { name: 'pregunta', strict: true, schema: esquema } } }) });
        pregunta = JSON.parse((await r.json()).choices[0].message.content).pregunta;
        if (!revisar(c, pregunta)) break;
      }
      // La que sigue mal no entra: una pregunta sin sus datos no tiene una sola respuesta.
      const mal = revisar(c, pregunta);
      if (mal) console.error(`✗ ${c.id} ${mal}`); else salida.push({ id: c.id, grupo: c.grupo, pregunta, espera: c.espera });
    } catch (e) { console.error(`✗ ${c.id} ${e.message}`); }
    if (salida.length % 25 === 1) console.error(`${salida.length}/${van.length} ${((Date.now() - t0) / 1000 / salida.length).toFixed(1)} s cada una`);
  }
  // Va comprimido al registro del trabajo, en renglones cortos.
  const datos = gzipSync(JSON.stringify(salida)).toString('base64');
  for (let i = 0; i < datos.length; i += 4000) console.log(`@@${datos.slice(i, i + 4000)}`);
  console.log(`@@FIN ${salida.length} de ${van.length}`);
} finally { await vite.close(); }
