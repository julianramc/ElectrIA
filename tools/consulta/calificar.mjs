// Cómo se califica una consulta: aparte de quién busque, para poder comparar buscadores con las mismas preguntas.

const seguido = (texto) => texto.replace(/\s+/g, ' ');

/** Lo que el banco dice y la norma no: numerales que no existen o respuestas que no están en su artículo.
 * textoDe(numeral) devuelve el texto del artículo, o null si no existe. */
export function revisarBanco(banco, textoDe) {
  const problemas = [];
  for (const p of banco.preguntas) {
    const textos = p.numerales.map((n) => ({ n, texto: textoDe(n) }));
    for (const t of textos) if (t.texto === null) problemas.push(`${t.n} no existe: ${p.pregunta}`);
    if (p.comprobar && !textos.some((t) => t.texto !== null && seguido(t.texto).includes(p.comprobar))) problemas.push(`${p.numerales.join(', ')} no dice "${p.comprobar}": ${p.pregunta}`);
  }
  return problemas;
}

/** citar(pregunta) devuelve { numerales, seguro, pasaje }: lo citado, del mejor al peor, si el buscador responde sin advertir que puede no ser,
 * y el párrafo que muestra de lo primero que citó. */
export function calificar(banco, citar) {
  const filas = banco.preguntas.map((p) => {
    const { numerales: citados, seguro, pasaje = '' } = citar(p.pregunta);
    return { ...p, citados, seguro, muestra: !!p.comprobar && seguido(pasaje).includes(p.comprobar), puesto: citados.findIndex((n) => p.numerales.includes(n)) + 1 };
  });
  const fuera = (banco.fuera ?? []).map((pregunta) => { const { numerales: citados, seguro } = citar(pregunta); return { pregunta, citados, seguro: seguro && citados.length > 0 }; });
  const hasta = (n) => filas.filter((f) => f.puesto > 0 && f.puesto <= n).length;
  return { filas, fuera, total: filas.length, primero: hasta(1), tres: hasta(3), dudas: filas.filter((f) => f.puesto === 1 && !f.seguro).length, muestra: filas.filter((f) => f.puesto === 1 && f.muestra).length, bienFuera: fuera.filter((f) => !f.seguro).length };
}

export function resumen(nota, todo = false) {
  const lineas = [
    `Cita correcta de primera: ${nota.primero} de ${nota.total}${nota.dudas ? ` (en ${nota.dudas} avisa que no está seguro)` : ''}`,
    `Entre las tres primeras:  ${nota.tres} de ${nota.total}`
  ];
  if (nota.muestra) lineas.push(`De las primeras, ya muestra el párrafo con la respuesta: ${nota.muestra} de ${nota.primero}`);
  if (nota.fuera.length) lineas.push(`No la da por respondida cuando no está en la norma: ${nota.bienFuera} de ${nota.fuera.length}`);
  lineas.push('');
  for (const f of nota.filas) if (todo || f.puesto !== 1) lineas.push(`${f.puesto === 1 ? '✓' : f.puesto ? `${f.puesto}.º` : '✗'}  ${f.pregunta}  → ${f.numerales.join(' o ')}${f.puesto === 1 ? '' : `; citó ${f.citados.slice(0, 3).join(', ') || 'nada'}`}`);
  for (const f of nota.filas) if (nota.muestra && f.puesto === 1 && !f.muestra) lineas.push(`¶  ${f.pregunta}  → bien citado, pero el párrafo que muestra no trae «${f.comprobar}»`);
  for (const f of nota.fuera) if (f.seguro) lineas.push(`✗  ${f.pregunta}  → no está en la norma; citó ${f.citados[0]}`);
  return lineas.join('\n');
}
