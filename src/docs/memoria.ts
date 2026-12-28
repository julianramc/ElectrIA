import { boardVoltageV } from '../calc/boardVoltage';
import { CONSTRUCCION, onRoute, sizeAll, textoCorriente, trayPlanOf } from '../calc/cableTray';
import { REQUISITOS_BANDEJA } from '../calc/co/bandeja';
import { NOMBRE_MEDIDA, servicio } from '../calc/co/acometida';
import { acometidaDeProyecto, datosDeProyecto, pedidoDe } from '../calc/co/acometidaProyecto';
import { conductor, CONDUCTORES } from '../calc/co/conductores';
import { paresCoordinados } from '../calc/co/coordinacionProyecto';
import { alumbradoDeProyecto } from '../calc/co/alumbradoProyecto';
import { luxEnteros, usoVeei, type EstadoAlumbrado } from '../calc/co/iluminacion';
import { usoDeCuarto } from '../calc/co/lugarCuarto';
import { capacidades, cortoTablero } from '../calc/co/cortocircuitoProyecto';
import { demandaTablero, nombreMetodo, vehiculosDe } from '../calc/co/demandaTablero';
import { tierraExigida, usoDe } from '../calc/co/fallaTierraProyecto';
import { tierraDeProyecto } from '../calc/co/puestaTierraProyecto';
import { nombreDesnudo } from '../calc/co/conductoresDesnudos';
import { CONFIGURACIONES } from '../calc/co/estructuras';
import { redDeProyecto } from '../calc/co/redAereaProyecto';
import { operadorDe } from '../norms/operadores';
import { transformadorCalculado } from '../calc/co/transformadorProyecto';
import { peoresCasos, regulacionCircuito } from '../calc/co/regulacionProyecto';
import { nombreTamano } from '../calc/co/tuberia';
import { circuitosTexto, revisarTuberias } from '../calc/co/canalizacionProyecto';
import { grupoDe, tramoPropio_m } from '../calc/co/tuberiaCompartida';
import { notaAislamientos } from '../calc/co/aislamientoCircuito';
import { tuberiaCircuito } from '../calc/co/tuberiaCircuito';
import { evaluateFeeder, sourceAssumed } from '../calc/electrical';
import { supuestosEnTexto } from '../calc/fv/financiero';
import { disenoFv, supuestosDe } from '../calc/fv/proyecto';
import { cargadoresDeProyecto } from '../calc/co/cargadorProyecto';
import { barrajesConFuente } from '../model/barrajeSolar';
import { bateriaDe, circuitoBateria } from '../model/bateriaProyecto';
import { COLORES_CC, QUIMICAS } from '../calc/fv/proteccionBateria';
import { connectedPhaseKw } from '../calc/panelDemand';
import type { Estado, Ref, Resultado } from '../calc/resultado';
import { boardDemandKva } from '../calc/sizing';
import { esTrifilar } from '../calc/sistema';
import type { Feeder, Project } from '../types';
import { numeroEs } from '../calc/numeroEs';

/** La memoria de cálculo: junta los resultados que ya calculan los módulos, con sus pasos y sus normas. Aquí no se calcula nada.
 * El PDF (memoriaHtml.ts) y el Word (memoriaWord.ts) salen de esta misma estructura. */

export type Celda = string | { texto: string; estado: Estado };
export interface Tabla { titulo?: string; encabezados: string[]; filas: Celda[][] }
export interface Calculo { titulo: string; principal?: string; estado?: Estado; resultado: Resultado<unknown> }
export type CapituloId = 'parametros' | 'cargas' | 'acometida' | 'cortocircuito' | 'circuitos' | 'regulacion' | 'protecciones' | 'tierra' | 'alumbrado' | 'transformador' | 'redAerea' | 'solar';
export interface Capitulo { id: CapituloId; titulo: string; datos?: [string, string][]; tablas: Tabla[]; calculos: Calculo[]; notas: string[] }
export interface Pendiente { donde: string; texto: string }
export interface Memoria {
  capitulos: Capitulo[];
  /** Cada norma con los numerales que se usaron, sin repetir. */
  normas: { norma: string; edicion: string; numerales: string[] }[];
  /** Lo que no cumple y las advertencias de todos los cálculos. */
  pendientes: Pendiente[];
}

export const TITULO_CAPITULO: Record<CapituloId, string> = {
  parametros: 'Parámetros de diseño', cargas: 'Cargas y demanda', acometida: 'Acometida y medida', cortocircuito: 'Cortocircuito', circuitos: 'Conductores, interruptores y tubería',
  regulacion: 'Regulación de tensión', protecciones: 'Protecciones', tierra: 'Puesta a tierra', alumbrado: 'Alumbrado interior', transformador: 'Transformador', redAerea: 'Red aérea de media tensión', solar: 'Sistema solar'
};
export const CAPITULOS = Object.keys(TITULO_CAPITULO) as CapituloId[];
export const AVISO = 'Esta memoria es un prediseño hecho con ElectrIA. No reemplaza el diseño ni la firma de un ingeniero electricista con matrícula profesional, que debe revisar los datos, los cálculos y la obra.';
export const TEXTO_ESTADO: Record<Estado, string> = { cumple: 'Cumple', revisar: 'Revisar', 'no-cumple': 'No cumple' };

