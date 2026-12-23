import { tr } from '../idioma';
import { useEffect, useState } from 'react';
import type { Project } from '../types';
import { safeFileName } from './files';
import { isPhoneApp, saveOnPhone } from './phone';

/** The web version (not the desktop app): offline preparation, "Install
 * app", and project files the user keeps on their own computer — there is
 * no cloud storage. */

export const isWebVersion = () => typeof window !== 'undefined' && !window.lvds;
export { isPhoneApp };

/** Where the desktop app is downloaded (set at build time: VITE_DOWNLOAD_URL). */
export const DOWNLOAD_URL: string = (import.meta.env.VITE_DOWNLOAD_URL as string | undefined) ?? '';

export type OfflineState = 'unsupported' | 'preparing' | 'ready' | 'failed';

interface InstallPrompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallPrompt; listeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((f) => f()); });
}
/** A newer build than the open page, kept by the service worker: its version as shown ("2.013"). */
let newer: string | null = null;
/** The open page is an older build when the service worker's copy has another entry script than the page loaded. */
export const isOlderBuild = (ownScript: string | undefined, swEntry: string | undefined) => !!ownScript && !!swEntry && !ownScript.endsWith(`/${swEntry}`);
/** Whether version a ("2.050") is later than b; unknown (blank) counts as later, as before versions were sent. */
export const isLaterVersion = (a: string | undefined, b: string) => { if (!a) return true; const [x, y] = [a, b].map((v) => v.split('.').map(Number)); return x[0] !== y[0] ? x[0] > y[0] : (x[1] ?? 0) > (y[1] ?? 0); };
/** What the banner offers when the service worker in charge says which build it keeps: that build when it is a later
 * one than the open page (as shown, "2.013"; blank when it does not say); nothing when it keeps this page's build or an
 * older one (the old worker, still in charge for a moment after a newer page loaded, before the new worker takes over). */
export function newerOffered(ownScript: string | undefined, sw: { entry?: string; app?: string } | undefined, own: string): string | null {
  return isOlderBuild(ownScript, sw?.entry) && isLaterVersion(sw?.app, own) ? sw?.app ?? '' : null;
}
const ownScript = () => document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
const HOUR = 3600_000;

const standalone = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

/** Offline state and the browser's install prompt (Chrome / Edge). */
export function useWebApp(): { offline: OfflineState; canInstall: boolean; installed: boolean; install: () => Promise<void>; newVersion: string | null } {
  const [offline, setOffline] = useState<OfflineState>('unsupported');
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  useEffect(() => {
    // Only the built web version over http(s): not the dev server, not the desktop app, not the Android app
    // (its files are in the APK; a kept copy could show an older build after an update).
    if (!isWebVersion() || isPhoneApp() || !('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol) || import.meta.env.DEV) return;
    setOffline('preparing');
    const sw = navigator.serviceWorker;
    // Ask the service worker in charge which build it keeps: at start, and when a newer one takes over.
    const ask = () => sw.controller?.postMessage('version');
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { entry?: string; app?: string } | undefined;
      if (!d?.entry) return;
      const next = newerOffered(ownScript(), d, __APP_VERSION__);
      if (next !== newer) { newer = next; listeners.forEach((f) => f()); }
    };
    sw.addEventListener('message', onMessage);
    sw.addEventListener('controllerchange', ask);
    // A page left open (an installed app) looks for a new build when it is shown again, and every hour.
    let reg: ServiceWorkerRegistration | undefined;
    const check = () => { if (document.visibilityState === 'visible') reg?.update().catch(() => { /* offline: next time */ }); };
    document.addEventListener('visibilitychange', check);
    const timer = setInterval(check, HOUR);
    sw.register('./sw.js').then((r) => { reg = r; return sw.ready; }).then(() => { setOffline('ready'); ask(); }).catch(() => setOffline('failed'));
    return () => { sw.removeEventListener('message', onMessage); sw.removeEventListener('controllerchange', ask); document.removeEventListener('visibilitychange', check); clearInterval(timer); };
  }, []);
  return {
    offline, canInstall: !!deferred, installed: standalone(), newVersion: newer,
    install: async () => { if (!deferred) return; await deferred.prompt(); await deferred.userChoice; deferred = null; bump((n) => n + 1); }
  };
}

/** The project as a file to keep (the same .lvds the desktop app opens): a browser download, or Android's "save as"
 * screen. The message to show; null when the user went back without saving. */
export async function downloadProjectFile(project: Project): Promise<string | null> {
  const text = JSON.stringify({ ...project, format: 'lvds.project' }, null, 2);
  const name = `${safeFileName(project.name || 'project')}.lvds`;
  const about = tr`keep it safe; open it here or in the desktop app. ${backupContents(project)}`;
  if (isPhoneApp()) {
    const saved = await saveOnPhone(name, text);
    return saved === null ? null : `Saved ${saved} — ${about}`;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return `Downloaded ${name} — ${about}`;
}

/** Choose a project file from this computer. */
export function chooseProjectFile(): Promise<{ project: Project; name: string } | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.lvds,.json,application/json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      try {
        const p = JSON.parse(await f.text()) as Project;
        if (!p || !Array.isArray(p.boards) || !Array.isArray(p.feeders)) throw new Error(tr`${f.name} is not an ElectrIA project`);
        resolve({ project: p, name: f.name });
      } catch (e) { reject(e); }
    };
    input.click();
  });
}

/** What a project backup contains and what it does not, so a backup is never mistaken for more than it is. */
export function backupContents(p: Project): string {
  const linked = (p.receivedDocs ?? []).filter((d) => d.link && !d.supersededBy).length;
  const docs = (p.receivedDocs ?? []).length;
  return tr`Includes the design, drawings, revisions, modification records, review comments and the register of received documents${docs ? ` (${docs})` : ''}. Does not include the files themselves${linked ? tr` (${linked} linked document${linked === 1 ? '' : 's'}: only the paths are kept)` : ''}, or checkpoints.`;
}
