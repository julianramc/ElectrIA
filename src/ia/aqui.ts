import { isPhoneApp } from '../util/phone';
import type { Equipo } from './equipo';

/** Si este equipo puede correr el ingeniero junior. La versión web no: un navegador no puede con un modelo de varios GB. */
export const hayIA = (): boolean => isPhoneApp() || (typeof window !== 'undefined' && !!window.lvds?.ia);
/** El equipo donde corre la app. Se carga solo cuando alguien abre la conversación. */
export const equipoDeAqui = (): Promise<Equipo> => (isPhoneApp() ? import('./telefono').then((m) => m.telefono()) : import('./pc').then((m) => m.equipoPC(window.lvds!.ia!)));