const n = (x: number, d = 2) => numeroEs(x, d);
/** El valor de un paso: dos decimales, o tres cifras si es muy pequeño. */
export const valorPaso = (x: number): string => (Number.isFinite(x) ? (x !== 0 && Math.abs(x) < 0.1 ? numeroEs(Number(x.toPrecision(3)), 9) : n(x)) : 'Sin dato');
const estado = (e: Estado): Celda => ({ texto: TEXTO_ESTADO[e], estado: e });
const nombre = (f: Feeder) => f.room || f.name || f.id;
const calibre = (seccion_mm2: number) => { const c = CONDUCTORES.find((x) => Math.abs(x.seccion_mm2 - seccion_mm2) < 0.1); return c ? `${c.calibre} ${c.unidad}` : `${n(seccion_mm2)} mm²`; };
const vacio = (id: CapituloId): Capitulo => ({ id, titulo: TITULO_CAPITULO[id], tablas: [], calculos: [], notas: [] });

function parametros(p: Project): Capitulo {
  const c = vacio('parametros'), raiz = p.boards.find((b) => !b.upstreamId), s = raiz?.supply, corto = raiz && !sourceAssumed(p, raiz.id) ? cortoTablero(p, raiz.id).valor : undefined;
  c.datos = [
    ['Red', esTrifilar(p) ? 'Monofásica trifilar, 120/240 V' : `Trifásica, ${n(raiz ? boardVoltageV(p, raiz.id) : p.voltageV, 0)} V entre fases`], ['Frecuencia', `${p.frequencyHz} Hz`],
    ['Operador de red', operadorDe(p).nombre], ['Uso de la instalación', usoDe(p) === 'vivienda' ? 'Vivienda' : 'Comercio, oficina u otro'], ['Temperatura ambiente', `${n(p.ambientC, 1)} °C`],
    ['Transformador', raiz?.sourceKva ? `Propio, de ${n(raiz.sourceKva, 1)} kVA` : s?.trafoKva ? `De la red, de ${n(s.trafoKva, 1)} kVA${s.trafoZPct ? ` y ${n(s.trafoZPct, 1)} % de impedancia` : ''}` : 'Sin dato'],
    ['Cortocircuito en la entrada', corto ? `${n(corto.mayor_kA)} kA` : 'Sin dato de la red'], ['Límite de caída del proyecto', `${n(p.vdLimitPct, 1)} %`]
  ];
  return c;
}

function cargas(p: Project): Capitulo {
  const c = vacio('cargas');
  c.tablas.push({
    titulo: 'Carga de cada tablero', encabezados: ['Tablero', 'Conectada (kW)', 'Demanda (kVA)', 'Método'],
    filas: p.boards.map((b) => { const k = connectedPhaseKw(p, b.id); return [b.id, n(k.R + k.Y + k.B), n(boardDemandKva(p, b.id)), b.demanda && demandaTablero(p, b)?.factor ? nombreMetodo(b.demanda.metodo, operadorDe(p)) : 'Factor de cada circuito']; })
  });
  for (const b of p.boards) {
    const d = demandaTablero(p, b), v = d?.resultado.valor;
    if (d) c.calculos.push({ titulo: `Demanda de ${b.id}: ${nombreMetodo(b.demanda!.metodo, operadorDe(p))}`, principal: v ? `${n(v.demanda_VA / 1000)} kVA${d.corriente_A ? `, ${n(d.corriente_A, 1)} A` : ''}` : undefined, resultado: d.resultado });
    const limite_A = b.gestionVehiculos_A, pedida_A = limite_A ? vehiculosDe(p, b.id).corriente_A : 0;
    if (limite_A && pedida_A > limite_A) c.notas.push(`Los cargadores de vehículos de ${b.id} piden ${n(pedida_A, 1)} A al tiempo. Cuentan por los ${n(limite_A, 0)} A a los que los limita su sistema automático de gestión de carga (NTC 2050, 625.42). Ese límite debe quedar fijo en el sistema.`);
  }
  return c;
}

