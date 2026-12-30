#!/usr/bin/env node
// Prueba el respaldo completo de punta a punta, con la app de verdad: guarda 20 proyectos en cada equipo, los trae en los demás y compara.
//   node tools/respaldo/probar.mjs web pc                 (necesita `npm run build`; en Linux sin pantalla, dentro de xvfb-run)
//   node tools/respaldo/probar.mjs web pc android app.apk (con un Android conectado; así corre en .github/workflows/android-respaldo.yml)
// En Android usa las pantallas del sistema para guardar y escoger, y entre lo uno y lo otro desinstala la app, como le toca a quien cambia de APK.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { basename, extname, join, normalize, resolve } from 'node:path';
import JSZip from 'jszip';

const N = 20, APP = 'co.electria.app', RAIZ = resolve(import.meta.dirname, '../..'), SALIDA = resolve('salida-respaldo');
const apk = process.argv.find((a) => a.endsWith('.apk')), cuales = process.argv.slice(2).filter((a) => ['web', 'pc', 'android'].includes(a));
mkdirSync(SALIDA, { recursive: true });
const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
const exigir = (si, t) => { if (!si) throw new Error(`FALLÓ: ${t}`); console.log(`  ✓ ${t}`); };
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 26 });
async function hasta(que, f, segundos = 60) {
  let ultimo;
  for (const t0 = Date.now(); Date.now() - t0 < segundos * 1000; await espera(400)) { try { const v = await f(); if (v) return v; } catch (e) { ultimo = e; } }
  throw new Error(`FALLÓ: ${que} no pasó en ${segundos} s${ultimo ? `: ${ultimo.message}` : ''}`);
}

