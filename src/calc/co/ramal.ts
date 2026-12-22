import tabla from '../../norms/tables/ntc-2050-210-24.json';
import type { Estado, Ref, Resultado } from '../resultado';
import { CONDUCTORES, conductor } from './conductores';

const TABLA: Ref = { norma: tabla.norma, numeral: `Tabla ${tabla.tabla}`, edicion: tabla.edicion };

export interface RamalPedido {
  /** Valor nominal de la protección, que es el del circuito. */
  proteccion_A: number;
  /** Conductor de cobre del circuito. */
  calibre: string;
  carga_A: number;
  tomacorriente_A?: number;
}

/** Revisa un circuito ramal de cobre con dos o más salidas contra el resumen de la NTC 2050. No reemplaza la revisión de
 * ampacidad (temperatura, agrupamiento) ni la de caída de tensión. */
export function verificarRamal({ proteccion_A, calibre, carga_A, tomacorriente_A }: RamalPedido):
Resultado<{ calibreMinimo: string | null; cargaMaxima_A: number | null }> & { estado: Estado } {
  const fila = tabla.circuitos.find((c) => c.proteccion_A === proteccion_A);
  const usado = conductor(calibre);
  if (!fila || !usado || !Number.isFinite(carga_A) || carga_A < 0) {
    const motivo = !fila ? `La tabla solo cubre circuitos de ${tabla.circuitos.map((c) => c.proteccion_A).join(', ')} A.`
      : !usado ? `El calibre ${calibre} no está en la tabla de conductores.` : 'La carga debe ser un número de 0 en adelante.';
    return { valor: { calibreMinimo: fila?.calibreMinimo ?? null, cargaMaxima_A: fila?.cargaMaxima_A ?? null }, estado: 'revisar', pasos: [], advertencias: [motivo], referencias: [TABLA] };
  }
  const minimo = conductor(fila.calibreMinimo)!;
  const advertencias: string[] = [];
  if (CONDUCTORES.indexOf(usado) < CONDUCTORES.indexOf(minimo)) advertencias.push(`Un circuito de ${proteccion_A} A necesita como mínimo ${fila.calibreMinimo} AWG en cobre.`);
  if (carga_A > fila.cargaMaxima_A) advertencias.push(`La carga supera los ${fila.cargaMaxima_A} A del circuito.`);
  if (tomacorriente_A !== undefined && !fila.tomacorrientes_A.includes(tomacorriente_A)) advertencias.push(`En un circuito de ${proteccion_A} A el tomacorriente debe ser de ${fila.tomacorrientes_A.join(' o ')} A.`);
  return {
    valor: { calibreMinimo: fila.calibreMinimo, cargaMaxima_A: fila.cargaMaxima_A },
    estado: advertencias.length ? 'no-cumple' : 'cumple',
    pasos: [
      { nombre: 'Sección mínima del circuito', formula: `Tabla ${tabla.tabla}`, valor: minimo.seccion_mm2, unidad: 'mm²' },
      { nombre: 'Carga máxima', formula: `Tabla ${tabla.tabla}`, valor: fila.cargaMaxima_A, unidad: 'A' }
    ],
    advertencias,
    referencias: [TABLA]
  };
}