function acometida(p: Project): Capitulo {
  const c = vacio('acometida'), { resultado, cable } = acometidaDeProyecto(p), v = resultado.valor, e = pedidoDe(p.acometidaEpm ?? {}, datosDeProyecto(p));
  if (v) {
    const m = v.medida, tc = m.transformadores;
    c.datos = [
      ['Servicio', servicio(e.servicio).nombre], ['Tendido', `${e.tendido === 'aerea' ? 'Aéreo' : 'Subterráneo'}, ${n(e.longitud_m, 1)} m`], ['Medida', NOMBRE_MEDIDA[m.tipo]],
      ['Medidor', `${m.medidor}, clase ${m.claseActiva} en activa${m.claseReactiva ? ` y ${m.claseReactiva} en reactiva` : ''}`],
      ...(tc ? [['Transformadores de corriente', `${tc.cantidad} de ${tc.primaria_A}/5 A, clase ${tc.clase}`] as [string, string]] : []),
      ['Interruptor', `${v.cable.proteccion_A} A, ${v.polos} ${v.polos === 1 ? 'polo' : 'polos'}, ${n(v.ruptura_kA, 1)} kA o más`], ['Cable', `${calibre(v.cable.seccion_mm2)} en ${e.material}`],
      ...(cable ? [['Cable en el proyecto', `${calibre(cable.seccion_mm2)} en ${cable.material}`] as [string, string]] : [])
    ];
    c.tablas.push({ titulo: 'Requisitos de montaje', encabezados: ['Requisito', 'Norma'], filas: v.requisitos.map((r) => [r.texto, `${r.ref.norma}, ${r.ref.numeral}`]) });
  }
  c.calculos.push({ titulo: 'Acometida', estado: v?.estado, principal: v ? `Caída de ${n(v.cable.caida_pct)} %` : undefined, resultado });
  return c;
}

function cortocircuito(p: Project): Capitulo {
  const c = vacio('cortocircuito'), conRed = p.boards.filter((b) => !sourceAssumed(p, b.id)), lista = capacidades(p);
  if (!conRed.length) c.notas.push('Falta el transformador o el nivel de cortocircuito de la red. Sin ese dato no se calcula.');
  for (const b of conRed) { const r = cortoTablero(p, b.id); c.calculos.push({ titulo: `Tablero ${b.id}`, principal: r.valor ? `${n(r.valor.mayor_kA)} kA` : undefined, resultado: r }); }
  if (lista.length) c.tablas.push({
    titulo: 'Capacidad de los interruptores', encabezados: ['Circuito', 'Capacidad (kA)', 'Cortocircuito (kA)', 'Estado'],
    filas: lista.map((x) => [`${x.f.id} ${nombre(x.f)}`, x.capacidad_kA > 0 ? n(x.capacidad_kA, 1) : 'Sin dato', n(x.corto_kA), estado(x.estado)])
  });
  return c;
}