/** Una conexión con la pantalla de la app, por el depurador de Chromium. `antes` corre en cada intento. */
async function conectar(puerto, antes) {
  const p = await hasta('abrir la app', async () => (await antes?.(), await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((x) => x.type === 'page' && !x.url.startsWith('devtools')), 150);
  const ws = new WebSocket(p.webSocketDebuggerUrl), pendientes = new Map();
  let n = 0;
  await new Promise((si, no) => { ws.onopen = si; ws.onerror = no; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); pendientes.get(d.id)?.(d); pendientes.delete(d.id); };
  const pedir = (method, params = {}) => new Promise((si, no) => { pendientes.set(++n, si); ws.send(JSON.stringify({ id: n, method, params })); setTimeout(no, 60_000, new Error(`la app no contestó ${method}`)).unref(); });
  const evaluar = async (expression) => {
    const { result: r } = await pedir('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  return {
    pedir, evaluar, cerrar: () => ws.close(),
    boton: async (t) => { if (!await hasta(`ver el botón «${t}»`, () => evaluar(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(t)}) && !x.disabled); b?.click(); return !!b; })()`), 30)) throw new Error(t); },
    dice: (t, s) => hasta(`leer «${t}»`, () => evaluar(`document.body?.innerText.includes(${JSON.stringify(t)})`), s),
    foto: async (nombre) => { const { result } = await pedir('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(SALIDA, `${nombre}.png`), Buffer.from(result.data, 'base64'));
      // En GitHub, las de Android también quedan en el registro, para verlas sin bajar el artefacto.
      if (process.env.CI && /android/.test(nombre)) console.log(`FOTO ${nombre} ${(await pedir('Page.captureScreenshot', { format: 'jpeg', quality: 40 })).result.data}`);
    }
  };
}

/** Los 20 proyectos salen del ejemplo de la app, guardado con su propio botón; cada uno queda con otro nombre, otra longitud y un punto de control. */
const SEMBRAR = `(async () => {
  const abrir = (n, crear) => new Promise((si, no) => { const r = indexedDB.open(n, 1); r.onupgradeneeded = () => crear?.(r.result); r.onsuccess = () => si(r.result); r.onerror = () => no(r.error); });
  const poner = (d, tienda, v, k) => new Promise((si, no) => { const t = d.transaction(tienda, 'readwrite'); k === undefined ? t.objectStore(tienda).put(v) : t.objectStore(tienda).put(v, k); t.oncomplete = si; t.onerror = () => no(t.error); });
  const pc = window.lvds?.projects;
  let p;
  if (pc) p = await pc.load((await pc.list())[0].file);
  else { const d = await abrir('lvds-web'), f = JSON.parse(localStorage.getItem('lvds.projects'))[0].file; p = JSON.parse(await new Promise((si) => { const r = d.transaction('kv').objectStore('kv').get('lvds.project.' + f); r.onsuccess = () => si(r.result); })); }
  const puntos = await abrir('lvds-checkpoints', (d) => d.createObjectStore('cp', { keyPath: 'id' }).createIndex('projectId', 'projectId')), indice = [];
  for (let i = 1; i <= ${N}; i++) {
    const uno = { ...p, id: 'prueba-' + i, name: 'Casa de prueba ' + i, updatedAt: new Date(Date.UTC(2026, 10, i, 15)).toISOString(), feeders: p.feeders.map((c, j) => (j ? c : { ...c, lengthM: 10 + i })) };
    if (pc) await pc.save(undefined, uno); else { const f = 'casa-de-prueba-' + i + '.json'; await poner(await abrir('lvds-web'), 'kv', JSON.stringify(uno), 'lvds.project.' + f); indice.push({ file: f, id: uno.id, name: uno.name, updatedAt: Date.parse(uno.updatedAt) }); }
    await poner(puntos, 'cp', { id: 'cp-prueba-' + i, projectId: uno.id, at: uno.updatedAt, label: 'Antes de los comentarios', project: uno });
  }
  if (pc) for (const m of await pc.list()) { if (!m.name.startsWith('Casa de prueba')) await pc.delete(m.file); } else localStorage.setItem('lvds.projects', JSON.stringify(indice));
  localStorage.setItem('lvds.priceLists', JSON.stringify([{ id: 'pl-prueba', name: 'Mis precios de Medellín', date: '2026-12-01', currency: 'COP', markupPct: 0, rates: { 'cable:12': { rate: 3900, labour: 1200 } } }]));
  return p.name;
})()`;
const CUANTOS = `(async () => (window.lvds?.projects ? (await window.lvds.projects.list()).length : JSON.parse(localStorage.getItem('lvds.projects') ?? '[]').length))()`;

// ---- Los equipos: cómo se abre uno vacío, dónde queda el archivo y cómo se escoge -------------

const TIPOS = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.json': 'application/json', '.wasm': 'application/wasm' };
const servidor = http.createServer((q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)), f = join(RAIZ, 'dist', p === '/' ? 'index.html' : p);
  if (!f.startsWith(join(RAIZ, 'dist')) || !existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TIPOS[extname(f)] ?? 'application/octet-stream' });
  createReadStream(f).pipe(r);
});
const procesos = new Set();
const lanzar = (orden, args, env = {}) => { const h = spawn(orden, args, { cwd: RAIZ, stdio: 'ignore', env: { ...process.env, ...env } }); procesos.add(h); return h; };
const escogerPorInput = async (p, archivo) => {
  const { result } = await p.pedir('Runtime.evaluate', { expression: 'document.querySelector(".ed-respaldo input[type=file]")' });
  await p.pedir('DOM.setFileInputFiles', { objectId: result.result.objectId, files: [archivo] });
};
const enCarpeta = (carpeta) => hasta('que aparezca el archivo', () => { const f = readdirSync(carpeta).find((x) => /^ElectrIA-respaldo-.*\.zip$/.test(x)); return f && join(carpeta, f); });

function computador(nombre, puerto, abrir) {
  let h, carpeta;
  return {
    nombre,
    async vacio() {
      if (h) { h.kill(); procesos.delete(h); await espera(1500); }
      const datos = mkdtempSync(join(tmpdir(), `respaldo-${nombre}-`));
      carpeta = mkdtempSync(join(tmpdir(), 'descargas-'));
      h = abrir(datos, carpeta, puerto);
      const p = await conectar(puerto);
      await p.pedir('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: carpeta });
      return p;
    },
    archivoGuardado: () => enCarpeta(carpeta), escoger: escogerPorInput
  };
}
const EQUIPOS = {
  web: () => computador('web', 9331, (datos, carpeta, puerto) => lanzar(process.env.NAVEGADOR ?? 'google-chrome', [...(process.env.NAVEGADOR_ARGS?.split(' ') ?? ['--headless=new']), '--no-sandbox', '--window-size=1280,900', `--remote-debugging-port=${puerto}`, `--user-data-dir=${datos}`, 'http://127.0.0.1:5198/'], { DESCARGAS: carpeta })),
  pc: () => computador('pc', 9332, (datos, carpeta, puerto) => lanzar(join(RAIZ, 'node_modules/.bin/electron'), ['--no-sandbox', '-r', join(import.meta.dirname, 'sin-dialogo.cjs'), '.', `--remote-debugging-port=${puerto}`, `--user-data-dir=${datos}`], { HOME: datos, XDG_CONFIG_HOME: datos, GUARDAR_EN: carpeta, LVDS_DEV_URL: 'http://127.0.0.1:5198' })),
  android() {
    const pantalla = () => { adb('shell', 'uiautomator', 'dump', '/sdcard/v.xml'); return adb('shell', 'cat', '/sdcard/v.xml'); };
    const nodoDe = (busca) => { const nodo = pantalla().match(/<node [^>]*>/g)?.find((l) => busca.test(l)); return nodo && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(nodo); };
    const toque = ([, x1, y1, x2, y2]) => adb('shell', 'input', 'tap', String((+x1 + +x2) >> 1), String((+y1 + +y2) >> 1));
    // El emulador recién prendido es lento y a veces Android tapa la pantalla con «el inicio no responde»: que no lo muestre, y si alcanza a salir, se toca «Esperar».
    const sinAvisos = () => { const e = nodoDe(/resource-id="android:id\/aerr_wait"/); if (e) { console.log('  (Android avisó que algo suyo no responde: se toca «Esperar»)'); toque(e); } };
    /** Toca en una pantalla del sistema lo que cumple la expresión. */
    const tocar = async (que, busca, segundos = 40) => {
      const nodo = await hasta(`ver ${que}`, () => nodoDe(busca) ?? sinAvisos(), segundos)
        .catch((e) => { console.log(pantalla().match(/(?:text|content-desc|resource-id)="[^"]+"/g)?.join(' ')); throw e; });
      toque(nodo);
    };
    let p;
    return {
      nombre: 'android',
      async vacio() {
        p?.cerrar();
        adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1');
        adb('shell', 'rm -f /sdcard/Download/ElectrIA-respaldo-*.zip');
        try { adb('uninstall', APP); } catch { /* no estaba */ }
        adb('install', apk);
        let vez = 0;
        // El canal es el de este proceso: el de la app que se acaba de desinstalar puede tardar en irse. Y si Android no la abrió, se toca otra vez el icono.
        return (p = await conectar(9333, () => {
          if (vez++ % 40 === 0) adb('shell', 'am', 'start', '-n', `${APP}/.MainActivity`);
          sinAvisos();
          adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${adb('shell', 'pidof', APP).trim()}`);
        }));
      },
      async archivoGuardado() {
        await tocar('«Guardar» de Android', /resource-id="android:id\/button1"/);
        const f = await hasta('que Android lo escriba', () => adb('shell', 'ls', '/sdcard/Download').split('\n').map((x) => x.trim()).find((x) => /^ElectrIA-respaldo-.*\.zip$/.test(x)));
        await p.dice('quedó con'); // la app ya terminó de escribirlo
        const aqui = join(mkdtempSync(join(tmpdir(), 'android-')), f);
        adb('pull', `/sdcard/Download/${f}`, aqui);
        adb('shell', 'rm', `/sdcard/Download/${f}`);
        return aqui;
      },
      async escoger(_p, archivo) {
        const f = basename(archivo), exacto = new RegExp(`text="${f.replace(/\./g, '\\.')}"`);
        adb('push', archivo, `/sdcard/Download/${f}`);
        adb('shell', 'content', 'call', '--uri', 'content://media', '--method', 'scan_volume', '--arg', 'external_primary');
        await p.boton('Escoger archivos');
        await tocar(f, exacto, 12).catch(async () => { await tocar('el menú de carpetas', /content-desc="Show roots"/); await tocar('Descargas', /text="Downloads"/); await tocar(f, exacto); });
      }
    };
  }
};

