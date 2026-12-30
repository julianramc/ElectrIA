import { useEffect, useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronUp, GraduationCap, X } from 'lucide-react';
import type { Practica } from '../../aprender/practica';
import type { MainView } from '../../views';
import { Boton } from '../../ui/design';
import './aprender.css';

/** Lo que acompaña una práctica: qué hacer ahora, dónde, y qué pasó con lo que se acaba de hacer. Va debajo de la cabecera para no tapar la pantalla. */

const nombre = (e: Element) => (e.querySelector(e.matches('label') ? '.ed-etiqueta' : 'b') ?? e).textContent?.trim();
const aLaVista = (e: Element) => (typeof e.checkVisibility === 'function' ? e.checkVisibility() : true);
const enPantalla = (e: Element) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; };
/** Lo que hay que tocar: el último de los nombres que esté en la pantalla. */
export function buscarToque(nombres: readonly string[], en: ParentNode = document): Element | undefined {
  const hay = [...en.querySelectorAll('button, summary, label.ed-campo')].filter((e) => !e.closest('.ap-tira, .or-barra'));
  for (const n of [...nombres].reverse()) { const van = hay.filter((x) => nombre(x) === n && aLaVista(x)); if (van.length) return van.find((x) => x.closest('.or-pestanas')) ?? van.find(enPantalla) ?? van[0]; } // la pestaña antes que el paso del mismo nombre
  return undefined;
}
const MARCA = 'data-ap-toca';
function useSenal(nombres: readonly string[] | undefined) {
  const llave = nombres?.join('|');
  useEffect(() => {
    if (!llave) return undefined;
    const quitar = (salvo?: Element) => document.querySelectorAll(`[${MARCA}]`).forEach((e) => { if (e !== salvo) e.removeAttribute(MARCA); });
    let antes: Element | undefined;
    const poner = () => {
      const e = buscarToque(llave.split('|'));
      quitar(e); e?.setAttribute(MARCA, '');
      if (e && e !== antes && !enPantalla(e)) e.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); // una sola vez por cada cosa: después manda quien usa la app
      antes = e;
    };
    poner();
    const t = setInterval(poner, 400); // la pantalla cambia sola: menús, paneles, filas nuevas
    return () => { clearInterval(t); quitar(); };
  }, [llave]);
}

export default function Tira({ practica: p, hechas, vista, botonFin, onIr, onFin, onSalir }: {
  practica: Practica; hechas: number; vista: MainView; /** Lo que dice el botón al terminar. */ botonFin: string; onIr: (v: MainView) => void; onFin: () => void; onSalir: () => void;
}) {
  const [corta, setCorta] = useState(false), t = p.tareas[hechas], antes = p.tareas[hechas - 1], total = p.tareas.length;
  useSenal(t?.toca);
  return (
    <section className="ap-tira" lang="es" aria-label={p.titulo}>
      <GraduationCap className="or-pc" size={24} aria-hidden="true" />
      <div className="ap-tira-texto" role="status">
        <p className="ap-tira-cuenta"><b>{p.titulo}</b> {t ? `${hechas + 1} de ${total}` : 'Terminada'}</p>
        {!corta && antes && <p className="ap-tira-bien"><Check size={16} strokeWidth={2.6} aria-hidden="true" /><span>{antes.bien}</span></p>}
        <p className="ap-tira-haz">{t ? t.haz : p.fin}</p>
      </div>
      <div className="ap-tira-botones">
        {!t ? <Boton principal onClick={onFin}>{botonFin}</Boton> : vista !== t.en && <Boton onClick={() => onIr(t.en)}>Llévame<ArrowRight size={16} aria-hidden="true" /></Boton>}
        {t && antes && <button type="button" className="or-icono or-cel" onClick={() => setCorta(!corta)} aria-label={corta ? 'Ver qué pasó' : 'Encoger'} aria-expanded={!corta}>{corta ? <ChevronDown size={20} aria-hidden="true" /> : <ChevronUp size={20} aria-hidden="true" />}</button>}
        {t && <button type="button" className="or-icono" onClick={onSalir} aria-label={`Salir de «${p.titulo}»`} title="Salir"><X size={20} aria-hidden="true" /></button>}
      </div>
    </section>
  );
}