/** Con `todos`, los pasos de cada circuito; si no, solo los del más exigido. */
function circuitos(p: Project, todos: boolean): Capitulo {
  const plan = trayPlanOf(p), rutasDe = (f: Feeder) => plan.routes.filter((r) => onRoute(r, f)).map((r) => r.name).join(', ');
  const c = vacio('circuitos'), lista = p.feeders.filter((f) => !f.generation).map((f) => { const g = grupoDe(p, f); return { f, g, r: evaluateFeeder(p, f), t: g && !tramoPropio_m(p, f) ? undefined : tuberiaCircuito(p, f) }; });
  c.tablas.push({
    encabezados: ['Circuito', 'Corriente (A)', 'Interruptor (A)', 'Ampacidad (A)', 'Conductores', 'Tubería', 'Estado'],
    filas: lista.map(({ f, g, r, t }) => {
      const v = t?.resultado.valor, mal = r.ampacityStatus === 'bad' || r.protectionStatus === 'bad' || (v && !v.cumple);
      return [`${f.id} ${nombre(f)}`, n(r.ib, 1), n(f.breakerRatingA, 0), n(r.ampacity, 1), t ? t.conductores.map((x) => `${x.cantidad} × ${x.calibre}`).join(' + ') : `${f.cores} × ${calibre(f.cableCsaMm2)}`,
        [g?.tuberia.nombre, v && `${t!.nombre} de ${nombreTamano(v.tamano)}, ${n(v.llenado_pct, 0)} %`].filter(Boolean).join(' y luego ') || (rutasDe(f) ? `Bandeja ${rutasDe(f)}` : 'Fuera de tubería'), estado(mal ? 'no-cumple' : 'cumple')];
    })
  });
  const compartidas = revisarTuberias(p);
  if (compartidas.length) c.tablas.push({
    titulo: 'Tuberías compartidas', encabezados: ['Tubería', 'Circuitos', 'Conductores con corriente', 'Factor', 'Tamaño y llenado', 'Estado'],
    filas: compartidas.map((t) => {
      const v = t.resultado.valor, l = v?.llenado;
      return [`${t.tuberia.nombre} de ${t.tablero.id}, ${n(t.longitud_m, 1)} m`, circuitosTexto(p, t), v ? String(v.portadores) : 'Sin dato', v ? n(v.factor) : 'Sin dato', l ? `${t.material.nombre} de ${nombreTamano(l.tamano)}, ${n(l.llenado_pct, 0)} % de ${l.limite_pct} %` : 'Ninguna alcanza', estado(v?.cumple ? 'cumple' : 'no-cumple')];
    })
  });
  for (const t of compartidas) c.calculos.push({ titulo: `Tubería ${t.tuberia.nombre} de ${t.tablero.id}`, principal: t.resultado.valor ? `Factor ${n(t.resultado.valor.factor)}` : undefined, estado: t.resultado.valor?.cumple ? 'cumple' : 'no-cumple', resultado: t.resultado });
  const conTubo = lista.filter((x) => x.t?.resultado.valor).sort((a, b) => b.t!.resultado.valor!.llenado_pct / b.t!.resultado.valor!.limite_pct - a.t!.resultado.valor!.llenado_pct / a.t!.resultado.valor!.limite_pct);
  for (const { f, t } of todos ? lista.filter((x) => x.t) : conTubo.slice(0, 1)) {
    const v = t!.resultado.valor;
    c.calculos.push({ titulo: `Tubería de ${f.id} ${nombre(f)}`, principal: v ? `${n(v.llenado_pct, 1)} % de ${v.limite_pct} %` : undefined, estado: v ? (v.cumple ? 'cumple' : 'no-cumple') : 'revisar', resultado: t!.resultado });
  }
  const bandejas = p.perfil === 'co' ? sizeAll(p, plan).filter((r) => r.cableCount && r.ntc) : [], estadoRuta = (r: (typeof bandejas)[number]): Estado => (r.status === 'bad' ? 'no-cumple' : r.status === 'warn' ? 'revisar' : 'cumple');
  if (bandejas.length) c.tablas.push({
    titulo: 'Bandejas portacables', encabezados: ['Ruta', 'Bandeja (mm)', 'Cables', 'Ocupan (mm)', 'Con reserva (mm)', 'Numeral', 'Estado'],
    filas: bandejas.map((r) => [`${r.route.name}${r.route.lengthM ? `, ${n(r.route.lengthM, 1)} m` : ''}`, `${CONSTRUCCION[plan.settings.kind]}, ${r.tiers > 1 ? `${r.tiers} × ` : ''}${r.widthMm} × ${r.depthMm}`, String(r.cableCount), n(r.occupiedMm, 0), n(r.requiredMm, 0), r.ntc!.grupos.map((g) => g.numeral).join(' y ') || 'Sin dato', estado(estadoRuta(r))])
  });
  for (const r of todos ? bandejas : [...bandejas].sort((a, b) => b.requiredMm / (b.widthMm * b.tiers) - a.requiredMm / (a.widthMm * a.tiers)).slice(0, 1)) c.calculos.push({ titulo: `Bandeja ${r.route.name}`, principal: r.ntc!.grupos.length ? `${r.tiers > 1 ? `${r.tiers} de ` : ''}${n(r.widthMm, 0)} mm` : undefined, estado: estadoRuta(r), resultado: { valor: null, pasos: r.ntc!.resultado?.pasos ?? [], advertencias: r.notes, referencias: r.ntc!.resultado?.referencias ?? [] } });
  if (bandejas.length) c.notas.push(`Bandejas portacables. ${[...new Set(bandejas.map((r) => textoCorriente(r, plan.settings.covers, plan.settings.applyGrouping)))].join(' ')} ${REQUISITOS_BANDEJA.map((x) => `${x.texto.replace(/\.$/, '')} (${x.ref.norma}, ${x.ref.numeral}).`).join(' ')}`);
  c.notas.push('La corriente y la ampacidad salen del motor de cálculo de la app, con las tablas 310.15(B)(16), (B)(2)(a) y (B)(3)(a) de la NTC 2050. Se corrige desde la columna del aislamiento y los terminales ponen el tope, 110.14(C). El interruptor debe quedar entre las dos.');
  const cable = notaAislamientos(p, lista.map((x) => x.f));
  if (cable) c.notas.push(cable);
  return c;
}

function regulacion(p: Project, todos: boolean): Capitulo {
  const c = vacio('regulacion'), peores = peoresCasos(p), finales = p.feeders.filter((f) => !f.generation && !f.feedsBoardId);
  c.tablas.push({
    titulo: 'El circuito más exigido frente a cada límite', encabezados: ['Tramo', 'Circuito', 'Caída (%)', 'Límite (%)', 'Lo pide', 'Estado'],
    filas: peores.map((x) => [x.nombre, `${x.f.id} ${nombre(x.f)}`, n(x.caida_pct), n(x.limite_pct, 1), `${x.ref.norma}, ${x.ref.numeral}${x.obligatorio ? '' : ' (recomienda)'}`, estado(x.estado)])
  });
  const elegidos = todos ? finales : [...new Set(peores.map((x) => x.f))];
  for (const f of elegidos) { const r = regulacionCircuito(p, f), v = r.valor; c.calculos.push({ titulo: `De la red a ${f.id} ${nombre(f)}`, principal: v ? `${n(v.total_pct)} % en total` : undefined, estado: v?.estado, resultado: r }); }
  return c;
}

