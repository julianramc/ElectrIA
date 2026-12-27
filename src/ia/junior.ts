import { hablaDePantalla, laQueNombra } from './app';
import { AGENTES, leerReparto, promptDe, REPARTO, type Agente, type AgenteId } from './agentes';
import { correrHerramienta, esquemaDe, actual, type Hecho, type Muestra, type Sesion } from './herramienta';
import { RespuestaMala, type Mensaje, type Motor, type Peticion, type RespuestaModelo } from './motor';
import { leerPedido } from '../consulta/leerPedido';
import { llano } from '../consulta/raiz';
import { limpiarDicho, medidasDe, numeralesDe, numerosDe, numerosDichos, numerosSinFuente } from './numeros';
import { arreglarCitas, citaQueFalta, corto } from './norma';
import { contextoProyecto, nombraAlgoDe } from './proyecto';
import { contestarSinModelo } from './tablas';
import { primerPaso, sigue, type PrimerPaso } from './directo';
import { loQueNoSabe, pideCambio, repartirPorReglas, revisarReparto } from './reparto';

/** El ingeniero junior: reparte la pregunta entre los agentes, los deja usar sus herramientas y revisa lo que escriben antes de mostrarlo. */

export interface PasoTurno { agente: AgenteId; herramienta: string; datos: Record<string, unknown>; hecho: Hecho }
export interface Turno {
  pregunta: string;
  texto: string;
  agentes: AgenteId[];
  pasos: PasoTurno[];
  muestras: Muestra[];
  /** La respuesta no usó ninguna herramienta: es lo que sabe el modelo, y así se le dice a la persona. */
  sinRespaldo: boolean;
  /** Frases que se quitaron porque traían un número o un numeral que nadie dio. */
  quitadas: string[];
  /** Veces que se le pidió corregir la respuesta. */
  correcciones: number;
  tiempos: { leidas: number; escritas: number; leer_s: number; escribir_s: number; pedidos: number };
}
export type Avance = { tipo: 'agente'; agente: AgenteId } | { tipo: 'herramienta'; nombre: string } | { tipo: 'escribiendo' };

export interface Opciones { senal?: AbortSignal; alAvanzar?: (a: Avance) => void; /** Para medir: salta el reparto. */ agentes?: AgenteId[] }

/** Cifras que son nombres de normas y no cantidades: NTC 2050, RETIE 2026, CREG 174. */
const NOMBRES = [2050, 2026, 2024, 2020, 174];
const PASOS_MAXIMOS = 8;
/** Veces seguidas que una herramienta puede devolver un error antes de que el agente tenga que responder con lo que haya. */
const ERRORES_MAXIMOS = 3;
/** Cuánto de la conversación se vuelve a leer: con más, un celular tarda. */
const TURNOS_ANTERIORES = 3;

const historia = (turnos: readonly Turno[]): Mensaje[] => turnos.slice(-TURNOS_ANTERIORES).flatMap((t): Mensaje[] => {
  const usadas = t.pasos.filter((p) => !p.hecho.error).slice(-2).map((p) => `${p.herramienta} ${JSON.stringify(p.datos)}`).join('; ');
  return [{ role: 'user', content: t.pregunta }, { role: 'assistant', content: `${t.texto}${usadas ? `\n[Usé: ${usadas}]` : ''}` }];
});

/** Las frases de un texto, sin cortar en «2.1» ni en «art. 3». */
const frasesDe = (t: string) => t.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«(])|\n+/).map((f) => f.trim()).filter(Boolean);

