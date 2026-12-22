// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WebBanner from '../components/WebBanner';
import { isPhoneApp, isWebVersion } from './webApp';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type Phone = { Capacitor?: { isNativePlatform: () => boolean } };
const register = vi.fn(() => new Promise(() => { /* never ready */ }));

describe('the Android app', () => {
  let host: HTMLDivElement;
  beforeEach(() => {
    host = document.body.appendChild(document.createElement('div'));
    vi.stubEnv('DEV', false);
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register, addEventListener: () => {}, removeEventListener: () => {}, controller: null, ready: new Promise(() => {}) } });
  });
  afterEach(() => {
    host.remove(); register.mockClear(); vi.unstubAllEnvs();
    delete (window as Phone).Capacitor;
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });
  const show = () => { const root = createRoot(host); act(() => root.render(<WebBanner />)); const html = host.innerHTML; act(() => root.unmount()); return html; };

  it('shows no browser strip and keeps no second offline copy: the APK holds every file', () => {
    (window as Phone).Capacitor = { isNativePlatform: () => true };
    expect(isPhoneApp()).toBe(true);
    expect(isWebVersion()).toBe(true); // no desktop bridge: projects stay in the app's own storage
    expect(show()).toBe('');
    expect(register).not.toHaveBeenCalled();
  });

  it('the browser version still shows the strip and prepares for offline use', () => {
    expect(isPhoneApp()).toBe(false);
    expect(show()).toContain('in your browser');
    expect(register).toHaveBeenCalledWith('./sw.js');
  });
});
