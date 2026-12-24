/** Pérdidas del sistema que no dependen de la hora, con los valores por defecto de PVWatts versión 5 (NREL/TP-6A20-62641, tabla 6).
 * Son supuestos generales, no medidas del sitio: cada una se ve y se cambia en la pantalla. La de nieve no se incluye. */

export const PERDIDAS = [
  { id: 'suciedad', nombre: 'Suciedad', porDefecto_pct: 2 },
  { id: 'sombras', nombre: 'Sombras', porDefecto_pct: 3 },
  { id: 'desajuste', nombre: 'Diferencia entre paneles', porDefecto_pct: 2 },
  { id: 'cableado', nombre: 'Cableado', porDefecto_pct: 2 },
  { id: 'conexiones', nombre: 'Conexiones', porDefecto_pct: 0.5 },
  { id: 'inicial', nombre: 'Degradación inicial por luz', porDefecto_pct: 1.5 },
  { id: 'placa', nombre: 'Tolerancia de placa', porDefecto_pct: 1 },
  { id: 'edad', nombre: 'Envejecimiento', porDefecto_pct: 0 },
  { id: 'disponibilidad', nombre: 'Paradas', porDefecto_pct: 3 }
] as const;
export type PerdidaFv = (typeof PERDIDAS)[number]['id'];
export type PerdidasFv = Partial<Record<PerdidaFv, number>>;

/** Los valores en uso: los del proyecto y, donde no escribió nada, los de PVWatts. */
export const perdidasEnUso = (p: PerdidasFv = {}): Record<PerdidaFv, number> =>
  Object.fromEntries(PERDIDAS.map((x) => [x.id, p[x.id] ?? x.porDefecto_pct])) as Record<PerdidaFv, number>;
