import './idioma/activar';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProveedorNorma } from './components/ProveedorNorma';
import './theme/tokens.css';
import './styles.css';
import { loadPrefs } from './model/profile';
import { applyPalette, applyTheme } from './theme/theme';
import { watchForErrors } from './util/errorLog';

// ?lvds-export: the hidden window of the command line's export (electron/headlessExport.cjs), not the app.
const params = new URLSearchParams(window.location.search);
if (params.has('lvds-export')) {
  import('./headless/rendererExport').then((m) => m.install());
} else if (params.has('estilo') || /\/estilo\/?$/.test(window.location.pathname)) {
  // La página de estilo: /estilo en desarrollo, ?estilo donde el servidor no conoce esa ruta.
  import('./ui/estilo/Estilo').then(({ Estilo }) => ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><Estilo /></React.StrictMode>));
} else {
  watchForErrors();
  // Before the first paint, so a light-theme user never sees a dark flash.
  const prefs = loadPrefs();
  applyTheme(prefs.app.theme);
  applyPalette(prefs.app.palette);
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ErrorBoundary level="app">
        <ProveedorNorma><App /></ProveedorNorma>
      </ErrorBoundary>
    </React.StrictMode>
  );
}
