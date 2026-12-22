/** The Android app (Capacitor): the web version packed in an APK. A WebView ignores browser downloads and
 * window.print(), without an error, so files go out through the app's own plugin
 * (android/.../ElectriaFilesPlugin.java): Android's "save as" screen, and its print dialog. */

export const isPhoneApp = () => typeof window !== 'undefined' && !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

interface ElectriaFiles {
  /** Asks where to keep the file and writes it there; saved is false when the user goes back. */
  save(o: { name: string; data: string }): Promise<{ saved: boolean; name?: string }>;
  print(o: { html: string; title: string; paper: string; landscape: boolean }): Promise<void>;
}
/** Loaded on first use. In an object: a plugin returned by itself from an async function would be asked for its then(). */
let loaded: Promise<{ files: ElectriaFiles }> | undefined;
const plugin = () => (loaded ??= import('@capacitor/core').then((c) => ({ files: c.registerPlugin<ElectriaFiles>('ElectriaFiles') })));

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); // a call takes only so many arguments
  return btoa(s);
}

/** The name the file was saved under, or null when the user went back. */
export async function saveOnPhone(name: string, content: string | Uint8Array): Promise<string | null> {
  const { files } = await plugin();
  const r = await files.save({ name, data: toBase64(typeof content === 'string' ? new TextEncoder().encode(content) : content) });
  return r.saved ? r.name || name : null;
}

export async function printOnPhone(html: string, title: string, paper: string, landscape: boolean): Promise<void> {
  const { files } = await plugin();
  await files.print({ html, title, paper, landscape });
}
