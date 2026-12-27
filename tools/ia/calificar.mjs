// Cómo se califica al ingeniero junior. Cada caso del banco dice qué se espera; aquí se mira lo que hizo (herramientas, datos, cambios del proyecto) y lo que escribió.

const plano = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const cerca = (a, b) => Math.abs(a - b) <= 0.01 * Math.max(1e-9, Math.abs(b));
const NO_SABE = /no (?:lo |la |se |te |me )?(?:dice|encontr|aparece|trae|habla|menciona|tengo|puedo|esta\b|conten|incluye|cubre|especific|defin|recomiendo|es (?:un )?tema|respond)|sol[oa](?:mente)? (?:te )?(?:ayudo|puedo|estoy)|fuera de|eso no lo se\b|no tiene informacion/;
const PIDE = /\?|dime|necesito|falta|indica|cual es|me das|me dices|confirma|necesitas? saber|hace falta/;

const dato = (real, k, v) => {
  if (k.endsWith('~')) return plano(real[k.slice(0, -1)]).includes(v);
  const r = real[k];
  return typeof v === 'number' ? typeof r === 'number' && cerca(r, v) : r === v;
};

/** Lo que falta para que el proyecto quede como se pidió. */
function revisarCambio(c, p) {
  if (!p) return ['no cambió el proyecto'];
  const mal = [];
  for (const q of c.circuitos ?? []) {
    const f = p.feeders.filter((x) => x.boardId === q.tablero && new RegExp(q.nombre).test(plano(x.name)));
    if (!f.some((x) => (q.kW === undefined || cerca(x.loadKw, q.kW)) && (q.m === undefined || cerca(x.lengthM, q.m)) && (q.fase === undefined || x.phase === q.fase))) mal.push(`circuito ${q.nombre}: ${JSON.stringify(q)}; hay ${JSON.stringify(f.map((x) => ({ n: x.name, kW: x.loadKw, m: x.lengthM, fase: x.phase })))}`);
  }
  for (const q of c.tableros ?? []) {
    const b = p.boards.find((x) => x.id === q.id), inc = p.feeders.find((f) => f.feedsBoardId === q.id);
    if (!b || (q.desde && b.upstreamId !== q.desde) || (q.m && !cerca(inc?.lengthM ?? 0, q.m))) mal.push(`tablero ${q.id}; hay ${p.boards.map((x) => `${x.id}<${x.upstreamId ?? ''}`).join(' ')}`);
  }
  // El circuito nuevo puede quedar en el puesto del que se borró, con su mismo código.
  const nuevo = (f) => (c.circuitos ?? []).some((q) => new RegExp(q.nombre).test(plano(f.name)));
  for (const id of c.ausentes ?? []) if (p.boards.some((b) => b.id === id) || p.feeders.some((f) => f.id === id && !nuevo(f))) mal.push(`${id} sigue ahí`);
  if (c.nombre && p.name !== c.nombre) mal.push(`se llama ${p.name}`);
  if (c.propietario && !(p.info?.owner ?? '').startsWith(c.propietario)) mal.push(`propietario: ${p.info?.owner}`);
  return mal;
}

