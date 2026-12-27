import type { Board, Feeder, PointType, Project } from '../../types';
import { boardVoltageV } from '../boardVoltage';
import { normalizeLoadItems, scheduleCircuits } from '../loadSchedule';
import { esTrifilar, faseNeutro_V } from '../sistema';
import { acometidaDeProyecto } from './acometidaProyecto';
import { posicionesMalla } from './puestaTierra';
import { calcularTierra, faseAcometida, POR_DEFECTO } from './puestaTierraProyecto';
import { CALIBRES } from './herramientas';
import { fasesCircuito } from './tablero';

/** Lo que un presupuesto en Colombia cuenta distinto al original: la caja del medidor, los tableros por polos, la puesta a
 * tierra del proyecto y las salidas. Lo demás (interruptores, cable, tubería) sigue en calc/bom. */
export interface LineaCantidad { seccion: 'A' | 'C' | 'I' | 'J'; clave: string; descripcion: string; unidad: 'no' | 'm' | 'LS'; cantidad: number; origen?: string }

const dec = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const calibreTexto = (c: string) => CALIBRES.find((x) => x.calibre === c)?.texto ?? c;
const salidas = (p: Project, b: Board): Feeder[] => p.feeders.filter((f) => f.boardId === b.id);

/** El primer tablero, cuando no es más que el medidor con su interruptor: de él sale un solo cable, hacia el tablero de verdad. */
export const esCajaMedidor = (p: Project, b: Board): boolean => {
  const s = salidas(p, b);
  return !b.upstreamId && !b.sourceKva && !b.standby && s.length === 1 && !!s[0].feedsBoardId;
};

/** 'monofásico trifilar 120/240 V' o 'trifásico 120/208 V'. */
export function redTablero(p: Project, b: Board): string {
  const linea_V = boardVoltageV(p, b.id);
  return `${esTrifilar(p) ? 'monofásico trifilar' : 'trifásico'} ${Math.round(faseNeutro_V(p, linea_V))}/${Math.round(linea_V)} V`;
}
export const polosTablero = (p: Project, b: Board): number => salidas(p, b).reduce((n, f) => n + Math.max(1, fasesCircuito(p, f).length), 0);

export function cajaMedidor(p: Project): LineaCantidad[] {
  const { operador, resultado: { valor: a } } = acometidaDeProyecto(p);
  if (!a) return [{ seccion: 'A', clave: 'co-caja-medidor', descripcion: 'Caja para el medidor', unidad: 'no', cantidad: 1 }];
  const m = a.medida, tc = m.transformadores, origen = `Acometida de ${operador.nombre}`;
  return [
    { seccion: 'A', clave: `co-caja-medidor:${m.tipo}`, descripcion: a.alojamiento.forma, unidad: 'no', cantidad: 1, origen },
    { seccion: 'C', clave: `co-medidor:${encodeURIComponent(m.medidor)}`, descripcion: `Medidor ${m.medidor.charAt(0).toLowerCase()}${m.medidor.slice(1)}, clase ${m.claseActiva} en activa${m.claseReactiva ? ` y ${m.claseReactiva} en reactiva` : ''}`, unidad: 'no', cantidad: 1, origen },
    ...(tc ? [{ seccion: 'C' as const, clave: `co-tc:${tc.primaria_A}`, descripcion: `Transformador de corriente ${tc.primaria_A}/5 A, clase ${tc.clase}`, unidad: 'no' as const, cantidad: tc.cantidad, origen }] : [])
  ];
}