function protecciones(p: Project): Capitulo {
  const c = vacio('protecciones'), exigidos = tierraExigida(p), pares = paresCoordinados(p);
  if (exigidos.length) c.tablas.push({
    titulo: 'Circuitos que exigen GFCI o diferencial', encabezados: ['Circuito', 'Por qué', 'Norma', 'Estado'],
    filas: exigidos.map(({ f, resultado: r }) => [`${f.id} ${nombre(f)}`, r.valor.motivos.map((m) => m.texto).join('. '), r.valor.motivos.map((m) => `${m.ref.norma}, ${m.ref.numeral}`).join('; '), estado(r.valor.estado ?? 'revisar')])
  });
  if (pares.length) c.tablas.push({
    titulo: 'Coordinación entre interruptores en serie', encabezados: ['Arriba', 'Abajo', 'Relación', 'Coordinan hasta', 'Estado'],
    filas: pares.map(({ arriba, abajo, resultado: r }) => [`${arriba.id}, ${n(arriba.breakerRatingA, 0)} A`, `${abajo.id}, ${n(abajo.breakerRatingA, 0)} A`, r.valor ? n(r.valor.razon) : 'Sin dato', r.valor?.limite_A ? `${n(r.valor.limite_A, 0)} A` : r.valor?.cortocircuito === 'total' ? 'Toda la falla' : 'Sin dato', r.valor ? estado(r.valor.estado) : 'Sin dato'])
  });
  const cargadores = cargadoresDeProyecto(p);
  if (cargadores.length) c.tablas.push({
    titulo: 'Cargadores de vehículos eléctricos', encabezados: ['Circuito', 'Corriente (A)', 'Interruptor', 'Pide', 'Conductor', 'Pide', 'Desconexión con bloqueo', 'Estado'],
    filas: cargadores.map(({ f, corriente_A, resultado: r, estado: e }) => [`${f.id} ${nombre(f)}`, n(corriente_A, 1), `${n(f.breakerRatingA, 0)} A`, r.valor ? `${n(r.valor.proteccion_A, 0)} A` : 'Sin dato', calibre(f.cableCsaMm2), r.valor ? `${r.valor.calibrePorCorriente} ${conductor(r.valor.calibrePorCorriente)!.unidad}` : 'Sin dato', r.valor ? (r.valor.desconexion ? 'Sí' : 'No la exige') : 'Sin dato', estado(e)])
  });
  for (const { f, resultado, estado: e, faltas } of cargadores.slice(0, 1)) c.calculos.push({ titulo: `Cargador ${f.id} ${nombre(f)}`, principal: resultado.valor ? `${n(resultado.valor.proteccion_A, 0)} A` : undefined, estado: e, resultado: { ...resultado, advertencias: [...faltas, ...resultado.advertencias] } });
  if (cargadores.length) c.notas.push(`Los cargadores de vehículos necesitan dictamen de inspección con cualquier potencia (RETIE L4, 4.3.2.1, literal f). Cada uno va en su propio circuito, con un diferencial de 30 mA que corte también el neutro (RETIE L3, 3.17.7, literal l).`);
  for (const { f, resultado } of exigidos.slice(0, 1)) c.calculos.push({ titulo: `Falla a tierra en ${f.id} ${nombre(f)}`, estado: resultado.valor.estado, resultado });
  for (const { arriba, abajo, resultado } of pares.slice(0, 1)) c.calculos.push({ titulo: `Coordinación de ${arriba.id} con ${abajo.id}`, estado: resultado.valor?.estado, resultado });
  return c;
}

function tierra(p: Project): Capitulo {
  const c = vacio('tierra'), t = tierraDeProyecto(p);
  if (!t) { c.notas.push('Todavía no se ha escogido la puesta a tierra. Se define en la página Puesta a tierra, con la resistividad del terreno.'); return c; }
  const e = (t.malla ?? t.varillas)!, v = e.valor;
  if (t.resistividad.pasos.length) c.calculos.push({ titulo: 'Resistividad de diseño', principal: t.resistividad.valor ? `${n(t.resistividad.valor.resistividad_ohm_m, 1)} Ω·m` : undefined, resultado: t.resistividad });
  c.calculos.push({ titulo: t.tipo === 'malla' ? 'Malla de puesta a tierra' : 'Varillas de puesta a tierra', principal: v ? `${n(v.resistencia_ohm)} Ω` : undefined, estado: v?.estado, resultado: e });
  if (t.conductor) c.calculos.push({ titulo: t.tipo === 'malla' ? 'Conductor de la malla' : 'Conductor hasta el electrodo', principal: t.conductor.valor?.calibre ? `${t.conductor.valor.calibre} AWG en cobre` : undefined, resultado: t.conductor });
  return c;
}