/** Lo que se dice si el modelo no logró escribir una respuesta que se pueda revisar: los hechos, sin adornos. */
export function respuestaDeHechos(pasos: readonly PasoTurno[]): string {
  const m = pasos.map((p) => p.hecho).filter((h) => !h.error).pop()?.muestra, faltan = pasos.map((p) => p.hecho.faltan).filter(Boolean).pop();
  if (!m && faltan) return `Para hacerlo dime ${faltan.length > 1 ? `${faltan.slice(0, -1).join(', ')} y ` : ''}${faltan[faltan.length - 1]}.`;
  if (!m) return pasos.length ? 'No pude resolverlo con esos datos. Escríbelo con la tensión, la potencia y la distancia, o de otra manera.' : 'No tengo cómo responder eso con certeza. Sé buscar en el RETIE, hacer los cálculos de la app, trabajar en tu proyecto y mostrarte dónde está cada cosa.';
  switch (m.tipo) {
    case 'calculo': return 'Este es el resultado. Los pasos y las normas están en la tarjeta.';
    // El modelo no escribió nada: queda el párrafo que más se parece, tal como está en la norma.
    case 'norma': return m.hallazgos.length ? `El RETIE dice esto: «${corto(m.hallazgos[0].pasaje, 420)}» (RETIE ${m.hallazgos[0].articulo.numeral}).` : 'No encontré eso en el RETIE.';
    case 'articulo': return 'Este es el artículo del RETIE.';
    case 'tabla': return m.respuestas.map((r) => r.texto).join('\n');
    case 'datos': return 'Esto es lo que hay en el proyecto.';
    case 'cambio': return 'Preparé los cambios. Revísalos y aplícalos con el botón.';
    case 'abrir': return `Eso está en ${m.nombre}.`;
  }
}

/** «¿Qué calibre uso?» es para un trabajo suyo: ahí hay que preguntarle los datos. */
const PARA_LO_MIO = /\b(?:uso|pongo|compro|instalo|mi|mis)\b/i;
/** Lo que un modelo pequeño le escribe a la app y no a la persona. */
const DISCULPA = /^(?:disculp|perd[oó]n|lamento)[^.]*\b(?:herramienta|error|confusi[oó]n|respuesta|informaci[oó]n que)/i;
/** Dice que ya cambió el proyecto, o que lo va a cambiar. Lo primero se le cree solo si la herramienta lo hizo; lo segundo no sirve, porque la respuesta termina ahí. */
const DICE_HECHO = /\b(?:ha sido|han sido|fue|fueron|quedo|quedaron|esta|ya) (?:\w+ )?(?:agregad|eliminad|quitad|cambiad|actualizad|cread|modificad|copiad|corregid|anadid|ajustad)[oa]s?\b|\b(?:agregue|elimine|quite|cambie|actualice|cree|modifique|copie|corregi|anadi|ajuste|deje)\b/;
const PROMETE = /\b(?:agregare|eliminare|quitare|cambiare|actualizare|creare|modificare|copiare|corregire|anadire|ajustare|procedere|voy a (?:agregar|eliminar|quitar|cambiar|actualizar|crear|modificar|copiar|corregir|anadir|ajustar))\b/;
const NO_SE_HIZO = 'No pude hacer ese cambio y el proyecto sigue igual. Pídelo de a uno, con el nombre del circuito como sale en el cuadro de cargas.';
const NO_ENCONTRE = 'No lo encontré en el RETIE. Busqué dos veces y ninguno de los artículos que se parecen lo dice; abajo los puedes abrir.';
const NO_DICE = /\bno (?:lo |la )?(?:dice|especifica|menciona|establece|trae|indica|habla|contiene|define|encontr\w+)\b/i;

/** De una pregunta con dos partes, la que no es una cuenta. */
function parteDeNorma(q: string): string {
  const partes = q.split(/\s+y\s+|[?.;]\s*/).filter((p) => p.trim().split(/\s+/).length > 2), otras = partes.filter((p) => !numerosDe(p).length);
  // «Calcula la caída de una acometida… y dime cuánto permite el RETIE»: de qué se habla está en la otra parte.
  const tema = partes.filter((p) => numerosDe(p).length).join(' ').replace(/\S*\d\S*(?:\s+(?:ohm\S*(?: ?metros?)?|k?[vw]a?|voltios|amperios|metros|m|a|awg|hp|watts|vatios)(?![a-záéíóúñ]))?/gi, ' ').replace(/\s+/g, ' ').trim();
  return otras.length && otras.length < partes.length ? [...otras, tema].join('. ') : q;
}

/** «El artículo 2.2.1.7.17.5 del Decreto 1074» no es una cita del RETIE. */
const DE_OTRA_NORMA = /\d+(?:\.\d+){2,} de(?:l| la) (?:decreto|ley|resoluci[oó]n|c[oó]digo)\b/gi;