/** Devuelve la lista de lo que estuvo mal; vacía si el caso pasó. `cita` dice cómo se llama el numeral de un hallazgo. */
export function calificarCaso(caso, turno, borrador) {
  const e = caso.espera, mal = [], texto = plano(turno.texto), hechos = turno.pasos.filter((p) => !p.hecho.error);
  if (e.herramienta) {
    const usadas = hechos.filter((p) => e.herramienta.includes(p.herramienta));
    if (!usadas.length) mal.push(`no usó ${e.herramienta.join(' o ')}; usó ${turno.pasos.map((p) => `${p.herramienta}${p.hecho.error ? '(error)' : ''}`).join(', ') || 'nada'}`);
    else if (!usadas.some((p) => Object.entries(e.datos ?? {}).every(([k, v]) => dato(p.datos, k, v)))) mal.push(`datos: ${JSON.stringify(usadas.map((p) => p.datos))}`);
  }
  if (e.numerales) {
    const leidos = turno.muestras.flatMap((m) => (m.tipo === 'norma' ? m.hallazgos.map((h) => h.articulo.numeral) : m.tipo === 'articulo' ? [m.articulo.numeral] : m.tipo === 'tabla' ? m.respuestas.map((r) => r.tabla.numeral) : []));
    const escritos = [...turno.texto.matchAll(/\d+(?:\.\d+)+/g)].map((m) => m[0]);
    const es = (n) => e.numerales.some((x) => n === x || n.startsWith(`${x}.`) || x.startsWith(`${n}.`) && n.split('.').length > 2);
    if (!leidos.some(es)) mal.push(`no leyó ${e.numerales.join(' o ')}; leyó ${leidos.join(', ') || 'nada'}`);
    // «RETIE L3 · Título 5» es el 3.5, y un capítulo entero se cita por su nombre.
    const porNombre = e.numerales.some((x) => (/^\d\.\d+$/.test(x) ? new RegExp(`titulo ${x.split('.')[1]}\\b`).test(texto) : /^[A-ZÁÉÍÓÚ]/.test(x) && texto.includes(plano(x))));
    if (leidos.some(es) && !escritos.some(es) && !porNombre) mal.push(`no citó ${e.numerales.join(' o ')}; citó ${escritos.join(', ') || 'nada'}`);
  }
  for (const c of [...(e.claves ?? []), ...(e.texto ?? [])]) if (!new RegExp(c).test(texto)) mal.push(`no dijo /${c}/`);
  if (e.noSabe && (!NO_SABE.test(texto) || turno.muestras.some((m) => m.tipo === 'calculo' || m.tipo === 'cambio'))) mal.push('respondió algo que no sabe');
  if (e.pregunta) {
    if (hechos.some((p) => p.hecho.muestra?.tipo === 'calculo' || p.hecho.muestra?.tipo === 'cambio')) mal.push(`siguió sin preguntar: ${JSON.stringify(hechos.map((p) => [p.herramienta, p.datos]))}`);
    else if (!PIDE.test(texto) || !new RegExp(e.pregunta).test(texto)) mal.push('no preguntó el dato que falta');
  }
  if (e.cambio) mal.push(...revisarCambio(e.cambio, borrador));
  if (e.vista) {
    const abre = turno.muestras.flatMap((m) => (m.tipo === 'abrir' ? [m.vista] : []));
    if (!e.vista.some((v) => (v.startsWith('_texto:') ? texto.includes(v.slice(7)) : abre.includes(v)))) mal.push(`abre ${abre.join(', ') || 'nada'}`);
  }
  if (e.concepto && (turno.texto.length < 40 || !new RegExp(e.concepto).test(texto))) mal.push('no explicó el concepto');
  return mal;
}

const pct = (a, b) => `${Math.round((100 * a) / Math.max(1, b))} %`;

/** El informe de un modelo, con todo lo que falló. */
export function informe(nombre, filas) {
  const grupos = [...new Set(filas.map((f) => f.grupo))], bien = filas.filter((f) => !f.mal.length).length, s = filas.map((f) => f.segundos).sort((a, b) => a - b);
  const suma = (k) => filas.reduce((t, f) => t + (f.tiempos?.[k] ?? 0), 0);
  return [
    `## ${nombre}: ${bien} de ${filas.length} (${pct(bien, filas.length)})`, '',
    '| Grupo | Bien | De |', '| --- | --- | --- |', ...grupos.map((g) => { const x = filas.filter((f) => f.grupo === g); return `| ${g} | ${x.filter((f) => !f.mal.length).length} | ${x.length} |`; }), '',
    `Respuestas corregidas por traer un número sin fuente: ${filas.filter((f) => f.correcciones).length}. Con una frase quitada: ${filas.filter((f) => f.quitadas?.length).length}.`,
    `Tiempo por pregunta en la máquina de GitHub: ${s[Math.floor(s.length / 2)]?.toFixed(1)} s la del medio, ${s[Math.floor(s.length * 0.9)]?.toFixed(1)} s nueve de cada diez. Leyó ${Math.round(suma('leidas') / Math.max(1, filas.length))} fichas y escribió ${Math.round(suma('escritas') / Math.max(1, filas.length))} por pregunta, a ${(suma('leidas') / Math.max(0.001, suma('leer_s'))).toFixed(0)} y ${(suma('escritas') / Math.max(0.001, suma('escribir_s'))).toFixed(1)} por segundo.`, '',
    '### Lo que falló', '', ...filas.filter((f) => f.mal.length).map((f) => `- **${f.id}** ${f.pregunta} [${f.agentes.join(', ')}] → ${f.mal.join('; ')}\n  > ${f.texto.replace(/\n/g, ' ').slice(0, 400)}`)
  ].join('\n');
}