function iluminacion(p: Project, todos: boolean): Capitulo {
  const c = vacio('alumbrado'), { cuartos, sinFicha } = alumbradoDeProyecto(p);
  const sello = (e: EstadoAlumbrado): Celda => (e === 'sin-exigencia' ? 'Sin exigencia' : estado(e));
  if (cuartos.length) c.tablas.push({
    titulo: 'Recintos frente al RETILAP', encabezados: ['Recinto', 'Lugar y uso', 'Luminarias', 'Lux', 'Mínimo', 'VEEI', 'Máximo', 'Estado'],
    filas: cuartos.map(({ cuarto, lugar: x, luminarias, area_m2, resultado: { valor: v } }) => [
      `${cuarto.name}, ${n(area_m2, 1)} m²`, [x.nombre, usoVeei(usoDeCuarto(p, cuarto) ?? '')?.nombre].filter((t, i, l) => t && l.indexOf(t) === i).join('. Uso: '), n(luminarias, 0), v ? n(luxEnteros(v.iluminancia_lux), 0) : 'Sin dato', v?.minima_lux ? n(v.minima_lux, 0) : 'Sin valor',
      v ? n(v.veei) : 'Sin dato', v?.veeiMaximo ? n(v.veeiMaximo, 1) : 'Sin valor', v ? sello(v.estado) : 'Sin dato'])
  });
  // El más alejado de lo que pide la norma: por lux o por VEEI, lo que quede peor.
  const holgura = (x: (typeof cuartos)[number]) => { const v = x.resultado.valor; return v ? Math.min(v.minima_lux ? v.iluminancia_lux / v.minima_lux : 9, v.veeiMaximo ? v.veeiMaximo / v.veei : 9) : 9; };
  for (const x of todos ? cuartos : [...cuartos].sort((a, b) => holgura(a) - holgura(b)).slice(0, 1)) {
    const v = x.resultado.valor;
    c.calculos.push({ titulo: `Alumbrado de ${x.cuarto.name}`, principal: v ? `${n(luxEnteros(v.iluminancia_lux), 0)} lux y VEEI de ${n(v.veei)}` : undefined, estado: v && v.estado !== 'sin-exigencia' ? v.estado : undefined, resultado: x.resultado });
  }
  c.notas.push('Es el promedio por el método de los lúmenes, con las luminarias que hay puestas en el plano. No reemplaza el diseño que pide el RETILAP, que se hace con un programa de iluminación y demuestra además la uniformidad y el deslumbramiento.');
  if (cuartos.some((x) => x.utilizacionEstimada)) c.notas.push('Donde no se escribió el factor de utilización del fabricante, se estimó para una luminaria LED directa.');
  if (sinFicha.length) c.notas.push(`No se revisaron, porque tienen luces sin lúmenes ni vatios: ${sinFicha.map((r) => r.name).join(', ')}. Se ponen con la herramienta de iluminar un cuarto, en el plano.`);
  return c;
}

function mediaTension(p: Project): Capitulo {
  const c = vacio('transformador'), t = transformadorCalculado(p), k = t.capacidad.valor, q = t.perdidas?.valor;
  c.calculos.push({ titulo: 'Potencia del transformador', principal: k ? `${n(k.placa.potencia_kVA, 1)} kVA` : undefined, estado: k?.estado, resultado: t.capacidad });
  if (t.proteccion) c.calculos.push({ titulo: 'Protección del transformador', resultado: t.proteccion });
  if (t.perdidas) c.calculos.push({ titulo: 'Pérdidas del transformador', principal: q ? `${n(q.perdidas_pct)} %` : undefined, estado: q?.estado, resultado: t.perdidas });
  if (t.regulacion) c.calculos.push({ titulo: 'Caída en el transformador', principal: t.regulacion.valor ? `${n(t.regulacion.valor.caida_pct)} %` : undefined, resultado: t.regulacion });
  return c;
}

function redAerea(p: Project): Capitulo {
  const c = vacio('redAerea'), { operador, red, calculo: r, estructuras: e, retenidas: t } = redDeProyecto(p), v = r.valor;
  if (v) c.tablas.push({ titulo: 'Tramos', encabezados: ['Tramo', 'Conductor', 'Longitud (m)', 'Corriente (A)', 'Carga (%)', 'Caída desde el arranque (%)', 'Estado'], filas: v.tramos.map((x) => [x.id, nombreDesnudo(x.conductor), n(red.tramos.find((y) => y.id === x.id)!.longitud_m, 0), n(x.corriente_A, 1), n(x.carga_pct, 1), n(x.acumulada_pct), estado(x.estado)]) });
  if (e.valor) c.tablas.push({ titulo: 'Estructuras', encabezados: [`Norma ${operador.nombre}`, 'Montaje', 'Función', 'Cantidad', 'Poste', 'Retenidas'], filas: e.valor.resumen.map((x) => [x.codigo, x.montaje, CONFIGURACIONES[x.configuracion].nombre, n(x.cantidad, 0), x.poste, n(x.retenidas, 0)]) });
  if (t.valor?.retenidas.length) c.tablas.push({ titulo: 'Retenidas', encabezados: ['Dónde', 'Tensión en cada una (kgf)', 'Cable', 'Varilla (m)', 'Del poste al ancla (m)', 'Estado'], filas: t.valor.retenidas.map((x) => [`${x.lugar === 'derivacion' ? 'Derivación al tramo' : 'Final del tramo'} ${x.tramo}`, n(x.tension_kgf, 0), x.cable ? `${x.cable}"` : 'Ninguno alcanza', x.varilla ? n(x.varilla.largo_m, 1) : 'Ninguna alcanza', n(x.geometria.distancia_m, 1), estado(x.estado)]) });
  c.calculos.push({ titulo: 'Caída y pérdidas de la red', principal: v ? `${n(v.peor.caida_pct)} % y ${n(v.energia_kWh, 0)} kWh al año` : undefined, estado: v?.estado, resultado: r }, { titulo: 'Estructuras de la red', principal: e.valor ? `${n(e.valor.postes, 0)} postes` : undefined, estado: e.valor?.estado, resultado: e }, { titulo: 'Retenidas de la red', estado: t.valor?.estado, resultado: t });
  return c;
}