/** Quita marcas de formato que la pantalla no dibuja. */
const limpiar = (t: string) => t.replace(/\*\*|__|`/g, '').replace(/^#+\s*/gm, '').replace(/^\s*[-*•]\s+/gm, '').replace(/\[Us[eé]:[^\]]*\]/g, '').trim();

export async function preguntar(escrita: string, sesion: Sesion, anteriores: readonly Turno[], motor: Motor, o: Opciones = {}): Promise<Turno> {
  const pregunta = limpiarDicho(escrita) || escrita;
  sesion.pregunta = pregunta;
  sesion.leido = undefined;
  sesion.dicho = [pregunta, ...anteriores.map((t) => t.pregunta)].join('\n');
  const turno: Turno = { pregunta: escrita, texto: '', agentes: [], pasos: [], muestras: [], sinRespaldo: true, quitadas: [], correcciones: 0, tiempos: { leidas: 0, escritas: 0, leer_s: 0, escribir_s: 0, pedidos: 0 } };
  const pedir = async (p: Peticion): Promise<RespuestaModelo> => {
    o.senal?.throwIfAborted();
    const r = await motor.pedir(p, { senal: o.senal });
    turno.tiempos.pedidos++;
    if (r.tiempos) for (const k of ['leidas', 'escritas', 'leer_s', 'escribir_s'] as const) turno.tiempos[k] += r.tiempos[k];
    return r;
  };
  const antes = historia(anteriores), proyecto = actual(sesion);
  const contexto = proyecto ? contextoProyecto(proyecto) : 'No hay un proyecto abierto.';
  sesion.dicho += `\n${contexto}`;

  const enRetie = async () => (await sesion.buscador()).buscar(pregunta, 1)[0]?.seguro === true;
  // Lo claro se reparte con reglas; lo dudoso lo decide el modelo, y se revisa.
  const seguida = anteriores.length > 0;
  // «¿Y con cuatro?», «a 240 V»: sigue quien venía atendiendo, menos si ahora piden una pantalla o un cambio.
  const ultimos = anteriores[anteriores.length - 1]?.agentes.filter((x) => x !== 'charla') ?? [], continua = seguida && sigue(pregunta) && ultimos.length && !/\b(?:donde|abre\w*|muestra\w*|llevame)\b/.test(llano(pregunta)) && !pideCambio(pregunta);
  // Un valor de una tabla o una definición los contesta la app, sin el modelo: al instante y con la cifra tal como se publicó.
  const deAntes = anteriores[anteriores.length - 1]?.muestras.flatMap((m) => (m.tipo === 'tabla' ? m.respuestas : []));
  const directa = async (q: string, antesT?: typeof deAntes): Promise<string | undefined> => {
    const d = await contestarSinModelo(q, sesion, antesT);
    if (!d) return undefined;
    o.alAvanzar?.({ tipo: 'herramienta', nombre: d.herramienta });
    turno.pasos.push({ agente: 'norma', herramienta: d.herramienta, datos: d.datos, hecho: d.hecho });
    if (d.hecho.muestra) turno.muestras.push(d.hecho.muestra);
    return d.texto;
  };
  if (!o.agentes && !pideCambio(pregunta) && !leerPedido(pregunta)) {
    const texto = await directa(pregunta, continua || seguida && sigue(pregunta) ? deAntes : undefined);
    if (texto) return Object.assign(turno, { texto, agentes: ['norma'], sinRespaldo: false });
  }
  turno.agentes = o.agentes ?? (continua ? ultimos : undefined) ?? (seguida && sigue(pregunta) ? undefined : await repartirPorReglas(pregunta, proyecto, () => enRetie().catch(() => false))) ?? await revisarReparto(leerReparto((await pedir({
    messages: [{ role: 'system', content: REPARTO.instrucciones }, ...antes.slice(-2), { role: 'user', content: `${proyecto && nombraAlgoDe(proyecto, pregunta) ? '(Habla del proyecto abierto.) ' : ''}${pregunta}` }],
    response_format: { type: 'json_schema', json_schema: { name: 'reparto', strict: true, schema: REPARTO.esquema } }, max_tokens: 30, temperature: 0
  })).texto), pregunta, seguida, () => enRetie().catch(() => false));

  const noSabe = !o.agentes && turno.agentes.join() === 'charla' ? loQueNoSabe(pregunta) : undefined;
  if (noSabe) return Object.assign(turno, { texto: noSabe, sinRespaldo: false });

  // Con qué cifras se puede calcular: las que escribió la persona, las de la conversación y las que vayan dando las herramientas. En la respuesta pueden salir
  // además las del proyecto abierto y los nombres de las normas; en un cálculo no, porque «TD-1» no es 1 kW.
  const dichos = [...numerosDichos(pregunta), ...anteriores.slice(-TURNOS_ANTERIORES).flatMap((t) => [...numerosDichos(t.pregunta), ...t.pasos.flatMap((p) => numerosDe(p.hecho.paraModelo))])], deContexto = [...NOMBRES, ...numerosDe(contexto)];
  const medidas = [pregunta, ...anteriores.slice(-TURNOS_ANTERIORES).map((t) => t.pregunta)].flatMap(medidasDe);
  const sinFuente = (t: string) => numerosSinFuente(t, [...dichos, ...deContexto]);
  const numerales = new Set([...numeralesDe(pregunta), ...anteriores.flatMap((t) => t.pasos.flatMap((p) => numeralesDe(p.hecho.paraModelo)))]);
  const textos: string[] = [];
  const turnar = async (id: AgenteId) => {
    o.alAvanzar?.({ tipo: 'agente', agente: id });
    const yaEsta = id === 'norma' ? await directa(sesion.pregunta ?? pregunta) : undefined;
    if (yaEsta) { textos.push(yaEsta); return; }
    const previo = turno.pasos.filter((p) => !p.hecho.error).map((p) => p.hecho.paraModelo).join('\n\n');
    const cuentaDeAntes = anteriores[anteriores.length - 1]?.pasos.filter((p) => p.agente === 'calculo' && !p.hecho.error).pop();
    const texto = await atender(AGENTES[id], previo, o.agentes ? undefined : primerPaso(id, sesion.pregunta ?? pregunta, seguida, actual(sesion), cuentaDeAntes && { nombre: cuentaDeAntes.herramienta, datos: cuentaDeAntes.datos }));
    if (!texto) return;
    // Una respuesta de norma siempre lleva su cita. Si el modelo la olvidó, se pone la del artículo del que salió.
    const hallazgos = turno.pasos.flatMap((p) => (p.agente === id && p.hecho.muestra?.tipo === 'norma' ? p.hecho.muestra.hallazgos : []));
    // Un numeral que el párrafo solo nombra no es la cita: tiene que estar el de un artículo que se leyó.
    const leida = numeralesDe(texto.replace(DE_OTRA_NORMA, ' ')).some((n) => hallazgos.some((h) => h.articulo.numeral === n || h.articulo.numeral.startsWith(`${n}.`) || n.startsWith(`${h.articulo.numeral}.`)));
    const cita = id === 'norma' && texto !== NO_ENCONTRE && !leida && !/(?:T[ií]tulo|Cap[ií]tulo|Anexo) \d/.test(texto) ? citaQueFalta(texto, hallazgos) : undefined;
    textos.push(cita ? `${texto.replace(/\.$/, '')} (${cita}).` : id === 'norma' ? arreglarCitas(texto, hallazgos) : texto);
  };
  for (const id of turno.agentes) {
    // «¿Qué cable para la ducha y a qué altura va el breaker?»: para buscar en la norma sobra la parte de la cuenta.
    sesion.pregunta = id === 'norma' && turno.agentes.length > 1 ? parteDeNorma(pregunta) : pregunta;
    await turnar(id);
  }
  // «¿Con qué calibre se conecta un DPS?» parece una cuenta y la contesta el RETIE. Si a la cuenta le faltó todo, se busca también en la norma y la pregunta por los datos queda al final.
  if (turno.agentes.join() === 'calculo' && !medidasDe(pregunta).length && !numerosDichos(pregunta).length && !PARA_LO_MIO.test(pregunta) && turno.pasos.length && turno.pasos.every((p) => p.hecho.faltan) && await enRetie().catch(() => false)) {
    const pide = textos.splice(0);
    turno.agentes.push('norma');
    await turnar('norma');
    if (NO_DICE.test(llano(textos.join(' ')))) textos.length = 0;
    textos.push(...pide);
  }
  // Un reparto equivocado se nota porque ninguna herramienta sirvió. Lo intenta quien sabe de norma, si el RETIE habla de eso, o quien sabe de la app.
  if (!turno.pasos.some((p) => !p.hecho.error || p.hecho.faltan) && !textos.some((t) => t.includes('?')) && turno.agentes.some((a) => a !== 'charla') && !(sesion.proyecto && pideCambio(pregunta))) {
    const otro = !turno.agentes.includes('norma') && await enRetie().catch(() => false) ? 'norma' : !turno.agentes.includes('app') && hablaDePantalla(pregunta) ? 'app' : undefined;
    if (otro) { textos.length = 0; turno.agentes.push(otro); await turnar(otro); }
  }
  turno.texto = textos.join('\n') || respuestaDeHechos(turno.pasos);
  turno.muestras = turno.muestras.map((m) => laQueNombra(m, turno.texto));
  turno.sinRespaldo = !turno.pasos.some((p) => !p.hecho.error);
  return turno;

  async function atender(a: Agente, previo: string, primero?: PrimerPaso): Promise<string> {
    // Sin dos cifras no hay nada que sumar, y un modelo pequeño confunde «cuentas de energía» con hacer una cuenta.
    const herramientas = a.herramientas.filter((h) => h.nombre !== 'cuenta' || dichos.length > 1).map(esquemaDe), hechas = new Set<string>(), parte = sesion.pregunta !== pregunta ? `\nTu parte: ${sesion.pregunta}` : '';
    const mensajes: Mensaje[] = [
      { role: 'system', content: promptDe(a) }, ...antes,
      { role: 'user', content: `${a.id === 'proyecto' || a.id === 'app' ? `(${contexto})\n` : ''}${previo ? `(Un compañero ya encontró esto:\n${previo})\nAtiende solo lo que falta de tu oficio.\n` : ''}${pregunta}${parte}` }
    ];
    const habia = sesion.cambios.length, cambia = () => sesion.proyecto !== undefined && (pideCambio(pregunta) || turno.pasos.some((p) => a.herramientas.some((h) => h.cambia && h.nombre === p.herramienta)));
    let corregido = false, insistido = false, rebuscado = false, primera = '', reclamado = false, errores = 0, enredos = 0;
    const usar = async (llamadas: { id: string; nombre: string; argumentos: string }[], texto = '') => {
      mensajes.push({ role: 'assistant', content: texto, tool_calls: llamadas.map((c) => ({ id: c.id, type: 'function', function: { name: c.nombre, arguments: c.argumentos } })) });
      for (const c of llamadas) {
        hechas.add(`${c.nombre} ${c.argumentos}`);
        o.alAvanzar?.({ tipo: 'herramienta', nombre: c.nombre });
        const h = a.herramientas.find((x) => x.nombre === c.nombre);
        const { hecho, datos } = h ? await correrHerramienta(h, c.argumentos, sesion, dichos, medidas) : { hecho: { error: true, paraModelo: `No existe la herramienta ${c.nombre}.` }, datos: {} };
        turno.pasos.push({ agente: a.id, herramienta: c.nombre, datos, hecho });
        if (hecho.muestra && !hecho.error) turno.muestras.push(hecho.muestra);
        if (!hecho.error) { dichos.push(...numerosDe(hecho.paraModelo)); for (const n of numeralesDe(hecho.paraModelo)) numerales.add(n); }
        errores = hecho.error ? errores + 1 : 0;
        mensajes.push({ role: 'tool', tool_call_id: c.id, content: hecho.paraModelo });
      }
    };
    if (primero) await usar([{ id: 'primero', nombre: primero.nombre, argumentos: JSON.stringify(primero.datos) }]);
    // Dónde queda una pantalla sale del mapa de la app: contarlo con el modelo tarda más y a veces manda a otra parte.
    const lista = primero && turno.agentes.length === 1 ? turno.pasos[turno.pasos.length - 1]?.hecho.lista : undefined;
    if (lista) { turno.muestras = turno.muestras.map((m) => (m.tipo === 'abrir' ? { ...m, otras: undefined } : m)); return lista; }
    for (let paso = primero ? 1 : 0; paso < PASOS_MAXIMOS; paso++) {
      const ultimo = paso === PASOS_MAXIMOS - 1 || errores >= ERRORES_MAXIMOS;
      let r: RespuestaModelo;
      try {
        r = await pedir({ messages: mensajes, ...(enredos ? { temperature: 0.7 } : {}), ...(herramientas.length ? { tools: herramientas, tool_choice: paso === 0 || (insistido && paso === 1) ? 'required' : ultimo ? 'none' : 'auto' } : {}) });
      } catch (e) {
        // A veces escribe a medias el pedido de una herramienta y el motor no lo entiende: se le pide otra vez, con más variedad.
        if (!(e instanceof RespuestaMala) || ++enredos > 2) { if (e instanceof RespuestaMala) return ''; throw e; }
        paso--;
        continue;
      }
      const nuevas = r.llamadas.filter((c) => !hechas.has(`${c.nombre} ${c.argumentos}`));
      if (nuevas.length && !ultimo) {
        await usar(nuevas, r.texto);
        continue;
      }
      // No todo motor obliga a usar una herramienta aunque se le pida. Sin ella, lo que escriba sale de su memoria: se le insiste una vez.
      if (paso === 0 && herramientas.length && !ultimo) { insistido = true; mensajes.push({ role: 'assistant', content: r.texto }, { role: 'user', content: 'Usa una herramienta para averiguarlo antes de responder.' }); continue; }
      o.alAvanzar?.({ tipo: 'escribiendo' });
      const texto = frasesDe(limpiar(r.texto)).filter((f) => !DISCULPA.test(f)).join(' ');
      if (!texto) return '';
      // «El RETIE no lo dice» se lee como «no hay regla». Antes de decirlo se leen los artículos que siguen en parecido.
      if (a.id === 'norma' && rebuscado && NO_DICE.test(llano(texto)) && !numeralesDe(texto).length) return numeralesDe(primera).length ? primera : NO_ENCONTRE;
      if (a.id === 'norma' && !rebuscado && !ultimo && !texto.includes('?') && NO_DICE.test(llano(texto))) {
        rebuscado = true;
        const antes = turno.muestras.length;
        await usar([{ id: 'otra', nombre: 'buscar_retie', argumentos: JSON.stringify({ consulta: sesion.pregunta }) }]);
        if (turno.muestras.length === antes) return numeralesDe(texto).length ? texto : NO_ENCONTRE;
        primera = texto;
        mensajes.push({ role: 'user', content: `Esos son otros párrafos que se parecen menos. Si alguno contesta «${sesion.pregunta}», responde con él y su numeral. Si no, escribe solo: No lo encontré en el RETIE.` });
        continue;
      }
      if (!texto.includes('?') && cambia()) {
        const t = llano(texto), hecho = sesion.cambios.length > habia, miente = DICE_HECHO.test(t) && (!hecho || errores > 0);
        if ((miente || PROMETE.test(t)) && !reclamado && !ultimo) {
          reclamado = true;
          mensajes.push({ role: 'assistant', content: r.texto }, { role: 'user', content: 'Eso no está hecho: ninguna herramienta lo hizo. Hazlo ahora con la herramienta, o di en una frase qué te falta.' });
          continue;
        }
        if (miente) return hecho ? `${texto} En la lista de abajo está lo que sí quedó.` : NO_SE_HIZO;
      }
      const malos = [...sinFuente(texto), ...numeralesDe(texto).filter((n) => !conocido(n))];
      if (!malos.length) return texto;
      if (!corregido && !ultimo) {
        corregido = true;
        turno.correcciones++;
        mensajes.push({ role: 'assistant', content: r.texto }, { role: 'user', content: `Esto no salió de ninguna herramienta: ${[...new Set(malos)].join(', ')}. Vuelve a contestar «${sesion.pregunta}» sin eso, o usa una herramienta para obtenerlo. No te disculpes ni hables de este mensaje.` });
        continue;
      }
      const frases = frasesDe(texto), buenas = frases.filter((f) => !sinFuente(f).length && numeralesDe(f).every(conocido));
      turno.quitadas.push(...frases.filter((f) => !buenas.includes(f)));
      return buenas.join(' ');
    }
    return '';
  }
  /** Un numeral que está en lo leído, o que contiene a uno leído: citar 3.17 cuando se leyó 3.17.15 no es inventar. */
  function conocido(n: string): boolean { return [...numerales].some((x) => x === n || x.startsWith(`${n}.`)); }
}
