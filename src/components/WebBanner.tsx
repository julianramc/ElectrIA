import { tr } from '../idioma';
import { useState } from 'react';
import { CircleCheck, Download, MonitorDown, RefreshCw, X } from 'lucide-react';
import { DOWNLOAD_URL, isPhoneApp, useWebApp } from '../util/webApp';

/** The web version's strip: what it is, Install app (when the browser
 * offers it), offline readiness, Reload when a newer version is ready,
 * and the desktop download. Hidden for now, it comes back for a new version. */
export default function WebBanner() {
  const { offline, canInstall, installed, install, newVersion } = useWebApp();
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem('lvds.webBanner') === 'hidden'; } catch { return false; } });
  if (isPhoneApp() || (hidden && newVersion === null)) return null;
  return (
    <div className="web-banner" role="note">
      <span>
        <b>{installed ? tr('ElectrIA (browser app).') : tr('Trying ElectrIA in your browser.')}</b>{tr(' Projects stay on this computer — use ')}<b>{tr('Download file')}</b>{tr(' to keep a copy. Full PDF reports, the Excel database and engine comparison are in the desktop app.')}
      </span>
      <span className="sp" />
      {newVersion !== null && <button className="chip primary" onClick={() => location.reload()} title={tr('A newer version is downloaded. Reload to use it; download any unsaved project first')}><RefreshCw size={14} />{tr` New version${newVersion ? ` ${newVersion}` : ''} — reload`}</button>}
      {offline === 'ready' && newVersion === null && <span className="m web-ok" title={tr('Everything this version needs is stored on this computer')}><CircleCheck size={13} aria-hidden />{tr(' Ready for offline use')}</span>}
      {offline === 'preparing' && <span className="m">{tr('Preparing for offline use…')}</span>}
      {offline === 'failed' && <span className="m warn" title={tr('Reload when online to try again')}>{tr('Offline use not ready')}</span>}
      {canInstall && !installed && <button className="chip" onClick={install} title={tr('Install as an app with its own window and icon')}><MonitorDown size={14} />{tr(' Install app')}</button>}
      {DOWNLOAD_URL && <a className="chip primary" href={DOWNLOAD_URL} target="_blank" rel="noreferrer"><Download size={14} />{tr(' Download desktop app')}</a>}
      <button className="icon-btn" title={tr('Hide for now')} aria-label={tr('Hide for now')} onClick={() => { setHidden(true); try { sessionStorage.setItem('lvds.webBanner', 'hidden'); } catch { /* preference only */ } }}><X size={14} /></button>
    </div>
  );
}