// ---- La prueba --------------------------------------------------------------------------------

/** Un equipo recién instalado, con el inicio ya a la vista: antes de eso la página todavía es la vacía del navegador. */
const estrenar = async (e) => { const p = await e.vacio(); await p.dice('Respaldo de todo', 90); return p; };
const abrirRespaldo = async (p) => { await p.dice('Respaldo de todo', 90); await espera(1200); await p.boton('Respaldo de todo'); await p.dice('Guardar respaldo'); };
async function guardarEn(e, p, nombre) {
  await abrirRespaldo(p);
  await p.boton('Guardar respaldo');
  const f = join(SALIDA, `${nombre}.zip`);
  copyFileSync(await e.archivoGuardado(), f);
  await p.dice(`quedó con ${N} proyectos`);
  return f;
}
const enOrden = (v) => (Array.isArray(v) ? v.map(enOrden) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, enOrden(v[k])])) : v);
/** Lo que trae un respaldo, por nombre: para comparar el de un equipo con el que da otro después de importarlo. */
async function contenido(f) {
  const z = await JSZip.loadAsync(readFileSync(f)), { archivos } = JSON.parse(await z.file('indice.json').async('string'));
  return new Map(await Promise.all(archivos.map(async (x) => [`${x.tipo} ${x.nombre} ${x.tipo === 'punto' ? x.de : ''}`, JSON.stringify(enOrden(JSON.parse(await z.file(x.ruta).async('string'))))])));
}

