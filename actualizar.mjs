// En un Android simulado: la app que Julián tiene hoy (PR 30) con dos proyectos, los descarga, la desinstala, instala la nueva firmada con la clave fija,
// los trae juntos con «Respaldo de todo», y encima instala otra más nueva con la misma clave: los proyectos y el modelo tienen que seguir ahí.
import { execFileSync } from 'node:child_process';
const [vieja, nueva, siguiente, marca, marcaSiguiente] = process.argv.slice(2), APP = 'co.electria.app', espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 26 });
const intenta = (...a) => { try { return adb(...a); } catch (e) { return `${e.stdout ?? ''}${e.stderr ?? ''}`; } };
const exigir = (si, t) => { if (!si) throw new Error(`FALLÓ: ${t}`); console.log(`  ✓ ${t}`); };
async function hasta(que, f, segundos = 60) {
  let ultimo;
  for (const t0 = Date.now(); Date.now() - t0 < segundos * 1000; await espera(400)) { try { const v = await f(); if (v) return v; } catch (e) { ultimo = e; } }
  throw new Error(`FALLÓ: ${que} no pasó en ${segundos} s${ultimo ? `: ${ultimo.message}` : ''}`);
}
const vista = () => { adb('shell', 'uiautomator', 'dump', '/sdcard/v.xml'); return adb('shell', 'cat', '/sdcard/v.xml'); };
const nodo = (busca) => { const n = vista().match(/<node [^>]*>/g)?.find((l) => busca.test(l)), b = n && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n); return b && [(+b[1] + +b[3]) >> 1, (+b[2] + +b[4]) >> 1].map(String); };
const sinAvisos = () => { const e = nodo(/resource-id="android:id\/aerr_wait"/); if (e) adb('shell', 'input', 'tap', ...e); };
const tocar = async (que, busca, { largo = false, segundos = 40 } = {}) => {
  const n = await hasta(`ver ${que}`, () => nodo(busca) ?? sinAvisos(), segundos).catch((e) => { console.log(vista().match(/(?:text|content-desc|resource-id)="[^"]+"/g)?.join(' ')); throw e; });
  if (largo) adb('shell', 'input', 'swipe', ...n, ...n, '1200'); else adb('shell', 'input', 'tap', ...n);
};
let ws;
async function abrir() {
  ws?.close();
  let vez = 0; const t0 = Date.now();
  const pag = await hasta('abrir la app', async () => {
    if (vez++ % 40 === 0) adb('shell', 'am', 'start', '-n', `${APP}/.MainActivity`);
    sinAvisos();
    adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${adb('shell', 'pidof', APP).trim()}`);
    return (await (await fetch('http://127.0.0.1:9333/json')).json()).find((x) => x.type === 'page');
  }, 150);
  ws = new WebSocket(pag.webSocketDebuggerUrl); const pend = new Map(); let n = 0;
  await new Promise((si, no) => { ws.onopen = si; ws.onerror = no; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); pend.get(d.id)?.(d); pend.delete(d.id); };
  const pedir = (method, params = {}) => new Promise((si, no) => { pend.set(++n, si); ws.send(JSON.stringify({ id: n, method, params })); setTimeout(no, 60_000, new Error(`sin respuesta: ${method}`)).unref(); });
  const ev = async (expression) => { const { result: r } = await pedir('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const p = {
    ev,
    boton: (t) => hasta(`ver el botón «${t}»`, () => ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(t)}) && !x.disabled); b?.click(); return !!b; })()`), 30),
    dice: (t, s) => hasta(`leer «${t}»`, () => ev(`document.body?.innerText.includes(${JSON.stringify(t)})`), s),
    foto: async (nombre) => console.log(`FOTO ${nombre} ${(await pedir('Page.captureScreenshot', { format: 'jpeg', quality: 45 })).result.data}`)
  };
  await p.dice('Ver el ejemplo', 90);
  console.log(`  (abrió en ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  await espera(1500);
  return p;
}
const LEER = `(async () => { const d = await new Promise((si, no) => { const r = indexedDB.open('lvds-web', 1); r.onsuccess = () => si(r.result); r.onerror = () => no(r.error); }); const salida = {};
  for (const m of JSON.parse(localStorage.getItem('lvds.projects') ?? '[]')) { const t = await new Promise((si) => { const r = d.transaction('kv').objectStore('kv').get('lvds.project.' + m.file); r.onsuccess = () => si(r.result); }), p = JSON.parse(t); salida[p.name] = [p.feeders.length, p.feeders[0].lengthM]; } d.close(); return JSON.stringify(salida, Object.keys(salida).sort()); })()`;
const SEMBRAR = `(async () => { const abre = () => new Promise((si, no) => { const r = indexedDB.open('lvds-web', 1); r.onsuccess = () => si(r.result); r.onerror = () => no(r.error); }), d = await abre(), viejo = JSON.parse(localStorage.getItem('lvds.projects'))[0].file;
  const p = JSON.parse(await new Promise((si) => { const r = d.transaction('kv').objectStore('kv').get('lvds.project.' + viejo); r.onsuccess = () => si(r.result); })), indice = [];
  for (const [i, name] of [[1, 'Casa uno'], [2, 'Casa dos']]) { const uno = { ...p, id: 'prueba-' + i, name, updatedAt: new Date(Date.UTC(2026, 11, i, 15)).toISOString(), feeders: p.feeders.map((c, j) => (j ? c : { ...c, lengthM: 10 + i })) }, f = 'casa-' + i + '.json';
    await new Promise((si, no) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(JSON.stringify(uno), 'lvds.project.' + f); t.oncomplete = si; t.onerror = () => no(t.error); });
    indice.push({ file: f, id: uno.id, name, updatedAt: Date.parse(uno.updatedAt) }); }
  localStorage.setItem('lvds.projects', JSON.stringify(indice)); d.close(); })()`;
const bajados = () => adb('shell', 'ls', '-1', '/sdcard/Download').split('\n').map((x) => x.trim()).filter((x) => x && !/^v\.xml$/.test(x));
const firma = () => /signatures:\s*\[([^\]]*)\]|Signatures?[^\n]*/i.exec(adb('shell', 'dumpsys', 'package', APP))?.[0];

async function prueba() {
  adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1');
  console.log('\n== La app que tiene hoy (PR 30)');
  adb('install', vieja);
  let p = await abrir();
  await p.boton('Ver el ejemplo'); await espera(3000);
  await p.ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))`);
  await hasta('guardar el ejemplo', () => p.ev(`JSON.parse(localStorage.getItem('lvds.projects') ?? '[]').length === 1`), 30);
  await p.ev(SEMBRAR);
  const antes = await p.ev(LEER); console.log('  proyectos:', antes);
  for (const [i, n] of ['Casa uno', 'Casa dos'].entries()) {
    await p.ev('location.reload()').catch(() => {}); await espera(3000); await p.dice(n, 60); await espera(1000);
    await p.boton(n); await espera(3000);
    await p.boton('Descargar archivo');
    await tocar('«Guardar» de Android', /resource-id="android:id\/button1"/);
    await hasta('que Android lo escriba', () => bajados().length === i + 1);
  }
  const archivos = bajados(); console.log('  descargados:', archivos.join(', '));
  const r = intenta('install', '-r', nueva); console.log('  instalar encima la nueva:', r.trim().split('\n').at(-1).slice(0, 160));
  exigir(/INSTALL_FAILED_UPDATE_INCOMPATIBLE/.test(r), 'sobre la de hoy no se puede: hay que desinstalar esta única vez');

  console.log('\n== Desinstalar e instalar la nueva, con la clave fija');
  adb('uninstall', APP); adb('install', nueva);
  exigir(bajados().join() === archivos.join(), 'los archivos descargados siguen en el celular');
  p = await abrir();
  exigir(await p.ev(`document.body.innerText.includes(${JSON.stringify(marca)})`), 'es la versión nueva'); await p.foto('nueva-vacia');
  exigir(await p.ev(LEER.replace("r.onsuccess = () => si(r.result); r.onerror", "r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => si(r.result); r.onerror")) === '{}', 'empieza sin proyectos');
  await p.boton('Respaldo de todo'); await p.dice('Guardar respaldo');
  adb('shell', 'content', 'call', '--uri', 'content://media', '--method', 'scan_volume', '--arg', 'external_primary');
  await p.boton('Escoger archivos');
  const uno = new RegExp(`text="${archivos[0].replace(/[.()]/g, '\\$&')}"`), dos = new RegExp(`text="${archivos[1].replace(/[.()]/g, '\\$&')}"`);
  await hasta('ver los archivos', () => nodo(uno), 12).catch(async () => { await tocar('el menú de carpetas', /content-desc="Show roots"/); await tocar('Descargas', /text="Downloads"/); });
  await tocar(archivos[0], uno, { largo: true }); await espera(800); await tocar(archivos[1], dos); await espera(800);
  await tocar('«Seleccionar»', /text="(?:Select|SELECT|Open|OPEN)"/);
  await p.dice('2 proyectos nuevos'); await p.foto('traer-los-dos');
  await p.boton('Importar 2 proyectos'); await p.dice('Quedó importado: 2 proyectos nuevos', 60);
  exigir(await p.ev(LEER) === antes, 'los dos proyectos volvieron iguales, escogidos a la vez');
  await p.boton('Ver mis proyectos'); await espera(2000);
  // Un archivo grande donde la app guarda el modelo de la IA.
  const modelo = `/sdcard/Android/data/${APP}/files/modelos/prueba.gguf`;
  adb('shell', `mkdir -p ${modelo.replace(/\/[^/]*$/, '')} && head -c 50000000 /dev/urandom > ${modelo}`); const suma = adb('shell', 'sha256sum', modelo).split(' ')[0];

  console.log('\n== Otra más nueva encima, con la misma clave');
  const f1 = firma(), r2 = intenta('install', '-r', siguiente); console.log('  instalar encima:', r2.trim().split('\n').at(-1).slice(0, 160));
  exigir(/Success/.test(r2), 'se instala encima, sin desinstalar');
  exigir(!!f1 && firma() === f1, `la firma es la misma: ${f1}`);
  p = await abrir();
  exigir(await p.ev(`document.body.innerText.includes(${JSON.stringify(marcaSiguiente)})`), 'el inicio muestra la versión más nueva');
  exigir(await p.ev(LEER) === antes, 'los dos proyectos siguen iguales');
  await p.dice('Casa uno'); await p.dice('Casa dos'); await p.foto('actualizada');
  exigir(adb('shell', 'sha256sum', modelo).split(' ')[0] === suma, 'el archivo del modelo sigue igual');
}
try { await prueba(); console.log('\nTodo pasó.'); process.exit(0); } catch (e) { console.error(`\n${e.stack}`); console.log(intenta('logcat', '-d', '-t', '3000').split('\n').filter((l) => /co\.electria|AndroidRuntime/i.test(l)).slice(-30).join('\n')); process.exit(1); }
