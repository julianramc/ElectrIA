// Rama temporal: saca las capturas del presupuesto con precios de referencia. No se une a main.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const raiz = path.resolve(__dirname, '..'), salida = path.join(raiz, 'capturas/salida');
app.setPath('userData', path.join(raiz, 'capturas/perfil'));
app.disableHardwareAcceleration();
const cdp = (m, x = {}) => win.webContents.debugger.sendCommand(m, x);
const medida = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let win;
const js = (f, ...a) => win.webContents.executeJavaScript(`(${f})(${a.map((x) => JSON.stringify(x)).join(',')})`);
async function hasta(que, f, ...a) {
  for (let i = 0; i < 80; i++) { if (await js(f, ...a)) return; await espera(250); }
  console.log(await js(() => document.body.innerText.slice(0, 1500)));
  await foto('fallo'); throw new Error(`No apareció: ${que}`);
}
const tocar = (texto) => hasta(texto, (t) => { const b = [...document.querySelectorAll('button, [role=tab]')].find((x) => x.textContent.trim().startsWith(t) && x.getBoundingClientRect().width > 0); if (b) b.click(); return !!b; }, texto);
async function foto(nombre) { await espera(500); fs.writeFileSync(path.join(salida, `${nombre}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); console.log('foto', nombre); }
const ir = (sel, n = 0) => js((s, i) => { const e = document.querySelectorAll(s)[i]; e?.scrollIntoView({ block: 'start' }); return !!e; }, sel, n);
app.whenReady().then(async () => {
  let codigo = 0;
  try {
    fs.mkdirSync(salida, { recursive: true });
    win = new BrowserWindow({ show: true, width: 1440, height: 900, useContentSize: true, webPreferences: { contextIsolation: true, sandbox: true } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.debugger.attach('1.3');
    await win.loadFile(path.join(raiz, 'dist/index.html'));
    await medida(1440, 900);
    await tocar('Ver el ejemplo');
    await tocar('Cantidades / costo');
    await hasta('la página del presupuesto', () => !!document.querySelector('.ed-precios'));
    await foto('sin-precios-1440-oscuro');
    await tocar('Usar precios de referencia');
    await hasta('los precios', () => !!document.querySelector('.ed-origen'));
    await js(() => { for (const d of [...document.querySelectorAll('.ed-origen')].slice(1, 3)) d.open = true; return true; });
    for (const [ancho, alto] of [[1440, 900], [390, 844]]) for (const tema of ['oscuro', 'claro']) {
      await medida(ancho, alto); await espera(900);
      await js((t) => { if (t === 'claro') document.documentElement.setAttribute('data-theme', 'light'); else document.documentElement.removeAttribute('data-theme'); return true; }, tema);
      await ir('.bom'); await foto(`total-${ancho}-${tema}`);
      if (ancho === 390) { await ir('.ed-cifras'); await foto(`boton-${ancho}-${tema}`); }
      await ir('.ed-precios', 0); await foto(`renglones-${ancho}-${tema}`);
      await ir('.ed-precios', 1); await foto(`renglones2-${ancho}-${tema}`);
      console.log(ancho, tema, 'ancho real', await js(() => [innerWidth, document.documentElement.scrollWidth]));
    }
    await win.loadFile(path.join(raiz, 'capturas/presupuesto.html')); await medida(900, 1240); await foto('pdf-1');
    await js(() => { scrollTo(0, document.body.scrollHeight); return true; }); await foto('pdf-2');
    fs.writeFileSync(path.join(salida, 'presupuesto.pdf'), await win.webContents.printToPDF({ pageSize: 'A4', preferCSSPageSize: true }));
  } catch (e) { console.error(e); codigo = 1; }
  app.exit(codigo);
});