/** El emulador de GitHub a veces se atasca: un paso se repite una vez, y queda dicho en el registro. Una falla de la app falla las dos veces. */
const intentar = async (f) => { try { await f(); } catch (e) { console.log(`  ✗ ${e.message}\n  Segundo intento:`); await f(); } };

async function todo() {
  await new Promise((r) => { servidor.listen(5198, '127.0.0.1', r); });
  const equipos = cuales.map((c) => EQUIPOS[c]()), hechos = [];
  for (const e of equipos) await intentar(async () => {
    console.log(`\n== Guardar en ${e.nombre}`);
    const p = await estrenar(e);
    await espera(1500);
    await p.boton('Abrir la casa de ejemplo');
    await espera(2500);
    await p.evaluar(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }))`);
    await hasta('guardar el ejemplo', () => p.evaluar(`${CUANTOS}.then((n) => n === 1)`), 30);
    await p.evaluar(SEMBRAR);
    await p.evaluar('location.reload()').catch(() => {});
    await espera(3000);
    const f = await guardarEn(e, p, e.nombre), trae = await contenido(f);
    const de = (t) => [...trae.keys()].filter((k) => k.startsWith(t)).length;
    exigir(de('proyecto') === N && de('punto') === N && [...trae.keys()].some((k) => k.startsWith('lista Listas de precios')), `${basename(f)}: ${de('proyecto')} proyectos, ${de('punto')} puntos de control y los precios`);
    await p.foto(`${e.nombre}-guardado`);
    hechos.push({ e, f, trae });
  });
  for (const { e: origen, f, trae } of hechos) {
    for (const e of equipos) {
      if (e === origen && equipos.length > 1 && e.nombre !== 'android') continue; // en Android sí: guardar, desinstalar y traerlo es lo que toca al cambiar de APK
      await intentar(async () => {
        console.log(`\n== De ${origen.nombre} a ${e.nombre}, recién instalado`);
        const p = await estrenar(e);
        exigir(await p.evaluar(CUANTOS) === 0, 'empieza sin proyectos');
        await abrirRespaldo(p);
        // Uno alterado: cambia un dato y sigue siendo un proyecto válido, pero su suma ya no coincide.
        const z = await JSZip.loadAsync(readFileSync(f)), malo = 'proyectos/casa-de-prueba-7.lvds', bueno = await z.file(malo).async('string');
        exigir(bueno.includes('"lengthM":17'), 'el proyecto 7 trae su longitud');
        const alterado = join(SALIDA, `alterado-${origen.nombre}.zip`);
        writeFileSync(alterado, await z.file(malo, bueno.replace('"lengthM":17', '"lengthM":71')).generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
        await e.escoger(p, alterado);
        await p.dice(`Proyecto «Casa de prueba 7» (${malo}): está dañado o alterado`);
        await p.dice(`Importar ${N - 1} proyectos y 1 lista`);
        exigir(true, 'al alterado le rechaza el proyecto 7, por su nombre, y ofrece los otros 19');
        await p.foto(`${origen.nombre}-a-${e.nombre}-alterado`);
        await p.boton('Volver');
        await e.escoger(p, f);
        await p.dice(`${N} proyectos nuevos`);
        exigir(await p.evaluar(CUANTOS) === 0, 'antes de confirmar no ha escrito nada');
        await p.boton(`Importar ${N} proyectos y 1 lista`);
        await p.dice(`Quedó importado: ${N} proyectos nuevos, ${N} puntos de control y 1 lista`, 120);
        await p.boton('Ver mis proyectos');
        await espera(3000);
        await p.boton(`Ver los ${N} proyectos`); // el inicio muestra los ocho más recientes
        for (let i = 1; i <= N; i++) await p.dice(`Casa de prueba ${i}\n`, 60);
        await p.foto(`${origen.nombre}-a-${e.nombre}`);
        const vuelta = await contenido(await guardarEn(e, p, `${origen.nombre}-a-${e.nombre}`));
        const distintos = [...trae].filter(([k, v]) => vuelta.get(k) !== v).map(([k]) => k);
        exigir(!distintos.length && vuelta.size === trae.size, `los ${N} proyectos, sus puntos y los precios quedaron idénticos${distintos.length ? `, menos ${distintos.join(', ')}` : ''}`);
      });
    }
  }
}
let codigo = 0;
try { await todo(); console.log('\nTodo pasó.'); } catch (e) { console.error(`\n${e.message}`); codigo = 1; }
for (const h of procesos) h.kill();
servidor.close();
process.exit(codigo);
