import { tr } from '../idioma';
import colores from '../norms/tables/retie-3-5-a.json';
import ampacidad from '../norms/tables/ntc-2050-ampacidad.json';
import { SISTEMAS_BT, sistemaBt } from '../calc/co/perfil';
import { SIN_ADAPTAR, esTrifilar } from '../calc/sistema';
import { cambiarPerfil, cambiarSistema, PERFILES, perfilDe, sistemaDe } from '../model/perfil';
import type { Project } from '../types';
import { Boton, Conductores, Selector } from '../ui/design';

const SISTEMAS = SISTEMAS_BT.map((s) => ({ id: s.id, texto: `${s.tensionFaseNeutro_V}/${s.tensionFaseFase_V}` }));

/** Perfil de normas del proyecto y, en Colombia, su sistema de baja tensión con los colores del RETIE. */
export default function PerfilNormas({ proyecto: p, onCambio }: { proyecto: Project; onCambio: (cambiar: (p: Project) => Project) => void }) {
  const perfil = perfilDe(p), co = perfil === 'co', id = sistemaDe(p);
  const sistema = sistemaBt(id ?? '1f3h-120-240'), g = p.perfilGuardado;
  return (
    <section className="ed-perfil" lang="es" aria-label={tr('Perfil de normas')}>
      <h4>{tr('Perfil de normas')}</h4>
      <Selector etiqueta="Perfil de normas" opciones={PERFILES} valor={perfil} onCambio={(v) => onCambio((x) => cambiarPerfil(x, v))} />
      <p>{co
        ? tr('NTC 2050 y RETIE: 60 Hz, calibres AWG y kcmil, e interruptores de los valores normalizados.')
        : tr('IEC 60364: secciones en mm², tensión y frecuencia a elección.')}</p>
      <div className="ed-despliegue" data-abierto={co}>
        <div>
          <h4>{tr('Sistema de baja tensión (V)')}</h4>
          <Selector etiqueta="Sistema de baja tensión, en voltios" opciones={SISTEMAS} valor={id as (typeof SISTEMAS)[number]['id']} onCambio={(v) => onCambio((x) => cambiarSistema(x, v))} />
          <p>{id ? sistema.nombre : tr`La tensión del proyecto (${p.voltageV} V) no es de estos sistemas. Elige uno.`}{id && sistema.aviso ? `. ${sistema.aviso}` : ''}</p>
          {co && id && <Conductores sistema={colores.sistemas.find((s) => s.id === sistema.coloresId)!} />}
          {esTrifilar(p) && <p>{tr`Todavía no se calculan en esta red: ${SIN_ADAPTAR}.`}</p>}
          {!ampacidad.tablas.ampacidad.confirmado && <p className="ed-perfil-aviso">{tr('Las tablas de ampacidad están pendientes de confirmar contra la norma impresa. Revisa los calibres antes de usarlos en obra.')}</p>}
        </div>
      </div>
      {g && <p>{tr`${tr`Al volver a ${co ? tr('IEC') : tr('Colombia')} recuperas ${g.voltageV} V, ${g.frequencyHz} Hz y ${g.ambientC} °C de ambiente. `}Los tamaños fijados a mano no cambian; los automáticos se recalculan al guardar.`}</p>}
    </section>
  );
}

/** En lugar de un estudio que todavía no sirve para la red del proyecto. */
export function EstudioNoDisponible({ onAjustes }: { onAjustes: () => void }) {
  return (
    <section className="ed-perfil ed-perfil-pagina" lang="es">
      <h2>{tr('Este estudio no está listo para redes 120/240 V')}</h2>
      <p>{tr('Supone una red trifásica y daría resultados equivocados en una monofásica trifilar. Los tableros, los calibres, la caída de tensión y el balance de fases sí se calculan.')}</p>
      <Boton onClick={onAjustes}>{tr('Cambiar el sistema del proyecto')}</Boton>
    </section>
  );
}
