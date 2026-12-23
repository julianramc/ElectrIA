import { enEspanol } from './index';

/** Nombre que se muestra de cada tipo de tablero. El dato guardado sigue siendo el código (MDB, SMDB, DB…). */
const TIPOS: Readonly<Record<string, string>> = {
  MDB: 'General', SMDB: 'Subtablero', DB: 'Distribución', MCC: 'CCM',
  EMDB: 'General de emergencia', ESMDB: 'Subtablero de emergencia', EDB: 'Distribución de emergencia', EMCC: 'CCM de emergencia',
  FP: 'Bomba contra incendio', MC: 'Medidores', APFC: 'Condensadores', CAP: 'Condensadores',
};

/** El tipo de tablero como se lee en pantalla: en español si la app está en español, o el código tal cual. */
export const tipoTablero = (kind: string | undefined): string => (kind && enEspanol() ? TIPOS[kind] ?? kind : kind ?? '');
