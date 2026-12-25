import { needsFireRated } from '../../model/cableTypes';
import type { Feeder, Project } from '../../types';
import { aislamientoDe, marcaAislamiento, nombreAislamiento, temperaturaAislamiento } from './aislamiento';
import { AISLAMIENTO_C, type AislamientoC } from './ampacidad';
import { grupoDe } from './tuberiaCompartida';

/** Si el circuito son conductores sueltos en tubería: ni cable multiconductor, ni bandeja, ni electroducto. */
export const vaEnTuberia = (project: Project, f: Feeder): boolean =>
  project.perfil === 'co' && !f.busduct && !f.trayRoute && !f.cableType && !needsFireRated(project, f);

/** Temperatura desde la que se corrige la ampacidad de un circuito por ambiente y agrupamiento. El tope de los terminales va
 * aparte, 110.14(C). En una tubería compartida manda el aislamiento más bajo: el calor de un conductor lo reciben todos. Un
 * cable, una bandeja o un circuito resistente al fuego se quedan en 75 °C, porque la app no sabe su aislamiento. */
export function aislamientoCircuito_C(project: Project, f: Feeder): AislamientoC {
  if (!vaEnTuberia(project, f)) return AISLAMIENTO_C;
  return (grupoDe(project, f)?.circuitos ?? [f]).every((x) => temperaturaAislamiento(aislamientoDe(x)) === 90) ? 90 : AISLAMIENTO_C;
}

/** Qué cable pedir, para una nota: el nombre y lo que debe decir si va en lugar mojado. undefined: ninguno va suelto en tubería. */
export function notaAislamientos(project: Project, circuitos: Feeder[]): string | undefined {
  const ids = [...new Set(circuitos.filter((f) => vaEnTuberia(project, f)).map(aislamientoDe))], de90 = ids.filter((id) => temperaturaAislamiento(id) === 90);
  if (!ids.length) return undefined;
  return `Conductores ${ids.map(nombreAislamiento).join(' y ')}.${de90.length ? ` En tubería enterrada o a la intemperie, el cable debe decir ${de90.map(marcaAislamiento).join(' o ')}.` : ''}`;
}
