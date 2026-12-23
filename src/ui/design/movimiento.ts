import { useState } from 'react';
import { flushSync } from 'react-dom';

/** Cuántas veces ha cambiado un valor desde que se abrió. 0: todavía no, así que nada se anima al abrir. */
export function useCambios(valor: unknown): number {
  const [visto, setVisto] = useState(valor);
  const [cambios, setCambios] = useState(0);
  if (!Object.is(visto, valor)) { setVisto(valor); setCambios(cambios + 1); }
  return cambios;
}

const menosMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Aplica un cambio de pantalla completa (el modo de color) con un círculo que crece desde (x, y).
 * Sin soporte o con movimiento reducido, el cambio es inmediato. */
export function revelarDesde(x: number, y: number, cambiar: () => void) {
  if (!document.startViewTransition || menosMovimiento()) { cambiar(); return; }
  const radio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const raiz = document.documentElement;
  raiz.classList.add('ed-revelando');
  const t = document.startViewTransition(() => flushSync(cambiar));
  t.ready.then(() => raiz.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radio}px at ${x}px ${y}px)`] },
    { duration: 520, easing: 'cubic-bezier(.3, 0, .1, 1)', pseudoElement: '::view-transition-new(root)' }
  )).catch(() => { /* otra transición la reemplazó: el cambio ya quedó aplicado */ });
  t.finished.finally(() => raiz.classList.remove('ed-revelando')).catch(() => {});
}

/** La página recién abierta aparece con una entrada corta. Los dibujos solo se aclaran, sin moverse, para no
 * alterar las medidas con que se ubica el puntero. */
export function entrarPagina(pagina: Element | null, esDibujo: boolean): void {
  if (!pagina?.animate || menosMovimiento() || document.documentElement.getAttribute('data-palette') !== 'electria') return;
  pagina.animate(
    esDibujo ? { opacity: [0.2, 1] } : { opacity: [0, 1], translate: ['0 10px', '0 0'] },
    { duration: 280, easing: 'cubic-bezier(.16, 1, .3, 1)' }
  );
}