/** Las varillas o la malla de la página Puesta a tierra. Si nadie la ha llenado, una varilla. */
export function puestaTierraCantidades(p: Project, b: Board): LineaCantidad[] {
  const e = { ...POR_DEFECTO, ...(p.puestaTierra ?? (b.earthing?.pits ? { cantidad: b.earthing.pits } : {})) }, t = calcularTierra(e, faseAcometida(p)), origen = p.puestaTierra ? 'Puesta a tierra' : 'Una varilla, sin calcular la puesta a tierra';
  const varilla = (cantidad: number): LineaCantidad => ({ seccion: 'I', clave: `co-varilla:${e.longitud_m}:${e.diametro_mm}`, descripcion: `Varilla de puesta a tierra de ${dec(e.longitud_m)} m por ${dec(e.diametro_mm)} mm, con conector y caja de inspección`, unidad: 'no', cantidad, origen });
  if (e.tipo === 'malla') {
    const m = posicionesMalla(e.largo_m, e.ancho_m, e.cuadro_m, e.varillasMalla);
    return [
      { seccion: 'I', clave: `co-malla:${e.calibre}`, descripcion: `Cable de cobre desnudo ${calibreTexto(e.calibre)} para la malla`, unidad: 'm', cantidad: m.x.length * m.ancho_m + m.y.length * m.largo_m, origen },
      { seccion: 'I', clave: 'co-union', descripcion: 'Unión de la malla, en cruces y varillas, con soldadura exotérmica o conector certificado', unidad: 'no', cantidad: m.x.length * m.y.length + m.varillas.length, origen },
      ...(m.varillas.length ? [varilla(m.varillas.length)] : [])
    ];
  }
  const calibre = (esCajaMedidor(p, b) ? acometidaDeProyecto(p).resultado.valor?.tierra : undefined) ?? t.conductor?.valor?.calibre;
  return [
    varilla(e.cantidad),
    ...(e.cantidad > 1 ? [{ seccion: 'I' as const, clave: 'co-entre-varillas', descripcion: 'Cable de cobre desnudo para unir las varillas', unidad: 'm' as const, cantidad: (e.cantidad - 1) * e.separacion_m, origen }] : []),
    { seccion: 'I', clave: `co-electrodo:${calibre ?? '-'}`, descripcion: `Conductor de cobre${calibre ? ` ${calibreTexto(calibre)}` : ''} hasta la varilla, en su tubería. La longitud se mide en la obra`, unidad: 'LS', cantidad: 1, origen }
  ];
}

const TOMAS = new Set<PointType>(['s13', 's13t', 's15', 'shaver', 'spur']);
const EQUIPO: Partial<Record<PointType, string>> = { cfan: 'Ventilador de techo', exfan: 'Extractor', wh: 'Calentador de agua', hd: 'Secador de manos', cooker: 'Estufa', wac: 'Aire acondicionado', sac: 'Aire acondicionado', pump: 'Bomba de agua', fcu: 'Ventiloconvector', isol: 'Equipo fijo', spare1: 'Otra carga', spare2: 'Otra carga' };

/** Las salidas de cada circuito: alumbrado, tomas y equipos. Con el GFCI en la toma, la primera es GFCI y protege a las demás. */
export function salidasTablero(p: Project, b: Board): LineaCantidad[] {
  const lineas: LineaCantidad[] = [], origen = 'Cuadro de cargas';
  const pon = (clave: string, descripcion: string, cantidad: number) => { if (cantidad > 0) lineas.push({ seccion: 'J', clave: `co-salida:${clave}`, descripcion, unidad: 'no', cantidad, origen }); };
  for (const f of scheduleCircuits(p, b.id)) {
    if (f.existing) continue;
    const puntos: { tipo: PointType; cantidad: number; nombre?: string }[] = normalizeLoadItems(f.loadItems).map((x) => ({ tipo: x.pointType, cantidad: x.quantity, nombre: x.name.trim() || undefined })), vistos = new Set(puntos.map((x) => x.tipo));
    for (const [tipo, cantidad] of Object.entries(f.points ?? {}) as [PointType, number | undefined][]) if (!vistos.has(tipo) && cantidad) puntos.push({ tipo, cantidad });
    let gfci = f.tierra?.enToma ? 1 : 0;
    for (const { tipo, cantidad, nombre } of puntos) {
      if (tipo === 'ltg') pon('alumbrado', 'Salida de alumbrado: caja, conexión y portalámpara', cantidad);
      else if (TOMAS.has(tipo)) {
        const conGfci = Math.min(gfci, cantidad);
        pon('toma-gfci', 'Tomacorriente doble con GFCI: caja, toma y tapa', conGfci);
        pon('toma', 'Tomacorriente doble con polo a tierra: caja, toma y tapa', cantidad - conGfci);
        gfci -= conGfci;
      } else { const equipo = nombre ?? EQUIPO[tipo] ?? 'Equipo'; pon(`equipo:${encodeURIComponent(equipo.toLowerCase())}`, `Salida para ${equipo.charAt(0).toLowerCase()}${equipo.slice(1)}: caja y conexión, sin el equipo`, cantidad); }
    }
  }
  return lineas;
}