/** La batería con su circuito de continua, su desconexión y lo que piden las normas. Sin los datos de su ficha técnica, dice qué falta. */
function bateria(p: Project, c: Capitulo): void {
  const b = bateriaDe(p), hay = p.perfil === 'co' && p.pv?.almacenamiento?.bateria;
  if (!b) { if (hay) c.notas.push('Falta la conexión de la batería: su tensión, su protección y su desconexión se escriben en la página Solar.'); return; }
  const { conexion: x, resultado } = b, v = resultado.valor, cc = v?.cc, circuito = circuitoBateria(p), f = p.feeders.find((y) => y.id === circuito);
  (c.datos ??= []).push(['Batería', `${QUIMICAS[x.quimica].nombre}, ${n(b.bateria.capacidad_kWh, 1)} kWh y ${n(b.bateria.potencia_kW, 1)} kW; ${{ hibrido: 'al inversor de los paneles', propio: 'con inversor propio', integrado: 'con inversor integrado' }[x.acople]}`]);
  if (x.acople !== 'integrado') c.calculos.push({ titulo: 'Circuito de la batería, en corriente continua', principal: cc ? `${n(cc.proteccion_A, 0)} A, 2 × ${cc.calibre} ${conductor(cc.calibre)!.unidad} en cobre` : undefined, resultado });
  if (!v) return;
  const alterna = f ? `${n(f.breakerRatingA, 0)} A en ${f.id}, ${calibre(f.cableCsaMm2)}` : 'Falta ponerla en el unifilar';
  c.tablas.push({
    titulo: 'Batería: protecciones y desconexión', encabezados: ['Qué', 'Valor', 'Numeral'],
    filas: [
      ...(cc ? [['Protección en continua', `${n(cc.proteccion_A, 0)} A, a ${n(cc.tension_V, 1)} V o más`, 'NTC 2050, 706.21'], ['Conductor en continua', `2 × ${cc.calibre} ${conductor(cc.calibre)!.unidad} en cobre, ${n(x.distancia_m, 1)} m`, 'NTC 2050, 706.20(B)'],
        ['Tierra', cc.tierra ? `${cc.tierra} ${conductor(cc.tierra)!.unidad}` : 'Sin dato', 'NTC 2050, 250.122'], ['Colores', COLORES_CC, 'RETIE L3, Tabla 3.5.b']] : []),
      ['Desconexión', v.desconexiones === 2 ? 'Dos: junto a la batería y junto al inversor' : 'Una, a la vista de la batería', 'RETIE L3, 3.17.3 c)'],
      ['Protección en alterna', alterna, 'NTC 2050, 706.21(B)'],
      ...v.rotulo.map((r) => [`Rótulo: ${r.nombre.toLowerCase()}`, r.valor ?? 'Pendiente', 'NTC 2050, 706.7(D)'])
    ]
  });
  c.notas.push(`Batería. ${v.requisitos.map((r) => `${r.texto.replace(/\.$/, '')} (${r.ref.norma}, ${r.ref.numeral}).`).join(' ')}`, ...v.notas);
}

