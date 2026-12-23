import { tr } from '../../idioma';
import { createContext, useContext } from 'react';

// Design CAD can run in its own window. Code under src/components/cad, Ribbon, MenuButton and ui must reach
// the window and document through the owner window (the window the component is drawn in), never the globals.
// (Tests of plain code run without a window: the context then has none until a provider gives one.)
export const OwnerWindow = createContext<Window>(typeof window === 'undefined' ? (undefined as unknown as Window) : window);

export function useOwnerWindow(): Window { return useContext(OwnerWindow); }
export function useOwnerDocument(): Document { return useContext(OwnerWindow).document; }

// An element of another window is not `instanceof` this page's HTMLElement: check against its own window.
type Ctor<T> = { new (): T; prototype: T };
function isOf<T extends Node>(x: unknown, name: string): x is T {
  const n = x as Node | null | undefined;
  if (!n || typeof n !== 'object' || typeof n.nodeType !== 'number') return false;
  const view = (n.ownerDocument ?? (n as unknown as Document)).defaultView as unknown as Record<string, Ctor<T> | undefined> | null;
  const c = view?.[name];
  return !!c && n instanceof c;
}
export const isNode = (x: unknown): x is Node => !!x && typeof x === 'object' && typeof (x as Node).nodeType === 'number' && typeof (x as Node).nodeName === 'string';
export const isEl = (x: unknown): x is Element => isOf<Element>(x, tr('Element'));
export const isHtmlEl = (x: unknown): x is HTMLElement => isOf<HTMLElement>(x, 'HTMLElement');
export const isInput = (x: unknown): x is HTMLInputElement => isOf<HTMLInputElement>(x, 'HTMLInputElement');
export const isTextArea = (x: unknown): x is HTMLTextAreaElement => isOf<HTMLTextAreaElement>(x, 'HTMLTextAreaElement');
export const isSelect = (x: unknown): x is HTMLSelectElement => isOf<HTMLSelectElement>(x, 'HTMLSelectElement');
export const isButton = (x: unknown): x is HTMLButtonElement => isOf<HTMLButtonElement>(x, 'HTMLButtonElement');
export const isCanvas = (x: unknown): x is HTMLCanvasElement => isOf<HTMLCanvasElement>(x, 'HTMLCanvasElement');

// The window an event or node belongs to (falls back to the main window).
export function winOf(x: Node | Event | null | undefined): Window {
  const n = x && 'target' in (x as Event) ? ((x as Event).target as Node | null) : (x as Node | null | undefined);
  return (n?.ownerDocument?.defaultView ?? (n as Document | undefined)?.defaultView ?? window) as Window;
}
export const docOf = (x: Node | Event | null | undefined): Document => winOf(x).document;

/** True when the event was aimed at something in window `w`. */
export const isFromWin = (e: Event, w: Window | null | undefined): boolean => !!w && !w.closed && docOf(e) === w.document;

/** A ResizeObserver of window `w` (it watches elements of that window); the page's own where `w` has none. */
export const resizeObserverOf = (w: Window): typeof ResizeObserver => (w as unknown as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver ?? ResizeObserver;