function solar(p: Project): Capitulo {
  const c = vacio('solar'), d = disenoFv(p), v = d.anio?.valor, f = d.flujos?.valor, l = d.liquidacion?.valor, pesos = (x: number) => `$ ${n(x, 0)}`;
  c.datos = [['Paneles', `${d.r.panels}, ${n(d.r.kwp)} kWp`], ['Inversores', `${d.r.inverters} de ${n(d.pv.inverter.acKw, 1)} kW`], ...(p.radiacion ? [['Datos de radiación', `${p.radiacion.sitio}, ${p.radiacion.conjunto}`] as [string, string]] : [])];
  if (d.anio) c.calculos.push({ titulo: 'Energía del año', principal: v ? `${n(v.ac_kWh, 0)} kWh` : undefined, resultado: d.anio });
  if (d.flujos) c.calculos.push({ titulo: 'Consumo que cubre el sol', principal: f ? `${n(f.cubierto_pct, 1)} %` : undefined, resultado: d.flujos });
  for (const { board, resultado } of barrajesConFuente(p).filter((x) => !x.soloPaso)) {
    const b = resultado.valor, camino = b?.camino;
    c.calculos.push({ titulo: `Barraje de ${board.id} con la fuente solar`, principal: b ? (camino ? `${n(camino.suma_A, 1)} A de ${n(camino.limite_A, 1)} A` : `${n(b.caminos[0].suma_A, 1)} A en un barraje de ${n(b.caminos[0].limite_A, 1)} A`) : undefined, estado: b?.estado, resultado });
    if (b?.cambios.length) c.notas.push(`Para que el barraje de ${board.id} cumpla basta con uno de estos cambios: ${b.cambios.map((x, i) => `${i + 1}) ${x}`).join(' ')}`);
    if (b) c.notas.push(`Avisos permanentes en ${board.id}, NTC 2050, 705.12(B) y 110.21(B). ${b.rotulos.join(' ')}`);
  }
  bateria(p, c);
  if (d.liquidacion) c.calculos.push({ titulo: 'Excedentes, CREG 174', principal: l ? `${pesos(l.ahorro_COP)} al año` : undefined, resultado: d.liquidacion });
  const z = d.finanzas?.valor, signo = (x: number) => `${x < 0 ? '−' : ''}${pesos(Math.abs(x))}`;
  if (d.finanzas) c.calculos.push({ titulo: 'Análisis financiero', principal: z ? (z.retorno_anios === null ? 'La inversión no se recupera' : `Se recupera en ${n(z.retorno_anios, 1)} años`) : undefined, resultado: d.finanzas });
  if (z) c.tablas.push({ titulo: 'Supuestos financieros', encabezados: ['Supuesto', 'Valor'], filas: supuestosEnTexto(supuestosDe(d.pv, d.liquidacion)) },
    { titulo: 'Flujo de caja', encabezados: ['Año', 'Entra o sale (COP)', 'Acumulado (COP)'], filas: z.flujo_COP.map((x, k) => [String(k), signo(x), signo(z.acumulado_COP[k])]) });
  return c;
}

const hayAlumbrado = (p: Project) => { const a = alumbradoDeProyecto(p); return a.cuartos.length > 0 || a.sinFicha.length > 0; };
/** Los capítulos que tienen algo que decir en este proyecto. */
export const capitulosCon = (p: Project): CapituloId[] => CAPITULOS.filter((id) => (id === 'solar' ? !!p.pv || !!p.radiacion : id === 'transformador' ? !!p.transformadorCo : id === 'redAerea' ? !!p.redAerea?.tramos.length : id === 'alumbrado' ? hayAlumbrado(p) : id === 'circuitos' || id === 'regulacion' || id === 'protecciones' || id === 'acometida' ? p.feeders.length > 0 : true));

const HACER: Record<CapituloId, (p: Project, todos: boolean) => Capitulo> = { parametros, cargas, acometida, cortocircuito, circuitos, regulacion, protecciones, tierra, alumbrado: iluminacion, transformador: mediaTension, redAerea, solar };

const deCeldas = (c: Capitulo): Pendiente[] => c.tablas.flatMap((t) => t.filas.flatMap((fila) => {
  const mal = fila.find((x) => typeof x === 'object' && x.estado === 'no-cumple');
  return mal ? [{ donde: c.titulo, texto: `${fila.slice(0, 2).map((x) => (typeof x === 'object' ? x.texto : x)).join(', ')}: no cumple.` }] : [];
}));

export function memoria(p: Project, opciones: { capitulos?: readonly CapituloId[]; todos?: boolean } = {}): Memoria {
  const hay = capitulosCon(p), ids = hay.filter((id) => !opciones.capitulos || opciones.capitulos.includes(id)), capitulos = ids.map((id) => HACER[id](p, !!opciones.todos));
  const normas = new Map<string, { norma: string; edicion: string; numerales: string[] }>(), suma = (r: Ref) => {
    const k = `${r.norma}|${r.edicion}`, x = normas.get(k) ?? { norma: r.norma, edicion: r.edicion, numerales: [] };
    if (!x.numerales.includes(r.numeral)) x.numerales.push(r.numeral);
    normas.set(k, x);
  };
  const vistos = new Set<string>(), pendientes: Pendiente[] = [], anota = (x: Pendiente) => { const k = `${x.donde}|${x.texto}`; if (!vistos.has(k)) { vistos.add(k); pendientes.push(x); } };
  for (const c of capitulos) {
    c.calculos.forEach((x) => x.resultado.referencias.forEach(suma));
    deCeldas(c).forEach(anota);
    for (const x of c.calculos) for (const texto of x.resultado.advertencias) anota({ donde: x.titulo, texto });
  }
  return { capitulos, normas: [...normas.values()].sort((a, b) => a.norma.localeCompare(b.norma, 'es')), pendientes };
}
